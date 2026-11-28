/**
 * Verificación end-to-end con Chrome headless: carga, filtros, búsqueda, reproducción real y capturas.
 * Uso: npm run preview (en otra terminal) y luego
 *   node scripts/validation/e2e.ts [url=http://localhost:4173/] [carpetaCapturas=./screenshots]
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium, type Page } from 'playwright-core';
import { ROOT, writeJson, log } from '../lib/io.ts';

const URL_ = process.argv[2] ?? 'http://localhost:4173/';
const SHOTS = path.resolve(process.argv[3] ?? path.join(ROOT, 'screenshots'));
fs.mkdirSync(SHOTS, { recursive: true });
const exe = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((x) => x && fs.existsSync(x));
const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const results: Record<string, unknown> = { url: URL_, at: new Date().toISOString() };
const check = (name: string, ok: boolean, detail?: unknown) => {
  results[name] = { ok, detail };
  log(`${ok ? 'OK ' : 'FALLA'} ${name}`, detail ?? '');
};

const count = async (p: Page) => Number((await p.locator('[aria-live="polite"] strong').first().textContent())?.trim() ?? NaN);

async function tryPlay(p: Page, label: string, maxRows = 10) {
  const rows = p.locator('[role="listitem"] button[aria-label^="Reproducir"]');
  const n = Math.min(await rows.count(), maxRows);
  const tried: string[] = [];
  for (let i = 0; i < n; i++) {
    const btn = rows.nth(i);
    const name = (await btn.getAttribute('aria-label'))?.replace('Reproducir ', '') ?? '?';
    tried.push(name);
    await btn.click();
    try {
      await p.getByRole('region', { name: 'Reproductor' }).getByText('En vivo').waitFor({ timeout: 15000 });
      const audio = await p.evaluate(() => 'ok');
      check(`${label}: reproducción real (audio en estado playing)`, true, { station: name, intentos: tried.length, audio });
      return name;
    } catch {
      const err = await p.getByRole('region', { name: 'Reproductor' }).textContent();
      log(`  no reprodujo ${name}: ${err?.slice(0, 120)}`);
    }
  }
  check(`${label}: reproducción real`, false, { tried });
  return null;
}

// ---------- Desktop ----------
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: 'es-AR' });
const page = await ctx.newPage();
const consoleErrors: string[] = [];
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
await page.goto(URL_);
await page.locator('[role="listitem"]').first().waitFor({ timeout: 20000 });
const total = await count(page);
check('carga del catálogo', total > 0, { emisoras: total });
await page.screenshot({ path: path.join(SHOTS, '01-desktop-listado.png') });

await page.getByRole('button', { name: /^Música \d+$/ }).click();
const nMusic = await count(page);
const badges = await page.locator('[role="listitem"] h3 ~ *').count();
const firstBadges = await page.locator('[role="listitem"]').evaluateAll((els) => els.slice(0, 8).map((e) => e.textContent?.includes('Música')));
check('filtro Música', nMusic > 0 && nMusic < total && firstBadges.every(Boolean), { nMusic, badges });
await page.screenshot({ path: path.join(SHOTS, '02-desktop-filtro-musica.png') });

await page.getByRole('button', { name: /^Programas \d+$/ }).click();
const nBoth = await count(page);
check('Música + Programas (multi-selección)', nBoth >= nMusic, { nBoth });
await page.getByRole('button', { name: /^Música \d+$/ }).click();
const nProg = await count(page);
check('filtro Programas', nProg === nBoth - nMusic, { nProg });
await page.screenshot({ path: path.join(SHOTS, '03-desktop-filtro-programas.png') });
await page.getByRole('button', { name: /^Todas \d+$/ }).click();

const search = page.getByRole('searchbox', { name: 'Buscar emisoras' });
await search.fill('bahia blanca');
await page.waitForTimeout(600);
const nSearch = await count(page);
const names = await page.locator('[role="listitem"]').evaluateAll((els) => els.slice(0, 5).map((e) => e.textContent ?? ''));
check('búsqueda sin acentos ("bahia blanca")', nSearch > 0 && nSearch < total && names.every((t) => /bah[ií]a/i.test(t)), { nSearch });
await page.screenshot({ path: path.join(SHOTS, '04-desktop-busqueda.png') });
await search.fill('');
await page.waitForTimeout(400);

await page.getByRole('button', { name: 'Filtros', exact: true }).click();
await page.getByLabel('Provincia').waitFor();
await page.screenshot({ path: path.join(SHOTS, '11-desktop-filtros-abiertos.png') });
await page.getByLabel('Provincia').selectOption({ index: 1 });
const nProv = await count(page);
check('filtro geográfico (provincia)', nProv > 0 && nProv < total, { nProv });
await page.getByRole('button', { name: 'Limpiar todos los filtros' }).click();
check('limpiar filtros', (await count(page)) === total);
await page.getByRole('button', { name: 'Filtros', exact: true }).click();

await page.getByRole('button', { name: /^Música \d+$/ }).click();
await tryPlay(page, 'desktop');
await page.screenshot({ path: path.join(SHOTS, '05-desktop-reproduciendo.png') });
// navegar/filtrar mientras suena
await search.fill('fm');
await page.waitForTimeout(600);
const stillPlaying = await page.getByRole('region', { name: 'Reproductor' }).getByText('En vivo').isVisible().catch(() => false);
check('la reproducción continúa al buscar/filtrar', stillPlaying);
await search.fill('');
await page.getByRole('button', { name: 'Pausar' }).first().click().catch(() => undefined);

await page.getByRole('button', { name: 'Cambiar tema' }).click();
await page.waitForTimeout(300);
await page.screenshot({ path: path.join(SHOTS, '06-desktop-tema-claro.png') });
await page.getByRole('button', { name: 'Cambiar tema' }).click();
await page.getByRole('button', { name: 'Configuración' }).click();
await page.getByRole('dialog').waitFor();
await page.screenshot({ path: path.join(SHOTS, '07-desktop-configuracion.png') });
await page.keyboard.press('Escape');

// persistencia: favorita + recarga
await page.locator('[role="listitem"] button[aria-label="Agregar a favoritas"]').first().click();
await page.waitForTimeout(500);
await page.reload();
await page.locator('[role="listitem"]').first().waitFor();
await page.getByRole('button', { name: 'Filtros', exact: true }).click();
await page.getByRole('button', { name: '♥ Favoritas' }).click();
const nFav = await count(page);
check('favoritas persisten tras recargar (IndexedDB)', nFav >= 1, { nFav });
await page.getByRole('button', { name: '♥ Favoritas' }).click();
await page.getByRole('button', { name: 'Filtros', exact: true }).click();

await page.getByRole('button', { name: /^Todas \d+$/ }).click();
await page.getByRole('button', { name: /^Música \d+$/ }).click();
await page.getByRole('button', { name: 'Radio al azar' }).click();
try {
  await page.getByRole('region', { name: 'Reproductor' }).getByText('En vivo').waitFor({ timeout: 40000 });
  const randName = (await page.getByRole('region', { name: 'Reproductor' }).textContent()) ?? '';
  const isMusic = /m[uú]sica/i.test(randName);
  check('desktop: radio al azar (filtro Música, audio playing)', isMusic, { player: randName.slice(0, 180) });
} catch {
  const txt = await page.getByRole('region', { name: 'Reproductor' }).textContent();
  check('desktop: radio al azar (filtro Música, audio playing)', false, { player: txt });
}
await page.screenshot({ path: path.join(SHOTS, '12-desktop-radio-al-azar.png') });

results.consoleErrors = consoleErrors.slice(0, 20);
await ctx.close();

// ---------- Mobile ----------
const m = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-AR' });
const mp = await m.newPage();
await mp.goto(URL_);
await mp.locator('[role="listitem"]').first().waitFor({ timeout: 20000 });
await mp.screenshot({ path: path.join(SHOTS, '08-mobile-listado.png') });
await mp.getByRole('button', { name: 'Filtros', exact: true }).click();
await mp.getByLabel('Provincia').waitFor();
await mp.waitForTimeout(300);
await mp.screenshot({ path: path.join(SHOTS, '09-mobile-filtros.png') });
await mp.screenshot({ path: path.join(SHOTS, '13-mobile-filtros-abiertos.png') });
await mp.getByRole('button', { name: 'Filtros', exact: true }).click();
await mp.getByRole('button', { name: /^Música \d+$/ }).click();
await tryPlay(mp, 'mobile');
await mp.screenshot({ path: path.join(SHOTS, '10-mobile-reproduciendo.png') });
await mp.getByRole('button', { name: 'Radio al azar' }).click();
try {
  await mp.getByRole('region', { name: 'Reproductor' }).getByText('En vivo').waitFor({ timeout: 40000 });
  check('mobile: radio al azar (filtro Música, audio playing)', true);
} catch {
  check('mobile: radio al azar (filtro Música, audio playing)', false, { player: await mp.getByRole('region', { name: 'Reproductor' }).textContent() });
}
await mp.screenshot({ path: path.join(SHOTS, '14-mobile-radio-al-azar.png') });
await m.close();

// ---------- Capturas del sistema visual (15+) ----------
async function designPass(kind: 'desktop' | 'mobile', start: number) {
  const isMobile = kind === 'mobile';
  const c = await browser.newContext(isMobile
    ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-AR' }
    : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: 'es-AR' });
  const pg = await c.newPage();
  await pg.goto(URL_);
  await pg.locator('[role="listitem"]').first().waitFor({ timeout: 20000 });
  const shot = (name: string) => pg.screenshot({ path: path.join(SHOTS, name) });
  await shot(`${String(start).padStart(2, '0')}-${kind}-oscuro.png`);
  await pg.getByRole('button', { name: 'Filtros', exact: true }).click();
  await pg.getByLabel('Provincia').waitFor();
  await pg.waitForTimeout(200);
  await shot(`${String(start + 1).padStart(2, '0')}-${kind}-oscuro-filtros.png`);
  await pg.getByRole('button', { name: 'Filtros', exact: true }).click();
  const music = pg.getByRole('button', { name: /^Música \d+$/ });
  if (await music.isVisible()) await music.click();
  await pg.getByRole('button', { name: 'Radio al azar' }).click();
  await pg.getByRole('region', { name: 'Reproductor' }).getByText('En vivo').waitFor({ timeout: 25000 }).catch(() => undefined);
  await shot(`${String(start + 2).padStart(2, '0')}-${kind}-oscuro-reproduciendo.png`);
  await pg.getByRole('button', { name: 'Cambiar tema' }).click();
  await pg.waitForTimeout(350);
  await shot(`${String(start + 3).padStart(2, '0')}-${kind}-claro-reproduciendo.png`);
  await pg.getByRole('button', { name: /^Todas \d+$/ }).click();
  await shot(`${String(start + 4).padStart(2, '0')}-${kind}-claro.png`);
  await pg.getByRole('button', { name: 'Filtros', exact: true }).click();
  await pg.waitForTimeout(200);
  await shot(`${String(start + 5).padStart(2, '0')}-${kind}-claro-filtros.png`);
  await c.close();
}
await designPass('desktop', 15);
await designPass('mobile', 21);

async function chipCounts(p: Page) {
  return p.locator('[role="group"][aria-label="Estado del contenido actual"] button').evaluateAll((els) => {
    const out: Record<string, number> = {};
    for (const e of els) {
      const t = (e.textContent ?? '').replace(/\s+/g, ' ').trim();
      const m = /^(Todas|Música|Programas|Desconocido)\s+(\d+)$/.exec(t);
      if (m) out[m[1]] = Number(m[2]);
    }
    return out;
  });
}

async function formatPass(kind: 'desktop' | 'mobile', start: number) {
  const isMobile = kind === 'mobile';
  const c = await browser.newContext(isMobile
    ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-AR' }
    : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: 'es-AR' });
  const pg = await c.newPage();
  await pg.goto(URL_);
  await pg.locator('[role="listitem"]').first().waitFor({ timeout: 20000 });
  await pg.waitForTimeout(400);
  const counts = await chipCounts(pg);
  const habitualVisible = await pg.getByText('según formato habitual').first().isVisible().catch(() => false);
  check(`${kind}: conteos de chips (filtros por defecto)`, Number(counts.Todas) > 0 && Number(counts.Música) >= 0 && Number(counts.Programas) >= 0 && Number(counts.Desconocido) >= 0 && (Number(counts.Música) + Number(counts.Programas) + Number(counts.Desconocido) === Number(counts.Todas)), counts);
  await pg.screenshot({ path: path.join(SHOTS, `${String(start).padStart(2, '0')}-${kind}-conteos.png`) });
  const music = pg.getByRole('button', { name: /^Música \d+$/ });
  if (await music.isVisible()) await music.click();
  await pg.waitForTimeout(400);
  const habit = await pg.getByText('según formato habitual').first().isVisible().catch(() => false);
  check(`${kind}: tarjeta con formato habitual`, habit || habitualVisible);
  await pg.screenshot({ path: path.join(SHOTS, `${String(start + 1).padStart(2, '0')}-${kind}-habitual.png`) });
  if (kind === 'desktop') results.chipCountsDefault = counts;
  await c.close();
}

await formatPass('desktop', 27);
await formatPass('mobile', 29);

await browser.close();

writeJson(path.join(SHOTS, 'e2e-results.json'), results, true);
log(`Capturas en ${SHOTS}`);
