/**
 * Fase 2 — Catálogo: ejecuta los recolectores habilitados, normaliza, deduplica y genera public/data/stations.json.
 * Ante el fallo de una fuente conserva las emisoras que esa fuente aportaba en el catálogo anterior.
 */
import path from 'node:path';
import type { Station, StationsFile } from '../shared/types.ts';
import { dedupe, streamKey } from '../shared/dedupe.ts';
import { enabledSources } from './collectors/index.ts';
import { DATA_DIR, readJson, writeJson, log } from './lib/io.ts';
import { writeManifest } from './publishing/manifest.ts';

const file = path.join(DATA_DIR, 'stations.json');
const previous = readJson<StationsFile | null>(file, null);
const now = new Date();

const sourcesReport: StationsFile['sources'] = [];
const all: Station[] = [];
const failed = new Set<string>();

for (const { collector, enabled } of enabledSources()) {
  if (!enabled) {
    sourcesReport.push({ id: collector.id, name: collector.name, enabled: false, count: 0, error: collector.disabledReason ?? 'deshabilitada', license: collector.license });
    continue;
  }
  const t0 = Date.now();
  try {
    const list = await collector.fetchStations({ now, log });
    all.push(...list);
    sourcesReport.push({ id: collector.id, name: collector.name, enabled: true, count: list.length, error: null, license: collector.license });
    log(`${collector.id}: ${list.length} emisoras normalizadas en ${Date.now() - t0} ms`);
  } catch (e) {
    failed.add(collector.id);
    sourcesReport.push({ id: collector.id, name: collector.name, enabled: true, count: 0, error: (e as Error).message, license: collector.license });
    log(`${collector.id}: ERROR ${(e as Error).message} — se conservan sus emisoras previas`);
  }
}

if (previous && failed.size) {
  for (const s of previous.stations) if (s.sources.some((src) => failed.has(src))) all.push(s);
}

if (!all.length) {
  log('Ninguna fuente devolvió emisoras; se conserva el catálogo anterior sin cambios.');
  process.exit(previous ? 0 : 1);
}

const { stations, merges } = dedupe(all);
log(`dedupe: ${all.length} → ${stations.length} (${merges.length} fusiones)`);

// IDs estables y datos de verificación previos
if (previous) {
  const byExt = new Map<string, Station>();
  const byStream = new Map<string, Station>();
  for (const p of previous.stations) {
    for (const [k, v] of Object.entries(p.externalIds)) byExt.set(`${k}:${v}`, p);
    for (const s of p.streams) byStream.set(streamKey(s.url), p);
  }
  for (const s of stations) {
    const prev = Object.entries(s.externalIds).map(([k, v]) => byExt.get(`${k}:${v}`)).find(Boolean) ?? s.streams.map((x) => byStream.get(streamKey(x.url))).find(Boolean);
    if (!prev) continue;
    s.id = prev.id;
    s.available = prev.available;
    s.lastVerifiedAt = prev.lastVerifiedAt;
    const prevStreams = new Map(prev.streams.map((x) => [streamKey(x.url), x]));
    s.streams = s.streams.map((x) => {
      const p = prevStreams.get(streamKey(x.url));
      return p ? { ...x, ...p, url: p.url } : x;
    });
    // streams resueltos durante la verificación anterior que no están en las fuentes
    for (const p of prev.streams) if (!s.streams.some((x) => streamKey(x.url) === streamKey(p.url))) s.streams.push(p);
  }
}

// IDs únicos garantizados
const seen = new Set<string>();
for (const s of stations) {
  let id = s.id;
  let n = 2;
  while (seen.has(id)) id = `${s.id}-${n++}`;
  s.id = id;
  seen.add(id);
}

stations.sort((a, b) => a.name.localeCompare(b.name, 'es'));
const out: StationsFile = { generatedAt: now.toISOString(), count: stations.length, sources: sourcesReport, stations };
writeJson(file, out);
writeJson(path.join(DATA_DIR, '..', '..', 'research', 'dedupe-merges.json'), merges, true);
log(`stations.json: ${stations.length} emisoras; con provincia: ${stations.filter((s) => s.province).length}`);
writeManifest();
