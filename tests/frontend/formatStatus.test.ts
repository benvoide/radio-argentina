import { describe, expect, it } from 'vitest';
import type { ContentStatus, Station, StationFormat, StationStatus, FormatLabel, FormatConfidence } from '../../shared/types.ts';
import { deriveStationStatus, formatsFromFile, habitualStatus } from '../../shared/formatStatus.ts';
import { applyFilters, buildViews, countByStatus, EMPTY_FILTERS, type Filters } from '../../src/features/filters/filterLogic.ts';
import { randomPool } from '../../src/features/player/randomStation.ts';

const now = Date.parse('2026-11-28T18:00:00Z');

const mk = (id: string, p: Partial<Station> = {}): Station => ({
  id, name: id, logo: null, description: null, frequency: null, type: 'fm', city: null, province: null, country: 'AR', website: null,
  genres: [], topics: [], language: null, streams: [{ url: 'https://a.com/s', codec: null, bitrate: null, https: true, cors: null, ok: true, hls: false }],
  sources: ['radio-browser'], externalIds: {}, available: true, lastVerifiedAt: null, ...p,
});

const stt = (id: string, status: ContentStatus, expiresInMin = 10): StationStatus => ({
  stationId: id, status, metadata: { raw: status === 'music' ? 'A - B' : status === 'program' ? 'Noticias' : null, artist: status === 'music' ? 'A' : null, track: status === 'music' ? 'B' : null, program: status === 'program' ? 'Noticias' : null, genres: [], topics: [] },
  source: 'icy', confidence: 'medium', classificationReason: 'x',
  checkedAt: new Date(now - 2 * 60_000).toISOString(), sourceUpdatedAt: null, observedChangeAt: null,
  expiresAt: new Date(now + expiresInMin * 60_000).toISOString(), online: true,
});

const fmt = (id: string, label: FormatLabel, confidence: FormatConfidence = 'media'): StationFormat => ({
  id, formatLabel: label, confidence, musicProbability: 0.5,
});

describe('habitualStatus', () => {
  it('mapea impresión con evidencia a Música o Programas; sin idea queda Desconocido', () => {
    expect(habitualStatus('solo-musica')).toBe('music');
    expect(habitualStatus('mayormente-musica')).toBe('music');
    expect(habitualStatus('mayormente-hablada')).toBe('program');
    expect(habitualStatus('mixta')).toBe('unknown');
    expect(habitualStatus('desconocido')).toBe('unknown');
    expect(habitualStatus(undefined)).toBe('unknown');
  });
});

describe('deriveStationStatus', () => {
  it('live fresco music/program gana aunque el formato habitual diga otra cosa', () => {
    const liveMusic = deriveStationStatus(stt('a', 'music'), fmt('a', 'mayormente-hablada'), now);
    expect(liveMusic).toEqual({ liveStatus: 'music', expired: false, effective: 'music', statusBasis: 'live' });
    const liveProg = deriveStationStatus(stt('a', 'program'), fmt('a', 'solo-musica'), now);
    expect(liveProg).toEqual({ liveStatus: 'program', expired: false, effective: 'program', statusBasis: 'live' });
  });
  it('live unknown o vencido usa el formato habitual si hay impresión', () => {
    expect(deriveStationStatus(stt('a', 'unknown'), fmt('a', 'mayormente-musica'), now)).toMatchObject({ effective: 'music', statusBasis: 'habitual', liveStatus: 'unknown' });
    expect(deriveStationStatus(stt('a', 'music', -5), fmt('a', 'solo-musica'), now)).toMatchObject({ effective: 'music', statusBasis: 'habitual', liveStatus: 'unknown', expired: true });
    expect(deriveStationStatus(stt('a', 'unknown'), fmt('a', 'mayormente-hablada'), now)).toMatchObject({ effective: 'program', statusBasis: 'habitual' });
    expect(deriveStationStatus(null, fmt('a', 'mayormente-musica'), now)).toMatchObject({ effective: 'music', statusBasis: 'habitual' });
  });
  it('mixta, desconocido o sin dato quedan como Desconocido (none)', () => {
    expect(deriveStationStatus(stt('a', 'unknown'), fmt('a', 'mixta'), now)).toMatchObject({ effective: 'unknown', statusBasis: 'none' });
    expect(deriveStationStatus(stt('a', 'unknown'), fmt('a', 'desconocido'), now)).toMatchObject({ effective: 'unknown', statusBasis: 'none' });
    expect(deriveStationStatus(null, null, now)).toMatchObject({ effective: 'unknown', statusBasis: 'none' });
    expect(deriveStationStatus(stt('a', 'music', -5), null, now)).toMatchObject({ effective: 'unknown', statusBasis: 'none', expired: true });
  });
  it('antigüedad máxima global trata el live como vencido y cae al habitual', () => {
    const d = deriveStationStatus(stt('a', 'music'), fmt('a', 'mayormente-hablada'), now, 1);
    expect(d).toMatchObject({ liveStatus: 'unknown', expired: true, effective: 'program', statusBasis: 'habitual' });
  });
});

describe('formatsFromFile', () => {
  it('acepta arreglo suelto o envoltorio con stations', () => {
    const row = fmt('x', 'solo-musica');
    expect(formatsFromFile([row])).toEqual([row]);
    expect(formatsFromFile({ stations: [row] })).toEqual([row]);
    expect(formatsFromFile(null)).toEqual([]);
  });
});

describe('filtros, conteos y al azar usan effectiveStatus derivado', () => {
  const stations = [
    mk('LiveMusic'),
    mk('HabMusic'),
    mk('HabTalk'),
    mk('Mixed'),
    mk('Unknown'),
    mk('ExpiredToHabit'),
  ];
  const statuses = new Map<string, StationStatus>([
    ['LiveMusic', stt('LiveMusic', 'music')],
    ['HabMusic', stt('HabMusic', 'unknown')],
    ['HabTalk', stt('HabTalk', 'unknown')],
    ['Mixed', stt('Mixed', 'unknown')],
    ['Unknown', stt('Unknown', 'unknown')],
    ['ExpiredToHabit', stt('ExpiredToHabit', 'program', -5)],
  ]);
  const formats = new Map<string, StationFormat>([
    ['LiveMusic', fmt('LiveMusic', 'mayormente-hablada')], // live gana
    ['HabMusic', fmt('HabMusic', 'mayormente-musica')],
    ['HabTalk', fmt('HabTalk', 'mayormente-hablada')],
    ['Mixed', fmt('Mixed', 'mixta')],
    ['Unknown', fmt('Unknown', 'desconocido')],
    ['ExpiredToHabit', fmt('ExpiredToHabit', 'solo-musica')],
  ]);
  const views = buildViews(stations, statuses, now, 0, formats);
  const ctx = { now, favorites: new Set<string>(), history: {}, showOffline: true, showUnknown: true, maxMetadataAgeMin: 0 };
  const run = (f: Partial<Filters>) => applyFilters(views, { ...EMPTY_FILTERS, ...f }, ctx).map((v) => v.station.id).sort();

  it('buildViews expone basis y effective', () => {
    const by = Object.fromEntries(views.map((v) => [v.station.id, { e: v.effective, b: v.statusBasis, live: v.liveStatus }]));
    expect(by.LiveMusic).toEqual({ e: 'music', b: 'live', live: 'music' });
    expect(by.HabMusic).toEqual({ e: 'music', b: 'habitual', live: 'unknown' });
    expect(by.HabTalk).toEqual({ e: 'program', b: 'habitual', live: 'unknown' });
    expect(by.Mixed).toEqual({ e: 'unknown', b: 'none', live: 'unknown' });
    expect(by.Unknown).toEqual({ e: 'unknown', b: 'none', live: 'unknown' });
    expect(by.ExpiredToHabit).toEqual({ e: 'music', b: 'habitual', live: 'unknown' });
  });

  it('conteos y filtros siguen el estado derivado', () => {
    expect(countByStatus(views)).toEqual({ music: 3, program: 1, unknown: 2 });
    expect(run({ statuses: ['music'] })).toEqual(['ExpiredToHabit', 'HabMusic', 'LiveMusic']);
    expect(run({ statuses: ['program'] })).toEqual(['HabTalk']);
    expect(run({ statuses: ['unknown'] })).toEqual(['Mixed', 'Unknown']);
  });

  it('el pool al azar con filtro Música incluye habituales musicales y excluye mixta/desconocido', () => {
    const music = applyFilters(views, { ...EMPTY_FILTERS, statuses: ['music'] }, ctx);
    expect(randomPool(music, false).map((v) => v.station.id).sort()).toEqual(['ExpiredToHabit', 'HabMusic', 'LiveMusic']);
  });
});
