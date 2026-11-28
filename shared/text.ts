/** Normalización de texto: minúsculas, sin acentos, espacios colapsados. */
export function fold(s: string | null | undefined): string {
  if (!s) return '';
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Clave de nombre para comparar emisoras: sin prefijos genéricos, sin frecuencia ni signos. */
const NAME_NOISE = /\b(radio|fm|am|la|el|los|las|de|del|online|on line|en vivo|mhz|khz|stereo|estereo|argentina|arg)\b/g;
export function nameKey(name: string | null | undefined): string {
  return fold(name)
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/\b\d{2,3}([.,]\d)?\b/g, ' ')
    .replace(/[^\p{L}\p{N} ]+/gu, ' ')
    .replace(NAME_NOISE, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Similitud de Dice sobre bigramas (0..1). */
export function similarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const grams = (s: string) => {
    const m = new Map<string, number>();
    const t = s.replace(/ /g, '');
    for (let i = 0; i < t.length - 1; i++) {
      const g = t.slice(i, i + 2);
      m.set(g, (m.get(g) ?? 0) + 1);
    }
    return m;
  };
  const ga = grams(a);
  const gb = grams(b);
  let inter = 0;
  let total = 0;
  for (const v of ga.values()) total += v;
  for (const v of gb.values()) total += v;
  for (const [g, v] of ga) inter += Math.min(v, gb.get(g) ?? 0);
  return total ? (2 * inter) / total : 0;
}

/** Elimina caracteres de control y recorta. Para metadatos externos (anti-XSS se hace al renderizar como texto). */
export function cleanText(s: string | null | undefined, max = 200): string | null {
  if (s == null) return null;
  // eslint-disable-next-line no-control-regex
  const t = s.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  return t.length > max ? t.slice(0, max) : t;
}

/** Corrige mojibake típico (UTF-8 leído como latin1). */
export function fixMojibake(s: string): string {
  if (!/[ÃÂ][\u0080-\u00ff]/.test(s)) return s;
  try {
    const bytes = Uint8Array.from([...s].map((c) => c.charCodeAt(0) & 0xff));
    const out = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return out;
  } catch {
    return s;
  }
}

/** Decodifica un buffer de metadatos probando UTF-8 y cayendo a latin1. */
export function decodeBytes(buf: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf);
  } catch {
    return new TextDecoder('latin1').decode(buf);
  }
}
