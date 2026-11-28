/** Configuración del clasificador (extensible). Todas las palabras van "plegadas" (sin acentos, minúsculas). */
export const CLASSIFIER_CONFIG = {
  /** Validez de un estado en segundos. Pasado este tiempo la emisora se muestra como desconocida. */
  ttl: { musicSec: 20 * 60, programSec: 60 * 60, unknownSec: 15 * 60 },
  /** Si el mismo título se repite más de este tiempo sin cambios, se considera estático. */
  staticAfterSec: 6 * 60 * 60,
  /** Un cambio observado dentro de esta ventana sube la confianza a "high". */
  recentChangeWindowSec: 2 * 60 * 60,
  placeholders: [
    'unknown', 'desconocido', 'untitled', 'sin titulo', 'n/a', 'na', 'null', 'undefined', 'none', 'live', 'en vivo',
    'envivo', 'on air', 'al aire', 'aire', 'stream', 'streaming', 'audio', 'radio', 'autodj', 'auto dj', 'playlist',
    'track', 'pista', 'line in', 'linein', 'linea', 'mic', 'test', 'prueba', 'online', 'on line', 'musica', 'music',
    'programacion', 'programacion musical', 'sin datos', 'no title', 'unknown artist - unknown title', 'artist - title',
    'live broadcast', 'transmision en vivo', 'emision en vivo', 'senal en vivo', 'radio online', 'escucha en vivo', 'estudio',
  ],
  /** Publicidad, slogans, separadores y textos promocionales. */
  adOrSlogan: [
    'publicidad', 'tanda', 'spot', 'spots', 'jingle', 'separador', 'separadores', 'institucional', 'promo', 'promocion', 'auspicio',
    'auspiciante', 'comercial', 'comerciales', 'cortina', 'cortinas', 'artistica', 'id de radio', 'identificacion', 'la radio de',
    'tu radio', 'tu emisora', 'escuchanos', 'escuchame', 'sintonizanos', 'seguinos', 'llamanos', 'whatsapp', 'wsp', 'la mejor musica',
    'las 24 horas', '24 horas', '24hs', '24 hs', 'mas musica', 'siempre con vos', 'la radio que', 'radio que', 'descarga la app',
    'descarga nuestra app', 'visitanos', 'nuestra web', 'pagina web', 'facebook', 'instagram', 'twitter', 'tiktok', 'youtube',
    'pedidos', 'mensajes al', 'contacto', 'telefono', 'tel',
  ],
  /** Palabras que indican contenido hablado en emisión. */
  programStrong: [
    'noticiero', 'informativo', 'boletin informativo', 'noticias', 'programa', 'en vivo con', 'conduce', 'conducen', 'conduccion',
    'con la conduccion de', 'entrevista', 'entrevistas', 'columna', 'debate', 'magazine', 'panorama', 'resumen informativo', 'relato',
    'relatos', 'transmision del partido', 'partido', 'previa', 'post partido', 'la previa', 'futbol en vivo', 'misa', 'cadena nacional',
    'editorial', 'mesa de', 'charla', 'conversacion', 'analisis', 'tertulia', 'cobertura', 'primera edicion',
    'segunda edicion', 'edicion central', 'titulares', 'la manana de', 'mananas de', 'las tardes de', 'las noches de',
    'microprograma', 'radioteatro', 'al aire con', 'el show de',
  ],
  /** Partes que no son nombre de artista (horarios, días). */
  scheduleLike: [
    'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'sabados', 'domingo', 'domingos', 'lunes a viernes', 'hs', 'horas',
  ],
};
export type ClassifierConfig = typeof CLASSIFIER_CONFIG;
