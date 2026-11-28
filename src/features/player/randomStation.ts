import type { Station } from '../../../shared/types.ts';
import type { View } from '../filters/filterLogic.ts';

/**
 * ¿La emisora tiene un stream que responde y que se puede reproducir en esta página?
 * En HTTPS solo cuentan streams https nativos o con variante https verificada
 * (el navegador bloquea http por contenido mixto).
 */
export function isPlayableStation(station: Station, pageHttps: boolean): boolean {
  if (station.available === false) return false;
  const streams = station.streams ?? [];
  const ok = streams.filter((s) => s.ok === true);
  const pool = ok.length ? ok : (station.available === true ? streams.filter((s) => s.ok !== false) : []);
  if (!pool.length) return false;
  if (!pageHttps) return true;
  return pool.some((s) => s.https === true || s.httpsUpgrade === true);
}

/** Emisoras ya filtradas (estado + resto de filtros) que se pueden reproducir. */
export function randomPool(views: View[], pageHttps: boolean, excludeId?: string | null): View[] {
  const playable = views.filter((v) => isPlayableStation(v.station, pageHttps));
  if (excludeId && playable.some((v) => v.station.id !== excludeId)) {
    return playable.filter((v) => v.station.id !== excludeId);
  }
  return playable;
}

/** Elige un elemento al azar de forma uniforme. `random` inyectable para tests (0 ≤ r < 1). */
export function pickUniform<T>(items: readonly T[], random: () => number = Math.random): T | null {
  if (!items.length) return null;
  const r = random();
  const i = Math.min(items.length - 1, Math.max(0, Math.floor(r * items.length)));
  return items[i] ?? null;
}

/**
 * Elige una emisora al azar del conjunto filtrado, uniforme, reproducible,
 * evitando repetir la inmediatamente anterior si hay otra opción.
 */
export function pickRandomStation(
  views: View[],
  opts: { pageHttps: boolean; excludeId?: string | null; random?: () => number } = { pageHttps: false },
): View | null {
  return pickUniform(randomPool(views, opts.pageHttps, opts.excludeId), opts.random);
}
