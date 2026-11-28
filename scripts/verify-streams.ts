/**
 * Verificación de streams (diaria): disponibilidad, redirecciones, playlists (M3U/PLS/HLS), formato,
 * HTTPS, CORS y soporte ICY. Lee solo encabezados y unos pocos KB; nunca guarda audio.
 */
import path from 'node:path';
import type { Station, StationsFile, StreamInfo, CapabilitiesFile, Capability } from '../shared/types.ts';
import { parsePlaylist } from '../shared/parsers.ts';
import { decodeBytes } from '../shared/text.ts';
import { safeHttpUrl } from '../shared/url.ts';
import { streamKey, dedupe } from '../shared/dedupe.ts';
import { icyProbe, httpGet, pool, withHostSlot, hostKeyOf, type IcyProbeResult } from './lib/net.ts';
import { DATA_DIR, ROOT, readJson, writeJson, log } from './lib/io.ts';
import { codecFrom } from './normalization/station.ts';
import { writeManifest } from './publishing/manifest.ts';
import { emptyCap } from './metadata/capabilities.ts';

const ORIGIN = process.env.APP_ORIGIN ?? 'https://example.github.io';
const CONCURRENCY = Number(process.env.VERIFY_CONCURRENCY ?? 32);
const TIMEOUT = Number(process.env.VERIFY_TIMEOUT_MS ?? 8000);
const MAX_STREAMS_PER_STATION = 3;
const LIMIT = process.env.VERIFY_LIMIT ? Number(process.env.VERIFY_LIMIT) : Infinity;

const stationsFile = path.join(DATA_DIR, 'stations.json');
const capsFile = path.join(DATA_DIR, 'metadata-capabilities.json');
const data = readJson<StationsFile | null>(stationsFile, null);
if (!data) throw new Error('Falta stations.json: ejecutar primero npm run collect');
const caps = readJson<CapabilitiesFile>(capsFile, { generatedAt: '', capabilities: [] });
const capById = new Map(caps.capabilities.map((c) => [c.stationId, c]));

interface ProbeLog {
  stationId: string;
  url: string;
  ok: boolean;
  status: number | null;
  error: string | null;
  ms: number;
  ttfbMs: number | null;
  contentType: string | null;
  https: boolean;
  httpsUpgrade: boolean | null;
  cors: boolean | null;
  icy: boolean;
  icyTitle: boolean;
  server: string | null;
  playlist: string | null;
}
const probeLog: ProbeLog[] = [];

function serverType(r: IcyProbeResult): StreamInfo['server'] {
  const s = `${r.headers['server'] ?? ''} ${r.headers['icy-notice1'] ?? ''} ${r.headers['icy-notice2'] ?? ''} ${r.statusLine ?? ''}`;
  if (/icecast/i.test(s)) return 'icecast';
  if (/shoutcast|^ICY|ICY 200/i.test(s)) return 'shoutcast';
  return r.status ? 'other' : null;
}

function corsOf(r: IcyProbeResult): boolean | null {
  if (!r.status) return null;
  const a = r.headers['access-control-allow-origin'];
  return a === '*' || a === ORIGIN;
}

const isPlaylistCt = (ct: string | null) => /mpegurl|scpls|x-pls|text\/plain|vnd\.apple/i.test(ct ?? '');

async function probeStream(stationId: string, s: StreamInfo, depth = 0): Promise<StreamInfo[]> {
  const host = hostKeyOf(s.url);
  const r = await withHostSlot(host, () => icyProbe(s.url, { timeoutMs: TIMEOUT, wantMetadata: true, origin: ORIGIN }));
  const ct = r.contentType?.toLowerCase() ?? null;
  const now = new Date().toISOString();
  let playlist: string | null = null;
  // Playlists: resolver (M3U/PLS) o marcar HLS
  if (r.ok && (isPlaylistCt(ct) || /\.(m3u8?|pls)(\?|$)/i.test(r.finalUrl))) {
    let text = decodeBytes(r.head);
    if (r.head.length >= 4096) {
      try {
        const full = await httpGet(r.finalUrl, { timeoutMs: TIMEOUT, maxBytes: 200_000 });
        text = decodeBytes(full.body);
      } catch { /* usamos lo que tenemos */ }
    }
    const pl = parsePlaylist(text, ct ?? '');
    playlist = pl.kind;
    if (pl.kind === 'hls') {
      const out: StreamInfo = { ...s, url: safeHttpUrl(r.finalUrl) ?? s.url, hls: true, codec: 'hls', ok: true, https: r.finalUrl.startsWith('https:'), cors: corsOf(r), icy: false, server: 'other', checkedAt: now, error: null };
      probeLog.push({ stationId, url: s.url, ok: true, status: r.status, error: null, ms: r.ms, ttfbMs: r.ttfbMs, contentType: ct, https: out.https, httpsUpgrade: null, cors: out.cors, icy: false, icyTitle: false, server: 'other', playlist });
      return [out];
    }
    if ((pl.kind === 'm3u' || pl.kind === 'pls') && pl.urls.length && depth < 2) {
      const resolved = pl.urls.slice(0, 2).map((u) => safeHttpUrl(u)).filter((u): u is string => !!u);
      const res: StreamInfo[] = [];
      for (const u of resolved) res.push(...(await probeStream(stationId, { ...s, url: u, https: u.startsWith('https:'), hls: false }, depth + 1)));
      return res;
    }
  }
  const finalUrl = safeHttpUrl(r.finalUrl) ?? s.url;
  const audioLike = r.ok && !!ct && /audio|ogg|aac|mpeg|octet-stream|video\/mp2t/.test(ct) && !/html/.test(ct);
  const ok = audioLike || (r.ok && !ct && r.bytesRead > 1024);
  let httpsUpgrade: boolean | null = null;
  if (ok && !finalUrl.startsWith('https:')) {
    const up = finalUrl.replace(/^http:/, 'https:');
    const u2 = await withHostSlot(host, () => icyProbe(up, { timeoutMs: 5000, wantMetadata: false, maxRedirects: 2 }));
    httpsUpgrade = u2.ok && /audio|ogg|aac|mpeg|octet/.test(u2.contentType ?? '');
  }
  const out: StreamInfo = {
    ...s,
    url: finalUrl,
    https: finalUrl.startsWith('https:'),
    ok,
    error: ok ? null : r.error ?? (r.ok ? `content-type:${ct ?? 'none'}` : 'error'),
    codec: codecFrom(ct) ?? s.codec,
    bitrate: Number(r.headers['icy-br']?.split(',')[0]) || s.bitrate,
    cors: corsOf(r),
    httpsUpgrade,
    icy: ok ? r.metaint != null : s.icy ?? null,
    server: serverType(r),
    checkedAt: now,
  };
  probeLog.push({ stationId, url: s.url, ok, status: r.status, error: out.error ?? null, ms: r.ms, ttfbMs: r.ttfbMs, contentType: ct, https: out.https, httpsUpgrade, cors: out.cors, icy: !!(ok && r.metaint), icyTitle: !!r.title, server: out.server ?? null, playlist });
  return [out];
}

const targets = data.stations.slice(0, LIMIT);
log(`Verificando ${targets.length} emisoras (concurrencia ${CONCURRENCY}, timeout ${TIMEOUT} ms)`);
const t0 = Date.now();
await pool(targets, CONCURRENCY, async (st: Station) => {
  const streams = st.streams.slice(0, MAX_STREAMS_PER_STATION);
  const results: StreamInfo[] = [];
  for (const s of streams) {
    try {
      results.push(...(await probeStream(st.id, s)));
    } catch (e) {
      results.push({ ...s, ok: false, error: (e as Error).message, checkedAt: new Date().toISOString() });
    }
  }
  // Dedupe streams resueltos y ordenar: https+ok primero
  const seen = new Set<string>();
  st.streams = [...results, ...st.streams.slice(MAX_STREAMS_PER_STATION)].filter((x) => {
    const k = streamKey(x.url) + (x.https ? 's' : '');
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  }).sort((a, b) => score(b) - score(a));
  st.available = st.streams.some((x) => x.ok === true) ? true : st.streams.every((x) => x.ok === false) ? false : null;
  st.lastVerifiedAt = new Date().toISOString();
  const c: Capability = capById.get(st.id) ?? emptyCap(st.id);
  const best = st.streams.find((x) => x.ok);
  c.icy = best ? !!best.icy : c.icy;
  c.icecast = best ? best.server === 'icecast' : c.icecast;
  c.shoutcast = best ? best.server === 'shoutcast' : c.shoutcast;
  c.cors = best ? best.cors : c.cors;
  capById.set(st.id, c);
}, (done) => {
  if (done % 100 === 0) log(`  ${done}/${targets.length}`);
});

function score(s: StreamInfo): number {
  return (s.ok ? 100 : s.ok === null ? 10 : 0) + (s.https ? 20 : s.httpsUpgrade ? 15 : 0) + (s.hls ? -5 : 0) + Math.min(s.bitrate ?? 0, 320) / 100;
}


// Segunda pasada de deduplicación: tras resolver redirecciones/playlists, emisoras que parecían distintas
// pueden compartir el mismo stream final.
const before = data.stations.length;
const dd = dedupe(data.stations);
data.stations = dd.stations;
data.count = dd.stations.length;
log(`dedupe post-verificación: ${before} → ${data.count}`);
writeJson(stationsFile, data);
writeJson(capsFile, { generatedAt: new Date().toISOString(), capabilities: [...capById.values()] });
writeJson(path.join(ROOT, 'research', 'poc-verify.json'), { at: new Date().toISOString(), durationMs: Date.now() - t0, origin: ORIGIN, timeoutMs: TIMEOUT, probes: probeLog });
const ok = data.stations.filter((s) => s.available).length;
log(`Listo en ${((Date.now() - t0) / 1000).toFixed(0)} s: ${ok}/${data.stations.length} emisoras con al menos un stream disponible`);
writeManifest();
