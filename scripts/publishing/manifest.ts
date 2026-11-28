import path from 'node:path';
import fs from 'node:fs';
import type { DataManifest, StationsFile, StatusFile } from '../../shared/types.ts';
import { DATA_DIR, readJson, sha256File, writeJson } from '../lib/io.ts';

/** Regenera manifest.json con versiones y hashes, para que el cliente no descargue archivos sin cambios. */
export function writeManifest(): DataManifest {
  const files: DataManifest['files'] = {};
  for (const f of ['stations.json', 'status.json', 'metadata-capabilities.json', 'station-format.json']) {
    const p = path.join(DATA_DIR, f);
    if (fs.existsSync(p)) files[f] = sha256File(p);
  }
  const st = readJson<StationsFile | null>(path.join(DATA_DIR, 'stations.json'), null);
  const ss = readJson<StatusFile | null>(path.join(DATA_DIR, 'status.json'), null);
  const m: DataManifest = {
    app: 'radio-argentina',
    catalogVersion: files['stations.json']?.sha256.slice(0, 12) ?? 'none',
    statusVersion: files['status.json']?.sha256.slice(0, 12) ?? 'none',
    generatedAt: new Date().toISOString(),
    catalogGeneratedAt: st?.generatedAt ?? '',
    statusGeneratedAt: ss?.generatedAt ?? '',
    stationCount: st?.count ?? 0,
    files,
  };
  writeJson(path.join(DATA_DIR, 'manifest.json'), m, true);
  return m;
}
