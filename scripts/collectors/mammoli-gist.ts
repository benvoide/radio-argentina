import type { Collector } from './types.ts';
import { httpGet } from '../lib/net.ts';
import { normalizeRaw, isOutOfScope, type RawStation } from '../normalization/station.ts';
import type { Station } from '../../shared/types.ts';
import { decodeBytes } from '../../shared/text.ts';

/**
 * Gist público de Carlos Mammoli (fork del gist de pisculichi), formato TSV "URL<TAB>Nombre<TAB>Provincia".
 * Proyecto original con licencia MIT (github.com/camammoli/radio). El sitio mammoli.ar/radio cerró el
 * 11/11/2026, por eso se usa el gist (estático) y no su API.
 */
const GIST_API = 'https://api.github.com/gists/21ce6e3ba07486bcd16a28cda967f0d9';

/** Parser del TSV (exportado para tests). Excluye entradas que no son emisoras de radio argentinas. */
export function parseMammoliTsv(text: string): RawStation[] {
  const out: RawStation[] = [];
  let section: string | null = null;
  for (const line of text.split(/\r?\n/)) {
    const sec = /^#\s*===\s*(.+?)\s*===/.exec(line);
    if (sec) {
      section = sec[1];
      continue;
    }
    if (!line.trim() || line.startsWith('#')) continue;
    const [url, name, prov] = line.split('\t').map((x) => x?.trim());
    if (!url || !name) continue;
    const province = prov || section;
    if (province && /uruguay|paraguay|chile|bolivia|brasil|internacional|exterior/i.test(province)) continue;
    // fuera de alcance: escáneres de aeronáutica/policía (no son emisoras de radio)
    if (/broadcastify|torre|ground|tower|atc\b/i.test(`${url} ${name}`) || isOutOfScope(name)) continue;
    out.push({ source: 'mammoli-gist', name, streamUrls: [{ url }], locationText: province ?? null });
  }
  return out;
}

/** Parser del listado clásico "radios_nacionales.txt" (URL  Nombre  Frecuencia, separados por espacios). */
export function parseNacionales(text: string): RawStation[] {
  const out: RawStation[] = [];
  let band: 'AM' | 'FM' | null = null;
  for (const line of text.split(/\r?\n/)) {
    const l = line.trim();
    if (!l) continue;
    if (/^AMs?\b/i.test(l)) { band = 'AM'; continue; }
    if (/^FMs?\b/i.test(l)) { band = 'FM'; continue; }
    if (l.startsWith('#') || !/^https?:\/\//.test(l)) continue;
    const m = /^(\S+)\s{2,}(.+?)\s{2,}([\d.,]+)\s*$/.exec(l);
    if (!m) continue;
    const [, url, name, freq] = m;
    const label = band ? `${name} ${band} ${freq}` : name;
    out.push({ source: 'mammoli-gist', name: label, streamUrls: [{ url }], locationText: null });
  }
  return out;
}

export const mammoliGist: Collector = {
  id: 'mammoli-gist',
  name: 'Gist "Radios Argentinas" (camammoli / pisculichi)',
  homepage: 'https://gist.github.com/camammoli/21ce6e3ba07486bcd16a28cda967f0d9',
  license: 'Listado público de URLs; proyecto original MIT (github.com/camammoli/radio).',
  async fetchStations(ctx) {
    const res = await httpGet(GIST_API, { timeoutMs: 30_000, maxBytes: 10_000_000, headers: { Accept: 'application/vnd.github+json' } });
    if (res.status !== 200) throw new Error(`http-${res.status}`);
    const gist = JSON.parse(decodeBytes(res.body)) as { files: Record<string, { content: string; truncated: boolean; raw_url: string }> };
    const raws: RawStation[] = [];
    for (const [fname, f] of Object.entries(gist.files)) {
      let content = f.content;
      if (f.truncated) {
        const r = await httpGet(f.raw_url, { timeoutMs: 30_000, maxBytes: 10_000_000 });
        content = decodeBytes(r.body);
      }
      if (fname === 'radios_argentinas_mammoli.txt') raws.push(...parseMammoliTsv(content));
      else if (fname === 'radios_nacionales.txt') raws.push(...parseNacionales(content));
    }
    ctx.log(`mammoli-gist: ${raws.length} registros`);
    return raws.map(normalizeRaw).filter((s): s is Station => !!s);
  },
};
