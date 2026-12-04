# AREtrend für Home Assistant

Card und Sensoren für Home Assistant mit den Einstufungen von [aretrend.de](https://aretrend.de) (Deutschland, RKI-Daten) und [aretrend.ch](https://aretrend.ch) (Schweiz, BAG-Daten):

- Viruslast im Abwasser: SARS-CoV-2, Influenza und RSV mit Stufe, Trend, Skala und Datenalter
- Deutschland: akute Atemwegserkrankungen (GrippeWeb)
- Schweiz: Sentinella, Anteil positiver Proben
- COVID-19-Schätzung nach der Methode von Dominik Steiger
- je Wert ein kleiner Verlauf der letzten 26 Wochen

| Deutschland (hell) | Schweiz (dunkel) |
| --- | --- |
| ![Card Deutschland](docs/vorschau-de.png) | ![Card Schweiz](docs/vorschau-ch.png) |

Die Bilder zeigen Beispieldaten aus dem Testserver, keine echten Werte.

Die Einstufung ist eine eigene Berechnung von AREtrend und kein Angebot des RKI oder des BAG. Sie ersetzt keine medizinische Beratung.

## Aufbau

Zwei Teile, die zusammenarbeiten:

| Datei | Inhalt |
| --- | --- |
| `packages/aretrend_de.yaml` | Paket für Deutschland: holt die Daten von aretrend.de und legt sechs Sensoren an |
| `packages/aretrend_ch.yaml` | Paket für die Schweiz: holt die Daten von aretrend.ch und legt elf Sensoren an |
| `dist/aretrend-card.js` | Card `custom:aretrend-card` für das Dashboard, liest nur die Sensoren |

Home Assistant ruft die Daten selbst ab, nicht der Browser. Deshalb braucht es weder einen Schlüssel noch eine Freigabe auf den Servern von AREtrend. Die Sensoren stehen auch ohne die Card für Automationen und den Verlauf zur Verfügung.

## Voraussetzungen

- Home Assistant 2025.10 oder neuer (Option `default_entity_id` der Template-Entitäten). Getestet mit 2026.2.
- Zugriff auf `configuration.yaml`, etwa über das Add-on "File editor" oder "Studio Code Server".

## Installation

### 1. Paket einbinden

1. Ordner `packages` im Konfigurationsordner von Home Assistant anlegen, falls es ihn noch nicht gibt.
2. `aretrend_de.yaml` oder `aretrend_ch.yaml` (oder beide) dorthin kopieren.
3. In `configuration.yaml` einmalig eintragen, falls noch nicht vorhanden:

   ```yaml
   homeassistant:
     packages: !include_dir_named packages
   ```

4. Unter Einstellungen, System, Neu starten die Konfiguration prüfen und Home Assistant neu starten.

Nach dem Start stehen die Sensoren nach wenigen Sekunden bereit. Wer die Datei später ändert, braucht keinen Neustart: "Template-Entitäten neu laden" unter Entwicklerwerkzeuge, YAML lädt sie neu und ruft die Daten sofort ab.

### 2. Card installieren

**Mit HACS:** HACS, Menü oben rechts, "Benutzerdefinierte Repositories", `https://github.com/nextmx/aretrend-ha` mit dem Typ "Dashboard" hinzufügen. Danach "AREtrend" suchen und herunterladen. HACS trägt die Ressource selbst ein.

**Von Hand:** `dist/aretrend-card.js` nach `<config>/www/aretrend-card.js` kopieren. Unter Einstellungen, Dashboards, Menü oben rechts, Ressourcen eine neue Ressource anlegen: URL `/local/aretrend-card.js`, Typ "JavaScript-Modul". Nach einem Update der Datei den Browser-Cache leeren oder `?v=0.9.0` an die URL hängen.

### 3. Card ins Dashboard

Im Dashboard "Karte hinzufügen", nach "AREtrend" suchen. Der Editor bietet alle Einstellungen an. In YAML:

```yaml
type: custom:aretrend-card
land: de
```

```yaml
type: custom:aretrend-card
land: ch
regionen: [schweiz, zuerich]
```

## Einstellungen der Card

| Schlüssel | Standard | Bedeutung |
| --- | --- | --- |
| `land` | (Pflicht) | `de` oder `ch` |
| `titel` | AREtrend Deutschland bzw. AREtrend Schweiz | Überschrift |
| `abschnitte` | DE: `abwasser`, `are`, `schaetzung`; CH: `abwasser`, `sentinella`, `schaetzung` | Auswahl und Reihenfolge der Abschnitte |
| `regionen` | `[schweiz]` | nur CH: Regionen der Covid-Schätzung, `schweiz` und `zuerich` |
| `verlauf_aus` | `false` | `true` blendet den Verlauf aus |
| `skala_aus` | `false` | `true` blendet die Skala aus |
| `kompakt` | `false` | `true` zeigt nur Bezeichnung und Stufe oder Wert |
| `praefix` | `sensor.aretrend_de_` bzw. `sensor.aretrend_ch_` | nur nötig, wenn die Sensoren umbenannt wurden |

Ein Klick auf eine Zeile öffnet die Details des Sensors mit seinem Verlauf in Home Assistant. Ein Klick auf "Stand" zeigt den Datenstand.

Die Wörter der Stufen und ihre Farben kommen aus den Daten von aretrend.de und aretrend.ch. Die Card nennt also immer die Stufen der jeweiligen Seite (in Deutschland etwa "moderat" und "sehr hoch", in der Schweiz "erhöht" und "sehr stark").

## Sensoren

Der Zustand der Abwasser- und ARE-Sensoren ist die Stufe als Wort. Für Automationen eignet sich das Attribut `stufe` (0 = Grundniveau bis 4 = höchste Stufe). Die übrigen Sensoren tragen eine Zahl.

| Sensor | Zustand | Wichtige Attribute |
| --- | --- | --- |
| `sensor.aretrend_de_stand`, `sensor.aretrend_ch_stand` | Datum des jüngsten Messwerts | `stufen`, `zuletzt_abgerufen`, `quelle` |
| `sensor.aretrend_de_sars_cov_2`, `_influenza`, `_rsv` | Stufe | `stufe`, `position` (0 bis 100), `trend`, `aenderung`, `grundniveau`, `datum`, `verlauf` |
| `sensor.aretrend_ch_sars_cov_2`, `_influenza_a`, `_influenza_b`, `_rsv` | Stufe | `stufe`, `position`, `trend`, `aenderung`, `kw`, `datum`, `unter_bestimmungsgrenze`, `verlauf` |
| `sensor.aretrend_de_are` | Stufe | `inzidenz`, `kalenderwoche`, `saison`, `verlauf` |
| `sensor.aretrend_ch_sentinella_sars_cov_2`, `_influenza`, `_rsv` | Anteil positiver Proben in % | `proben`, `nachweise`, `ci_unten`, `ci_oben`, `trend`, `kw`, `verlauf` |
| `sensor.aretrend_de_covid_schaetzung` | geschätzte Infektionen je 100.000 Menschen und Woche | `niedrig`, `hoch`, `woche`, `trend`, `grundniveau`, `verlauf` |
| `sensor.aretrend_ch_schaetzung_schweiz`, `_zuerich` | geschätzte Infektionen pro 100'000 Menschen und Woche | `von`, `bis`, `kw`, `trend`, `aenderung`, `verlauf` |

`aenderung` ist die relative Änderung als Bruch (0.35 = +35 %). `verlauf` enthält die Werte der letzten 26 Wochen, `verlauf_daten` die zugehörigen Daten. Fehlt eine Woche, steht dort `null`. Die Zahl der Wochen steht als `wochen: 26` am Anfang der Aktionen im Paket.

Schlägt ein Abruf fehl, werden die Sensoren "nicht verfügbar". Ein alter Stand erscheint also nie als aktuell.

### Beispiel: Benachrichtigung bei hoher Viruslast

```yaml
automation:
  - alias: "AREtrend: SARS-CoV-2 im Abwasser hoch"
    triggers:
      - trigger: template
        value_template: "{{ state_attr('sensor.aretrend_de_sars_cov_2', 'stufe') | int(-1) >= 3 }}"
    actions:
      - action: notify.notify
        data:
          title: SARS-CoV-2 im Abwasser
          message: >
            Stufe {{ states('sensor.aretrend_de_sars_cov_2') }},
            Trend {{ state_attr('sensor.aretrend_de_sars_cov_2', 'trend') }}.
```

## Abruf und Last

| Paket | Zeitpunkt | Anfragen je Abruf |
| --- | --- | --- |
| Deutschland | stündlich zur Minute 25, beim Start, nach "Template-Entitäten neu laden" | 5 (Übersicht, drei Viren, ARE) |
| Schweiz | stündlich zur Minute 50, beim Start, nach "Template-Entitäten neu laden" | 10 (Übersicht, vier Viren, drei Sentinella-Reihen, zwei Regionen der Schätzung) |

Die Minuten liegen kurz nach den Imports der beiden Seiten (aretrend.de zwischen Minute 10 und 20, aretrend.ch zur Minute 42). Neue Daten erscheinen deshalb spätestens eine Stunde nach der Veröffentlichung durch RKI oder BAG in Home Assistant. Jede Anfrage trägt den User-Agent `AREtrend-HA/<Version>`.

## Abhängigkeiten zu aretrend.de und aretrend.ch

Die Pakete lesen die Felder von `api.php` der beiden Projekte. Ändern sich dort Namen oder Aufbau dieser Felder, müssen die Pakete mitgeändert werden:

| aretrend.de / aretrend.ch | hier |
| --- | --- |
| `api.php?type=overview`: `stand`, `stufen`, `viren`, `are` (DE), `sentinella` (CH), `schaetzung` | Sensoren in beiden Paketen |
| `api.php?type=virus`, `respiratory` (DE), `sentinella` (CH), `schaetzung` (CH): Spalten von `punkte` | Attribut `verlauf` |
| `Web::ALT_WARN`, `Web::ALT_STARK` (DE 8 und 15 Tage, CH 15 und 22 Tage) | `LAENDER` in `dist/aretrend-card.js` |
| `Trend::TREND_DAYS`, `Trend::TREND_STABLE_PERCENT` (15 Tage, 10 %) | `TREND_TAGE`, `STABIL_PROZENT` in `dist/aretrend-card.js` |
| Farben `--tone-0` bis `--tone-4` und Verlauf der Skala in `style.css` | `TOENE_HELL`, `TOENE_DUNKEL`, `SKALA` in `dist/aretrend-card.js` |

## Tests

Die Tests laufen unter Linux oder WSL und brauchen Home Assistant in einer eigenen Python-Umgebung sowie Node.js mit Playwright.

```bash
# Home Assistant mit beiden Paketen gegen den Testserver (tests/mock_api.py)
HASS=/pfad/zur/venv/bin/hass ZUSTAENDE=tests/zustaende.json tests/ha_lauf.sh
# dasselbe mit Fehlern der API: alle Sensoren müssen "unavailable" sein
HASS=/pfad/zur/venv/bin/hass tests/ha_lauf.sh fehler
# Card im Browser mit den Zuständen aus dem ersten Lauf, hell und dunkel, mit Screenshots
node tests/vorschau.mjs tests/zustaende.json vorschau
```

Der Testserver bildet die Felder der beiden APIs nach (Stand aretrend.de 1.9.1, aretrend.ch 1.8.8), die Zahlen sind erfunden.

## Version

Schema MAJOR.MINOR.PATCH wie bei aretrend.de und aretrend.ch: MINOR für neue Sensoren oder sichtbare Funktionen der Card, PATCH für Korrekturen, Texte und Darstellung. Die Nummer steht in `dist/aretrend-card.js` (`VERSION`), im Kopf beider Pakete, im User-Agent der Pakete und oben in `CHANGELOG.md`.

## Quellen und Namensnennung

- Deutschland: Robert Koch-Institut (RKI) und Umweltbundesamt, Abwassersurveillance AMELAG; RKI, GrippeWeb. Lizenz CC BY 4.0.
- Schweiz: Bundesamt für Gesundheit (BAG), Abwassermonitoring und Sentinella. Die Abwasserdaten enthalten eine Anlage in Liechtenstein. Die Covid-Schätzung "Schweiz" rechnet ohne sie.
- COVID-19-Schätzung: Methode von [Dominik Steiger](https://bsky.app/profile/dominiksteiger.bsky.social), Kalibrierung an der ONS Infection Survey.
- Einstufung, Trend und Methode: [aretrend.de](https://aretrend.de) und [aretrend.ch](https://aretrend.ch), dort ist der Rechenweg erklärt.

## Lizenz

Code unter der [Apache License 2.0](LICENSE). Wer die Card oder die Pakete weitergibt, muss die Datei `NOTICE` mitgeben und geänderte Dateien als geändert kennzeichnen. Die abgerufenen Daten unterliegen den Bedingungen ihrer Quellen (siehe oben).
