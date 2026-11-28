import type { Station, StreamInfo } from './types.ts';
import { nameKey, similarity } from './text.ts';

/** Clave de stream para comparar URLs equivalentes (sin protocolo, sin query de tracking, sin barra final). */
export function streamKey(url: string): string {
  try {
    const u = new URL(url);
    let path = u.pathname.replace(/\/+$/, '').replace(/;$/, '');
    if (path === '/;' || path === ';') path = '';
    const host = u.hostname.replace(/^www\./, '');
    // StreamTheWorld: el host numérico cambia; la clave es el mountpoint
    if (/streamtheworld\.com$/.test(host)) return `stw:${path.split('/').pop()?.replace(/\.(aac|mp3)$/i, '').replace(/(AAC|_SC|MP3)$/i, '').toLowerCase()}`;
    const port = u.port || (u.protocol === 'https:' ? '443' : '80');
    return `${host}:${port}${path.toLowerCase()}`;
  } catch {
    return url;
  }
}

function freqNum(f: string | null): number | null {
  if (!f) return null;
  const m = /(\d{2,4}(?:[.,]\d)?)/.exec(f);
  return m ? Number(m[1].replace(',', '.')) : null;
}

/**
 * ¿Son la misma emisora? Evidencia fuerte: stream compartido, mismo id externo, mismo sitio web + nombre similar.
 * Nunca fusiona solo por nombre parecido: requiere además frecuencia/provincia coincidentes y sin contradicciones.
 */
export function sameStation(a: Station, b: Station): { same: boolean; reason: string } {
  for (const [k, v] of Object.entries(a.externalIds)) if (b.externalIds[k] && b.externalIds[k] === v) return { same: true, reason: `external-id:${k}` };
  const ka = new Set(a.streams.map((s) => streamKey(s.url)));
  if (b.streams.some((s) => ka.has(streamKey(s.url)))) return { same: true, reason: 'shared-stream' };

  const na = nameKey(a.name);
  const nb = nameKey(b.name);
  const sim = similarity(na, nb);
  const fa = freqNum(a.frequency);
  const fb = freqNum(b.frequency);
  if (fa != null && fb != null && fa !== fb) return { same: false, reason: 'frequency-mismatch' };
  if (a.province && b.province && a.province !== b.province) return { same: false, reason: 'province-mismatch' };
  const host = (u: string | null) => {
    try { return u ? new URL(u).hostname.replace(/^www\./, '') : null; } catch { return null; }
  };
  const ha = host(a.website);
  const hb = host(b.website);
  if (ha && hb && ha === hb && sim >= 0.6 && !/facebook|instagram|blogspot|wordpress|wixsite|google|youtube/.test(ha)) return { same: true, reason: 'same-website' };
  if (sim >= 0.9 && na.length >= 4 && fa != null && fa === fb && a.province && a.province === b.province) return { same: true, reason: 'name+frequency+province' };
  return { same: false, reason: 'insufficient-evidence' };
}

function mergeStreams(a: StreamInfo[], b: StreamInfo[]): StreamInfo[] {
  const out = [...a];
  const keys = new Map(a.map((s, i) => [streamKey(s.url), i]));
  for (const s of b) {
    const k = streamKey(s.url);
    const i = keys.get(k);
    if (i == null) {
      keys.set(k, out.length);
      out.push(s);
    } else if (!out[i].https && s.https) {
      out[i] = { ...s }; // preferir la variante https
    }
  }
  return out;
}

export function mergeStations(a: Station, b: Station): Station {
  const pick = <T>(x: T | null, y: T | null) => (x != null && x !== '' ? x : y);
  return {
    ...a,
    name: a.name.length >= 3 ? a.name : b.name,
    logo: pick(a.logo, b.logo),
    description: pick(a.description, b.description),
    frequency: pick(a.frequency, b.frequency),
    type: a.type !== 'online' ? a.type : b.type,
    city: pick(a.city, b.city),
    province: pick(a.province, b.province),
    website: pick(a.website, b.website),
    genres: [...new Set([...a.genres, ...b.genres])],
    topics: [...new Set([...a.topics, ...b.topics])],
    language: pick(a.language, b.language),
    streams: mergeStreams(a.streams, b.streams),
    sources: [...new Set([...a.sources, ...b.sources])],
    externalIds: { ...b.externalIds, ...a.externalIds },
  };
}

/** Deduplica con índice por stream/nombre para evitar O(n²) completo. Devuelve emisoras fusionadas y log de fusiones. */
export function dedupe(stations: Station[]): { stations: Station[]; merges: { kept: string; merged: string; reason: string }[] } {
  const out: Station[] = [];
  const byStream = new Map<string, number>();
  const byName = new Map<string, number[]>();
  const merges: { kept: string; merged: string; reason: string }[] = [];
  for (const s of stations) {
    const candidates = new Set<number>();
    for (const st of s.streams) {
      const i = byStream.get(streamKey(st.url));
      if (i != null) candidates.add(i);
    }
    const nk = nameKey(s.name);
    const prefix = nk.slice(0, 4);
    for (const i of byName.get(prefix) ?? []) candidates.add(i);
    let mergedInto = -1;
    for (const i of candidates) {
      const r = sameStation(out[i], s);
      if (r.same) {
        merges.push({ kept: out[i].id, merged: s.id, reason: r.reason });
        out[i] = mergeStations(out[i], s);
        mergedInto = i;
        break;
      }
    }
    const idx = mergedInto >= 0 ? mergedInto : out.push(s) - 1;
    for (const st of out[idx].streams) byStream.set(streamKey(st.url), idx);
    const list = byName.get(prefix) ?? [];
    if (!list.includes(idx)) list.push(idx);
    byName.set(prefix, list);
  }
  return { stations: out, merges };
}
