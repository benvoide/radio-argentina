/**
 * Fase 3 — Metadatos: consulta emisoras con caché vencida, agrupa por servidor, usa endpoints livianos
 * (Icecast status-json, SHOUTcast stats/7.html) antes de leer ICY del stream, clasifica con reglas
 * determinísticas y genera status.json + metadata-capabilities.json + manifest.json.
 */
import path from 'node:path';
import type { Station, StationsFile, StatusFile, StationStatus, CapabilitiesFile, Capability, ServerCapability, StreamInfo } from '../shared/types.ts';
import { classify, expiryFor } from '../shared/classifier/classify.ts';
import { CLASSIFIER_CONFIG } from '../shared/classifier/config.ts';
import { parseIcecastStatus, matchIcecastMount, parseShoutcastJson, parseShoutcast7, type IcecastSource } from '../shared/parsers.ts';
import { recommendedInterval, isDue } from '../shared/schedule.ts';
import { decodeBytes, cleanText, fixMojibake } from '../shared/text.ts';
import { icyProbe, httpGet, pool, withHostSlot, hostKeyOf } from './lib/net.ts';
import { DATA_DIR, ROOT, readJson, writeJson, log } from './lib/io.ts';
import { writeManifest } from './publishing/manifest.ts';
import { emptyCap } from './metadata/capabilities.ts';
import fs from 'node:fs';

const ORIGIN = process.env.APP_ORIGIN ?? 'https://example.github.io';
const CONCURRENCY = Number(process.env.METADATA_CONCURRENCY ?? 24);
const TIMEOUT = Number(process.env.METADATA_TIMEOUT_MS ?? 8000);
const FORCE = process.env.FORCE === '1';
const MAX_STATIONS = Number(process.env.METADATA_MAX ?? 5000);

const stations = readJson<StationsFile | null>(path.join(DATA_DIR, 'stations.json'), null);
if (!stations) throw new Error('Falta stations.json');
const statusPath = path.join(DATA_DIR, 'status.json');
const capsPath = path.join(DATA_DIR, 'metadata-capabilities.json');
const prevStatus = readJson<StatusFile>(statusPath, { generatedAt: '', ttl: CLASSIFIER_CONFIG.ttl, statuses: [] });
const caps = readJson<CapabilitiesFile>(capsPath, { generatedAt: '', capabilities: [], servers: {} });
const capById = new Map(caps.capabilities.map((c) => [c.stationId, c]));
const servers: Record<string, ServerCapability> = caps.servers ?? {};
const statusById = new Map(prevStatus.statuses.map((s) => [s.stationId, s]));
const now = new Date();
const nowMs = now.getTime();

interface Raw {
  raw: string | null;
  structured?: { artist?: string | null; title?: string | null; genre?: string | null } | null;
  aliases?: string[];
  method: string;
  ok: boolean;
  error?: string | null;
  ms: number;
}
const metrics: { stationId: string; method: string; ok: boolean; hasText: boolean; ms: number; error: string | null }[] = [];
let requests = 0;

function bestStream(st: Station): StreamInfo | null {
  return st.streams.find((s) => s.ok) ?? st.streams.find((s) => s.ok !== false) ?? null;
}
function originOf(url: string): string {
  const u = new URL(url);
  return `${u.protocol}//${u.host}`;
}

// ---- Endpoints compartidos por servidor (una consulta por servidor por corrida) ----
const icecastCache = new Map<string, Promise<{ sources: IcecastSource[]; cors: boolean } | null>>();
function icecastStatus(origin: string): Promise<{ sources: IcecastSource[]; cors: boolean } | null> {
  let p = icecastCache.get(origin);
  if (!p) {
    p = (async () => {
      const sc = servers[origin] ?? newServer(origin, 'icecast');
      servers[origin] = sc;
      if (sc.statusJson === false && sc.consecutiveErrors >= 3) return null;
      const headers: Record<string, string> = { Origin: ORIGIN };
      if (sc.etag) headers['If-None-Match'] = sc.etag;
      if (sc.lastModified) headers['If-Modified-Since'] = sc.lastModified;
      try {
        requests++;
        const r = await withHostSlot(hostKeyOf(origin), () => httpGet(`${origin}/status-json.xsl`, { timeoutMs: 6000, maxBytes: 3_000_000, headers }));
        sc.lastCheckedAt = now.toISOString();
        if (r.status !== 200) throw new Error(`http-${r.status}`);
        const json = JSON.parse(decodeBytes(r.body).replace(/"title":\s*-\s*,/g, '"title":null,'));
        const sources = parseIcecastStatus(json);
        sc.statusJson = true;
        sc.cors = r.headers['access-control-allow-origin'] === '*' || r.headers['access-control-allow-origin'] === ORIGIN;
        sc.etag = r.headers['etag'] ?? null;
        sc.lastModified = r.headers['last-modified'] ?? null;
        sc.consecutiveErrors = 0;
        return { sources, cors: sc.cors };
      } catch {
        sc.statusJson = false;
        sc.consecutiveErrors++;
        return null;
      }
    })();
    icecastCache.set(origin, p);
  }
  return p;
}

function newServer(origin: string, kind: ServerCapability['kind']): ServerCapability {
  return { origin, kind, statusJson: null, shoutcastJson: null, shoutcast7: null, cors: null, etag: null, lastModified: null, lastCheckedAt: null, consecutiveErrors: 0 };
}

async function shoutcastStats(origin: string): Promise<{ title: string | null; method: string } | null> {
  const sc = servers[origin] ?? newServer(origin, 'shoutcast');
  servers[origin] = sc;
  if (sc.shoutcastJson !== false) {
    try {
      requests++;
      const r = await withHostSlot(hostKeyOf(origin), () => httpGet(`${origin}/stats?sid=1&json=1`, { timeoutMs: 6000, maxBytes: 200_000, headers: { Origin: ORIGIN } }));
      const st = r.status === 200 ? parseShoutcastJson(JSON.parse(decodeBytes(r.body))) : null;
      if (st) {
        sc.shoutcastJson = true;
        sc.cors = r.headers['access-control-allow-origin'] === '*';
        return { title: st.songtitle, method: 'shoutcast-json' };
      }
      sc.shoutcastJson = false;
    } catch {
      sc.shoutcastJson = false;
    }
  }
  if (sc.shoutcast7 !== false) {
    try {
      requests++;
      const r = await withHostSlot(hostKeyOf(origin), () => httpGet(`${origin}/7.html`, { timeoutMs: 6000, maxBytes: 20_000 }));
      const st = r.status === 200 ? parseShoutcast7(decodeBytes(r.body)) : null;
      if (st) {
        sc.shoutcast7 = true;
        return { title: st.songtitle, method: 'shoutcast-7' };
      }
      sc.shoutcast7 = false;
    } catch {
      sc.shoutcast7 = false;
    }
  }
  return null;
}

/** HLS: algunas emisoras publican el título en #EXTINF de la media playlist (texto pequeño, sin audio). */
async function hlsTitle(url: string): Promise<string | null> {
  requests++;
  let r = await httpGet(url, { timeoutMs: 6000, maxBytes: 200_000 });
  let text = decodeBytes(r.body);
  const variant = /#EXT-X-STREAM-INF[^\n]*\n([^\n#]+)/.exec(text);
  if (variant) {
    requests++;
    r = await httpGet(new URL(variant[1].trim(), r.finalUrl).toString(), { timeoutMs: 6000, maxBytes: 200_000 });
    text = decodeBytes(r.body);
  }
  const infs = [...text.matchAll(/#EXTINF:[^,\n]*,([^\n]*)/g)].map((m) => m[1].trim()).filter(Boolean);
  const last = infs.at(-1) ?? null;
  const t = last?.match(/title="([^"]*)"/i)?.[1] ?? last;
  return t ? cleanText(fixMojibake(t), 300) : null;
}

async function fetchRaw(st: Station, cap: Capability): Promise<Raw> {
  const s = bestStream(st);
  const t0 = Date.now();
  if (!s) return { raw: null, method: 'none', ok: false, error: 'no-stream', ms: 0 };
  const origin = originOf(s.url);
  // 1) Icecast status-json (compartido por todas las emisoras del servidor)
  if (s.server === 'icecast' || cap.icecast) {
    const ic = await icecastStatus(origin);
    if (ic) {
      const m = matchIcecastMount(ic.sources, s.url);
      if (m) {
        cap.browserMetadataUrl = ic.cors ? `${origin}/status-json.xsl` : null;
        const aliases = [m.server_name, m.server_description, m.server_url].filter((x): x is string => !!x);
        return { raw: m.title ?? null, structured: { artist: m.artist ?? null, title: m.artist ? m.title ?? null : null, genre: null }, aliases, method: 'icecast-json', ok: true, ms: Date.now() - t0 };
      }
    }
  }
  // 2) SHOUTcast stats (solo si el servidor aloja una sola emisora conocida en la raíz)
  if (s.server === 'shoutcast' || cap.shoutcast) {
    const path = new URL(s.url).pathname;
    if (/^\/(;|stream|;stream\.mp3)?\/?$/i.test(path)) {
      const sh = await shoutcastStats(origin);
      if (sh) return { raw: sh.title, method: sh.method, ok: true, ms: Date.now() - t0 };
    }
  }
  // 3) HLS
  if (s.hls) {
    try {
      const t = await hlsTitle(s.url);
      return { raw: t, method: 'hls-extinf', ok: true, ms: Date.now() - t0 };
    } catch (e) {
      return { raw: null, method: 'hls-extinf', ok: false, error: (e as Error).message, ms: Date.now() - t0 };
    }
  }
  // 4) ICY directo del stream: solo hasta el primer bloque de metadatos
  if (cap.icy === false && cap.consecutiveEmpty >= 1) return { raw: null, method: 'none', ok: true, error: 'no-icy-support', ms: 0 };
  requests++;
  const r = await withHostSlot(hostKeyOf(s.url), () => icyProbe(s.url, { timeoutMs: TIMEOUT, wantMetadata: true, origin: ORIGIN }));
  if (r.ok) {
    cap.icy = r.metaint != null;
    const aliases = [r.headers['icy-name'], r.headers['icy-description'], r.headers['icy-url']].filter((x): x is string => !!x);
    return { raw: r.title, aliases, method: 'icy', ok: true, ms: r.ms, error: r.metaint == null ? 'no-icy-support' : null };
  }
  return { raw: null, method: 'icy', ok: false, error: r.error, ms: r.ms };
}

const due = stations.stations.filter((st) => {
  const cap = capById.get(st.id);
  return FORCE || isDue(cap?.nextCheckAt, nowMs);
}).slice(0, MAX_STATIONS);

log(`Metadatos: ${due.length}/${stations.stations.length} emisoras con caché vencida (concurrencia ${CONCURRENCY})`);
const t0 = Date.now();
await pool(due, CONCURRENCY, async (st) => {
  const cap = capById.get(st.id) ?? emptyCap(st.id);
  capById.set(st.id, cap);
  let res: Raw;
  try {
    res = await fetchRaw(st, cap);
  } catch (e) {
    res = { raw: null, method: 'error', ok: false, error: (e as Error).message, ms: 0 };
  }
  metrics.push({ stationId: st.id, method: res.method, ok: res.ok, hasText: !!res.raw, ms: res.ms, error: res.error ?? null });
  const online = res.ok || st.available === true && res.method !== 'icy';
  // Historial de títulos: distingue fecha de consulta de fecha de cambio real
  const text = res.raw ?? null;
  if (res.ok) {
    if (text && text !== cap.lastTitle) {
      if (cap.lastTitle) cap.titleChanges = Math.min(cap.titleChanges + 1, 1000);
      cap.lastTitle = text;
      cap.lastTitleSince = now.toISOString();
    }
    cap.consecutiveEmpty = text ? 0 : cap.consecutiveEmpty + 1;
    cap.consecutiveErrors = 0;
    cap.lastSuccessAt = text ? now.toISOString() : cap.lastSuccessAt;
  } else {
    cap.consecutiveErrors++;
  }
  if (!cap.methods.includes(res.method) && res.ok && res.method !== 'none') cap.methods.push(res.method);
  const ep = bestStream(st)?.url;
  if (ep && !cap.endpoints.includes(ep)) cap.endpoints = [ep];
  const result = classify({
    raw: text,
    structured: res.structured ?? null,
    stationName: st.name,
    stationAliases: res.aliases,
    online: res.ok ? true : st.available === false ? false : online,
    now,
    sameTitleSince: text && text === cap.lastTitle ? cap.lastTitleSince : null,
    titleChanges: cap.titleChanges,
    lastChangeAt: cap.titleChanges > 0 ? cap.lastTitleSince : null,
  });
  const status: StationStatus = {
    stationId: st.id,
    status: result.status,
    metadata: result.metadata,
    source: res.method,
    confidence: result.confidence,
    classificationReason: res.ok ? result.reason : `fetch-error:${res.error ?? 'unknown'}`,
    checkedAt: now.toISOString(),
    sourceUpdatedAt: null,
    observedChangeAt: text ? cap.lastTitleSince : null,
    expiresAt: expiryFor(result.status, now),
    online: res.ok,
  };
  statusById.set(st.id, status);
  const interval = recommendedInterval({
    consecutiveErrors: cap.consecutiveErrors,
    consecutiveEmpty: cap.consecutiveEmpty,
    titleChanges: cap.titleChanges,
    hasMetadataSupport: res.error === 'no-icy-support' || res.method === 'none' ? false : cap.icy ?? null,
    online: res.ok,
  });
  cap.recommendedIntervalSec = interval;
  // pequeño jitter para no sincronizar todas las consultas
  cap.nextCheckAt = new Date(nowMs + interval * 1000 - 60_000 + Math.floor(Math.random() * 60_000)).toISOString();
}, (d) => {
  if (d % 100 === 0) log(`  ${d}/${due.length}`);
});

// Limpiar estados de emisoras que ya no están en el catálogo
const ids = new Set(stations.stations.map((s) => s.id));
const statuses = [...statusById.values()].filter((s) => ids.has(s.stationId));
writeJson(statusPath, { generatedAt: now.toISOString(), ttl: CLASSIFIER_CONFIG.ttl, statuses } satisfies StatusFile);
writeJson(capsPath, { generatedAt: now.toISOString(), capabilities: [...capById.values()].filter((c) => ids.has(c.stationId)), servers } satisfies CapabilitiesFile);
const dist = statuses.reduce<Record<string, number>>((a, s) => ((a[s.status] = (a[s.status] ?? 0) + 1), a), {});
const runMs = Date.now() - t0;
log(`Listo en ${(runMs / 1000).toFixed(0)} s, ${requests} peticiones. Distribución: ${JSON.stringify(dist)}`);
const metricsFile = path.join(ROOT, 'research', 'poc-metadata-runs.json');
const runs = fs.existsSync(metricsFile) ? readJson<unknown[]>(metricsFile, []) : [];
runs.push({ at: now.toISOString(), durationMs: runMs, requests, due: due.length, distribution: dist, metrics });
writeJson(metricsFile, runs.slice(-5));
writeManifest();
