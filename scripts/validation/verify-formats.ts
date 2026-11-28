import { chromium, type Page } from 'playwright-core';
import fs from 'node:fs';

const URL_ = process.argv[2] || 'http://localhost:4173/';
const exe = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/chromium'].find((x) => x && fs.existsSync(x));
const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--mute-audio'] });

async function chipCounts(page: Page): Promise<Record<string, number>> {
  await page.locator('[role="listitem"]').first().waitFor({ timeout: 20000 });
  await page.waitForTimeout(500);
  return page.locator('[role="group"][aria-label="Estado del contenido actual"] button').evaluateAll((els) => {
    const out: Record<string, number> = {};
    for (const e of els) {
      const t = (e.textContent ?? '').replace(/\s+/g, ' ').trim();
      const m = /^(Todas|Música|Programas|Desconocido)\s+(\d+)$/.exec(t);
      if (m) out[m[1]] = Number(m[2]);
    }
    return out;
  });
}

function okCounts(c: Record<string, number>, label: string) {
  const ok = c.Música > 0 && c.Programas > 0 && c.Todas === c.Música + c.Programas + c.Desconocido;
  console.log(ok ? 'OK' : 'FALLA', label, c);
  if (!ok) throw new Error(`${label}: unexpected counts ${JSON.stringify(c)}`);
  return c;
}

// A) fresh profile
const ctx1 = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-AR' });
const p1 = await ctx1.newPage();
await p1.goto(URL_, { waitUntil: 'networkidle' });
okCounts(await chipCounts(p1), 'perfil limpio');
await ctx1.close();

// B) poisoned IDB: manifest+catalog present, formats missing — then reload
const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-AR' });
const p2 = await ctx2.newPage();
await p2.goto(URL_, { waitUntil: 'networkidle' });
okCounts(await chipCounts(p2), 'antes de envenenar IDB');
const wiped = await p2.evaluate(async () => {
  await new Promise((resolve, reject) => {
    const req = indexedDB.open('radio-argentina', 1);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction('kv', 'readwrite');
      const store = tx.objectStore('kv');
      store.delete('data:formats');
      tx.oncomplete = () => { db.close(); resolve(true); };
      tx.onerror = () => reject(tx.error);
    };
  });
  return true;
});
console.log('IDB formats wiped', wiped);
await p2.reload({ waitUntil: 'networkidle' });
okCounts(await chipCounts(p2), 'tras manifest cacheado sin formats (recarga)');
await ctx2.close();

await browser.close();
console.log('verificación OK');
