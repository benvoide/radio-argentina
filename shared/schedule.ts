/** Caché adaptativa: cálculo de la próxima consulta por emisora con TTL y backoff exponencial. */
export interface ScheduleConfig {
  baseDynamicSec: number; // metadatos que cambian
  baseStaticSec: number; // metadatos presentes pero estáticos
  noMetadataSec: number; // sin soporte de metadatos: reintento diario
  offlineBaseSec: number; // fuera de línea: backoff desde aquí
  maxBackoffSec: number;
}

export const DEFAULT_SCHEDULE: ScheduleConfig = {
  baseDynamicSec: 15 * 60,
  baseStaticSec: 3 * 60 * 60,
  noMetadataSec: 24 * 60 * 60,
  offlineBaseSec: 30 * 60,
  maxBackoffSec: 24 * 60 * 60,
};

export function backoffSec(base: number, consecutiveErrors: number, max: number): number {
  if (consecutiveErrors <= 0) return base;
  return Math.min(max, base * 2 ** Math.min(consecutiveErrors - 1, 16));
}

export interface ScheduleState {
  consecutiveErrors: number;
  consecutiveEmpty: number;
  titleChanges: number;
  hasMetadataSupport: boolean | null;
  online: boolean;
}

/** Intervalo recomendado en segundos para la siguiente consulta. */
export function recommendedInterval(s: ScheduleState, cfg: ScheduleConfig = DEFAULT_SCHEDULE): number {
  if (!s.online) return backoffSec(cfg.offlineBaseSec, Math.max(1, s.consecutiveErrors), cfg.maxBackoffSec);
  if (s.hasMetadataSupport === false) return cfg.noMetadataSec;
  if (s.consecutiveEmpty >= 3) return backoffSec(cfg.baseStaticSec, s.consecutiveEmpty - 2, cfg.maxBackoffSec);
  if (s.titleChanges > 0) return cfg.baseDynamicSec;
  return cfg.baseDynamicSec * 2;
}

export function isDue(nextCheckAt: string | null | undefined, now: number): boolean {
  if (!nextCheckAt) return true;
  const t = Date.parse(nextCheckAt);
  return !Number.isFinite(t) || t <= now;
}
