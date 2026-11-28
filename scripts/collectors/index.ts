import { radioBrowser } from './radio-browser.ts';
import { mammoliGist } from './mammoli-gist.ts';
import { disabledCollectors } from './disabled.ts';
import type { Collector } from './types.ts';

/** Configuración de fuentes: habilitar/deshabilitar acá (o con SOURCES_DISABLE=id1,id2). */
export const SOURCES: { collector: Collector; enabled: boolean }[] = [
  { collector: radioBrowser, enabled: true },
  { collector: mammoliGist, enabled: true },
  ...disabledCollectors.map((c) => ({ collector: c, enabled: false })),
];

export function enabledSources(): { collector: Collector; enabled: boolean }[] {
  const off = new Set((process.env.SOURCES_DISABLE ?? '').split(',').map((s) => s.trim()).filter(Boolean));
  return SOURCES.map((s) => ({ ...s, enabled: s.enabled && !off.has(s.collector.id) }));
}
