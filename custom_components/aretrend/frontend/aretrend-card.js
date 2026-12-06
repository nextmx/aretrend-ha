/*
 * AREtrend Card für Home Assistant
 *
 * Zeigt die Einstufung von aretrend.de (Deutschland, RKI-Daten) oder aretrend.ch (Schweiz, BAG-Daten) in einer Card:
 * Viruslast im Abwasser, akute Atemwegserkrankungen (DE) oder Sentinella (CH) und die COVID-19-Schätzung nach der
 * Methode von Dominik Steiger. Die Daten liefern die Sensoren der Integration AREtrend, die die Card auch selbst im
 * Frontend anmeldet. Die Card ruft nichts ab.
 *
 * Ohne Framework und ohne Abhängigkeiten, damit sie in jeder Home-Assistant-Version gleich läuft.
 *
 * Konfiguration (alle Schlüssel ausser "land" sind optional):
 *   type: custom:aretrend-card
 *   land: de                      # de oder ch
 *   titel: AREtrend Deutschland   # Überschrift, leer lassen für den Standard
 *   abschnitte: [abwasser, are, schaetzung]   # DE: abwasser, are, schaetzung; CH: abwasser, sentinella, schaetzung
 *   regionen: [schweiz]           # nur CH: Regionen der COVID-19-Schätzung (schweiz, zuerich)
 *   verlauf_aus: false            # true: ohne Sparkline der letzten Wochen
 *   skala_aus: false              # true: ohne Skala mit Marker bei Abwasser und ARE
 *   kompakt: false                # true: ohne Trendzeile, Skala und Datum
 * Die Schalter sind so benannt, dass ihr Standard "aus" ist. Der Card-Editor zeigt fehlende Schlüssel als "aus" an.
 *   praefix: sensor.aretrend_de_  # nur nötig, wenn die Sensoren umbenannt wurden
 */

const VERSION = '0.10.5';

/*
 * Einstellungen je Land. Die Schwellen des Datenalters stehen in beiden Projekten in Web::ALT_WARN und Web::ALT_STARK
 * und müssen hier mitgeändert werden. Bei aretrend.ch liegen sie eine Woche höher, weil die jüngste Woche dort erst ab
 * der Mindestabdeckung zählt. TREND_TAGE entspricht Trend::TREND_DAYS, STABIL_PROZENT Trend::TREND_STABLE_PERCENT.
 */
const LAENDER = {
  de: {
    titel: 'AREtrend Deutschland',
    dezimal: ',',
    tausender: '.',
    hundertk: '100.000',
    altWarn: 8,
    altStark: 15,
    quelleText: 'Daten: RKI, CC BY 4.0. Einstufung: aretrend.de',
    quelleUrl: 'https://aretrend.de',
    abschnitte: ['abwasser', 'are', 'schaetzung'],
    sensoren: {
      abwasser: ['sars_cov_2', 'influenza', 'rsv'],
      are: ['are'],
      schaetzung: ['covid_schaetzung'],
    },
    ueberschrift: {
      abwasser: 'Viruslast im Abwasser',
      are: 'Akute Atemwegserkrankungen',
      schaetzung: 'COVID-19-Schätzung',
    },
  },
  ch: {
    titel: 'AREtrend Schweiz',
    dezimal: '.',
    tausender: '\u2019',
    hundertk: '100’000',
    altWarn: 15,
    altStark: 22,
    quelleText: 'Daten: BAG. Die Abwasserdaten enthalten eine Anlage in Liechtenstein. Einstufung: aretrend.ch',
    quelleUrl: 'https://aretrend.ch',
    abschnitte: ['abwasser', 'sentinella', 'schaetzung'],
    sensoren: {
      abwasser: ['sars_cov_2', 'influenza_a', 'influenza_b', 'rsv'],
      sentinella: ['sentinella_sars_cov_2', 'sentinella_influenza', 'sentinella_rsv'],
      schaetzung: ['schaetzung_schweiz', 'schaetzung_zuerich'],
    },
    ueberschrift: {
      abwasser: 'Viruslast im Abwasser',
      sentinella: 'Sentinella: Anteil positiver Proben',
      schaetzung: 'COVID-19-Schätzung',
    },
  },
};

const TREND_TAGE = 15;
const STABIL_PROZENT = 10;

/* Farben der Stufen wie auf den Seiten (--tone-0 bis --tone-4 und Verlauf der Skala). */
const TOENE_HELL = ['#14663f', '#4a6a12', '#7d5600', '#a3470f', '#a22a21'];
const TOENE_DUNKEL = ['#6fd1a1', '#b3d46a', '#f0c25a', '#f59a5c', '#ff8f84'];
const SKALA = ['#2f9e6e', '#e0a21b', '#d1453b'];

const PFEIL = '<path d="M4 12h15M13 5.5 19.5 12 13 18.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>';
const FRAGE = '<path d="M9 9a3 3 0 1 1 3.8 2.9c-.8.3-1.3 1-1.3 1.9v.7M12 17.4v.4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function zahl(v) {
  return typeof v === 'number' && Number.isFinite(v) ? v : (typeof v === 'string' && v.trim() !== '' && Number.isFinite(+v) ? +v : null);
}

function kwText(kw) {
  const m = /^(\d{4})-W(\d{2})$/.exec(String(kw ?? ''));
  return m ? `KW ${+m[2]}/${m[1]}` : String(kw ?? '');
}

function tageSeit(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ''));
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  const h = new Date();
  const heute = new Date(h.getFullYear(), h.getMonth(), h.getDate());
  return Math.round((heute - d) / 86400000);
}

class AretrendCard extends HTMLElement {
  /* Startwert im Card-Editor: das Land, für das es Sensoren gibt, Deutschland zuerst. */
  static getStubConfig(hass) {
    const hat = (land) => !!hass?.states?.[`sensor.aretrend_${land}_stand`];
    return { land: hat('de') || !hat('ch') ? 'de' : 'ch' };
  }

  /* Formular im Card-Editor von Home Assistant, ohne eigenes Editor-Element. */
  static getConfigForm() {
    return {
      schema: [
        {
          name: 'land', required: true, selector: { select: { mode: 'dropdown', options: [
            { value: 'de', label: 'Deutschland (aretrend.de)' },
            { value: 'ch', label: 'Schweiz (aretrend.ch)' },
          ] } },
        },
        { name: 'titel', selector: { text: {} } },
        {
          name: 'abschnitte', selector: { select: { multiple: true, mode: 'list', options: [
            { value: 'abwasser', label: 'Viruslast im Abwasser' },
            { value: 'are', label: 'Akute Atemwegserkrankungen (nur DE)' },
            { value: 'sentinella', label: 'Sentinella (nur CH)' },
            { value: 'schaetzung', label: 'COVID-19-Schätzung' },
          ] } },
        },
        {
          name: 'regionen', selector: { select: { multiple: true, mode: 'list', options: [
            { value: 'schweiz', label: 'Schweiz' },
            { value: 'zuerich', label: 'Zürich' },
          ] } },
        },
        {
          type: 'grid', name: '', schema: [
            { name: 'verlauf_aus', selector: { boolean: {} } },
            { name: 'skala_aus', selector: { boolean: {} } },
            { name: 'kompakt', selector: { boolean: {} } },
          ],
        },
      ],
      computeLabel: (s) => ({
        land: 'Land',
        titel: 'Titel',
        abschnitte: 'Abschnitte',
        regionen: 'Regionen der Schätzung (nur CH)',
        verlauf_aus: 'Verlauf ausblenden',
        skala_aus: 'Skala ausblenden',
        kompakt: 'Kompakt',
      }[s.name] ?? s.name),
    };
  }

  setConfig(config) {
    if (!config || !LAENDER[config.land]) {
      throw new Error('aretrend-card: "land" muss de oder ch sein.');
    }
    const l = LAENDER[config.land];
    const abschnitte = Array.isArray(config.abschnitte) && config.abschnitte.length
      ? config.abschnitte.filter((a) => l.sensoren[a])
      : l.abschnitte;
    this._cfg = {
      land: config.land,
      titel: config.titel ?? l.titel,
      abschnitte,
      regionen: Array.isArray(config.regionen) && config.regionen.length ? config.regionen : ['schweiz'],
      verlauf: config.verlauf_aus !== true,
      skala: config.skala_aus !== true,
      kompakt: config.kompakt === true,
      praefix: config.praefix || `sensor.aretrend_${config.land}_`,
    };
    this._sig = null;
    if (!this.shadowRoot) {
      this.attachShadow({ mode: 'open' });
      this.shadowRoot.addEventListener('click', (e) => this._klick(e));
      this.shadowRoot.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') this._klick(e);
      });
    }
    if (this._hass) this._zeichne();
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._cfg) return;
    // Nur neu zeichnen, wenn sich ein beteiligter Sensor oder das Farbschema geändert hat.
    const sig = this._ids().map((id) => hass.states[id]?.last_updated ?? '-').join('|') + (hass.themes?.darkMode ? 'd' : 'h');
    if (sig !== this._sig) {
      this._sig = sig;
      this._zeichne();
    }
  }

  getCardSize() {
    const n = this._cfg ? this._ids().length : 4;
    return 2 + n * (this._cfg?.kompakt ? 1 : 2);
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6 };
  }

  /* Sensoren der gewählten Abschnitte, in Reihenfolge. Der Stand-Sensor steht immer dabei. */
  _ids() {
    const c = this._cfg;
    const l = LAENDER[c.land];
    const ids = [c.praefix + 'stand'];
    for (const a of c.abschnitte) {
      for (const s of l.sensoren[a]) {
        if (a === 'schaetzung' && c.land === 'ch' && !c.regionen.includes(s.replace('schaetzung_', ''))) continue;
        ids.push(c.praefix + s);
      }
    }
    return ids;
  }

  _klick(e) {
    const el = e.composedPath().find((n) => n.dataset?.entity);
    if (!el) return;
    e.preventDefault();
    this.dispatchEvent(new CustomEvent('hass-more-info', { detail: { entityId: el.dataset.entity }, bubbles: true, composed: true }));
  }

  /* Zahlen wie Web::num() der Seiten: DE 1.234,5 und CH 1’234.5. Eigene Formatierung, damit sie nicht vom Browser abhängt. */
  _zahl(v, stellen = 0) {
    const l = LAENDER[this._cfg.land];
    const [ganz, rest] = Math.abs(v).toFixed(stellen).split('.');
    const gruppiert = ganz.replace(/\B(?=(\d{3})+(?!\d))/g, l.tausender);
    return (v < 0 && +v.toFixed(stellen) !== 0 ? '-' : '') + gruppiert + (rest ? l.dezimal + rest : '');
  }

  _datum(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ''));
    return m ? `${m[3]}.${m[2]}.${m[1]}` : '';
  }

  _alter(iso) {
    const t = tageSeit(iso);
    if (t === null) return '';
    const l = LAENDER[this._cfg.land];
    const text = t <= 0 ? 'heute' : (t === 1 ? 'gestern' : `vor ${t} Tagen`);
    const farbe = t >= l.altStark ? this._farben()[3] : (t >= l.altWarn ? this._farben()[2] : '');
    const stil = farbe ? ` style="color:${farbe};font-weight:600"` : '';
    return `${esc(this._datum(iso))} <span${stil}>(${text})</span>`;
  }

  _prozent(aenderung) {
    const pc = Math.round(aenderung * 100);
    return `${pc > 0 ? '+' : (pc < 0 ? '-' : '')}${this._zahl(Math.abs(pc))} %`;
  }

  _badge(trend, titel) {
    const kl = { steigend: 'auf', stabil: 'flach', fallend: 'ab' }[trend] ?? 'unbekannt';
    return `<span class="badge ${kl}" title="${esc(titel || 'Trend: ' + trend)}" aria-hidden="true">`
      + `<svg viewBox="0 0 24 24">${kl === 'unbekannt' ? FRAGE : PFEIL}</svg></span>`;
  }

  /* Trendzeile der Viruslast, Wortlaut wie auf der jeweiligen Seite. */
  _trendVirus(a) {
    const chg = zahl(a.aenderung);
    if (this._cfg.land === 'de') {
      if (a.grundniveau === true) return 'Trend: kein Anstieg';
      if (!a.trend || a.trend === 'unbekannt') return 'Trend: nicht bestimmbar';
      return `Trend: ${esc(a.trend)}${chg !== null ? ', ' + this._prozent(chg) + ' in ' + TREND_TAGE + ' Tagen' : ''}`;
    }
    if (chg === null) return 'Trend: unbekannt';
    const pc = chg * 100;
    const wort = Math.abs(pc) < STABIL_PROZENT ? 'Veränderung' : (pc > 0 ? 'Anstieg' : 'Rückgang');
    return `${wort}: ${this._prozent(chg)} in ${TREND_TAGE} Tagen`;
  }

  _farben() {
    return this._hass?.themes?.darkMode ? TOENE_DUNKEL : TOENE_HELL;
  }

  _skala(pos, stufen) {
    if (!this._cfg.skala || this._cfg.kompakt || zahl(pos) === null) return '';
    const p = Math.max(0, Math.min(100, zahl(pos)));
    const ticks = (Array.isArray(stufen) ? stufen.slice(0, -1) : [])
      .map((s) => zahl(s.bis)).filter((b) => b !== null && b > 0 && b < 100)
      .map((b) => `<span class="tick" style="left:${b}%"></span>`).join('');
    return `<div class="skala"><div class="track"></div>${ticks}<span class="marker" style="left:${p}%"></span></div>`;
  }

  /* Sparkline: Lücken bei fehlenden Wochen, logarithmisch für die Viruslast wie die Diagramme der Seiten. */
  _sparkline(werte, farbe, log) {
    if (!this._cfg.verlauf || !Array.isArray(werte)) return '';
    const v = werte.map((x) => {
      const n = zahl(x);
      return n === null || (log && n <= 0) ? null : (log ? Math.log10(n) : n);
    });
    const gueltig = v.filter((x) => x !== null);
    if (gueltig.length < 2) return '';
    const B = 84, H = 32, R = 4;
    let lo = Math.min(...gueltig), hi = Math.max(...gueltig);
    if (!log) lo = Math.min(lo, 0);
    if (hi - lo < 1e-9) hi = lo + 1;
    const x = (i) => (v.length === 1 ? B / 2 : (i / (v.length - 1)) * (B - 2 * R) + R);
    const y = (w) => H - R - ((w - lo) / (hi - lo)) * (H - 2 * R);
    let pfad = '';
    let offen = false;
    v.forEach((w, i) => {
      if (w === null) { offen = false; return; }
      pfad += `${offen ? 'L' : 'M'}${x(i).toFixed(1)} ${y(w).toFixed(1)}`;
      offen = true;
    });
    let letzter = v.length - 1;
    while (letzter > 0 && v[letzter] === null) letzter--;
    return `<svg class="spark" viewBox="0 0 ${B} ${H}" aria-hidden="true">`
      + `<path d="${pfad}" fill="none" stroke="${farbe}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`
      + `<circle cx="${x(letzter).toFixed(1)}" cy="${y(v[letzter]).toFixed(1)}" r="2.6" fill="${farbe}"/></svg>`;
  }

  _zeile(id, inhalt, badge, spark) {
    return `<div class="zeile" data-entity="${esc(id)}" role="button" tabindex="0">`
      + `${badge}<div class="text">${inhalt}</div>${spark ? `<div class="sp">${spark}</div>` : ''}</div>`;
  }

  _fehlt(id, st) {
    const name = st?.attributes?.friendly_name ?? id;
    const text = st ? 'nicht verfügbar' : 'Sensor nicht gefunden. Ist die Integration für dieses Land eingerichtet? Ist aretrend gestört, erscheinen die Sensoren nach dem nächsten Versuch.';
    return `<div class="zeile leer" data-entity="${esc(id)}" role="button" tabindex="0"><div class="text">`
      + `<div class="label">${esc(name)}</div><div class="klein">${esc(text)}</div></div></div>`;
  }

  /* Viruslast und ARE: Stufe als Wort und Farbe, Skala, Trend, Datum. */
  _stufenZeile(id, st, stufen, abschnitt) {
    const a = st.attributes;
    const ton = zahl(a.ton);
    const farbe = ton !== null ? this._farben()[ton] : 'var(--secondary-text-color)';
    const k = this._cfg.kompakt;
    const istAre = abschnitt === 'are';
    const unbekannt = st.state === 'unbekannt' || st.state === 'unknown';
    const titelBadge = a.grundniveau === true ? 'Trend: kein Anstieg' : (a.trend === 'unbekannt' ? 'Trend: nicht bestimmbar' : '');
    const label = istAre ? 'Inzidenz (GrippeWeb)' : (a.label ?? a.friendly_name);
    let html = `<div class="kopf"><span class="label">${esc(label)}</span>`
      + `<span class="stufe" style="color:${unbekannt ? 'var(--secondary-text-color)' : farbe}">${esc(st.state)}</span></div>`;
    if (!k && !istAre) html += `<div class="klein">${this._trendVirus(a)}</div>`;
    html += this._skala(a.position, stufen);
    if (!k) {
      if (istAre) {
        const inz = zahl(a.inzidenz);
        html += `<div class="klein">${inz !== null ? this._zahl(inz) + ' Erkrankungen pro ' + LAENDER.de.hundertk + ' Menschen und Woche, ' : ''}${esc(kwText(a.kalenderwoche))}</div>`;
      } else {
        html += `<div class="klein">Messdaten bis ${this._alter(a.datum)}</div>`;
      }
    }
    // Am Grundniveau immer waagerecht, wie die Karte auf aretrend.de und wie unten bei der Schätzung. Bis aretrend.de
    // 1.9.1 kam dort bei Influenza "steigend" zusammen mit grundniveau an; der Pfeil zeigte dann nach oben, der Text
    // "kein Anstieg". Der Server ist korrigiert, die Card verlässt sich trotzdem nicht darauf.
    const badgeTrend = a.grundniveau === true ? 'stabil' : a.trend;
    const badge = istAre ? '<span class="badge platz" aria-hidden="true"></span>' : this._badge(badgeTrend, titelBadge);
    return this._zeile(id, html, badge, this._sparkline(a.verlauf, farbe, !istAre));
  }

  /* Sentinella: Anteil positiver Proben. */
  _sentinellaZeile(id, st) {
    const a = st.attributes;
    const satz = { steigend: 'Trend: steigend', fallend: 'Trend: fallend', 'kein klarer Trend': 'Kein klarer Trend' }[a.trend] ?? 'Kein Trend bestimmbar';
    const rate = zahl(st.state);
    let html = `<div class="kopf"><span class="label">${esc(a.label)}</span>`
      + `<span class="wert">${rate !== null ? this._zahl(rate, 1) + ' %' : esc(st.state)}</span></div>`;
    if (!this._cfg.kompakt) {
      html += `<div class="klein">${esc(satz)}</div>`;
      const n = zahl(a.nachweise), p = zahl(a.proben);
      html += `<div class="klein">${n !== null && p !== null ? `${this._zahl(n)} von ${this._zahl(p)} Proben positiv, ` : ''}${esc(kwText(a.kw))}</div>`;
    }
    // Wie Web::sentinellaTrendBadge(): Pfeil nur bei belastbarem Anstieg oder Rückgang, sonst Fragezeichen.
    const tr = { steigend: 'steigend', fallend: 'fallend' }[a.trend] ?? 'unbekannt';
    return this._zeile(id, html, this._badge(tr, satz), this._sparkline(a.verlauf, 'var(--primary-color)', false));
  }

  /* COVID-19-Schätzung nach Dominik Steiger. */
  _schaetzungZeile(id, st) {
    const a = st.attributes;
    const l = LAENDER[this._cfg.land];
    const de = this._cfg.land === 'de';
    const wert = zahl(st.state);
    const lo = zahl(de ? a.niedrig : a.von);
    const hi = zahl(de ? a.hoch : a.bis);
    const label = de ? 'Bundesweit' : (a.label ?? 'Schätzung');
    let html = `<div class="kopf"><span class="label">${esc(label)}</span>`
      + `<span class="wert">${wert !== null ? this._zahl(wert) : esc(st.state)}</span></div>`;
    let trendTitel;
    if (!this._cfg.kompakt) {
      html += `<div class="klein">pro ${l.hundertk} Menschen und Woche${lo !== null && hi !== null ? `, Spanne ${this._zahl(lo)} bis ${this._zahl(hi)}` : ''}</div>`;
      let trend;
      if (de) {
        trend = a.grundniveau === true ? 'Trend: kein Anstieg' : (a.trend && a.trend !== 'unbekannt' ? `Trend: ${esc(a.trend)}` : 'Trend: nicht bestimmbar');
      } else {
        // Der Trend der Schweizer Schätzung vergleicht vollständige Wochen, deshalb die Wochen statt "in 15 Tagen".
        const chg = zahl(a.aenderung);
        const von = /W(\d{2})$/.exec(String(a.trend_von_kw ?? ''));
        const bis = /W(\d{2})$/.exec(String(a.trend_bis_kw ?? ''));
        trend = a.trend && a.trend !== 'unbekannt'
          ? `Trend: ${esc(a.trend)}${chg !== null ? ', ' + this._prozent(chg) : ''}${von && bis ? ` (KW ${+von[1]} bis ${+bis[1]})` : ''}`
          : 'Trend: unbekannt';
      }
      trendTitel = trend;
      html += `<div class="klein">${trend}</div><div class="klein">Schätzung für ${esc(kwText(de ? a.woche : a.kw))}</div>`;
    }
    const badgeTrend = de && a.grundniveau === true ? 'stabil' : a.trend;
    return this._zeile(id, html, this._badge(badgeTrend, trendTitel), this._sparkline(a.verlauf, 'var(--primary-color)', false));
  }

  _zeichne() {
    const c = this._cfg;
    const l = LAENDER[c.land];
    const states = this._hass.states;
    const standId = c.praefix + 'stand';
    const stand = states[standId];
    const stufen = stand?.attributes?.stufen;
    const quelle = stand?.attributes?.quelle || l.quelleUrl;

    let body = '';
    for (const ab of c.abschnitte) {
      const ids = this._ids().filter((id) => l.sensoren[ab].some((s) => id === c.praefix + s));
      if (!ids.length) continue;
      let zeilen = '';
      for (const id of ids) {
        const st = states[id];
        if (!st || st.state === 'unavailable') {
          zeilen += this._fehlt(id, st);
        } else if (ab === 'abwasser' || ab === 'are') {
          zeilen += this._stufenZeile(id, st, stufen, ab);
        } else if (ab === 'sentinella') {
          zeilen += this._sentinellaZeile(id, st);
        } else {
          zeilen += this._schaetzungZeile(id, st);
        }
      }
      const zusatz = ab === 'schaetzung' ? ' <span class="methode">Methode: Dominik Steiger</span>' : '';
      body += `<section><h3>${esc(l.ueberschrift[ab])}${zusatz}</h3>${zeilen}</section>`;
    }

    const standText = stand && stand.state !== 'unavailable' && stand.state !== 'unknown'
      ? `Stand ${esc(this._datum(stand.state))}` : 'kein Datenstand';

    this.shadowRoot.innerHTML = `<style>${AretrendCard.css}</style>
      <ha-card>
        <div class="titel">
          <span>${esc(c.titel)}</span>
          <span class="stand" data-entity="${esc(standId)}" role="button" tabindex="0">${standText}</span>
        </div>
        ${body}
        <div class="fuss"><a href="${esc(quelle)}" target="_blank" rel="noopener">${esc(l.quelleText)}</a></div>
      </ha-card>`;
  }

  static get css() {
    return `
      :host { display: block; }
      ha-card { display: block; padding: 12px 16px 10px; overflow: hidden; }
      .titel { display: flex; justify-content: space-between; align-items: baseline; gap: 8px;
        font-size: var(--ha-card-header-font-size, 1.25rem); color: var(--ha-card-header-color, var(--primary-text-color));
        padding: 4px 0 6px; }
      .stand { font-size: 0.8rem; color: var(--secondary-text-color); cursor: pointer; white-space: nowrap; }
      section { margin-top: 6px; }
      h3 { margin: 10px 0 2px; font-size: 0.78rem; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase;
        color: var(--secondary-text-color); }
      .methode { text-transform: none; letter-spacing: 0; font-weight: 400; }
      .zeile { display: flex; align-items: center; gap: 10px; padding: 8px 4px; margin: 0 -4px;
        border-bottom: 1px solid var(--divider-color); cursor: pointer; border-radius: 6px; }
      section .zeile:last-child { border-bottom: none; }
      .zeile:hover, .zeile:focus-visible { background: var(--secondary-background-color); outline: none; }
      .text { flex: 1; min-width: 0; }
      .kopf { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; column-gap: 8px; }
      .label { font-weight: 500; color: var(--primary-text-color); overflow-wrap: anywhere; }
      .stufe, .wert { font-weight: 600; white-space: nowrap; }
      .wert { color: var(--primary-text-color); }
      .klein { font-size: 0.85rem; color: var(--secondary-text-color); line-height: 1.35; }
      .badge { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 30px; height: 30px;
        border-radius: 50%; border: 2px solid var(--divider-color); color: var(--primary-text-color); }
      .badge svg { width: 18px; height: 18px; }
      .badge.auf svg { transform: rotate(-45deg); }
      .badge.ab svg { transform: rotate(45deg); }
      .badge.unbekannt { color: var(--secondary-text-color); border-style: dashed; }
      .badge.platz { border-color: transparent; }
      .sp { flex: none; width: 84px; height: 32px; }
      .spark { width: 100%; height: 100%; display: block; }
      .skala { position: relative; margin: 6px 0 4px; height: 8px; }
      .track { position: absolute; inset: 0; border-radius: 999px;
        background: linear-gradient(90deg, ${SKALA[0]}, ${SKALA[1]} 50%, ${SKALA[2]}); }
      .tick { position: absolute; top: 0; bottom: 0; width: 2px; margin-left: -1px; background: rgba(255,255,255,0.75); }
      .marker { position: absolute; top: -4px; bottom: -4px; width: 6px; margin-left: -3px; border-radius: 3px;
        background: var(--primary-text-color); border: 2px solid var(--card-background-color, var(--ha-card-background, #fff)); box-sizing: border-box; }
      .leer .label { color: var(--secondary-text-color); }
      .fuss { margin-top: 8px; font-size: 0.75rem; }
      .fuss a { color: var(--secondary-text-color); text-decoration: none; }
      .fuss a:hover { text-decoration: underline; }
    `;
  }
}

if (!customElements.get('aretrend-card')) {
  customElements.define('aretrend-card', AretrendCard);
}

window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === 'aretrend-card')) {
  window.customCards.push({
    type: 'aretrend-card',
    name: 'AREtrend',
    description: 'Atemwegsviren im Abwasser, ARE oder Sentinella und COVID-19-Schätzung von aretrend.de und aretrend.ch',
    preview: true,
    documentationURL: 'https://github.com/nextmx/aretrend-ha',
    // Vorschlag im Dialog "Zum Dashboard hinzufügen", Reiter "Nach Entität": Wer dort einen Sensor von AREtrend
    // wählt, bekommt die Card des passenden Landes angeboten, vollständig und kompakt.
    getEntitySuggestion: (hass, entityId) => {
      const m = /^sensor\.aretrend_(de|ch)_/.exec(entityId ?? '');
      if (!m) return null;
      const land = m[1];
      const name = LAENDER[land].titel;
      return [
        { label: name, config: { type: 'custom:aretrend-card', land, ...(land === 'ch' ? { regionen: ['schweiz', 'zuerich'] } : {}) } },
        { label: `${name} kompakt`, config: { type: 'custom:aretrend-card', land, kompakt: true, abschnitte: ['abwasser'] } },
      ];
    },
  });
}

console.info(`%c AREtrend Card %c ${VERSION} `, 'background:#14663f;color:#fff;border-radius:3px 0 0 3px;padding:1px 4px',
  'background:#e0a21b;color:#000;border-radius:0 3px 3px 0;padding:1px 4px');
