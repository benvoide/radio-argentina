import type { ContentStatus, Confidence, NowMetadata } from '../types.ts';
import { fold, nameKey, similarity, cleanText } from '../text.ts';
import { matchCategories, TOPICS, GENRES } from '../categories.ts';
import { CLASSIFIER_CONFIG, type ClassifierConfig } from './config.ts';

export interface ClassifierInput {
  /** Texto crudo (ICY StreamTitle, songtitle de SHOUTcast, title de Icecast) */
  raw: string | null;
  /** Datos estructurados si la fuente separa artista y título */
  structured?: { artist?: string | null; title?: string | null; program?: string | null; genre?: string | null } | null;
  stationName: string;
  /** Otros textos que identifican a la emisora (server_name, sitio) */
  stationAliases?: string[];
  online?: boolean;
  now: Date;
  /** Desde cuándo se observa este mismo texto (historial) */
  sameTitleSince?: string | null;
  /** Cantidad de cambios de título observados en el historial reciente */
  titleChanges?: number;
  /** Fecha del último cambio de título observado */
  lastChangeAt?: string | null;
}

export interface ClassifierResult {
  status: ContentStatus;
  confidence: Confidence;
  reason: string;
  metadata: NowMetadata;
}

const EMPTY_META = (raw: string | null): NowMetadata => ({ raw, artist: null, track: null, program: null, genres: [], topics: [] });

function phraseRe(words: string[]): RegExp {
  const esc = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp(`(^|[^a-z0-9])(${esc.join('|')})(?=$|[^a-z0-9])`);
}
const cache = new WeakMap<ClassifierConfig, { placeholders: Set<string>; ad: RegExp; program: RegExp; schedule: RegExp }>();
function compiled(cfg: ClassifierConfig) {
  let c = cache.get(cfg);
  if (!c) {
    c = {
      placeholders: new Set(cfg.placeholders),
      ad: phraseRe(cfg.adOrSlogan),
      program: phraseRe(cfg.programStrong),
      schedule: phraseRe(cfg.scheduleLike),
    };
    cache.set(cfg, c);
  }
  return c;
}

const URL_RE = /(https?:\/\/|www\.)\S+|\b[a-z0-9-]+\.(com|ar|net|org|fm|radio|online|live|tv)(\.ar)?\b|\S+@\S+\.\S+|@[a-z0-9_]{3,}/gi;
const PHONE_RE = /(\+?\d[\d\s-]{7,}\d)/;
const SEP_RE = /\s+[-–—]\s+|\s+\|\s+/;
const VS_RE = /\b(vs\.?|versus)\b|\s+v\s+/;
const VARIOUS_RE = /^(varios|various|various artists|va|v\.a\.|artista desconocido|unknown artist|no artist|sin artista|artist|artista|interprete|desconocido)$/;
/** Prefijos de "ahora suena" que algunos encoders agregan antes del título. */
const NOW_PREFIX_RE = /^(suena|sonando|ahora suena|ahora|now playing|playing|en el aire|al aire)\s*[:>-]\s*/i;
const TIME_RE = /^\(?\d{1,2}([:.]\d{2})?\s*(hs?|horas|am|pm)?\)?$/;

/** ¿El texto (o una parte) es en realidad el nombre/slogan de la emisora? */
export function looksLikeStationName(text: string, stationName: string, aliases: string[] = []): boolean {
  const t = nameKey(text);
  if (!t) return true; // solo ruido: "FM 98.5", "Radio", etc.
  for (const n of [stationName, ...aliases]) {
    const k = nameKey(n);
    if (!k || k.length < 3) continue;
    if (t === k) return true;
    if (t.includes(k) && k.length >= 4 && k.length / t.length > 0.5) return true;
    if (k.includes(t) && t.length >= 4) return true;
    if (similarity(t, k) >= 0.8) return true;
  }
  // nombres de emisora genéricos: "FM 104.5", "Radio XYZ" corto
  const f = fold(text);
  if (/^(radio|fm|am|la|lt|lu|lv|lr|ls)\b[\w\s.]{0,25}$/.test(f) && /\b(fm|am|radio|\d{2,3}[.,]\d|mhz|khz|lt\d+|lu\d+|lv\d+|lr\d+|ls\d+)\b/.test(f)) return true;
  return false;
}

function isTrivial(f: string): boolean {
  const letters = f.replace(/[^a-z]/g, '');
  return letters.length < 2;
}

export function classify(input: ClassifierInput, cfg: ClassifierConfig = CLASSIFIER_CONFIG): ClassifierResult {
  const c = compiled(cfg);
  const raw = cleanText(input.raw, 300);
  const st = input.structured ?? null;

  if (input.online === false) return { status: 'unknown', confidence: 'high', reason: 'offline', metadata: EMPTY_META(raw) };

  // 1) Metadatos estructurados de pista (artista y título por separado)
  const sArtist = cleanText(st?.artist ?? null, 120);
  const sTitle = cleanText(st?.title ?? null, 160);
  if (sArtist && sTitle) {
    const fa = fold(sArtist);
    const ft = fold(sTitle);
    if (!c.placeholders.has(fa) && !c.placeholders.has(ft) && !c.ad.test(fa) && !c.ad.test(ft) &&
        !looksLikeStationName(sArtist, input.stationName, input.stationAliases) && !c.program.test(fa)) {
      return {
        status: 'music', confidence: 'high', reason: 'structured-track-metadata',
        metadata: { raw: raw ?? `${sArtist} - ${sTitle}`, artist: sArtist, track: sTitle, program: null, genres: [], topics: [] },
      };
    }
  }
  const sProgram = cleanText(st?.program ?? null, 160);
  if (sProgram && !looksLikeStationName(sProgram, input.stationName, input.stationAliases)) {
    return {
      status: 'program', confidence: 'high', reason: 'structured-program-metadata',
      metadata: { raw: raw ?? sProgram, artist: null, track: null, program: sProgram, genres: [], topics: matchCategories(sProgram, TOPICS).filter((t) => t !== 'general') },
    };
  }

  if (!raw) return { status: 'unknown', confidence: 'high', reason: 'no-metadata', metadata: EMPTY_META(null) };

  const f = fold(raw);
  if (isTrivial(f) || c.placeholders.has(f.replace(/[^a-z0-9/ -]/g, '').trim())) {
    return { status: 'unknown', confidence: 'high', reason: 'generic-text', metadata: EMPTY_META(raw) };
  }

  // 2) Metadatos estáticos: mismo texto durante demasiado tiempo sin cambios observados
  if (input.sameTitleSince && (input.titleChanges ?? 0) === 0) {
    const age = (input.now.getTime() - Date.parse(input.sameTitleSince)) / 1000;
    if (age > cfg.staticAfterSec) return { status: 'unknown', confidence: 'medium', reason: 'static-metadata', metadata: EMPTY_META(raw) };
  }

  // 3) URLs, contactos, publicidad, slogans
  const stripped = raw.replace(URL_RE, ' ').replace(/\s+/g, ' ').replace(/^[\s\-–—|:]+|[\s\-–—|:]+$/g, '').trim();
  const fs = fold(stripped);
  if (!stripped || isTrivial(fs)) return { status: 'unknown', confidence: 'high', reason: 'url-or-contact', metadata: EMPTY_META(raw) };
  if (PHONE_RE.test(fs)) return { status: 'unknown', confidence: 'high', reason: 'url-or-contact', metadata: EMPTY_META(raw) };
  if (c.ad.test(fs)) return { status: 'unknown', confidence: 'high', reason: 'ad-or-slogan', metadata: EMPTY_META(raw) };

  // 4) Nombre de la emisora como título
  if (looksLikeStationName(stripped, input.stationName, input.stationAliases)) {
    return { status: 'unknown', confidence: 'high', reason: 'station-name', metadata: EMPTY_META(raw) };
  }

  // Número de pista al inicio ("04 - Artista - Tema") no es parte del artista
  const noTrackNo = stripped.replace(NOW_PREFIX_RE, '').replace(/^\(?\d{1,3}\)?\s*[-.)]\s+(?=\S)/, '');
  const parts = noTrackNo.split(SEP_RE).map((p) => p.trim()).filter(Boolean);
  // Con separadores, la palabra clave de programa debe estar en la primera parte (no en el posible título de una canción)
  const programHit = parts.length >= 2 ? c.program.test(fold(parts[0])) || /\b(en vivo con|conduce|conduccion)\b/.test(fs) : c.program.test(fs);
  const programInTail = parts.length >= 2 && !programHit && c.program.test(fs);

  // 5) Transmisión deportiva "Equipo vs Equipo"
  if (VS_RE.test(fs) && parts.length <= 2 && !/\bfeat\b|\bft\b/.test(fs)) {
    const topics = new Set(['deportes', 'futbol', ...matchCategories(stripped, TOPICS)]);
    topics.delete('general');
    return {
      status: 'program', confidence: 'medium', reason: 'sports-match-pattern',
      metadata: { raw, artist: null, track: null, program: stripped, genres: [], topics: [...topics] },
    };
  }

  // 6) Programa: palabras clave de contenido hablado
  if (programInTail && parts.length > 2) {
    return { status: 'unknown', confidence: 'medium', reason: 'ambiguous-program-or-track', metadata: EMPTY_META(raw) };
  }
  if (programInTail && parts.length === 2 && !/\b(radio|fm)\b/.test(fold(parts[0]))) {
    // "Artista - Noticias de ayer": la palabra clave solo aparece en el posible título → ambiguo
    return { status: 'unknown', confidence: 'medium', reason: 'ambiguous-program-or-track', metadata: EMPTY_META(raw) };
  }
  if (programHit) {
    const topics = matchCategories(stripped, TOPICS).filter((t) => t !== 'general');
    return {
      status: 'program', confidence: 'medium', reason: 'program-keywords',
      metadata: { raw, artist: null, track: null, program: stripped, genres: [], topics },
    };
  }

  // 7) Música: "Artista - Título" con validaciones
  if (parts.length === 2) {
    const [a, t] = parts;
    const fa = fold(a);
    const ft = fold(t);
    const bad =
      a.length > 80 || t.length > 120 ||
      isTrivial(fa) || isTrivial(ft) ||
      c.placeholders.has(fa) || c.placeholders.has(ft) || VARIOUS_RE.test(fa) ||
      TIME_RE.test(fa) || TIME_RE.test(ft) ||
      c.schedule.test(fa) || c.schedule.test(ft) ||
      /^\d+$/.test(fa.replace(/\s/g, '')) ||
      looksLikeStationName(a, input.stationName, input.stationAliases) ||
      looksLikeStationName(t, input.stationName, input.stationAliases) ||
      /\b(radio|fm|am)\b/.test(fa) && /\d/.test(fa);
    if (bad) return { status: 'unknown', confidence: 'medium', reason: 'ambiguous-separator-text', metadata: EMPTY_META(raw) };

    const changes = input.titleChanges ?? 0;
    const recent = input.lastChangeAt ? (input.now.getTime() - Date.parse(input.lastChangeAt)) / 1000 <= cfg.recentChangeWindowSec : false;
    const confidence: Confidence = changes >= 1 && recent ? 'high' : 'medium';
    // Género de la pista actual: solo si la fuente lo declara explícitamente
    const genres = st?.genre ? matchCategories(st.genre, GENRES) : [];
    return {
      status: 'music', confidence,
      reason: confidence === 'high' ? 'artist-title-pattern+observed-changes' : 'artist-title-pattern',
      metadata: { raw, artist: a, track: t, program: null, genres, topics: [] },
    };
  }

  // 8) Cualquier otra cosa: no hay evidencia suficiente
  return { status: 'unknown', confidence: 'medium', reason: parts.length > 2 ? 'ambiguous-multi-separator' : 'ambiguous-single-phrase', metadata: EMPTY_META(raw) };
}

/** Calcula la fecha de expiración según el estado. */
export function expiryFor(status: ContentStatus, checkedAt: Date, cfg: ClassifierConfig = CLASSIFIER_CONFIG): string {
  const sec = status === 'music' ? cfg.ttl.musicSec : status === 'program' ? cfg.ttl.programSec : cfg.ttl.unknownSec;
  return new Date(checkedAt.getTime() + sec * 1000).toISOString();
}

/** Estado efectivo en un momento dado: si venció, pasa a desconocido. */
export function effectiveStatus(s: { status: ContentStatus; expiresAt: string } | null | undefined, now: number): { status: ContentStatus; expired: boolean } {
  if (!s) return { status: 'unknown', expired: false };
  const exp = Date.parse(s.expiresAt);
  if (Number.isFinite(exp) && now > exp) return { status: 'unknown', expired: s.status !== 'unknown' };
  return { status: s.status, expired: false };
}
