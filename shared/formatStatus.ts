import type { ContentStatus, FormatConfidence, FormatLabel, StationFormat, StationFormatFile, StationStatus, StatusBasis } from './types.ts';
import { effectiveStatus } from './classifier/classify.ts';

/** Formato habitual → categoría de filtro. mixta y desconocido quedan como Desconocido. */
export function habitualStatus(label: FormatLabel | null | undefined): ContentStatus {
  if (label === 'solo-musica' || label === 'mayormente-musica') return 'music';
  if (label === 'mayormente-hablada') return 'program';
  return 'unknown';
}

export function formatsFromFile(data: StationFormatFile | null | undefined): StationFormat[] {
  if (!data) return [];
  return Array.isArray(data) ? data : (data.stations ?? []);
}

export interface DerivedStatus {
  /** Clasificación live ya vencida → unknown. Semántica de status.json, sin cambios. */
  liveStatus: ContentStatus;
  expired: boolean;
  /** Estado para filtros, conteos y el botón al azar. */
  effective: ContentStatus;
  statusBasis: StatusBasis;
}

/**
 * Live music/program fresco gana. Si no hay clasificación live útil,
 * se usa el formato habitual (impresión con cierta evidencia).
 * Sin idea (mixta, desconocido o sin dato) → unknown + basis none.
 */
export function deriveStationStatus(
  status: StationStatus | null | undefined,
  format: StationFormat | null | undefined,
  now: number,
  maxMetadataAgeMin = 0,
): DerivedStatus {
  let { status: liveStatus, expired } = effectiveStatus(status, now);
  if (maxMetadataAgeMin > 0 && status && liveStatus !== 'unknown') {
    const ageMin = Math.max(0, (now - Date.parse(status.checkedAt)) / 60000);
    if (ageMin > maxMetadataAgeMin) {
      liveStatus = 'unknown';
      expired = true;
    }
  }
  if (liveStatus === 'music' || liveStatus === 'program') {
    return { liveStatus, expired, effective: liveStatus, statusBasis: 'live' };
  }
  const habitual = habitualStatus(format?.formatLabel);
  if (habitual !== 'unknown') {
    return { liveStatus, expired, effective: habitual, statusBasis: 'habitual' };
  }
  return { liveStatus, expired, effective: 'unknown', statusBasis: 'none' };
}

export const CONFIDENCE_LABEL: Record<FormatConfidence, string> = {
  alta: 'confianza alta',
  media: 'confianza media',
  baja: 'confianza baja',
};

export const FORMAT_LABEL: Record<FormatLabel, string> = {
  'solo-musica': 'solo música',
  'mayormente-musica': 'mayormente música',
  mixta: 'mixta',
  'mayormente-hablada': 'mayormente hablada',
  desconocido: 'desconocido',
};
