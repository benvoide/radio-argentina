import type { ContentStatus } from '../../shared/types.ts';

/** Base de datos estáticos: por defecto los JSON publicados junto a la app; opcionalmente una rama de datos (raw). */
export const DATA_BASE_URL: string = (import.meta.env.VITE_DATA_URL as string | undefined) || `${import.meta.env.BASE_URL}data/`;

export interface Settings {
  theme: 'dark' | 'light';
  defaultVolume: number;
  /** Intervalo de actualización local de radios visibles (s) */
  refreshIntervalSec: number;
  /** Intervalo para la radio seleccionada (s) */
  currentRefreshSec: number;
  maxConcurrent: number;
  autoRefresh: boolean;
  onDemandOnly: boolean;
  showOffline: boolean;
  showUnknown: boolean;
  /** Antigüedad máxima aceptable de metadatos (min). 0 = usar la expiración de cada estado */
  maxMetadataAgeMin: number;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'dark',
  defaultVolume: 0.8,
  refreshIntervalSec: 60,
  currentRefreshSec: 30,
  maxConcurrent: 4,
  autoRefresh: true,
  onDemandOnly: false,
  showOffline: false,
  showUnknown: true,
  maxMetadataAgeMin: 0,
};

export const STATUS_META: Record<ContentStatus, { label: string; short: string; color: string; dot: string }> = {
  music: { label: 'Música', short: 'MÚSICA', color: 'text-emerald-400', dot: 'bg-emerald-500' },
  program: { label: 'Programas', short: 'PROGRAMA', color: 'text-sky-400', dot: 'bg-sky-500' },
  unknown: { label: 'Desconocido', short: 'DESCONOCIDO', color: 'text-zinc-400', dot: 'bg-zinc-500' },
};

export const SOURCE_LABEL: Record<string, string> = {
  'radio-browser': 'Radio Browser',
  'mammoli-gist': 'Gist Mammoli',
};
