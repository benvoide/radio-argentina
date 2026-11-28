/**
 * Red segura para los scripts: anti-SSRF (bloquea IPs privadas/loopback tras resolver DNS),
 * timeouts, límite de bytes, redirecciones validadas, rate limit por servidor y lectura ICY mínima.
 */
import dns from 'node:dns/promises';
import net from 'node:net';
import tls from 'node:tls';
import { isIpPrivate } from '../../shared/url.ts';
import { extractFirstIcyBlock, parseIcyMetadataBlock } from '../../shared/parsers.ts';

export const USER_AGENT = 'RadioArgentina/0.1 (+uso personal; explorador de radios argentinas; sin descarga de audio)';

const dnsCache = new Map<string, Promise<string>>();
/** Resuelve el host y falla si alguna IP es privada. Devuelve la IP a usar. */
export async function resolvePublic(hostname: string): Promise<string> {
  const h = hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(h)) {
    if (isIpPrivate(h)) throw new Error('blocked-private-address');
    return h;
  }
  if (isIpPrivate(h)) throw new Error('blocked-private-address');
  let p = dnsCache.get(h);
  if (!p) {
    p = (async () => {
      const addrs = await dns.lookup(h, { all: true });
      if (!addrs.length) throw new Error('dns-empty');
      if (addrs.some((a) => isIpPrivate(a.address))) throw new Error('blocked-private-address');
      return (addrs.find((a) => a.family === 4) ?? addrs[0]).address;
    })();
    dnsCache.set(h, p);
    p.catch(() => dnsCache.delete(h));
  }
  return p;
}

/** Rate limit por servidor: separa peticiones al mismo host:puerto y limita concurrencia por host. */
const hostQueues = new Map<string, { last: number; active: number; waiters: (() => void)[] }>();
export async function withHostSlot<T>(hostKey: string, fn: () => Promise<T>, minGapMs = 300, maxPerHost = 2): Promise<T> {
  let q = hostQueues.get(hostKey);
  if (!q) hostQueues.set(hostKey, (q = { last: 0, active: 0, waiters: [] }));
  while (q.active >= maxPerHost) await new Promise<void>((r) => q!.waiters.push(r));
  q.active++;
  const wait = q.last + minGapMs - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  q.last = Date.now();
  try {
    return await fn();
  } finally {
    q.active--;
    q.waiters.shift()?.();
  }
}

export function hostKeyOf(url: string): string {
  const u = new URL(url);
  return `${u.hostname}:${u.port || (u.protocol === 'https:' ? 443 : 80)}`;
}

export interface HttpResult {
  status: number;
  headers: Record<string, string>;
  body: Uint8Array;
  finalUrl: string;
  ms: number;
  truncated: boolean;
}

/** GET con redirecciones manuales validadas, timeout y tope de bytes. */
export async function httpGet(
  url: string,
  opts: { headers?: Record<string, string>; timeoutMs?: number; maxBytes?: number; maxRedirects?: number } = {},
): Promise<HttpResult> {
  const { timeoutMs = 10_000, maxBytes = 2_000_000, maxRedirects = 5 } = opts;
  const t0 = Date.now();
  let current = url;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const u = new URL(current);
    if (!/^https?:$/.test(u.protocol)) throw new Error('bad-protocol');
    await resolvePublic(u.hostname);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(current, {
        redirect: 'manual',
        signal: ctrl.signal,
        headers: { 'User-Agent': USER_AGENT, Accept: '*/*', ...opts.headers },
      });
      if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
        current = new URL(res.headers.get('location')!, current).toString();
        await res.body?.cancel();
        continue;
      }
      const headers: Record<string, string> = {};
      res.headers.forEach((v, k) => (headers[k.toLowerCase()] = v));
      const chunks: Uint8Array[] = [];
      let total = 0;
      let truncated = false;
      if (res.body) {
        const reader = res.body.getReader();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value);
          total += value.length;
          if (total >= maxBytes) {
            truncated = true;
            await reader.cancel();
            break;
          }
        }
      }
      const body = new Uint8Array(Math.min(total, maxBytes));
      let off = 0;
      for (const c of chunks) {
        const take = Math.min(c.length, body.length - off);
        body.set(c.subarray(0, take), off);
        off += take;
        if (off >= body.length) break;
      }
      return { status: res.status, headers, body, finalUrl: current, ms: Date.now() - t0, truncated };
    } catch (e) {
      throw new Error(ctrl.signal.aborted ? 'timeout' : `fetch-error:${(e as Error).cause ? String((e as { cause: { code?: string } }).cause?.code ?? (e as Error).message) : (e as Error).message}`, { cause: e });
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error('too-many-redirects');
}

export interface IcyProbeResult {
  ok: boolean;
  statusLine: string | null;
  status: number | null;
  headers: Record<string, string>;
  contentType: string | null;
  metaint: number | null;
  title: string | null;
  /** Bloque de metadatos alcanzado (aunque esté vacío) */
  gotBlock: boolean;
  finalUrl: string;
  ttfbMs: number | null;
  ms: number;
  bytesRead: number;
  error: string | null;
  /** primeros bytes del cuerpo (para detectar playlists) */
  head: Uint8Array;
}

/**
 * Conecta al stream con "Icy-MetaData: 1", lee SOLO hasta el primer bloque de metadatos y cierra.
 * Usa sockets crudos porque algunos servidores SHOUTcast v1 responden "ICY 200 OK".
 * Si wantMetadata=false, cierra apenas recibe los encabezados (+ unos pocos bytes).
 */
export async function icyProbe(url: string, opts: { timeoutMs?: number; wantMetadata?: boolean; maxRedirects?: number; origin?: string } = {}): Promise<IcyProbeResult> {
  const { timeoutMs = 8000, wantMetadata = true, maxRedirects = 5 } = opts;
  const t0 = Date.now();
  let current = url;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const r = await icyOnce(current, timeoutMs, wantMetadata, opts.origin);
    if (r.status && r.status >= 300 && r.status < 400 && r.headers['location']) {
      try {
        current = new URL(r.headers['location'], current).toString();
      } catch {
        return { ...r, ok: false, error: 'bad-redirect', ms: Date.now() - t0 };
      }
      continue;
    }
    return { ...r, ms: Date.now() - t0 };
  }
  return { ok: false, statusLine: null, status: null, headers: {}, contentType: null, metaint: null, title: null, gotBlock: false, finalUrl: current, ttfbMs: null, ms: Date.now() - t0, bytesRead: 0, error: 'too-many-redirects', head: new Uint8Array() };
}

const MAX_METAINT = 65536;

async function icyOnce(url: string, timeoutMs: number, wantMetadata: boolean, origin?: string): Promise<IcyProbeResult> {
  const t0 = Date.now();
  const base: IcyProbeResult = { ok: false, statusLine: null, status: null, headers: {}, contentType: null, metaint: null, title: null, gotBlock: false, finalUrl: url, ttfbMs: null, ms: 0, bytesRead: 0, error: null, head: new Uint8Array() };
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return { ...base, error: 'bad-url' };
  }
  if (!/^https?:$/.test(u.protocol)) return { ...base, error: 'bad-protocol' };
  let ip: string;
  try {
    ip = await resolvePublic(u.hostname);
  } catch (e) {
    return { ...base, error: (e as Error).message.startsWith('blocked') ? 'blocked-private-address' : 'dns-error' };
  }
  const isTls = u.protocol === 'https:';
  const port = Number(u.port || (isTls ? 443 : 80));
  return new Promise<IcyProbeResult>((resolve) => {
    let settled = false;
    let buf = Buffer.alloc(0);
    let headerDone = false;
    let headers: Record<string, string> = {};
    let statusLine: string | null = null;
    let status: number | null = null;
    let body = Buffer.alloc(0);
    let chunked = false;
    let chunkBuf = Buffer.alloc(0);
    let ttfb: number | null = null;
    let total = 0;
    const sock: net.Socket = isTls
      ? tls.connect({ host: ip, port, servername: net.isIP(u.hostname) ? undefined : u.hostname, rejectUnauthorized: true, ALPNProtocols: ['http/1.1'] })
      : net.connect({ host: ip, port });
    const finish = (r: Partial<IcyProbeResult>) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      sock.destroy();
      const ct = headers['content-type'] ?? null;
      const mi = headers['icy-metaint'] ? Number(headers['icy-metaint']) : null;
      resolve({ ...base, statusLine, status, headers, contentType: ct, metaint: Number.isFinite(mi) ? mi : null, ttfbMs: ttfb, bytesRead: total, head: new Uint8Array(body.subarray(0, 4096)), ms: Date.now() - t0, ...r });
    };
    const timer = setTimeout(() => finish({ ok: headerDone && status !== null && status < 300, error: headerDone ? (wantMetadata ? 'metadata-timeout' : null) : 'timeout' }), timeoutMs);
    sock.on('error', (e: NodeJS.ErrnoException) => finish({ ok: false, error: e.code === 'ERR_TLS_CERT_ALTNAME_INVALID' || /certificate|SSL|TLS/i.test(e.message) ? 'tls-error' : (e.code ?? 'socket-error') }));
    sock.on('end', () => finish({ ok: headerDone && status !== null && status < 300 && body.length > 0, error: headerDone ? (body.length ? null : 'empty-body') : 'closed' }));
    sock.on(isTls ? 'secureConnect' : 'connect', () => {
      const path = (u.pathname || '/') + u.search;
      const lines = [
        `GET ${path} HTTP/1.1`,
        `Host: ${u.host}`,
        `User-Agent: ${USER_AGENT}`,
        'Accept: */*',
        `Icy-MetaData: ${wantMetadata ? 1 : 0}`,
        'Connection: close',
      ];
      if (origin) lines.push(`Origin: ${origin}`);
      sock.write(lines.join('\r\n') + '\r\n\r\n');
    });
    const pushBody = (data: Buffer) => {
      if (!chunked) {
        body = Buffer.concat([body, data]);
        return;
      }
      chunkBuf = Buffer.concat([chunkBuf, data]);
      // decodificación mínima de chunked
      while (true) {
        const idx = chunkBuf.indexOf('\r\n');
        if (idx < 0) return;
        const size = parseInt(chunkBuf.subarray(0, idx).toString('latin1').split(';')[0], 16);
        if (!Number.isFinite(size)) return;
        if (size === 0) return;
        if (chunkBuf.length < idx + 2 + size + 2) return;
        body = Buffer.concat([body, chunkBuf.subarray(idx + 2, idx + 2 + size)]);
        chunkBuf = chunkBuf.subarray(idx + 2 + size + 2);
      }
    };
    sock.on('data', (data: Buffer) => {
      total += data.length;
      if (ttfb == null) ttfb = Date.now() - t0;
      if (!headerDone) {
        buf = Buffer.concat([buf, data]);
        const end = buf.indexOf('\r\n\r\n');
        if (end < 0) {
          if (buf.length > 16384) finish({ ok: false, error: 'header-too-large' });
          return;
        }
        headerDone = true;
        const text = buf.subarray(0, end).toString('latin1');
        const [first, ...rest] = text.split('\r\n');
        statusLine = first;
        const m = /^(HTTP\/\d(?:\.\d)?|ICY)\s+(\d{3})/.exec(first);
        status = m ? Number(m[2]) : null;
        headers = {};
        for (const l of rest) {
          const i = l.indexOf(':');
          if (i > 0) headers[l.slice(0, i).trim().toLowerCase()] = l.slice(i + 1).trim();
        }
        chunked = /chunked/i.test(headers['transfer-encoding'] ?? '');
        if (status == null) return finish({ ok: false, error: 'bad-status-line' });
        if (status >= 300 && status < 400) return finish({ ok: false });
        if (status >= 400) return finish({ ok: false, error: `http-${status}` });
        pushBody(buf.subarray(end + 4));
      } else {
        pushBody(data);
      }
      const ct = (headers['content-type'] ?? '').toLowerCase();
      const isPlaylistish = /mpegurl|scpls|text\/|xml|html|json/.test(ct);
      if (isPlaylistish) {
        if (body.length >= 65536) return finish({ ok: true });
        return; // esperamos fin o timeout (playlist corta)
      }
      const mi = Number(headers['icy-metaint']);
      if (!wantMetadata || !mi || !Number.isFinite(mi) || mi > MAX_METAINT) {
        if (body.length >= 1024) return finish({ ok: true });
        return;
      }
      const r = extractFirstIcyBlock(new Uint8Array(body), mi);
      if (r.done) {
        const parsed = r.block ? parseIcyMetadataBlock(r.block) : { title: null };
        return finish({ ok: true, gotBlock: true, title: parsed.title });
      }
      if (total > mi + 4200 + 16384) return finish({ ok: true, error: 'metadata-not-found' });
    });
  });
}

/** Ejecuta tareas con concurrencia limitada. */
export async function pool<T, R>(items: T[], concurrency: number, fn: (item: T, i: number) => Promise<R>, onProgress?: (done: number) => void): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  let done = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
      done++;
      onProgress?.(done);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return out;
}
