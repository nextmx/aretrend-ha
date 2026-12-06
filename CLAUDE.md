# CLAUDE.md: AREtrend für Home Assistant

Integration (`custom_components/aretrend`) mit Card für Home Assistant zu aretrend.de (`nextmx/aretrend-de`) und
aretrend.ch (`nextmx/aretrend-ch`). Eigenes Repository, kein gemeinsamer Code mit den beiden Projekten, eigene
Versionsnummern. Die Regeln für Menschen stehen im README.

## Wo was steht

| Datei | Inhalt |
| --- | --- |
| `custom_components/aretrend/__init__.py` | Einrichtung je Land, stündlicher Abruf zur festen Minute, Auslieferung und Anmeldung der Card |
| `custom_components/aretrend/config_flow.py` | Einrichtungsdialog: Land wählen, ein Eintrag je Land |
| `custom_components/aretrend/coordinator.py` | Abruf von `api.php`; Übersicht Pflicht, Verläufe optional |
| `custom_components/aretrend/sensor.py` | Sensoren, entity_ids `sensor.aretrend_<land>_<key>`, Attribute für die Card |
| `custom_components/aretrend/const.py` | Version, Adressen, Minuten, Liste der Verläufe |
| `custom_components/aretrend/frontend/aretrend-card.js` | Card `custom:aretrend-card`, ohne Framework; `LAENDER` hält alles, was je Land verschieden ist |
| `custom_components/aretrend/brand/` | Icon und Logo (ab HA 2026.3), aus `public/assets/icon.svg` von aretrend-de gerendert |
| `custom_components/aretrend/translations/` | Texte des Dialogs (de, en); `strings.json` ist eine Kopie von `en.json` |
| `beispiele/dashboard.yaml` | Beispiel-Dashboard; `tests/ui.mjs` lädt es ins echte Frontend und prüft jede Ansicht |
| `.github/workflows/release.yml` | Release `v<Version>` mit Text aus `CHANGELOG.md`, sobald die Version neu ist |
| `.github/workflows/validate.yml` | HACS Action und Hassfest, Voraussetzung für den Standard-Store von HACS |
| `hacs.json` | Angaben für HACS (Typ Integration), Länder DE, CH, LI |
| `tests/mock_api.py` | Testserver mit den Feldern beider APIs |
| `tests/ha_lauf.py` | echtes Home Assistant gegen den Testserver: Dialog, Sensoren, Neuladen, Diagnose, Card |
| `tests/ui.mjs` | Card im echten Frontend (von `ha_lauf.py --ui` aufgerufen) |
| `tests/vorschau.mjs` | Card allein im Browser, hell und dunkel, mit Screenshots |

## Regeln für jede Änderung

1. Version an allen Stellen gleich setzen: `manifest.json`, `VERSION` in `const.py`, `VERSION` in
   `aretrend-card.js`, neuer Abschnitt `## <Version> (<Datum>)` oben in `CHANGELOG.md` (Markdown mit Punkten, wird
   zum Text des Releases). Vor jedem Release nach der Versionsnummer fragen, mit Vorschlag.
2. entity_ids und Namen der Attribute nicht ändern, ohne es als Bruch im CHANGELOG zu nennen. Card und Automationen
   der Nutzenden hängen daran.
3. Wortlaut von Trend und Datenalter folgt den Seiten: DE wie `public/index.php` von aretrend-de, CH wie
   `Web::changeText()` und `Web::sentinellaTrendBadge()` von aretrend-ch. Ändert sich dort etwas, hier nachziehen.
4. Texte für die Schweiz ohne ß. Personen neutral ohne Doppelpunkt. Kein Komma vor "und", "oder", "sowie".
5. Die Abwasserdaten der Schweiz enthalten eine Anlage in Liechtenstein; das steht in der Quellenangabe der Card. Die
   COVID-19-Schätzung "Schweiz" rechnet ohne sie. Dominik Steiger wird bei der Schätzung als Urheber der Methode genannt.
6. Ändert sich ein Feld der API in einem der beiden Projekte, `sensor.py`, `const.py`, Testserver und die Tabelle
   "Abhängigkeiten" im README anpassen.
7. Tests laufen lassen (README, Abschnitt "Tests"), mit `--ui` und `--fehler`.

## Lieferung an den Betreiber

- Git: lokal committen und den Diff zeigen ist erlaubt, vor jedem Push fragen. Autor ist der Betreiber wie in
  aretrend-de und aretrend-ch, Claude steht als `Co-Authored-By` im Commit. Gearbeitet wird direkt in `main`.
- Releases legt `.github/workflows/release.yml` nach dem Push selbst an, sobald die Version in `manifest.json` neu
  ist. Text ist der Abschnitt der Version in `CHANGELOG.md`. Ändert sich nur dieser Abschnitt, gleicht der Workflow
  den Text des bestehenden Releases an. Claude kann Releases nicht direkt anlegen.
- Nach jeder freigegebenen Version eine kurze Zusammenfassung für Discord im Chat zeigen: fette Überschrift
  **AREtrend Home Assistant <Version>** (ausgeschrieben, nicht "HA"), zwei bis drei Punkte mit 🔹 und je einer
  Leerzeile dazwischen, kurz die Wirkung.

## Erkenntnisse

- Die Card bindet Home Assistant per `add_extra_js_url` nur beim Laden der Seite ein. War die Seite vor dem Einrichten
  offen, fehlt sie bis zum Neuladen. Eine zusätzliche Lovelace-Ressource ändert daran nichts (getestet).
- Icon und Logo aus `brand/` zeigt Home Assistant erst ab 2026.3. Der Platzhalter beim Update-Eintrag von HACS kommt
  aus der zentralen Bildsammlung und ist nicht beeinflussbar.
- Vorschläge im Reiter "Nach Entität" kommen über `getEntitySuggestion` im Eintrag von `window.customCards`.
- Testumgebung: Home Assistant ab 2026.3 braucht Python 3.14.2. Für das Frontend fehlen nach `pip install` Pakete
  (`hassil`, `home-assistant-intents`, `numpy`, `PyTurboJPEG` mit libturbojpeg, `aiohasupervisor`), Versionen aus
  `package_constraints.txt`. Testkonfiguration braucht `recorder:` und `history:`. `url_path` eines Dashboards muss
  einen Bindestrich enthalten. `customElements.get()` taugt im Browser-Test nicht als Probe, `window.customCards` schon.
