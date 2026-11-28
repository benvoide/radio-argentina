import { describe, expect, it } from 'vitest';
import type { Station, StationStatus, ContentStatus } from '../../shared/types.ts';
import { applyFilters, buildViews, countByStatus, EMPTY_FILTERS, sortViews, type Filters } from '../../src/features/filters/filterLogic.ts';

const now = Date.parse('2026-11-28T18:00:00Z');
const mk = (id: string, p: Partial<Station>): Station => ({
  id, name: id, logo: null, description: null, frequency: null, type: 'fm', city: null, province: null, country: 'AR', website: null,
  genres: [], topics: [], language: null, streams: [], sources: ['radio-browser'], externalIds: {}, available: true, lastVerifiedAt: null, ...p,
});
const stt = (id: string, status: ContentStatus, meta: Partial<StationStatus['metadata']> = {}, expiresInMin = 10): StationStatus => ({
  stationId: id, status, metadata: { raw: null, artist: null, track: null, program: null, genres: [], topics: [], ...meta }, source: 'icy',
  confidence: 'medium', classificationReason: 'x', checkedAt: new Date(now - 2 * 60_000).toISOString(), sourceUpdatedAt: null,
  observedChangeAt: null, expiresAt: new Date(now + expiresInMin * 60_000).toISOString(), online: true,
});

const stations = [
  mk('Rock FM', { genres: ['rock-nacional'], province: 'Buenos Aires', city: 'Bahía Blanca', frequency: '97.5 FM' }),
  mk('Electro', { genres: ['electronica'], province: 'Ciudad Autónoma de Buenos Aires', type: 'online' }),
  mk('AM Política', { topics: ['politica', 'noticias'], province: 'Córdoba', type: 'am', frequency: '790 AM' }),
  mk('Deportiva', { topics: ['deportes'], province: 'Buenos Aires' }),
  mk('Muda', { genres: ['folklore'], province: 'Córdoba', available: false }),
  mk('Vencida', { genres: ['rock-nacional'] }),
];
const statuses = new Map<string, StationStatus>([
  ['Rock FM', stt('Rock FM', 'music', { artist: 'Soda Stereo', track: 'Persiana Americana', raw: 'Soda Stereo - Persiana Americana' })],
  ['Electro', stt('Electro', 'music', { artist: 'Daft Punk', track: 'One More Time' })],
  ['AM Política', stt('AM Política', 'program', { program: 'Análisis político', topics: ['politica'] })],
  ['Deportiva', stt('Deportiva', 'program', { program: 'Boca vs River', topics: ['deportes', 'futbol'] })],
  ['Vencida', stt('Vencida', 'music', { artist: 'X', track: 'Y' }, -5)],
]);
const views = buildViews(stations, statuses, now);
const ctx = { now, favorites: new Set(['Deportiva']), history: { Electro: now - 1000, 'Rock FM': now - 5000 }, showOffline: true, showUnknown: true, maxMetadataAgeMin: 0 };
const run = (f: Partial<Filters>) => applyFilters(views, { ...EMPTY_FILTERS, ...f }, ctx).map((v) => v.station.id).sort();

describe('estado efectivo', () => {
  it('metadatos vencidos pasan a desconocido', () => {
    const v = views.find((x) => x.station.id === 'Vencida')!;
    expect(v.effective).toBe('unknown');
    expect(v.expired).toBe(true);
    expect(countByStatus(views)).toEqual({ music: 2, program: 2, unknown: 2 });
  });
  it('antigüedad máxima global', () => {
    expect(buildViews(stations, statuses, now, 1).filter((v) => v.effective !== 'unknown')).toHaveLength(0);
  });
});

describe('filtros combinados', () => {
  it('Música + Rock nacional', () => expect(run({ statuses: ['music'], genres: ['rock-nacional'] })).toEqual(['Rock FM']));
  it('Programas + Política', () => expect(run({ statuses: ['program'], topics: ['politica'] })).toEqual(['AM Política']));
  it('Música + Programas: géneros a musicales, temáticas a programas', () => {
    expect(run({ statuses: ['music', 'program'], genres: ['electronica'], topics: ['deportes'] })).toEqual(['Deportiva', 'Electro']);
    expect(run({ statuses: ['music', 'program'], topics: ['deportes'] })).toEqual(['Deportiva', 'Electro', 'Rock FM']);
  });
  it('Desconocido + Córdoba', () => expect(run({ statuses: ['unknown'], provinces: ['Córdoba'] })).toEqual(['Muda']));
  it('Programas + Deportes + Favoritas', () => expect(run({ statuses: ['program'], topics: ['deportes'], favoritesOnly: true })).toEqual(['Deportiva']));
  it('Música + Electrónica + CABA', () => expect(run({ statuses: ['music'], genres: ['electronica'], provinces: ['Ciudad Autónoma de Buenos Aires'] })).toEqual(['Electro']));
  it('Desconocido usa géneros habituales', () => expect(run({ statuses: ['unknown'], genres: ['rock-nacional'] })).toEqual(['Vencida']));
  it('OR dentro de una dimensión', () => expect(run({ types: ['am', 'online'] })).toEqual(['AM Política', 'Electro']));
  it('disponibilidad y fuera de línea', () => {
    expect(run({ availableOnly: true })).not.toContain('Muda');
    expect(applyFilters(views, EMPTY_FILTERS, { ...ctx, showOffline: false }).map((v) => v.station.id)).not.toContain('Muda');
  });
  it('ocultar desconocidas', () => {
    expect(applyFilters(views, EMPTY_FILTERS, { ...ctx, showUnknown: false })).toHaveLength(4);
  });
  it('fuente de información', () => expect(run({ sources: ['mammoli-gist'] })).toEqual([]));
});

describe('búsqueda', () => {
  it('ignora mayúsculas y acentos', () => {
    expect(run({ query: 'BAHIA' })).toEqual(['Rock FM']);
    expect(run({ query: 'cordoba' })).toEqual(['AM Política', 'Muda']);
  });
  it('por artista, canción y programa actual', () => {
    expect(run({ query: 'persiana' })).toEqual(['Rock FM']);
    expect(run({ query: 'daft' })).toEqual(['Electro']);
    expect(run({ query: 'boca river' })).toEqual(['Deportiva']);
  });
  it('por frecuencia, género y temática', () => {
    expect(run({ query: '790' })).toEqual(['AM Política']);
    expect(run({ query: 'folklore' })).toEqual(['Muda']);
    expect(run({ query: 'politica' })).toEqual(['AM Política']);
  });
  it('no busca en metadatos vencidos', () => expect(run({ query: 'Y' }).includes('Vencida')).toBe(false));
});

describe('ordenamiento', () => {
  const ids = (f: Partial<Filters>) => sortViews(views, { ...EMPTY_FILTERS, ...f }, ctx).map((v) => v.station.id);
  it('favoritas primero', () => expect(ids({ sort: 'favorites' })[0]).toBe('Deportiva'));
  it('últimas escuchadas', () => expect(ids({ sort: 'recent' }).slice(0, 2)).toEqual(['Electro', 'Rock FM']));
  it('estado actual', () => expect(ids({ sort: 'status' }).slice(0, 2)).toEqual(['Electro', 'Rock FM']));
  it('agrupado por provincia', () => expect(ids({ group: 'province' })[0]).toBe('Deportiva'));
});
