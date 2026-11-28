import type { Collector } from './types.ts';

/**
 * Fuentes investigadas pero NO integradas automáticamente: no ofrecen API pública/abierta o sus
 * condiciones de uso no autorizan la extracción. Se dejan como adaptadores deshabilitados y
 * documentados (ver docs/FUENTES.md). Habilitarlas requiere un mecanismo autorizado.
 */
function disabled(id: string, name: string, homepage: string, reason: string): Collector {
  return {
    id, name, homepage, license: 'No verificada para reutilización', disabledReason: reason,
    async fetchStations() {
      throw new Error(`fuente deshabilitada: ${reason}`);
    },
  };
}

export const disabledCollectors: Collector[] = [
  disabled('radio-garden', 'Radio Garden', 'https://radio.garden/', 'Sin API pública documentada; robots.txt bloquea /api/ara/content/listen/ y /api/search; términos de uso no autorizan reutilización.'),
  disabled('radios-com-ar', 'Radios.com.ar', 'https://radios.com.ar/', 'Sitio sin API; no respondió en la investigación (sin robots.txt accesible); sin licencia de reutilización.'),
  disabled('radios-argentinas-ar', 'Radios Argentinas', 'https://radios-argentinas.ar/', 'Sitio comercial sin API ni licencia de datos; scraping de HTML no autorizado explícitamente.'),
  disabled('radios-argentinas-org', 'Radios Argentinas Online', 'https://www.radios-argentinas.org/', 'robots.txt con múltiples "Disallow: /"; sin API.'),
  disabled('onlineradiobox', 'Online Radio Box', 'https://onlineradiobox.com/ar/', 'Directorio comercial sin API pública; términos no autorizan extracción.'),
  disabled('streema', 'Streema', 'https://streema.com/', 'Sin API pública abierta; robots.txt bloquea /player; términos restringen uso automatizado.'),
  disabled('myradioenvivo', 'MyRadioEnVivo', 'https://myradioenvivo.ar/', 'robots.txt bloquea /radio-api; sin API pública documentada.'),
  disabled('mytuner', 'myTuner', 'https://mytuner-radio.com/', 'robots.txt bloquea la mayor parte del sitio; API solo para socios.'),
  disabled('tunein', 'TuneIn', 'https://tunein.com/', 'API solo para socios (robots.txt bloquea /api*, /tuner*); requiere acuerdo comercial.'),
  disabled('radios-im', 'Radios IM', 'https://radios.im/argentina', 'Sin API pública ni licencia de datos.'),
  disabled('enacom', 'ENACOM', 'https://www.enacom.gob.ar/', 'No publica dataset abierto vigente de emisoras con streams (el CSV de licenciatarios ya no está disponible); la tabla HTML de permisos FM no incluye URLs de streaming. Útil a futuro solo para enriquecer frecuencia/localidad.'),
];
