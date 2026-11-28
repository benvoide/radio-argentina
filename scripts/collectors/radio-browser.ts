import type { Collector } from './types.ts';
import { httpGet } from '../lib/net.ts';
import { normalizeRaw, isOutOfScope } from '../normalization/station.ts';
import type { Station } from '../../shared/types.ts';
import { decodeBytes } from '../../shared/text.ts';

/**
 * Radio Browser (https://www.radio-browser.info/) — API pública y gratuita, datos de la comunidad
 * bajo dominio público / uso libre según su documentación. Pide usar un User-Agent descriptivo
 * y elegir servidor desde la lista de mirrors.
 */
const MIRRORS = ['https://de1.api.radio-browser.info', 'https://de2.api.radio-browser.info', 'https://fi1.api.radio-browser.info', 'https://all.api.radio-browser.info'];

interface RBStation {
  stationuuid: string;
  name: string;
  url: string;
  url_resolved: string;
  homepage: string;
  favicon: string;
  tags: string;
  countrycode: string;
  state: string;
  language: string;
  codec: string;
  bitrate: number;
  hls: number;
  lastcheckok: number;
}

export const radioBrowser: Collector = {
  id: 'radio-browser',
  name: 'Radio Browser',
  homepage: 'https://www.radio-browser.info/',
  license: 'Datos abiertos de la comunidad (uso libre, API pública documentada).',
  async fetchStations(ctx) {
    let lastErr: unknown = null;
    for (const base of MIRRORS) {
      try {
        const res = await httpGet(`${base}/json/stations/bycountrycodeexact/AR?hidebroken=false&limit=100000`, { timeoutMs: 30_000, maxBytes: 30_000_000 });
        if (res.status !== 200) throw new Error(`http-${res.status}`);
        const list = JSON.parse(decodeBytes(res.body)) as RBStation[];
        ctx.log(`radio-browser: ${list.length} registros desde ${base}`);
        const out: Station[] = [];
        for (const r of list) {
          if (r.countrycode !== 'AR') continue;
          const tags = (r.tags || '').split(',').map((t) => t.trim()).filter(Boolean);
          if (isOutOfScope(r.name, tags, r.codec)) continue;
          const urls = [r.url_resolved || r.url];
          const s = normalizeRaw({
            source: 'radio-browser',
            sourceId: r.stationuuid,
            name: r.name,
            streamUrls: [...new Set(urls)].map((u) => ({ url: u, codec: r.codec, bitrate: r.bitrate, hls: r.hls === 1 })),
            logo: r.favicon || null,
            website: r.homepage || null,
            locationText: r.state || null,
            tags,
            language: r.language || null,
          });
          if (s) out.push(s);
        }
        return out;
      } catch (e) {
        lastErr = e;
        ctx.log(`radio-browser: falló ${base}: ${(e as Error).message}`);
      }
    }
    throw lastErr ?? new Error('radio-browser: sin mirrors disponibles');
  },
};
