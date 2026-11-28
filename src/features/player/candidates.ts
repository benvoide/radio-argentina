import type { Station } from '../../../shared/types.ts';

export interface Candidate {
  url: string;
  hls: boolean;
}

/**
 * Orden de streams a intentar. En páginas HTTPS los streams HTTP se reemplazan por su variante HTTPS
 * si se verificó que existe; si no, se intentan al final (algunos navegadores los bloquean por mixed content).
 */
export function playbackCandidates(station: Station, pageHttps: boolean): Candidate[] {
  const out: Candidate[] = [];
  const tail: Candidate[] = [];
  const seen = new Set<string>();
  const push = (arr: Candidate[], c: Candidate) => {
    if (seen.has(c.url)) return;
    seen.add(c.url);
    arr.push(c);
  };
  const sorted = [...station.streams].sort((a, b) => Number(b.ok === true) - Number(a.ok === true) || Number(a.ok === false) - Number(b.ok === false));
  for (const s of sorted) {
    if (s.ok === false && sorted.some((x) => x.ok !== false)) continue;
    if (pageHttps && !s.https) {
      if (s.httpsUpgrade) push(out, { url: s.url.replace(/^http:/, 'https:'), hls: s.hls });
      else push(tail, { url: s.url, hls: s.hls });
    } else push(out, { url: s.url, hls: s.hls });
  }
  return [...out, ...tail];
}

export function describeMediaError(code: number | null | undefined, url: string, pageHttps: boolean): string {
  if (pageHttps && url.startsWith('http:')) return 'El stream solo está disponible por HTTP y el navegador lo bloquea en páginas seguras.';
  switch (code) {
    case 1: return 'Reproducción cancelada.';
    case 2: return 'Error de red al conectar con el stream.';
    case 3: return 'El navegador no pudo decodificar el audio.';
    case 4: return 'Formato no soportado o stream no disponible.';
    default: return 'No se pudo reproducir la emisora.';
  }
}
