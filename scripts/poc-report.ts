/**
 * Genera docs/POC.md con los resultados REALES medidos por verify-streams, update-metadata y
 * browser-playback (archivos research/poc-*.json). No contiene números escritos a mano.
 */
import path from 'node:path';
import fs from 'node:fs';
import type { StationsFile, StatusFile, CapabilitiesFile } from '../shared/types.ts';
import { PROVINCES } from '../shared/provinces.ts';
import { DATA_DIR, ROOT, readJson, log } from './lib/io.ts';

const R = (f: string) => path.join(ROOT, 'research', f);
const stations = readJson<StationsFile | null>(path.join(DATA_DIR, 'stations.json'), null)!;
const status = readJson<StatusFile | null>(path.join(DATA_DIR, 'status.json'), null);
const caps = readJson<CapabilitiesFile | null>(path.join(DATA_DIR, 'metadata-capabilities.json'), null);
const verify = readJson<{ at: string; durationMs: number; origin: string; timeoutMs: number; probes: { ok: boolean; https: boolean; httpsUpgrade: boolean | null; cors: boolean | null; icy: boolean; icyTitle: boolean; server: string | null; error: string | null; ms: number; ttfbMs: number | null; playlist: string | null }[] } | null>(R('poc-verify.json'), null);
const runs = readJson<{ at: string; durationMs: number; requests: number; due: number; distribution: Record<string, number>; metrics: { method: string; ok: boolean; hasText: boolean; ms: number; error: string | null }[] }[]>(R('poc-metadata-runs.json'), []);
const playback = readJson<{ at: string; sample: number; playing: number; playingPct: number; playingViaHttps: number; playingViaHttpsPct: number; medianStartMs: number | null; results: { id: string; error: string | null; playing: boolean }[] } | null>(R('poc-playback.json'), null);
const merges = readJson<unknown[]>(R('dedupe-merges.json'), []);

const pct = (a: number, b: number) => (b ? `${((100 * a) / b).toFixed(1)} %` : 'n/d');
const q = (xs: number[], p: number) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : 0;
};
const count = <T,>(xs: T[], f: (x: T) => string) => xs.reduce<Record<string, number>>((a, x) => ((a[f(x)] = (a[f(x)] ?? 0) + 1), a), {});
const table = (o: Record<string, number>, total?: number) =>
  Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `| ${k} | ${v}${total ? ` | ${pct(v, total)}` : ''} |`).join('\n');

const S = stations.stations;
const L: string[] = [];
L.push('# Resultados reales de la prueba de concepto (Fase 1)', '');
L.push(`Generado automáticamente por \`npm run poc\` el ${new Date().toISOString()}. Todos los números salen de mediciones guardadas en \`research/\`.`, '');
L.push('## Catálogo', '');
L.push(`- Emisoras únicas: **${S.length}** (catálogo generado ${stations.generatedAt}).`);
L.push(`- Fusiones por deduplicación: ${merges.length}.`);
for (const s of stations.sources) L.push(`- Fuente \`${s.id}\`: ${s.enabled ? (s.error ? `ERROR (${s.error})` : `${s.count} registros`) : 'deshabilitada'}.`);
const byType = count(S, (s) => s.type);
L.push(`- Tipo: AM ${byType.am ?? 0}, FM ${byType.fm ?? 0}, online/sin frecuencia identificada ${byType.online ?? 0}.`);
const withProv = S.filter((s) => s.province).length;
const provCount = count(S.filter((s) => s.province), (s) => s.province!);
L.push(`- Con provincia conocida: ${withProv} (${pct(withProv, S.length)}); con localidad: ${S.filter((s) => s.city).length}.`);
L.push(`- Provincias cubiertas: ${Object.keys(provCount).length} de 24 (23 provincias + CABA). Sin emisoras: ${PROVINCES.filter((p) => !provCount[p]).join(', ') || 'ninguna'}.`, '');
L.push('| Provincia | Emisoras |', '|---|---|', table(provCount), '');

if (verify) {
  const P = verify.probes;
  const ok = P.filter((p) => p.ok);
  const stOk = S.filter((s) => s.available === true);
  const stHttps = S.filter((s) => s.streams.some((x) => x.ok && (x.https || x.httpsUpgrade)));
  const stCors = S.filter((s) => s.streams.some((x) => x.ok && x.cors));
  L.push('## Verificación de streams', '');
  L.push(`Medición del ${verify.at} (duración ${(verify.durationMs / 1000).toFixed(0)} s, timeout ${verify.timeoutMs} ms, Origin de prueba ${verify.origin}).`, '');
  L.push(`- Streams probados: ${P.length}; responden con audio: ${ok.length} (${pct(ok.length, P.length)}).`);
  L.push(`- Emisoras con al menos un stream disponible: **${stOk.length} / ${S.length} (${pct(stOk.length, S.length)})**.`);
  L.push(`- Emisoras reproducibles desde una página HTTPS (stream https o http con variante https verificada): **${stHttps.length} (${pct(stHttps.length, stOk.length)} de las disponibles)**.`);
  L.push(`  - Streams OK nativos https: ${ok.filter((p) => p.https).length}; http con variante https: ${ok.filter((p) => !p.https && p.httpsUpgrade).length}; solo http: ${ok.filter((p) => !p.https && !p.httpsUpgrade).length}.`);
  L.push(`- CORS (Access-Control-Allow-Origin en el stream): ${ok.filter((p) => p.cors).length} streams (${pct(ok.filter((p) => p.cors).length, ok.length)} de los OK); emisoras: ${stCors.length}.`);
  L.push(`- Soporte ICY (icy-metaint): ${ok.filter((p) => p.icy).length} (${pct(ok.filter((p) => p.icy).length, ok.length)} de los OK); con StreamTitle no vacío en el primer bloque: ${ok.filter((p) => p.icyTitle).length}.`);
  L.push(`- Servidores: ${Object.entries(count(ok, (p) => p.server ?? 'n/d')).map(([k, v]) => `${k} ${v}`).join(', ')}.`);
  L.push(`- Playlists encontradas: ${Object.entries(count(P.filter((p) => p.playlist), (p) => p.playlist!)).map(([k, v]) => `${k} ${v}`).join(', ') || 'ninguna'}.`);
  L.push(`- Tiempo hasta el primer byte (OK): mediana ${q(ok.map((p) => p.ttfbMs ?? 0), 0.5)} ms, p90 ${q(ok.map((p) => p.ttfbMs ?? 0), 0.9)} ms. Tiempo total por sonda (incluye leer hasta el bloque ICY): mediana ${q(ok.map((p) => p.ms), 0.5)} ms, p90 ${q(ok.map((p) => p.ms), 0.9)} ms.`, '');
  L.push('Errores más frecuentes:', '', '| Error | Streams |', '|---|---|', table(count(P.filter((p) => !p.ok), (p) => p.error ?? 'otro')), '');
}

if (runs.length) {
  L.push('## Metadatos y clasificación', '');
  for (const r of runs) {
    const M = r.metrics;
    const withText = M.filter((m) => m.hasText).length;
    L.push(`### Corrida ${r.at}`, '');
    L.push(`- Emisoras consultadas: ${r.due}; peticiones HTTP: ${r.requests}; duración: ${(r.durationMs / 1000).toFixed(0)} s.`);
    L.push(`- Con texto de metadatos (cualquier método): ${withText} (${pct(withText, r.due)}).`);
    L.push(`- Métodos: ${Object.entries(count(M, (m) => `${m.method}${m.ok ? '' : ' (error)'}`)).map(([k, v]) => `${k} ${v}`).join(', ')}.`);
    L.push(`- Clasificación: ${Object.entries(r.distribution).map(([k, v]) => `${k} ${v} (${pct(v, r.due)})`).join(', ')}.`);
    const useful = (r.distribution.music ?? 0) + (r.distribution.program ?? 0);
    L.push(`- **Metadatos útiles (música o programa): ${useful} (${pct(useful, r.due)} de las consultadas)**.`, '');
  }
  if (status) {
    L.push('Motivos de clasificación (estado publicado actual):', '', '| Motivo | Emisoras |', '|---|---|', table(count(status.statuses, (s) => s.classificationReason.replace(/^fetch-error:.*/, 'fetch-error'))), '');
    L.push('Confianza de las clasificaciones música/programa:', '', '| Estado/confianza | Emisoras |', '|---|---|', table(count(status.statuses.filter((s) => s.status !== 'unknown'), (s) => `${s.status}/${s.confidence}`)), '');
  }
  const last = runs.at(-1)!;
  L.push('### Volumen de peticiones', '');
  L.push(`Con la caché adaptativa, la última corrida consultó ${last.due} emisoras con ${last.requests} peticiones. Si cada corrida de 15 min consultara todo, serían ~${last.requests * 96} peticiones/día; en la práctica la caché (TTL por emisora, backoff y reintento diario para emisoras sin metadatos) reduce ese número (ver \`nextCheckAt\` en metadata-capabilities.json).`, '');
}
if (caps?.servers) {
  const sv = Object.values(caps.servers);
  const js = sv.filter((s) => s.statusJson);
  L.push('### Endpoints compartidos por servidor', '');
  L.push(`- Servidores Icecast con status-json accesible: ${js.length}; de ellos con CORS abierto (consultables desde el navegador): ${js.filter((s) => s.cors).length}.`);
  L.push(`- SHOUTcast v2 (/stats json): ${sv.filter((s) => s.shoutcastJson).length}; SHOUTcast v1 (/7.html): ${sv.filter((s) => s.shoutcast7).length}.`);
  L.push(`- Emisoras con actualización directa desde el navegador (browserMetadataUrl): ${caps.capabilities.filter((c) => c.browserMetadataUrl).length}.`, '');
}
if (playback) {
  L.push('## Reproducción real en navegador (Chrome headless)', '');
  L.push(`Medición del ${playback.at}: muestra aleatoria (semilla fija) de ${playback.sample} emisoras de todo el catálogo; éxito = el elemento <audio> llega al evento "playing".`, '');
  L.push(`- Reproducen: **${playback.playing}/${playback.sample} (${playback.playingPct} %)**.`);
  L.push(`- Reproducen con un stream HTTPS (válido en GitHub Pages): **${playback.playingViaHttps}/${playback.sample} (${playback.playingViaHttpsPct} %)**.`);
  const avail = new Set(S.filter((s) => s.available === true).map((s) => s.id));
  const inAvail = playback.results.filter((r) => avail.has(r.id));
  L.push(`- Entre las emisoras de la muestra marcadas como disponibles por la verificación: ${inAvail.filter((r) => r.playing).length}/${inAvail.length} (${pct(inAvail.filter((r) => r.playing).length, inAvail.length)}).`);
  L.push(`- Mediana hasta empezar a sonar: ${playback.medianStartMs ?? 'n/d'} ms.`);
  L.push(`- Fallos: ${Object.entries(count(playback.results.filter((r) => !r.playing), (r) => r.error ?? 'otro')).map(([k, v]) => `${k} ${v}`).join(', ')}.`, '');
}
fs.writeFileSync(path.join(ROOT, 'docs', 'POC.md'), L.join('\n') + '\n');
log('docs/POC.md generado');
