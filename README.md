# AREtrend für Home Assistant

Integration und Card für Home Assistant mit den Einstufungen von [aretrend.de](https://aretrend.de) (Deutschland, RKI-Daten) und [aretrend.ch](https://aretrend.ch) (Schweiz, BAG-Daten):

- Viruslast im Abwasser: SARS-CoV-2, Influenza und RSV mit Stufe, Trend, Skala und Datenalter
- Deutschland: akute Atemwegserkrankungen (GrippeWeb)
- Schweiz: Sentinella, Anteil positiver Proben
- COVID-19-Schätzung nach der Methode von Dominik Steiger
- je Wert ein kleiner Verlauf der letzten 26 Wochen

![AREtrend Deutschland und Schweiz im Dashboard](docs/vorschau.png)

Das Bild zeigt Beispieldaten aus dem Testserver, keine echten Werte.

Die Einstufung ist eine eigene Berechnung von AREtrend und kein Angebot des RKI oder des BAG. Sie ersetzt keine medizinische Beratung.

## Installation

Voraussetzung: Home Assistant 2025.10 oder neuer mit [HACS](https://hacs.xyz). Getestet mit 2026.2 und 2026.12. Das Icon der Integration erscheint ab 2026.3.

1. **Herunterladen:** In HACS nach "AREtrend" suchen, herunterladen und Home Assistant neu starten.
2. **Land einrichten:** Einstellungen, Geräte & Dienste, "Integration hinzufügen", "AREtrend" suchen und das Land wählen. Für Deutschland und die Schweiz die Integration zweimal hinzufügen, je Land ein Eintrag.
3. **Card ins Dashboard:** Im Dashboard "Karte hinzufügen". Im Reiter "Nach Entität" einen Sensor von AREtrend wählen, etwa "SARS-CoV-2". Unter den Vorschlägen stehen nach den Kacheln von Home Assistant die Cards "AREtrend Deutschland" bzw. "AREtrend Schweiz", vollständig und kompakt. Alternativ im Reiter "Nach Karte" unter den benutzerdefinierten Karten "AREtrend" wählen. Der Editor bietet alle Einstellungen an.

**Wichtig nach Schritt 2:** Die Seite einmal neu laden (am Computer Strg+F5, Mac Cmd+Shift+R, in der App von Home Assistant die App schließen und neu öffnen). Home Assistant bindet die Card nur beim Laden der Seite ein. War die Seite schon offen, bevor die Integration lief, kennt sie die Card noch nicht. Die Meldung nach dem Einrichten weist darauf hin.

Eine Datei muss dafür niemand anfassen. Die Integration liefert die Card selbst aus und meldet sie im Frontend an, eine Ressource im Dashboard ist nicht nötig. Updates kommen über HACS für Integration und Card zusammen. Nach einem Update einmal neu starten und die Seite im Browser neu laden.

Findet HACS "AREtrend" nicht, ist in Home Assistant meist ein anderes Land als Deutschland, die Schweiz oder Liechtenstein eingestellt (siehe "HACS-Store"). Dann in HACS das Menü oben rechts öffnen, "Benutzerdefinierte Repositories", `https://github.com/nextmx/aretrend-ha` mit dem Typ "Integration" hinzufügen und weiter wie in Schritt 1.

Ohne HACS: Den Ordner `custom_components/aretrend` nach `<config>/custom_components/aretrend` kopieren und neu starten. Weiter mit Schritt 2.

Wer Version 0.9.0 mit den YAML-Paketen ausprobiert hat: Die Pakete `aretrend_de.yaml` und `aretrend_ch.yaml` sowie die Ressource `/local/aretrend-card.js` vorher entfernen und neu starten. Sonst bekommen die Sensoren der Integration den Zusatz `_2`.

## Beispiel-Dashboard

`beispiele/dashboard.yaml` ist ein fertiges Dashboard mit drei Ansichten: "Übersicht" mit beiden Cards, "Verlauf" mit Diagrammen von Home Assistant für Schätzung, Sentinella und Stufen, "Kompakt" mit der Viruslast beider Länder in Kurzform.

1. Einstellungen, Dashboards, "Dashboard hinzufügen", "Neues Dashboard von Grund auf", Name "AREtrend".
2. Das neue Dashboard öffnen, Stift oben rechts, Menü mit den drei Punkten, "Raw-Konfigurationseditor".
3. Den ganzen Inhalt durch die Datei ersetzen und speichern.

Wer nur ein Land eingerichtet hat, löscht die Karten des anderen. Die Ansicht "Verlauf" nutzt die Aufzeichnung von Home Assistant und füllt sich erst mit der Zeit. Die Verläufe in den Cards kommen dagegen direkt von aretrend und reichen sofort 26 Wochen zurück.

## Card in YAML

```yaml
type: custom:aretrend-card
land: de
```

```yaml
type: custom:aretrend-card
land: ch
regionen: [schweiz, zuerich]
```

| Schlüssel | Standard | Bedeutung |
| --- | --- | --- |
| `land` | (Pflicht) | `de` oder `ch` |
| `titel` | AREtrend Deutschland bzw. AREtrend Schweiz | Überschrift |
| `abschnitte` | DE: `abwasser`, `are`, `schaetzung`; CH: `abwasser`, `sentinella`, `schaetzung` | Auswahl und Reihenfolge der Abschnitte |
| `regionen` | `[schweiz]` | nur CH: Regionen der COVID-19-Schätzung, `schweiz` und `zuerich` |
| `verlauf_aus` | `false` | `true` blendet den Verlauf aus |
| `skala_aus` | `false` | `true` blendet die Skala aus |
| `kompakt` | `false` | `true` zeigt nur Bezeichnung und Stufe oder Wert |
| `praefix` | `sensor.aretrend_de_` bzw. `sensor.aretrend_ch_` | nur nötig, wenn die Sensoren umbenannt wurden |

Ein Klick auf eine Zeile öffnet die Details des Sensors mit seinem Verlauf in Home Assistant. Ein Klick auf "Stand" zeigt den Datenstand.

Die Wörter der Stufen und ihre Farben kommen aus den Daten von aretrend.de und aretrend.ch. Die Card nennt also immer die Stufen der jeweiligen Seite (in Deutschland etwa "moderat" und "sehr hoch", in der Schweiz "erhöht" und "sehr stark").

## Sensoren

Jedes Land erscheint als eigenes Gerät "AREtrend Deutschland" oder "AREtrend Schweiz" (6 und 10 Sensoren). Der Zustand der Abwasser- und ARE-Sensoren ist die Stufe als Wort. Für Automationen eignet sich das Attribut `stufe` (0 = Grundniveau bis 4 = höchste Stufe). Die übrigen Sensoren tragen eine Zahl.

| Sensor | Zustand | Wichtige Attribute |
| --- | --- | --- |
| `sensor.aretrend_de_stand`, `sensor.aretrend_ch_stand` | Datum des jüngsten Messwerts | `stufen`, `zuletzt_abgerufen`, `quelle` |
| `sensor.aretrend_de_sars_cov_2`, `_influenza`, `_rsv` | Stufe | `stufe`, `position` (0 bis 100), `trend`, `aenderung`, `grundniveau`, `datum`, `verlauf` |
| `sensor.aretrend_ch_sars_cov_2`, `_influenza_a`, `_influenza_b`, `_rsv` | Stufe | `stufe`, `position`, `trend`, `aenderung`, `kw`, `datum`, `unter_bestimmungsgrenze`, `verlauf` |
| `sensor.aretrend_de_are` | Stufe | `inzidenz`, `kalenderwoche`, `saison`, `verlauf` |
| `sensor.aretrend_ch_sentinella_sars_cov_2`, `_influenza`, `_rsv` | Anteil positiver Proben in % | `proben`, `nachweise`, `ci_unten`, `ci_oben`, `trend`, `kw`, `verlauf` |
| `sensor.aretrend_de_covid_schaetzung` | geschätzte Infektionen pro 100.000 Menschen und Woche | `niedrig`, `hoch`, `woche`, `trend`, `grundniveau`, `verlauf` |
| `sensor.aretrend_ch_schaetzung_schweiz`, `_zuerich` | geschätzte Infektionen pro 100'000 Menschen und Woche | `von`, `bis`, `kw`, `trend`, `aenderung`, `verlauf` |

`aenderung` ist die relative Änderung als Bruch (0.35 = +35 %). `verlauf` enthält die Werte der letzten 26 Wochen, `verlauf_daten` die zugehörigen Daten. Fehlt eine Woche, steht dort `null`. Diese beiden Attribute und `stufen` speichert Home Assistant nicht in seiner Datenbank, sie stehen jederzeit frisch im Zustand.

Schlägt ein Abruf fehl, werden die Sensoren "nicht verfügbar". Ein alter Stand erscheint also nie als aktuell. Ist aretrend beim Start nicht erreichbar, versucht Home Assistant die Einrichtung im Hintergrund erneut. Unter Geräte & Dienste, AREtrend, Menü eines Eintrags, gibt es "Diagnosedaten herunterladen" mit dem Stand des letzten Abrufs.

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

## Fehlerbehebung

| Meldung oder Bild | Ursache | Abhilfe |
| --- | --- | --- |
| "Custom element doesn't exist: aretrend-card" oder "Custom element not found" | Die Seite wurde geladen, bevor die Integration lief. Home Assistant bindet die Card nur beim Laden der Seite ein. | Seite neu laden (Strg+F5), in der App die App neu öffnen. Hilft das nicht: Home Assistant neu starten, prüfen, dass unter Geräte & Dienste mindestens ein Eintrag "AREtrend" geladen ist, dann erneut neu laden. |
| Card meldet "Sensor nicht gefunden" | Für dieses Land gibt es keinen Eintrag, oder aretrend war beim Start nicht erreichbar | Land unter Geräte & Dienste hinzufügen. Steht der Eintrag auf "Fehler, wird wiederholt", wartet Home Assistant auf den nächsten Versuch. |
| Sensoren "nicht verfügbar" | Der letzte Abruf ist gescheitert | Diagnosedaten des Eintrags herunterladen, dort steht der Fehler. Der nächste Abruf kommt zur vollen Stunde plus 25 (DE) bzw. 50 (CH) Minuten. |
| "icon not available" auf der Seite der Integration | Home Assistant vor 2026.3 | Home Assistant aktualisieren. Das Icon kommt aus `brand/` der Integration. |
| Platzhalter-Icon beim Update-Eintrag von HACS | HACS holt dieses Bild aus der zentralen Bildsammlung, nicht aus der Integration | Nicht von AREtrend beeinflussbar, ohne Folgen |
| Sensoren heißen `..._2` | Die YAML-Pakete aus 0.9.0 sind noch eingebunden | Pakete und Ressource `/local/aretrend-card.js` entfernen, die `_2`-Sensoren löschen, neu starten |

## Abruf und Last

| Land | Zeitpunkt | Anfragen je Abruf |
| --- | --- | --- |
| Deutschland | stündlich zur Minute 25 und beim Einrichten oder Neuladen | 5 (Übersicht, drei Viren, ARE) |
| Schweiz | stündlich zur Minute 50 und beim Einrichten oder Neuladen | 10 (Übersicht, vier Viren, drei Sentinella-Reihen, zwei Regionen der Schätzung) |

Die Minuten liegen kurz nach den Imports der beiden Seiten (aretrend.de zwischen Minute 10 und 20, aretrend.ch zur Minute 42). Neue Daten erscheinen deshalb spätestens eine Stunde nach der Veröffentlichung durch RKI oder BAG in Home Assistant. Die Anfragen eines Abrufs laufen gleichzeitig und tragen den User-Agent `AREtrend-HA/<Version>`.

## Aufbau

| Datei | Inhalt |
| --- | --- |
| `custom_components/aretrend/__init__.py` | Einrichtung je Land, stündlicher Abruf, Auslieferung der Card |
| `custom_components/aretrend/config_flow.py` | Dialog "Integration hinzufügen" mit der Wahl des Landes |
| `custom_components/aretrend/coordinator.py` | Abruf von `api.php` |
| `custom_components/aretrend/sensor.py` | Sensoren und ihre Attribute |
| `custom_components/aretrend/diagnostics.py` | Diagnosedaten |
| `custom_components/aretrend/frontend/aretrend-card.js` | Card `custom:aretrend-card`, ohne Framework |
| `custom_components/aretrend/const.py` | Adressen, Minuten, Version |
| `beispiele/dashboard.yaml` | Beispiel-Dashboard, im Test gegen das echte Frontend geprüft |
| `custom_components/aretrend/brand/` | Icon und Logo, gerendert aus `public/assets/icon.svg` von aretrend-de |

## Abhängigkeiten zu aretrend.de und aretrend.ch

Die Integration liest die Felder von `api.php` der beiden Projekte. Ändern sich dort Namen oder Aufbau dieser Felder, muss sie mitgeändert werden:

| aretrend.de / aretrend.ch | hier |
| --- | --- |
| `api.php?type=overview`: `stand`, `stufen`, `viren`, `are` (DE), `sentinella` (CH), `schaetzung` | `sensor.py` |
| `api.php?type=virus`, `respiratory` (DE), `sentinella` (CH), `schaetzung` (CH): Spalten von `punkte` | `VERLAEUFE` in `const.py`, `_verlauf()` in `sensor.py` |
| Import per Cron (DE Minute 10 bis 20, CH Minute 42) | `ABRUF_MINUTE` in `const.py` |
| `Web::ALT_WARN`, `Web::ALT_STARK` (DE 8 und 15 Tage, CH 15 und 22 Tage) | `LAENDER` in `aretrend-card.js` |
| `Trend::TREND_DAYS`, `Trend::TREND_STABLE_PERCENT` (15 Tage, 10 %) | `TREND_TAGE`, `STABIL_PROZENT` in `aretrend-card.js` |
| Farben `--tone-0` bis `--tone-4` und Verlauf der Skala in `style.css` | `TOENE_HELL`, `TOENE_DUNKEL`, `SKALA` in `aretrend-card.js` |

## Tests

Die Tests laufen unter Linux oder WSL. Sie brauchen Home Assistant in einer eigenen Python-Umgebung und für `--ui` sowie die Vorschau Node.js mit Playwright. Fehlen in dieser Umgebung Pakete, die das Frontend beim Start braucht (etwa `hassil`, `home-assistant-intents`, `numpy`, `PyTurboJPEG`), bleibt die Oberfläche bei "Loading data" stehen. Dann die Versionen aus `homeassistant/package_constraints.txt` nachinstallieren.

```bash
# Integration in einem echten Home Assistant gegen den Testserver (tests/mock_api.py):
# Einrichtungsdialog für beide Länder, alle Sensoren, Neuladen, Diagnose, Auslieferung von Card und Icon.
# --ui prüft zusätzlich die Card im echten Frontend, --zustaende schreibt die Zustände für die Vorschau.
HASS=/pfad/zur/venv/bin/hass python3 tests/ha_lauf.py --ui --zustaende tests/zustaende.json
# dasselbe mit Fehlern der API: Die Einträge müssen auf einen neuen Versuch warten.
HASS=/pfad/zur/venv/bin/hass python3 tests/ha_lauf.py --fehler
# Card allein im Browser, hell und dunkel, mit fehlenden Sensoren, mit Screenshots
node tests/vorschau.mjs tests/zustaende.json vorschau
```

Der Testserver bildet die Felder der beiden APIs nach (Stand aretrend.de 1.10.0, aretrend.ch 1.8.8), die Zahlen sind erfunden. Die Umgebungsvariablen `ARETREND_TEST_URL_DE` und `ARETREND_TEST_URL_CH` lenken die Integration auf ihn um.

## Version

Schema MAJOR.MINOR.PATCH wie bei aretrend.de und aretrend.ch: MINOR für neue Sensoren oder sichtbare Funktionen, PATCH für Korrekturen, Texte und Darstellung. Die Nummer steht in `manifest.json`, in `const.py` (`VERSION`), in `aretrend-card.js` (`VERSION`) und oben in `CHANGELOG.md`. Nach dem Push legt GitHub Actions (`.github/workflows/release.yml`) den Release `v<Version>` selbst an, mit dem Abschnitt der Version aus `CHANGELOG.md` als Text. HACS bietet ihn dann als Update an.

## HACS-Store

AREtrend ist im Standard-Store von HACS und lässt sich dort direkt über die Suche finden. `hacs.json` nennt die Länder (`DE`, `CH`, `LI` wegen der Anlage in Liechtenstein). HACS zeigt die Integration im Store deshalb nur, wenn in Home Assistant eines dieser Länder eingestellt ist. Für alle anderen bleibt der Weg über ein benutzerdefiniertes Repository (siehe Installation). Damit AREtrend im Store bleibt, prüft `.github/workflows/validate.yml` bei jedem Push, einmal täglich und von Hand die HACS Action (Kategorie Integration) und Hassfest. Beide müssen ohne Ausnahmen bestehen.

## Quellen und Namensnennung

- Deutschland: Robert Koch-Institut (RKI) und Umweltbundesamt, Abwassersurveillance AMELAG; RKI, GrippeWeb. Lizenz CC BY 4.0.
- Schweiz: Bundesamt für Gesundheit (BAG), Abwassermonitoring und Sentinella. Die Abwasserdaten enthalten eine Anlage in Liechtenstein. Die COVID-19-Schätzung "Schweiz" rechnet ohne sie.
- COVID-19-Schätzung: Methode von [Dominik Steiger](https://bsky.app/profile/dominiksteiger.bsky.social), Kalibrierung an der ONS Infection Survey.
- Einstufung, Trend und Methode: [aretrend.de](https://aretrend.de) und [aretrend.ch](https://aretrend.ch), dort ist der Rechenweg erklärt.

## Lizenz

Code unter der [Apache License 2.0](LICENSE). Wer die Integration oder die Card weitergibt, muss die Datei `NOTICE` mitgeben und geänderte Dateien als geändert kennzeichnen. Die abgerufenen Daten unterliegen den Bedingungen ihrer Quellen (siehe oben).
