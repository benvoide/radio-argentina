import type { ContentStatus, Station, StationFormat, StationStatus, StationType, StatusBasis } from '../../../shared/types.ts';
import { deriveStationStatus } from '../../../shared/formatStatus.ts';
import { fold } from '../../../shared/text.ts';
import { GENRE_LABEL, TOPIC_LABEL } from '../../../shared/categories.ts';

export type SortKey = 'name' | 'province' | 'city' | 'frequency' | 'updated' | 'status' | 'favorites' | 'recent';
export type GroupKey = 'none' | 'province' | 'city';

export interface Filters {
  statuses: ContentStatus[];
  genres: string[];
  topics: string[];
  provinces: string[];
  cities: string[];
  types: StationType[];
  favoritesOnly: boolean;
  availableOnly: boolean;
  /** Antigüedad máxima de metadatos en minutos (0 = sin filtro) */
  maxAgeMin: number;
  sources: string[];
  query: string;
  sort: SortKey;
  group: GroupKey;
}

export const EMPTY_FILTERS: Filters = {
  statuses: [], genres: [], topics: [], provinces: [], cities: [], types: [], favoritesOnly: false,
  availableOnly: false, maxAgeMin: 0, sources: [], query: '', sort: 'name', group: 'none',
};

export interface View {
  station: Station;
  status: StationStatus | null;
  format: StationFormat | null;
  /** Estado para filtros, conteos y al azar: live fresco gana; si no, formato habitual. */
  effective: ContentStatus;
  statusBasis: StatusBasis;
  /** Clasificación live (vencida o vieja → unknown). Semántica de status.json, sin cambios. */
  liveStatus: ContentStatus;
  expired: boolean;
  /** Edad de los metadatos en minutos (desde la consulta) */
  ageMin: number | null;
  search: string;
}

export interface FilterContext {
  now: number;
  favorites: Set<string>;
  history: Record<string, number>;
  showOffline: boolean;
  showUnknown: boolean;
  /** Antigüedad máxima aceptable global (min). Más vieja → se trata como desconocido. */
  maxMetadataAgeMin: number;
}

const freqNum = (f: string | null) => (f ? Number(/[\d.]+/.exec(f)?.[0] ?? NaN) : NaN);

/** Construye la vista derivada (estado efectivo + índice de búsqueda) de cada emisora. */
export function buildViews(
  stations: Station[],
  statusById: Map<string, StationStatus>,
  now: number,
  maxMetadataAgeMin = 0,
  formatById?: Map<string, StationFormat>,
): View[] {
  return stations.map((station) => {
    const status = statusById.get(station.id) ?? null;
    const format = formatById?.get(station.id) ?? null;
    const derived = deriveStationStatus(status, format, now, maxMetadataAgeMin);
    const ageMin = status ? Math.max(0, (now - Date.parse(status.checkedAt)) / 60000) : null;
    const m = status?.metadata;
    const search = fold([
      station.name, station.province, station.city, station.frequency, station.type,
      ...station.genres.map((g) => GENRE_LABEL[g] ?? g), ...station.topics.map((t) => TOPIC_LABEL[t] ?? t),
      ...(m && !derived.expired ? [m.artist, m.track, m.program, ...m.genres.map((g) => GENRE_LABEL[g] ?? g), ...m.topics.map((t) => TOPIC_LABEL[t] ?? t)] : []),
    ].filter(Boolean).join(' | '));
    return { station, status, format, effective: derived.effective, statusBasis: derived.statusBasis, liveStatus: derived.liveStatus, expired: derived.expired, ageMin, search };
  });
}

function anyIn(have: string[], want: string[]): boolean {
  return want.some((w) => have.includes(w));
}

/**
 * Coincidencia de categorías. Lógica: OR dentro de una dimensión, AND entre dimensiones.
 * Con Música y Programas seleccionados a la vez, los géneros se aplican a las radios musicales y
 * las temáticas a las de programas, sin que el filtro de una excluya a la otra.
 * Para radios desconocidas se usan géneros/temáticas HABITUALES (se indica en la UI).
 */
export function matchesCategories(v: View, f: Filters): boolean {
  const g = f.genres;
  const t = f.topics;
  if (!g.length && !t.length) return true;
  const cur = v.status && !v.expired ? v.status.metadata : null;
  const genresOf = [...(cur?.genres ?? []), ...v.station.genres];
  const topicsOf = [...(cur?.topics ?? []), ...v.station.topics];
  const both = f.statuses.includes('music') && f.statuses.includes('program');
  if (both) {
    if (v.effective === 'music') return g.length ? anyIn(genresOf, g) : true;
    if (v.effective === 'program') return t.length ? anyIn(topicsOf, t) : true;
  }
  return (!g.length || anyIn(genresOf, g)) && (!t.length || anyIn(topicsOf, t));
}

export function applyFilters(views: View[], f: Filters, ctx: FilterContext, opts: { ignoreStatus?: boolean } = {}): View[] {
  const q = fold(f.query).split(' ').filter(Boolean);
  return views.filter((v) => {
    const s = v.station;
    if (!ctx.showOffline && s.available === false) return false;
    if (!ctx.showUnknown && v.effective === 'unknown') return false;
    if (!opts.ignoreStatus && f.statuses.length && !f.statuses.includes(v.effective)) return false;
    if (!matchesCategories(v, f)) return false;
    if (f.provinces.length && !f.provinces.includes(s.province ?? '')) return false;
    if (f.cities.length && !f.cities.includes(s.city ?? '')) return false;
    if (f.types.length && !f.types.includes(s.type)) return false;
    if (f.favoritesOnly && !ctx.favorites.has(s.id)) return false;
    if (f.availableOnly && s.available !== true) return false;
    if (f.maxAgeMin > 0 && (v.ageMin == null || v.ageMin > f.maxAgeMin)) return false;
    if (f.sources.length && !s.sources.some((x) => f.sources.includes(x)) && !(v.status && f.sources.includes(`meta:${v.status.source}`))) return false;
    for (const tok of q) if (!v.search.includes(tok)) return false;
    return true;
  });
}

const STATUS_ORDER: Record<ContentStatus, number> = { music: 0, program: 1, unknown: 2 };

export function sortViews(views: View[], f: Filters, ctx: FilterContext): View[] {
  const by = (a: View, b: View) => a.station.name.localeCompare(b.station.name, 'es', { sensitivity: 'base' });
  /** Compara textos dejando los nulos al final. */
  const nl = (x: string | null, y: string | null) => (x == null ? (y == null ? 0 : 1) : y == null ? -1 : x.localeCompare(y, 'es'));
  const cmp: Record<SortKey, (a: View, b: View) => number> = {
    name: by,
    province: (a, b) => nl(a.station.province, b.station.province) || by(a, b),
    city: (a, b) => nl(a.station.city, b.station.city) || by(a, b),
    frequency: (a, b) => {
      const fa = freqNum(a.station.frequency);
      const fb = freqNum(b.station.frequency);
      return (Number.isNaN(fa) ? 1 : 0) - (Number.isNaN(fb) ? 1 : 0) || (a.station.type.localeCompare(b.station.type)) || (fa - fb) || by(a, b);
    },
    updated: (a, b) => (a.ageMin ?? Infinity) - (b.ageMin ?? Infinity) || by(a, b),
    status: (a, b) => STATUS_ORDER[a.effective] - STATUS_ORDER[b.effective] || by(a, b),
    favorites: (a, b) => Number(ctx.favorites.has(b.station.id)) - Number(ctx.favorites.has(a.station.id)) || by(a, b),
    recent: (a, b) => (ctx.history[b.station.id] ?? 0) - (ctx.history[a.station.id] ?? 0) || by(a, b),
  };
  const grouped = f.group === 'none' ? cmp[f.sort] : (a: View, b: View) => {
    const ka = f.group === 'province' ? a.station.province : a.station.city;
    const kb = f.group === 'province' ? b.station.province : b.station.city;
    return nl(ka, kb) || cmp[f.sort](a, b);
  };
  return [...views].sort(grouped);
}

export function countByStatus(views: View[]): Record<ContentStatus, number> {
  const c: Record<ContentStatus, number> = { music: 0, program: 0, unknown: 0 };
  for (const v of views) c[v.effective]++;
  return c;
}

/** Categorías disponibles (con cantidad) entre las vistas dadas. */
export function availableCategories(views: View[], kind: 'genres' | 'topics', current: boolean): [string, number][] {
  const m = new Map<string, number>();
  for (const v of views) {
    const set = new Set<string>([...(current && v.status && !v.expired ? v.status.metadata[kind] : []), ...v.station[kind]]);
    for (const id of set) m.set(id, (m.get(id) ?? 0) + 1);
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

/** Filtros activos que quedan detrás del panel (no incluye estado, búsqueda, orden ni agrupación). */
export function countHiddenFilters(f: Filters): number {
  return f.genres.length + f.topics.length + f.provinces.length + f.cities.length + f.types.length
    + f.sources.length + Number(f.favoritesOnly) + Number(f.availableOnly) + Number(f.maxAgeMin > 0);
}
