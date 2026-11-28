import type { Station, StationType, StreamInfo } from '../../shared/types.ts';
import { cleanText, fixMojibake } from '../../shared/text.ts';
import { safeHttpUrl } from '../../shared/url.ts';
import { normalizeProvince, extractCity, inferFromName } from '../../shared/provinces.ts';
import { normalizeTags } from '../../shared/categories.ts';
import { shortHash } from '../lib/io.ts';
import { streamKey } from '../../shared/dedupe.ts';

/** Detecta frecuencia y tipo (AM/FM/online) a partir del nombre y tags. No inventa: si no hay número claro, queda null. */
export function detectFrequency(name: string, extra = ''): { frequency: string | null; type: StationType } {
  const t = ` ${name} ${extra} `.replace(/\s+/g, ' ');
  // FM con decimal: 87.5–108.0
  const fm = /(?:^|[^\d.,])((?:8[7-9]|9\d|10[0-8])[.,]\d{1,2})(?![\d])/.exec(t);
  if (fm) {
    const v = Number(fm[1].replace(',', '.'));
    if (v >= 87.5 && v <= 108) return { frequency: `${v.toFixed(1)} FM`, type: 'fm' };
  }
  // AM: número 530–1710 junto a AM/kHz
  const am = /\b(?:am|a\.m\.)\s*(\d{3,4})\b|\b(\d{3,4})\s*(?:am|khz|a\.m\.)\b/i.exec(t);
  if (am) {
    const v = Number(am[1] ?? am[2]);
    if (v >= 530 && v <= 1710) return { frequency: `${v} AM`, type: 'am' };
  }
  // FM con número entero explícito "FM 100"
  const fmInt = /\bfm\s*(8[89]|9\d|10[0-7])\b|\b(8[89]|9\d|10[0-7])\s*(?:fm|mhz)\b/i.exec(t);
  if (fmInt) return { frequency: `${Number(fmInt[1] ?? fmInt[2]).toFixed(1)} FM`, type: 'fm' };
  if (/\bfm\b/i.test(name)) return { frequency: null, type: 'fm' };
  if (/\bam\b/i.test(name)) return { frequency: null, type: 'am' };
  return { frequency: null, type: 'online' };
}

export function codecFrom(s: string | null | undefined): string | null {
  const c = (s ?? '').toLowerCase();
  if (!c || c === 'unknown') return null;
  if (c.includes('aac')) return 'aac';
  if (c.includes('mp3') || c.includes('mpeg')) return 'mp3';
  if (c.includes('ogg') || c.includes('vorbis') || c.includes('opus')) return 'ogg';
  if (c.includes('flac')) return 'flac';
  return null;
}

export function makeStream(url: string, extra: Partial<StreamInfo> = {}): StreamInfo | null {
  const safe = safeHttpUrl(url);
  if (!safe) return null;
  return {
    url: safe,
    codec: extra.codec ?? null,
    bitrate: extra.bitrate ?? null,
    https: safe.startsWith('https:'),
    cors: null,
    ok: null,
    hls: extra.hls ?? /\.m3u8(\?|$)/i.test(safe),
    ...extra,
  };
}

/** Fuera de alcance: TV, video, podcasts, YouTube, escáneres. */
export function isOutOfScope(name: string, tags: string[] = [], codec = ''): boolean {
  if (/h\.?264|h\.?265|video|flv/i.test(codec)) return true;
  const t = ` ${name} ${tags.join(' ')} `.toLowerCase();
  if (/\b(podcast|youtube|twitch|kick\.com|scanner|broadcastify)\b/.test(t)) return true;
  if (/\b(tv|television|televisi[oó]n|canal \d+)\b/.test(name.toLowerCase()) && !/\bradio\b|\bfm\b|\bam\b/i.test(name)) return true;
  return false;
}

export interface RawStation {
  source: string;
  sourceId?: string;
  name: string;
  streamUrls: { url: string; codec?: string | null; bitrate?: number | null; hls?: boolean }[];
  logo?: string | null;
  website?: string | null;
  locationText?: string | null;
  tags?: string[];
  language?: string | null;
  description?: string | null;
}

/** Normaliza un registro crudo de cualquier fuente al modelo común. */
export function normalizeRaw(r: RawStation): Station | null {
  const name = cleanText(fixMojibake(r.name), 120);
  if (!name) return null;
  const streams = r.streamUrls
    .map((s) => makeStream(s.url, { codec: codecFrom(s.codec), bitrate: s.bitrate && s.bitrate > 0 ? s.bitrate : null, hls: s.hls || /\.m3u8(\?|$)/i.test(s.url) }))
    .filter((s): s is StreamInfo => !!s);
  if (!streams.length) return null;
  const { frequency, type } = detectFrequency(name, (r.tags ?? []).join(' '));
  const cats = normalizeTags([...(r.tags ?? []), ...(r.description ? [r.description] : [])]);
  const loc = /^\s*argentina\s*$/i.test(r.locationText ?? '') ? null : r.locationText;
  const byName = inferFromName(name);
  const province = normalizeProvince(loc) ?? byName.province;
  const city = extractCity(loc) ?? byName.city;
  const key = r.sourceId ? `${r.source}:${r.sourceId}` : `stream:${streamKey(streams[0].url)}`;
  return {
    id: `ar-${shortHash(key)}`,
    name,
    logo: safeHttpUrl(r.logo ?? null),
    description: cleanText(r.description ?? null, 300),
    frequency,
    type,
    city,
    province: province ?? (city ? normalizeProvince(city) : null),
    country: 'AR',
    website: safeHttpUrl(r.website ?? null),
    genres: cats.genres,
    topics: cats.topics,
    language: cleanText(r.language ?? null, 40),
    streams,
    sources: [r.source],
    externalIds: r.sourceId ? { [r.source]: r.sourceId } : {},
    available: null,
    lastVerifiedAt: null,
  };
}
