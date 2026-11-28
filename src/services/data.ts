import type { DataManifest, StationsFile, StatusFile, CapabilitiesFile, StationFormat, StationFormatFile } from '../../shared/types.ts';
import { formatsFromFile } from '../../shared/formatStatus.ts';
import { DATA_BASE_URL } from '../config/app.ts';
import { kv, KEYS } from '../storage/db.ts';

export interface LoadedData {
  manifest: DataManifest | null;
  stations: StationsFile;
  status: StatusFile;
  caps: CapabilitiesFile;
  formats: StationFormat[];
  fromCache: boolean;
  error: string | null;
}

const LOCAL_DATA_URL = `${import.meta.env.BASE_URL}data/`;
const EMPTY_STATUS: StatusFile = { generatedAt: '', ttl: { musicSec: 0, programSec: 0, unknownSec: 0 }, statuses: [] };
const EMPTY_CAPS: CapabilitiesFile = { generatedAt: '', capabilities: [] };

/** Lee de la fuente de datos configurada; si falla, usa la instantánea publicada junto a la app. */
async function getJson<T>(file: string, signal?: AbortSignal): Promise<T> {
  const bases = DATA_BASE_URL === LOCAL_DATA_URL ? [DATA_BASE_URL] : [DATA_BASE_URL, LOCAL_DATA_URL];
  let last: unknown = null;
  for (const base of bases) {
    try {
      const r = await fetch(`${base}${file}`, { cache: 'no-cache', signal });
      if (!r.ok) throw new Error(`${file}: HTTP ${r.status}`);
      return (await r.json()) as T;
    } catch (e) {
      if (signal?.aborted) throw e;
      last = e;
    }
  }
  throw last instanceof Error ? last : new Error(String(last));
}

async function getFormats(signal?: AbortSignal): Promise<StationFormat[]> {
  return formatsFromFile(await getJson<StationFormatFile>('station-format.json', signal));
}

/** ¿Hay que bajar este archivo? Hash distinto, o el payload todavía no está en caché. */
export function shouldFetchFile(
  file: string,
  prev: DataManifest | null | undefined,
  next: DataManifest,
  cachedPresent: boolean,
): boolean {
  if (!cachedPresent) return true;
  if (!prev) return true;
  return prev.files[file]?.sha256 !== next.files[file]?.sha256;
}

const hasItems = (arr: unknown): boolean => Array.isArray(arr) && arr.length > 0;

/** Devuelve primero lo que haya en caché local (rápido) para pintar de inmediato. */
export async function loadCached(): Promise<LoadedData | null> {
  const [manifest, stations, status, caps, formats] = await Promise.all([
    kv.get<DataManifest>(KEYS.manifest),
    kv.get<StationsFile>(KEYS.stations),
    kv.get<StatusFile>(KEYS.status),
    kv.get<CapabilitiesFile>(KEYS.caps),
    kv.get<StationFormat[]>(KEYS.formats),
  ]);
  if (!stations) return null;
  return {
    manifest: manifest ?? null,
    stations,
    status: status ?? EMPTY_STATUS,
    caps: caps ?? EMPTY_CAPS,
    formats: formats ?? [],
    fromCache: true,
    error: null,
  };
}

/**
 * Sincroniza con el servidor usando manifest.json: solo descarga los archivos cuyo hash cambió
 * (o los que la caché local todavía no tiene, p. ej. station-format.json tras un manifest ya guardado).
 * Ante error de red usa la caché local.
 */
export async function syncData(cached: LoadedData | null, signal?: AbortSignal): Promise<LoadedData> {
  try {
    const manifest = await getJson<DataManifest>('manifest.json', signal);
    const prev = cached?.manifest;
    const need = (f: string, present: boolean) => shouldFetchFile(f, prev, manifest, present);
    const needStations = need('stations.json', !!cached?.stations);
    const needStatus = need('status.json', !!cached?.status);
    const needCaps = need('metadata-capabilities.json', !!cached?.caps);
    const needFormats = need('station-format.json', hasItems(cached?.formats));
    const [stations, status, caps, formats] = await Promise.all([
      needStations ? getJson<StationsFile>('stations.json', signal) : Promise.resolve(cached!.stations),
      needStatus ? getJson<StatusFile>('status.json', signal) : Promise.resolve(cached!.status),
      needCaps ? getJson<CapabilitiesFile>('metadata-capabilities.json', signal) : Promise.resolve(cached!.caps),
      needFormats
        ? getFormats(signal).catch((e) => {
            if (signal?.aborted) throw e;
            return cached?.formats ?? [];
          })
        : Promise.resolve(cached!.formats ?? []),
    ]);
    void Promise.all([
      kv.set(KEYS.manifest, manifest),
      needStations && kv.set(KEYS.stations, stations),
      needStatus && kv.set(KEYS.status, status),
      needCaps && kv.set(KEYS.caps, caps),
      needFormats && hasItems(formats) && kv.set(KEYS.formats, formats),
    ]);
    return { manifest, stations, status, caps, formats, fromCache: false, error: null };
  } catch (e) {
    if (cached) return { ...cached, formats: cached.formats ?? [], error: (e as Error).message };
    throw e;
  }
}
