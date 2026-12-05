// Card im echten Frontend von Home Assistant, aufgerufen von tests/ha_lauf.py --ui.
// Meldet sich an, legt ein Dashboard mit beiden Cards an (ohne Ressource: die Integration meldet die Card selbst an),
// prüft die Zeilen, rendert das Formular des Card-Editors mit ha-form und öffnet die Details eines Sensors.
//
// Aufruf: node tests/ui.mjs <basis-url> <ausgabeordner>
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
let playwright;
try { playwright = require('playwright'); } catch { playwright = require('/opt/npm-tools/node_modules/playwright'); }

const B = process.argv[2];
const aus = process.argv[3] || 'vorschau';
const beispiel = process.argv[4] ? JSON.parse(readFileSync(process.argv[4], 'utf8')) : null;
mkdirSync(aus, { recursive: true });

const finde = `(sel) => { const out = []; const lauf = (r) => r.querySelectorAll('*').forEach((el) => {
  if (el.matches(sel)) out.push(el); if (el.shadowRoot) lauf(el.shadowRoot); }); lauf(document); return out; }`;

const browser = await playwright.chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 1400 } });
const log = [];
page.on('console', (m) => { if (m.type() === 'error') log.push(m.text()); });
page.on('pageerror', (e) => log.push('pageerror: ' + (e?.message === 'Object' || !e?.message ? JSON.stringify(e, Object.getOwnPropertyNames(e)) : e.message) + ' @ ' + page.url()));

await page.goto(B);
await page.waitForSelector('input[name="username"]', { timeout: 60000 });
await page.fill('input[name="username"]', 'test');
await page.fill('input[name="password"]', 'testtest123');
await page.keyboard.press('Enter');
await page.waitForFunction(() => document.querySelector('home-assistant')?.hass?.states, null, { timeout: 60000 });
// Home Assistant ab 2026.12 fragt nach, wenn http in configuration.yaml steht (der Test setzt den Port). Bestätigen,
// damit der Dialog die Screenshots nicht verdeckt.
await page.waitForTimeout(2000);
const bestaetigen = page.getByRole('button', { name: /^(Confirm|Bestätigen)$/ });
if (await bestaetigen.count()) await bestaetigen.first().click();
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
// RSV DE liefert der Testserver mit grundniveau und trend "steigend" (wie aretrend.de bis 1.9.1 bei Influenza): Der
// Pfeil muss waagerecht sein und der Text "kein Anstieg" lauten.
const rsv = await page.evaluate(`(() => { const z = (${finde})('aretrend-card')[0].shadowRoot
  .querySelector('.zeile[data-entity="sensor.aretrend_de_rsv"]');
  return z ? { badge: z.querySelector('.badge')?.className, text: z.querySelector('.text')?.textContent } : null; })()`);
const grundOk = !!rsv && /\bflach\b/.test(rsv.badge || '') && (rsv.text || '').includes('Trend: kein Anstieg');
console.log('  RSV am Grundniveau:', JSON.stringify(rsv?.badge), grundOk ? 'waagerecht, kein Anstieg' : 'FEHLER');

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
// Text der Meldung nach dem Einrichten (Hinweis auf Neuladen), wie die Oberfläche ihn auf Deutsch lädt
const meldung = await page.evaluate(async () => {
  const hass = document.querySelector('home-assistant').hass;
  const r = await hass.callWS({ type: 'frontend/get_translations', language: 'de', category: 'config', integration: ['aretrend'] });
  return r.resources['component.aretrend.config.create_entry.neu_laden'] || '';
});
console.log('  Meldung nach dem Einrichten:', meldung.split('\n')[2]?.slice(0, 80));
const meldungOk = meldung.includes('Strg+F5');

// Dialog "Zum Dashboard hinzufügen", Reiter "Nach Entität": Ein Sensor von AREtrend muss die Card vorschlagen.
let vorschlagOk = false;
try {
  await page.goto(B + '/aretrend-test/0?edit=1');
  await page.waitForTimeout(4000);
  await page.getByRole('button', { name: /^(Add card|Karte hinzufügen)$/ }).first().click();
  await page.waitForTimeout(2500);
  const suche = page.locator('hui-card-picker, hui-entity-picker-table, ha-dialog').locator('input[type="search"], input').first();
  await page.keyboard.type('aretrend_ch_rsv');
  await page.waitForTimeout(1500);
  await page.getByText('Sentinella RSV').first().click().catch(async () => { await page.getByText(/RSV/).first().click(); });
  await page.waitForTimeout(4000);
  await page.screenshot({ path: `${aus}/ha-vorschlag.png` });
  // Nur Cards im Dialog zählen, nicht die beiden im Dashboard dahinter. Den Bereich ans Ende rollen, dort stehen die
  // Vorschläge benutzerdefinierter Cards.
  const imDialog = await page.evaluate(`(() => {
    const dlg = (${finde})('hui-dialog-create-card')[0];
    const out = []; const lauf = (r) => r.querySelectorAll('*').forEach((el) => {
      if (el.localName === 'aretrend-card') out.push(el); if (el.shadowRoot) lauf(el.shadowRoot); });
    if (dlg) lauf(dlg.shadowRoot || dlg);
    if (out[0]) out[0].scrollIntoView({ block: 'center' });
    return out.map((c) => (c.shadowRoot?.querySelector('.titel span')?.textContent || '') + (c.shadowRoot?.querySelector('.skala') ? '' : ' (kompakt)'));
  })()`);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${aus}/ha-vorschlag.png` });
  console.log('  Vorschläge mit AREtrend-Card im Dialog:', JSON.stringify(imDialog));
  vorschlagOk = imDialog.length === 2;
} catch (e) {
  console.log('  Vorschlag nicht prüfbar:', String(e).slice(0, 200));
  await page.screenshot({ path: `${aus}/ha-vorschlag.png` });
}

// Beispiel-Dashboard aus beispiele/dashboard.yaml: jede Ansicht ohne Fehlerkarte
let beispielOk = true;
if (beispiel) {
  await page.evaluate(async (config) => {
    const hass = document.querySelector('home-assistant').hass;
    await hass.callWS({ type: 'lovelace/dashboards/create', url_path: 'aretrend-beispiel', title: 'AREtrend Beispiel', mode: 'storage' });
    await hass.callWS({ type: 'lovelace/config/save', url_path: 'aretrend-beispiel', config });
  }, beispiel);
  for (const [i, v] of beispiel.views.entries()) {
    await page.goto(`${B}/aretrend-beispiel/${v.path}`);
    await page.waitForTimeout(6000);
    await page.screenshot({ path: `${aus}/beispiel-${i + 1}-${v.path}.png`, fullPage: true });
    const r = await page.evaluate(`({ fehler: (${finde})('hui-error-card').length, karten: (${finde})('aretrend-card').length,
      graphen: (${finde})('hui-statistics-graph-card, hui-history-graph-card').length })`);
    console.log(`  Beispiel ${v.path}: ${JSON.stringify(r)}`);
    if (r.fehler) beispielOk = false;
  }
}

// Seite der Integration mit Icon (ab Home Assistant 2026.3 aus brand/)
await page.goto(B + '/config/integrations/integration/aretrend');
await page.waitForTimeout(4000);
await page.screenshot({ path: `${aus}/ha-integration.png` });
await browser.close();

const ok = JSON.stringify(zeilen) === '[5,9]' && grundOk && form > 100 && mehrInfo > 0 && !log.length && beispielOk && vorschlagOk && meldungOk;
console.log(`  Formular ${form > 100 ? 'ok' : 'fehlt'}, Details ${mehrInfo ? 'ok' : 'fehlen'}, Konsole ${log.length ? JSON.stringify(log) : 'ohne Fehler'}`);
process.exit(ok ? 0 : 1);
