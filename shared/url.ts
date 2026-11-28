/** Validación de URLs externas (frontend y scripts). */
export function isIpPrivate(host: string): boolean {
  const h = host.replace(/^\[|\]$/g, '').toLowerCase();
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) return true;
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  if (h.includes(':')) {
    return h === '::1' || h === '::' || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80') || h.startsWith('::ffff:');
  }
  return false;
}

/** Devuelve la URL normalizada si es http(s) pública y sin credenciales; si no, null. */
export function safeHttpUrl(input: string | null | undefined): string | null {
  if (!input) return null;
  let s = input.trim().replace(/&amp;/g, '&');
  // basura que a veces aparece pegada a la URL en listados (p.ej. atributos HTML)
  s = s.replace(/(%22|").*$/, '');
  if (!/^https?:\/\//i.test(s)) return null;
  try {
    const u = new URL(s);
    if (u.username || u.password) return null;
    if (!u.hostname || isIpPrivate(u.hostname)) return null;
    return u.toString();
  } catch {
    return null;
  }
}
