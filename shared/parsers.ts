import { cleanText, decodeBytes, fixMojibake } from './text.ts';

/** Extrae StreamTitle / StreamUrl de un bloque de metadatos ICY ("StreamTitle='...';StreamUrl='...';"). */
export function parseIcyMetadataBlock(block: string): { title: string | null; url: string | null } {
  const text = block.replace(/\0+$/g, '');
  const get = (key: string): string | null => {
    // Valor entre comillas simples terminado en "';" (los títulos pueden contener comillas)
    const re = new RegExp(`${key}='([\\s\\S]*?)';`, 'i');
    const m = re.exec(text);
    if (m) return m[1];
    const re2 = new RegExp(`${key}='([\\s\\S]*)'?$`, 'i');
    const m2 = re2.exec(text);
    return m2 ? m2[1].replace(/'?;?\s*$/, '') : null;
  };
  const title = get('StreamTitle');
  const url = get('StreamUrl');
  return {
    title: title == null ? null : cleanText(fixMojibake(title), 300),
    url: url == null ? null : cleanText(url, 300),
  };
}

/**
 * Dado un flujo de bytes de un stream con "Icy-MetaData: 1" e icy-metaint = N,
 * devuelve el primer bloque de metadatos si los bytes alcanzan. No interpreta audio.
 */
export function extractFirstIcyBlock(bytes: Uint8Array, metaint: number): { done: boolean; block: string | null; needed: number } {
  if (bytes.length <= metaint) return { done: false, block: null, needed: metaint + 1 };
  const len = bytes[metaint] * 16;
  const needed = metaint + 1 + len;
  if (len === 0) return { done: true, block: '', needed };
  if (bytes.length < needed) return { done: false, block: null, needed };
  return { done: true, block: decodeBytes(bytes.subarray(metaint + 1, needed)), needed };
}

export interface IcecastSource {
  listenurl?: string;
  server_name?: string;
  server_description?: string;
  genre?: string;
  title?: string;
  artist?: string;
  stream_start_iso8601?: string;
  server_url?: string;
  bitrate?: number;
  audio_bitrate?: number;
  server_type?: string;
}

/** Parsea /status-json.xsl de Icecast 2.4+. Devuelve una entrada por mountpoint. */
export function parseIcecastStatus(json: unknown): IcecastSource[] {
  if (!json || typeof json !== 'object') return [];
  const stats = (json as { icestats?: { source?: unknown } }).icestats;
  if (!stats || typeof stats !== 'object') return [];
  const src = stats.source;
  if (!src) return [];
  const arr = Array.isArray(src) ? src : [src];
  return arr.filter((s): s is IcecastSource => !!s && typeof s === 'object');
}

/** Busca el mountpoint de Icecast que corresponde a una URL de stream. */
export function matchIcecastMount(sources: IcecastSource[], streamUrl: string): IcecastSource | null {
  let path: string;
  try {
    path = new URL(streamUrl).pathname.replace(/\/+$/, '');
  } catch {
    return null;
  }
  for (const s of sources) {
    if (!s.listenurl) continue;
    try {
      const p = new URL(s.listenurl).pathname.replace(/\/+$/, '');
      if (p === path) return s;
    } catch {
      /* ignore */
    }
  }
  return sources.length === 1 && (path === '' || path === '/') ? sources[0] : null;
}

export interface ShoutcastStats {
  songtitle: string | null;
  servertitle: string | null;
  servergenre: string | null;
  streamstatus: number | null;
}

/** SHOUTcast v2: /stats?sid=1&json=1 */
export function parseShoutcastJson(json: unknown): ShoutcastStats | null {
  if (!json || typeof json !== 'object') return null;
  const j = json as Record<string, unknown>;
  if (!('songtitle' in j) && !('servertitle' in j)) return null;
  const s = (k: string) => (typeof j[k] === 'string' ? cleanText(fixMojibake(j[k] as string), 300) : null);
  return {
    songtitle: s('songtitle'),
    servertitle: s('servertitle'),
    servergenre: s('servergenre'),
    streamstatus: typeof j.streamstatus === 'number' ? j.streamstatus : null,
  };
}

/** SHOUTcast v1: /7.html -> "<body>listeners,status,peak,max,unique,bitrate,songtitle</body>" */
export function parseShoutcast7(html: string): ShoutcastStats | null {
  const m = /<body[^>]*>([\s\S]*?)<\/body>/i.exec(html);
  const body = (m ? m[1] : html).trim();
  const parts = body.split(',');
  if (parts.length < 7 || !/^\d+$/.test(parts[0])) return null;
  const title = parts.slice(6).join(',');
  return { songtitle: cleanText(fixMojibake(title), 300), servertitle: null, servergenre: null, streamstatus: Number(parts[1]) };
}

/** Parsea playlists M3U / M3U8 (no HLS) / PLS y devuelve URLs http(s). */
export function parsePlaylist(body: string, contentType = ''): { kind: 'pls' | 'm3u' | 'hls' | 'unknown'; urls: string[] } {
  const text = body.slice(0, 100_000);
  if (/#EXT-X-(TARGETDURATION|STREAM-INF|MEDIA-SEQUENCE)/.test(text)) return { kind: 'hls', urls: [] };
  if (/^\s*\[playlist\]/im.test(text) || /scpls|x-scpls/i.test(contentType)) {
    const urls = [...text.matchAll(/^\s*File\d+\s*=\s*(\S+)\s*$/gim)].map((m) => m[1]);
    return { kind: 'pls', urls: urls.filter((u) => /^https?:\/\//i.test(u)) };
  }
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  const urls = lines.filter((l) => /^https?:\/\//i.test(l));
  if (urls.length && (urls.length === lines.length || /mpegurl/i.test(contentType))) return { kind: 'm3u', urls };
  return { kind: 'unknown', urls: [] };
}
