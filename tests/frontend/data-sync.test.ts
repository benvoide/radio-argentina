import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DataManifest, StationFormat, StationsFile, StatusFile } from '../../shared/types.ts';
import { kv, KEYS } from '../../src/storage/db.ts';
import { loadCached, shouldFetchFile, syncData, type LoadedData } from '../../src/services/data.ts';

const manifest: DataManifest = {
  app: 'radio-argentina',
  catalogVersion: 'aaa',
  statusVersion: 'bbb',
  generatedAt: '2026-11-28T22:25:00.000Z',
  catalogGeneratedAt: '2026-11-28T21:42:00.000Z',
  statusGeneratedAt: '2026-11-28T22:24:00.000Z',
  stationCount: 1,
  files: {
    'stations.json': { sha256: 'sta-hash', bytes: 10 },
    'status.json': { sha256: 'sts-hash', bytes: 10 },
    'metadata-capabilities.json': { sha256: 'cap-hash', bytes: 10 },
    'station-format.json': { sha256: 'fmt-hash', bytes: 10 },
  },
};

const stations: StationsFile = {
  generatedAt: '2026-11-28T21:42:00.000Z',
  count: 1,
  sources: [],
  stations: [],
};

const status: StatusFile = {
  generatedAt: '2026-11-28T22:24:00.000Z',
  ttl: { musicSec: 1200, programSec: 3600, unknownSec: 900 },
  statuses: [],
};

const caps = { generatedAt: '', capabilities: [] };
const formats: StationFormat[] = [
  { id: 'ar-1', formatLabel: 'mayormente-musica', confidence: 'media', musicProbability: 0.8 },
];

const files: Record<string, unknown> = {
  'manifest.json': manifest,
  'stations.json': stations,
  'status.json': status,
  'metadata-capabilities.json': caps,
  'station-format.json': formats,
};

let fetched: string[] = [];

function fileOf(input: RequestInfo | URL): string {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  return url.split('?')[0].split('/').pop() ?? url;
}

beforeEach(async () => {
  fetched = [];
  await kv.clear();
  vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
    const name = fileOf(input);
    fetched.push(name);
    const body = files[name];
    if (body === undefined) return new Response(`missing ${name}`, { status: 404 });
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const cachedWithManifestButNoFormats = (): LoadedData => ({
  manifest,
  stations,
  status,
  caps,
  formats: [],
  fromCache: true,
  error: null,
});

describe('shouldFetchFile', () => {
  it('pide el archivo si la caché no tiene el payload, aunque el hash del manifest ya coincida', () => {
    expect(shouldFetchFile('station-format.json', manifest, manifest, false)).toBe(true);
    expect(shouldFetchFile('station-format.json', manifest, manifest, true)).toBe(false);
  });
  it('pide el archivo si el hash cambió o no hay manifest previo', () => {
    const older = { ...manifest, files: { ...manifest.files, 'station-format.json': { sha256: 'old', bytes: 1 } } };
    expect(shouldFetchFile('station-format.json', older, manifest, true)).toBe(true);
    expect(shouldFetchFile('station-format.json', undefined, manifest, true)).toBe(true);
    const without = { ...manifest, files: { ...manifest.files } };
    delete without.files['station-format.json'];
    expect(shouldFetchFile('station-format.json', without, manifest, true)).toBe(true);
  });
});

describe('syncData: station-format no se saltea si falta en IndexedDB', () => {
  it('descarga station-format.json cuando el manifest cacheado ya tiene el hash pero formats está vacío', async () => {
    // Simula: un visitante guardó el manifest nuevo con un bundle viejo (o un fetch de formatos fallido).
    await kv.set(KEYS.manifest, manifest);
    await kv.set(KEYS.stations, stations);
    await kv.set(KEYS.status, status);
    await kv.set(KEYS.caps, caps);
    const cached = await loadCached();
    expect(cached?.formats).toEqual([]);
    expect(cached?.manifest?.files['station-format.json']?.sha256).toBe('fmt-hash');

    const loaded = await syncData(cachedWithManifestButNoFormats());
    expect(fetched).toContain('station-format.json');
    expect(loaded.formats).toEqual(formats);
    expect(await kv.get<StationFormat[]>(KEYS.formats)).toEqual(formats);
  });

  it('no vuelve a bajar station-format.json si la caché ya tiene el payload y el hash no cambió', async () => {
    const cached: LoadedData = { ...cachedWithManifestButNoFormats(), formats };
    const loaded = await syncData(cached);
    expect(fetched).toContain('manifest.json');
    expect(fetched).not.toContain('station-format.json');
    expect(loaded.formats).toEqual(formats);
  });

  it('en una carga sin caché descarga todos los archivos, incluido station-format.json', async () => {
    const loaded = await syncData(null);
    expect(fetched).toEqual(expect.arrayContaining(['manifest.json', 'stations.json', 'status.json', 'metadata-capabilities.json', 'station-format.json']));
    expect(loaded.formats).toEqual(formats);
  });
});
