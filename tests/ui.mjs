// Card im echten Frontend von Home Assistant, aufgerufen von tests/ha_lauf.py --ui.
// Meldet sich an, legt ein Dashboard mit beiden Cards an (ohne Ressource: die Integration meldet die Card selbst an),
// prüft die Zeilen, rendert das Formular des Card-Editors mit ha-form und öffnet die Details eines Sensors.
//
// Aufruf: node tests/ui.mjs <basis-url> <ausgabeordner>
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
let playwright;
try { playwright = require('playwright'); } catch { playwright = require('/opt/npm-tools/node_modules/playwright'); }

const B = process.argv[2];
const aus = process.argv[3] || 'vorschau';
mkdirSync(aus, { recursive: true });

const finde = `(sel) => { const out = []; const lauf = (r) => r.querySelectorAll('*').forEach((el) => {
  if (el.matches(sel)) out.push(el); if (el.shadowRoot) lauf(el.shadowRoot); }); lauf(document); return out; }`;

const browser = await playwright.chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 1400 } });
const log = [];
page.on('console', (m) => { if (m.type() === 'error') log.push(m.text()); });
page.on('pageerror', (e) => log.push('pageerror: ' + e));

await page.goto(B);
await page.waitForSelector('input[name="username"]', { timeout: 60000 });
await page.fill('input[name="username"]', 'test');
await page.fill('input[name="password"]', 'testtest123');
await page.keyboard.press('Enter');
await page.waitForFunction(() => document.querySelector('home-assistant')?.hass?.states, null, { timeout: 60000 });
// Die Card meldet sich in window.customCards an. customElements.get() taugt hier nicht als Probe, weil das Frontend
// die Registry der Custom Elements je nach Version umhüllt.
await page.waitForFunction(() => (window.customCards || []).some((c) => c.type === 'aretrend-card'), null, { timeout: 30000 });
await page.evaluate(async () => {
  const hass = document.querySelector('home-assistant').hass;
  // Eigenes Dashboard: Neue Installationen zeigen sonst die automatische Übersicht statt /lovelace.
  await hass.callWS({ type: 'lovelace/dashboards/create', url_path: 'aretrend-test', title: 'AREtrend', mode: 'storage' });
  await hass.callWS({ type: 'lovelace/config/save', url_path: 'aretrend-test', config: { views: [{ title: 'AREtrend', cards: [
    { type: 'custom:aretrend-card', land: 'de' },
    { type: 'custom:aretrend-card', land: 'ch', regionen: ['schweiz', 'zuerich'] },
  ] }] } });
});
await page.goto(B + '/aretrend-test/0');
await page.waitForTimeout(6000);
await page.screenshot({ path: `${aus}/ha-dashboard.png`, fullPage: true });
const zeilen = await page.evaluate(`(${finde})('aretrend-card').map((c) => c.shadowRoot.querySelectorAll('.zeile:not(.leer)').length)`);
console.log('  Zeilen je Card:', JSON.stringify(zeilen));

const form = await page.evaluate(async () => {
  const hass = document.querySelector('home-assistant').hass;
  const karte = (() => { const out = []; const lauf = (r) => r.querySelectorAll('*').forEach((el) => {
    if (el.localName === 'aretrend-card') out.push(el); if (el.shadowRoot) lauf(el.shadowRoot); }); lauf(document); return out[0]; })();
  const { schema, computeLabel } = karte.constructor.getConfigForm();
  await customElements.whenDefined('ha-form');
  const f = document.createElement('ha-form');
  Object.assign(f, { hass, schema, computeLabel, data: { land: 'ch' } });
  document.body.appendChild(f);
  await new Promise((r) => setTimeout(r, 1500));
  const n = f.shadowRoot ? f.shadowRoot.innerHTML.length : 0;
  f.remove();
  return n;
});

await page.evaluate(`(${finde})('aretrend-card')[0].shadowRoot.querySelector('.zeile').click()`);
await page.waitForTimeout(2000);
const mehrInfo = await page.evaluate(`(${finde})('ha-more-info-dialog').length`);
await page.screenshot({ path: `${aus}/ha-moreinfo.png` });
await browser.close();

const ok = JSON.stringify(zeilen) === '[5,9]' && form > 100 && mehrInfo > 0 && !log.length;
console.log(`  Formular ${form > 100 ? 'ok' : 'fehlt'}, Details ${mehrInfo ? 'ok' : 'fehlen'}, Konsole ${log.length ? JSON.stringify(log) : 'ohne Fehler'}`);
process.exit(ok ? 0 : 1);
