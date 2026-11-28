import { describe, expect, it } from 'vitest';
import type { Station, StreamInfo } from '../../shared/types.ts';
import { applyFilters, buildViews, EMPTY_FILTERS, type Filters, type View } from '../../src/features/filters/filterLogic.ts';
import { countHiddenFilters } from '../../src/features/filters/filterLogic.ts';
import { isPlayableStation, pickRandomStation, pickUniform, randomPool } from '../../src/features/player/randomStation.ts';
import type { StationStatus, ContentStatus } from '../../shared/types.ts';

const now = Date.parse('2026-11-28T18:00:00Z');
const stream = (p: Partial<StreamInfo> = {}): StreamInfo => ({
  url: p.url ?? (p.https === false ? 'http://a.com/s' : 'https://a.com/s'),
  codec: null, bitrate: null, https: p.https ?? true, cors: null, ok: p.ok ?? true, hls: false,
  httpsUpgrade: p.httpsUpgrade ?? null,
});
const mk = (id: string, p: Partial<Station> = {}): Station => ({
  id, name: id, logo: null, description: null, frequency: null, type: 'fm', city: null, province: null, country: 'AR', website: null,
  genres: [], topics: [], language: null, sources: ['radio-browser'], externalIds: {}, available: true, lastVerifiedAt: null,
  streams: [stream()], ...p,
});
const stt = (id: string, status: ContentStatus): StationStatus => ({
  stationId: id, status, metadata: { raw: null, artist: null, track: null, program: null, genres: [], topics: [] },
  source: 'icy', confidence: 'medium', classificationReason: 'x',
  checkedAt: new Date(now - 60_000).toISOString(), sourceUpdatedAt: null, observedChangeAt: null,
  expiresAt: new Date(now + 20 * 60_000).toISOString(), online: true,
});

const stations = [
  mk('MusicA'),
  mk('MusicB'),
  mk('MusicHttp', { streams: [stream({ https: false, httpsUpgrade: false, ok: true, url: 'http://h.com/s' })] }),
  mk('MusicUpgrade', { streams: [stream({ https: false, httpsUpgrade: true, ok: true, url: 'http://u.com/s' })] }),
  mk('ProgA'),
  mk('Offline', { available: false, streams: [stream({ ok: false })] }),
  mk('UnknownA'),
];
const statuses = new Map<string, StationStatus>([
  ['MusicA', stt('MusicA', 'music')],
  ['MusicB', stt('MusicB', 'music')],
  ['MusicHttp', stt('MusicHttp', 'music')],
  ['MusicUpgrade', stt('MusicUpgrade', 'music')],
  ['ProgA', stt('ProgA', 'program')],
  ['Offline', stt('Offline', 'music')],
  ['UnknownA', stt('UnknownA', 'unknown')],
]);
const views = buildViews(stations, statuses, now);
const ctx = { now, favorites: new Set<string>(), history: {}, showOffline: true, showUnknown: true, maxMetadataAgeMin: 0 };
const filtered = (f: Partial<Filters>) => applyFilters(views, { ...EMPTY_FILTERS, ...f }, ctx);

describe('isPlayableStation', () => {
  it('exige que el stream haya respondido', () => {
    expect(isPlayableStation(mk('x', { available: false, streams: [stream({ ok: false })] }), false)).toBe(false);
    expect(isPlayableStation(mk('x', { available: true, streams: [stream({ ok: true })] }), false)).toBe(true);
  });
  it('en HTTPS solo acepta https nativo o variante verificada', () => {
    const httpOnly = mk('h', { streams: [stream({ https: false, httpsUpgrade: false, url: 'http://h.com/s' })] });
    const upgraded = mk('u', { streams: [stream({ https: false, httpsUpgrade: true, url: 'http://u.com/s' })] });
    const native = mk('s', { streams: [stream({ https: true })] });
    expect(isPlayableStation(httpOnly, true)).toBe(false);
    expect(isPlayableStation(httpOnly, false)).toBe(true);
    expect(isPlayableStation(upgraded, true)).toBe(true);
    expect(isPlayableStation(native, true)).toBe(true);
  });
});

describe('pool al azar respeta el filtro de estado y los demás filtros', () => {
  it('Música: solo musicales que responden; en HTTPS excluye http sin upgrade', () => {
    const music = filtered({ statuses: ['music'] });
    const ids = (vs: View[]) => vs.map((v) => v.station.id).sort();
    expect(ids(randomPool(music, false))).toEqual(['MusicA', 'MusicB', 'MusicHttp', 'MusicUpgrade']);
    expect(ids(randomPool(music, true))).toEqual(['MusicA', 'MusicB', 'MusicUpgrade']);
  });
  it('Programas: solo hablados que responden', () => {
    expect(randomPool(filtered({ statuses: ['program'] }), false).map((v) => v.station.id)).toEqual(['ProgA']);
  });
  it('Música + Programas: cualquiera de los dos', () => {
    const ids = randomPool(filtered({ statuses: ['music', 'program'] }), false).map((v) => v.station.id).sort();
    expect(ids).toEqual(['MusicA', 'MusicB', 'MusicHttp', 'MusicUpgrade', 'ProgA']);
  });
  it('Todas: todos los estados, pero solo las que responden', () => {
    const ids = randomPool(filtered({}), false).map((v) => v.station.id).sort();
    expect(ids).toContain('UnknownA');
    expect(ids).not.toContain('Offline');
  });
  it('respeta otros filtros activos (provincia, etc.)', () => {
    const withProv: View[] = filtered({ statuses: ['music'] }).map((v) => (
      v.station.id === 'MusicA' ? { ...v, station: { ...v.station, province: 'Salta' } } : v
    ));
    const onlySalta = withProv.filter((v) => v.station.province === 'Salta');
    expect(randomPool(onlySalta, false).map((v) => v.station.id)).toEqual(['MusicA']);
  });
  it('evita la emisora anterior si hay otra opción; si es la única, la deja', () => {
    const musicHttps = randomPool(filtered({ statuses: ['music'] }), true);
    const without = randomPool(musicHttps, true, 'MusicA');
    expect(without.map((v) => v.station.id).sort()).toEqual(['MusicB', 'MusicUpgrade']);
    const single = randomPool(filtered({ statuses: ['program'] }), false, 'ProgA');
    expect(single.map((v) => v.station.id)).toEqual(['ProgA']);
  });
});

describe('pickUniform / pickRandomStation', () => {
  it('distribución uniforme según el RNG inyectado', () => {
    const items = ['a', 'b', 'c'];
    expect(pickUniform(items, () => 0)).toBe('a');
    expect(pickUniform(items, () => 0.34)).toBe('b');
    expect(pickUniform(items, () => 0.99)).toBe('c');
    expect(pickUniform([], () => 0)).toBeNull();
  });
  it('elige dentro del pool filtrado', () => {
    const pick = pickRandomStation(filtered({ statuses: ['program'] }), { pageHttps: false, random: () => 0 });
    expect(pick?.station.id).toBe('ProgA');
  });
  it('sin candidatas devuelve null', () => {
    expect(pickRandomStation(filtered({ statuses: ['program'], availableOnly: true, favoritesOnly: true }), { pageHttps: false })).toBeNull();
  });
});

describe('countHiddenFilters', () => {
  it('no cuenta estado, búsqueda, orden ni agrupación', () => {
    expect(countHiddenFilters({ ...EMPTY_FILTERS, statuses: ['music'], query: 'x', sort: 'city', group: 'province' })).toBe(0);
    expect(countHiddenFilters({ ...EMPTY_FILTERS, genres: ['rock-nacional', 'pop'], topics: ['noticias'], provinces: ['Salta'], favoritesOnly: true, maxAgeMin: 15 })).toBe(6);
  });
});
