/**
 * Prueba de concepto: reproducción REAL en Chrome headless de una muestra de emisoras.
 * Mide cuántas llegan al evento "playing" del elemento <audio> (sin descargar ni guardar audio:
 * se pausa y se corta la conexión apenas empieza a sonar).
 *
 * Uso: npm run preview (en otra terminal) y luego
 *   node scripts/validation/browser-playback.ts [cantidad=60] [url=http://localhost:4173/]
 * Variables: CHROME_PATH para indicar el ejecutable de Chrome/Chromium.
 */
import path from 'node:path';
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import type { StationsFile } from '../../shared/types.ts';
import { playbackCandidates } from '../../src/features/player/candidates.ts';
import { DATA_DIR, ROOT, readJson, writeJson, log } from '../lib/io.ts';

const N = Number(process.argv[2] ?? 60);
const PAGE = process.argv[3] ?? 'http://localhost:4173/';
const CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter((x): x is string => !!x && fs.existsSync(x));

const data = readJson<StationsFile | null>(path.join(DATA_DIR, 'stations.json'), null);
if (!data) throw new Error('Falta stations.json');

// Muestra determinística (semilla fija) entre TODAS las emisoras, para no sesgar el resultado
let seed = 42;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pool = [...data.stations];
for (let i = pool.length - 1; i > 0; i--) {
  const j = Math.floor(rnd() * (i + 1));
  [pool[i], pool[j]] = [pool[j], pool[i]];
}
const sample = pool.slice(0, N);

const browser = await chromium.launch({ executablePath: CANDIDATES[0], headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const page = await browser.newPage();
await page.goto(PAGE);

interface Res { id: string; name: string; url: string | null; httpsPage: boolean; playing: boolean; ms: number; error: string | null }
const results: Res[] = [];
for (const st of sample) {
  const cands = playbackCandidates(st, true);
  const c = cands[0] ?? null;
  if (!c) {
    results.push({ id: st.id, name: st.name, url: null, httpsPage: false, playing: false, ms: 0, error: 'sin-streams' });
    continue;
  }
  const r = await page.evaluate(async ({ url, hls }) => {
    const t0 = performance.now();
    const a = new Audio();
    a.muted = true;
    a.preload = 'none';
    const out = await new Promise<{ playing: boolean; error: string | null }>((resolve) => {
      const done = (playing: boolean, error: string | null) => resolve({ playing, error });
      const timer = setTimeout(() => done(false, 'timeout-12s'), 12_000);
      a.addEventListener('playing', () => { clearTimeout(timer); done(true, null); }, { once: true });
      a.addEventListener('error', () => { clearTimeout(timer); done(false, `media-error-${a.error?.code ?? '?'}`); }, { once: true });
      if (hls && !a.canPlayType('application/vnd.apple.mpegurl')) {
        clearTimeout(timer);
        done(false, 'hls-requiere-hls.js');
        return;
      }
      a.src = url;
      a.play().catch((e: Error) => { clearTimeout(timer); done(false, `play-${e.name}`); });
    });
    a.pause();
    a.removeAttribute('src');
    a.load();
    return { ...out, ms: Math.round(performance.now() - t0) };
  }, c);
  results.push({ id: st.id, name: st.name, url: c.url, httpsPage: c.url.startsWith('https:'), ...r });
  log(`${r.playing ? 'OK ' : 'NO '} ${st.name} ${r.error ?? ''} ${r.ms} ms`);
}
await browser.close();

const playing = results.filter((r) => r.playing);
const summary = {
  at: new Date().toISOString(),
  page: PAGE,
  sample: results.length,
  playing: playing.length,
  playingPct: +(100 * playing.length / results.length).toFixed(1),
  playingViaHttps: playing.filter((r) => r.httpsPage).length,
  playingViaHttpsPct: +(100 * playing.filter((r) => r.httpsPage).length / results.length).toFixed(1),
  medianStartMs: playing.map((r) => r.ms).sort((a, b) => a - b)[Math.floor(playing.length / 2)] ?? null,
  note: 'HLS se prueba aparte (en la app se usa hls.js). "ViaHttps" = el stream elegido es HTTPS, reproducible desde GitHub Pages.',
  results,
};
writeJson(path.join(ROOT, 'research', 'poc-playback.json'), summary, true);
log(`Reproducción real: ${summary.playing}/${summary.sample} (${summary.playingPct}%), vía HTTPS: ${summary.playingViaHttpsPct}%`);
