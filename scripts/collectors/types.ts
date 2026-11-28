import type { Station } from '../../shared/types.ts';

/** Interfaz común de recolectores. Cada fuente es independiente y se puede (des)habilitar en config/sources.ts. */
export interface CollectorContext {
  now: Date;
  log: (...a: unknown[]) => void;
}

export interface Collector {
  id: string;
  name: string;
  /** URL de la fuente y licencia/condiciones verificadas (para atribución). */
  homepage: string;
  license: string;
  /** Motivo por el que está deshabilitada (si aplica). */
  disabledReason?: string;
  /** Obtiene y normaliza emisoras (streams, geografía, géneros/temáticas, metadatos extra). */
  fetchStations(ctx: CollectorContext): Promise<Station[]>;
}
