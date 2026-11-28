/** "hace 3 min", "hace 2 h"... */
export function timeAgo(iso: string | null | undefined, now: number): string {
  if (!iso) return 'sin datos';
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return 'sin datos';
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 45) return 'hace instantes';
  const m = Math.round(s / 60);
  if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60);
  if (h < 48) return `hace ${h} h`;
  return `hace ${Math.round(h / 24)} días`;
}

export function typeLabel(t: string): string {
  return t === 'am' ? 'AM' : t === 'fm' ? 'FM' : 'Online';
}

export function placeLabel(city: string | null, province: string | null): string | null {
  if (city && province && city !== province) return `${city}, ${province === 'Ciudad Autónoma de Buenos Aires' ? 'CABA' : province}`;
  const p = province === 'Ciudad Autónoma de Buenos Aires' ? 'CABA' : province;
  return city ?? p ?? null;
}
