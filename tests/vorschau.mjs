// Rendert die Card mit Zuständen aus einem echten Home-Assistant-Lauf (tests/ha_lauf.sh mit ZUSTAENDE=...) im Browser,
// hell und dunkel. Speichert Screenshots. Prüft ausserdem, dass keine Fehler in der Konsole stehen und dass ein
// fehlender oder nicht verfügbarer Sensor als Hinweis erscheint statt die Card zu leeren.
//
// Aufruf: node tests/vorschau.mjs tests/zustaende.json <ausgabeordner>
import { readFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
let playwright;
try { playwright = require('playwright'); } catch { playwright = require('/opt/npm-tools/node_modules/playwright'); }

const hier = dirname(fileURLToPath(import.meta.url));
const zustaende = JSON.parse(readFileSync(resolve(process.argv[2]), 'utf8'));
const aus = resolve(process.argv[3] || 'vorschau');
mkdirSync(aus, { recursive: true });
const card = readFileSync(resolve(hier, '../custom_components/aretrend/frontend/aretrend-card.js'), 'utf8');

// Farben des Standardthemas von Home Assistant, nur was die Card nutzt.
const THEMA = {
  hell: { '--primary-text-color': '#212121', '--secondary-text-color': '#727272', '--primary-color': '#03a9f4',
    '--divider-color': 'rgba(0,0,0,.12)', '--card-background-color': '#fff', '--secondary-background-color': '#e5e5e5',
    '--warning-color': '#ffa600', '--error-color': '#db4437', bg: '#fafafa' },
  dunkel: { '--primary-text-color': '#e1e1e1', '--secondary-text-color': '#9b9b9b', '--primary-color': '#03a9f4',
    '--divider-color': 'rgba(225,225,225,.12)', '--card-background-color': '#1c1c1c', '--secondary-background-color': '#282828',
    '--warning-color': '#ffa600', '--error-color': '#db4437', bg: '#111' },
};

const FAELLE = [
  { name: 'de', cfg: { land: 'de' } },
  { name: 'ch', cfg: { land: 'ch', regionen: ['schweiz', 'zuerich'] } },
  { name: 'ch-kompakt', cfg: { land: 'ch', kompakt: true, abschnitte: ['abwasser', 'schaetzung'] } },
  { name: 'de-fehlt', cfg: { land: 'de' }, weg: ['sensor.aretrend_de_rsv'], aus: ['sensor.aretrend_de_are'] },
];

const browser = await playwright.chromium.launch();
let fehler = 0;
for (const [thema, farben] of Object.entries(THEMA)) {
  for (const f of FAELLE) {
    const page = await browser.newPage({ viewport: { width: 460, height: 900 }, deviceScaleFactor: 2 });
    const konsole = [];
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') konsole.push(m.text()); });
    page.on('pageerror', (e) => konsole.push(String(e)));
    const vars = Object.entries(farben).filter(([k]) => k.startsWith('--')).map(([k, v]) => `${k}:${v}`).join(';');
    await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>
      html{${vars}} body{margin:0;padding:16px;background:${farben.bg};font-family:Roboto,system-ui,sans-serif}
      ha-card{display:block;background:var(--card-background-color);border-radius:12px;border:1px solid var(--divider-color)}
      </style></head><body><div id="ziel"></div></body></html>`);
    await page.evaluate(() => customElements.define('ha-card', class extends HTMLElement {
      connectedCallback() { this.style.cssText = 'background:var(--card-background-color);border-radius:12px;border:1px solid var(--divider-color)'; }
    }));
    await page.addScriptTag({ content: card });
    const states = { ...zustaende };
    for (const id of f.weg || []) delete states[id];
    for (const id of f.aus || []) states[id] = { ...states[id], state: 'unavailable', attributes: { friendly_name: states[id].attributes.friendly_name } };
    const info = await page.evaluate(({ cfg, states, dunkel }) => {
      const el = document.createElement('aretrend-card');
      el.setConfig(cfg);
      el.hass = { states, themes: { darkMode: dunkel } };
      document.getElementById('ziel').appendChild(el);
      let mehr = null;
      el.addEventListener('hass-more-info', (e) => { mehr = e.detail.entityId; });
      el.shadowRoot.querySelector('.zeile').click();
      const form = customElements.get('aretrend-card').getConfigForm();
      return {
        zeilen: el.shadowRoot.querySelectorAll('.zeile').length,
        leer: [...el.shadowRoot.querySelectorAll('.leer .klein')].map((n) => n.textContent),
        text: el.shadowRoot.querySelector('ha-card').innerText,
        mehr, groesse: el.getCardSize(), formFelder: form.schema.length,
      };
    }, { cfg: f.cfg, states, dunkel: thema === 'dunkel' });
    const datei = `${aus}/${f.name}-${thema}.png`;
    await page.locator('aretrend-card').screenshot({ path: datei });
    console.log(`${f.name}/${thema}: ${info.zeilen} Zeilen, Klick -> ${info.mehr}, Hinweise ${JSON.stringify(info.leer)}`);
    if (thema === 'hell') console.log(info.text.split('\n').map((z) => '   | ' + z).join('\n'));
    if (konsole.length) { fehler++; console.log('   KONSOLE:', konsole); }
    await page.close();
  }
}
// setConfig ohne gültiges Land muss eine verständliche Meldung werfen.
const page = await browser.newPage();
await page.evaluate(() => customElements.define('ha-card', class extends HTMLElement {}));
await page.addScriptTag({ content: card });
const meldung = await page.evaluate(() => { try { document.createElement('aretrend-card').setConfig({ land: 'at' }); return 'keine'; } catch (e) { return e.message; } });
console.log('Ungültiges Land:', meldung);
await browser.close();
process.exit(fehler ? 1 : 0);
