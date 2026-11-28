import { fold } from './text.ts';

/**
 * Categorías extensibles por configuración. Cada categoría tiene un id estable,
 * una etiqueta en español y sinónimos (español/inglés) ya "plegados" (sin acentos, minúsculas).
 * Los sinónimos se buscan como palabras/frases completas.
 */
export interface CategoryDef {
  id: string;
  label: string;
  synonyms: string[];
}

export const TOPICS: CategoryDef[] = [
  { id: 'noticias', label: 'Noticias', synonyms: ['noticias', 'news', 'noticiero', 'informativo', 'informativa', 'informacion', 'periodismo', 'boletin', 'titulares'] },
  { id: 'actualidad', label: 'Actualidad', synonyms: ['actualidad', 'current affairs', 'magazine', 'la manana', 'primera manana'] },
  { id: 'politica', label: 'Política', synonyms: ['politica', 'politicas', 'politico', 'politicos', 'politics', 'political', 'gobierno', 'elecciones'] },
  { id: 'economia', label: 'Economía', synonyms: ['economia', 'economico', 'economica', 'economy', 'business', 'negocios'] },
  { id: 'finanzas', label: 'Finanzas', synonyms: ['finanzas', 'finance', 'mercados', 'inversiones', 'dolar'] },
  { id: 'deportes', label: 'Deportes', synonyms: ['deportes', 'deporte', 'deportivo', 'deportiva', 'sports', 'sport', 'basquet', 'rugby', 'tenis'] },
  { id: 'futbol', label: 'Fútbol', synonyms: ['futbol', 'football', 'soccer', 'partido', 'relato', 'previa del partido', 'superliga', 'liga profesional'] },
  { id: 'automovilismo', label: 'Automovilismo', synonyms: ['automovilismo', 'motorsport', 'turismo carretera', 'formula 1', 'rally'] },
  { id: 'tecnologia', label: 'Tecnología', synonyms: ['tecnologia', 'technology', 'tech', 'informatica', 'gaming'] },
  { id: 'ciencia', label: 'Ciencia', synonyms: ['ciencia', 'science', 'cientifico', 'astronomia'] },
  { id: 'cultura', label: 'Cultura', synonyms: ['cultura', 'culture', 'cultural', 'arte', 'literatura', 'arts', 'libros', 'teatro', 'cine'] },
  { id: 'entretenimiento', label: 'Entretenimiento', synonyms: ['entretenimiento', 'entertainment', 'espectaculos', 'show'] },
  { id: 'humor', label: 'Humor', synonyms: ['humor', 'comedy', 'comedia'] },
  { id: 'sociedad', label: 'Sociedad', synonyms: ['sociedad', 'society', 'comunitaria', 'community', 'social', 'derechos humanos', 'genero'] },
  { id: 'historia', label: 'Historia', synonyms: ['historia', 'history'] },
  { id: 'educacion', label: 'Educación', synonyms: ['educacion', 'education', 'educativa', 'educativo', 'universitaria', 'university', 'escuela', 'college radio'] },
  { id: 'salud', label: 'Salud', synonyms: ['salud', 'health', 'medicina', 'bienestar'] },
  { id: 'psicologia', label: 'Psicología', synonyms: ['psicologia', 'psychology'] },
  { id: 'religion', label: 'Religión', synonyms: ['religion', 'religious', 'religiosa', 'cristiana', 'christian', 'catolica', 'catholic', 'evangelica', 'gospel', 'iglesia', 'adventista', 'biblia', 'misa'] },
  { id: 'medioambiente', label: 'Medioambiente', synonyms: ['medioambiente', 'medio ambiente', 'ambiente', 'environment', 'ecologia'] },
  { id: 'turismo', label: 'Turismo', synonyms: ['turismo', 'tourism', 'travel', 'viajes'] },
  { id: 'agro', label: 'Agro', synonyms: ['agro', 'campo', 'rural', 'agriculture', 'agropecuario', 'agropecuaria', 'ganaderia'] },
  { id: 'entrevistas', label: 'Entrevistas', synonyms: ['entrevista', 'entrevistas', 'interview', 'interviews', 'mano a mano'] },
  { id: 'general', label: 'General', synonyms: ['talk', 'hablada', 'radio hablada', 'talk radio', 'general', 'variety', 'variedades', 'interes general'] },
  { id: 'otros', label: 'Otros', synonyms: [] },
  { id: 'desconocido', label: 'Desconocido', synonyms: [] },
];

export const GENRES: CategoryDef[] = [
  { id: 'rock-nacional', label: 'Rock nacional', synonyms: ['rock nacional', 'argentine rock', 'rock argentino', 'rock en espanol', 'rock nac'] },
  { id: 'rock-internacional', label: 'Rock internacional', synonyms: ['rock internacional', 'classic rock', 'rock clasico', 'hard rock', 'rock and roll', "rock n roll", 'rock'] },
  { id: 'rock-alternativo', label: 'Rock alternativo', synonyms: ['rock alternativo', 'alternative rock', 'alternative', 'alternativo', 'grunge'] },
  { id: 'pop', label: 'Pop', synonyms: ['pop', 'pop latino', 'top 40', 'hits', 'chart', 'charts', 'pop rock', 'contemporary hit radio', 'chr', 'adult contemporary'] },
  { id: 'electronica', label: 'Electrónica', synonyms: ['electronica', 'electronic', 'electro', 'edm', 'dance', 'trance', 'ambient', 'chillout', 'chill out', 'lounge', 'dj'] },
  { id: 'house', label: 'House', synonyms: ['house', 'deep house', 'tech house'] },
  { id: 'techno', label: 'Techno', synonyms: ['techno', 'tecno'] },
  { id: 'jazz', label: 'Jazz', synonyms: ['jazz', 'smooth jazz'] },
  { id: 'blues', label: 'Blues', synonyms: ['blues'] },
  { id: 'folklore', label: 'Folklore', synonyms: ['folklore', 'folclore', 'folk', 'folklorica', 'chamame', 'zamba', 'chacarera', 'musica nativa', 'nativa', 'regional'] },
  { id: 'tango', label: 'Tango', synonyms: ['tango', 'tangos', 'milonga'] },
  { id: 'cumbia', label: 'Cumbia', synonyms: ['cumbia', 'cumbias', 'cumbia villera', 'cumbia santafesina'] },
  { id: 'cuarteto', label: 'Cuarteto', synonyms: ['cuarteto', 'cuartetos'] },
  { id: 'reggaeton', label: 'Reggaetón', synonyms: ['reggaeton', 'regueton', 'urbano', 'urban', 'musica urbana', 'latin urban'] },
  { id: 'trap', label: 'Trap', synonyms: ['trap'] },
  { id: 'hip-hop', label: 'Hip hop', synonyms: ['hip hop', 'hiphop', 'hip-hop'] },
  { id: 'rap', label: 'Rap', synonyms: ['rap'] },
  { id: 'clasica', label: 'Música clásica', synonyms: ['clasica', 'musica clasica', 'classical', 'classic', 'opera', 'sinfonica', 'barroco'] },
  { id: 'indie', label: 'Indie', synonyms: ['indie', 'independiente'] },
  { id: 'metal', label: 'Metal', synonyms: ['metal', 'heavy metal', 'heavy', 'thrash'] },
  { id: 'punk', label: 'Punk', synonyms: ['punk', 'punk rock', 'hardcore'] },
  { id: 'reggae', label: 'Reggae', synonyms: ['reggae', 'ska', 'dub'] },
  { id: 'latina', label: 'Música latina', synonyms: ['latina', 'latin', 'musica latina', 'latino', 'latin music', 'baladas', 'balada', 'romantica', 'romanticos', 'bolero', 'boleros'] },
  { id: 'salsa', label: 'Salsa', synonyms: ['salsa'] },
  { id: 'bachata', label: 'Bachata', synonyms: ['bachata'] },
  { id: 'tropical', label: 'Música tropical', synonyms: ['tropical', 'musica tropical', 'tropicales', 'merengue', 'movida tropical'] },
  { id: 'retro', label: 'Música retro', synonyms: ['retro', 'oldies', 'clasicos', 'classics', 'old school', 'recuerdos', 'del recuerdo', 'golden'] },
  { id: '70s', label: 'Música de los 70', synonyms: ['70s', '70', 'setentas', 'anos 70', 'seventies'] },
  { id: '80s', label: 'Música de los 80', synonyms: ['80s', '80', 'ochentas', 'anos 80', 'eighties'] },
  { id: '90s', label: 'Música de los 90', synonyms: ['90s', '90', 'noventas', 'anos 90', 'nineties'] },
  { id: '2000s', label: 'Música de los 2000', synonyms: ['2000s', '00s', 'dosmil', 'anos 2000'] },
  { id: '2010s', label: 'Música de los 2010', synonyms: ['2010s', '10s', 'anos 2010'] },
  { id: 'instrumental', label: 'Música instrumental', synonyms: ['instrumental', 'piano', 'soundtrack', 'bandas sonoras', 'peliculas'] },
  { id: 'variado', label: 'Variado', synonyms: ['variado', 'variada', 'variety music', 'musica variada', 'various', 'todo musica', 'musica', 'music', 'mix', 'easy listening', 'adult hits'] },
  { id: 'otros', label: 'Otros', synonyms: [] },
  { id: 'desconocido', label: 'Desconocido', synonyms: [] },
];

export const GENRE_LABEL: Record<string, string> = Object.fromEntries(GENRES.map((g) => [g.id, g.label]));
export const TOPIC_LABEL: Record<string, string> = Object.fromEntries(TOPICS.map((t) => [t.id, t.label]));

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const compiled = new Map<CategoryDef[], { id: string; re: RegExp }[]>();
function compile(defs: CategoryDef[]) {
  let c = compiled.get(defs);
  if (!c) {
    c = defs
      .filter((d) => d.synonyms.length)
      .map((d) => ({ id: d.id, re: new RegExp(`(^|[^a-z0-9])(${d.synonyms.map(escapeRe).join('|')})(?=$|[^a-z0-9])`) }));
    compiled.set(defs, c);
  }
  return c;
}

/** Busca categorías en un texto libre (tags, descripción, título de programa). */
export function matchCategories(text: string | null | undefined, defs: CategoryDef[]): string[] {
  const f = fold(text).replace(/[_/|;]+/g, ' ');
  if (!f) return [];
  const out: string[] = [];
  for (const { id, re } of compile(defs)) if (re.test(f)) out.push(id);
  return out;
}

/**
 * Normaliza tags de fuentes (lista separada por comas) a géneros y temáticas.
 * Reglas de desambiguación: "rock nacional" no debe sumar además "rock internacional";
 * números sueltos (70/80/90) solo cuentan si vienen como tag propio.
 */
export function normalizeTags(tags: string[]): { genres: string[]; topics: string[] } {
  const genres = new Set<string>();
  const topics = new Set<string>();
  for (const raw of tags) {
    const t = fold(raw);
    if (!t || t.length > 60) continue;
    const isDecade = /^(19)?([789]0)'?s?$|^(20)?(00|10)'?s$/.test(t.replace(/\s/g, ''));
    for (const g of matchCategories(t, GENRES)) {
      if (['70s', '80s', '90s', '2000s', '2010s'].includes(g) && !isDecade && !/(anos|s\b|setentas|ochentas|noventas|decada)/.test(t)) continue;
      genres.add(g);
    }
    for (const tp of matchCategories(t, TOPICS)) topics.add(tp);
  }
  if (genres.has('rock-nacional')) genres.delete('rock-internacional');
  // "musica"/"music" genérico solo si no hay nada más específico
  if (genres.size > 1) genres.delete('variado');
  // "am" como tag aislado no es temática: lo quitamos si vino solo de eso
  return { genres: [...genres], topics: [...topics] };
}
