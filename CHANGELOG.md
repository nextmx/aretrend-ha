# Versionen von AREtrend für Home Assistant

Schema und Regeln im README, Abschnitt "Version". Neueste Version zuerst. Jede Version ist ein Abschnitt
`## <Version> (<Datum>)`. Sein Inhalt wird beim Push unverändert zum Text des Releases auf GitHub.

## 0.10.5 (06.12.2026)

- **Einheitliche Bezeichnung "COVID-19-Schätzung":** Die Card für die Schweiz hieß den Abschnitt bisher "Covid-Schätzung", die Sensoren "Covid-Schätzung Schweiz" und "Covid-Schätzung Zürich". Jetzt heißt es überall "COVID-19-Schätzung" wie in Deutschland. Die entity_ids bleiben gleich, nur die angezeigten Namen ändern sich. Wer einen Sensor selbst umbenannt hat, behält seinen Namen.
- **Einheit:** Das Attribut `einheit` der deutschen Schätzung lautet jetzt "Infektionen pro 100.000 Menschen und Woche" wie in der Schweiz und in der Card (bisher "je").
- **Beispiel-Dashboard:** Titel "Sentinella: Anteil positiver Proben" wie in der Card.

## 0.10.4 (05.12.2026)

- **Vorbereitung für den Standard-Store von HACS:** `hacs.json` nennt die Länder (Deutschland, Schweiz, Liechtenstein). In Home Assistant mit einem anderen Land blendet der Store AREtrend dann aus, als benutzerdefiniertes Repository bleibt es überall nutzbar.
- **Manifest:** Kategorien für den Katalog (Öffentliche Warnungen, Gesundheit) und `@nextmx` als Codeowner.
- **Prüfungen:** HACS Action und Hassfest laufen bei jedem Push und täglich (`.github/workflows/validate.yml`).
- An Sensoren und Card ändert sich nichts.

## 0.10.3 (05.12.2026)

- **Trendpfeil am Grundniveau:** Steht ein Virus in Deutschland nahe am Grundniveau ("Trend: kein Anstieg"), zeigt der Pfeil jetzt immer waagerecht, wie auf aretrend.de. Bisher übernahm die Card die gerechnete Richtung. aretrend.de lieferte bis 1.9.1 bei Influenza "steigend" zusammen mit dem Grundniveau, der Pfeil zeigte dann nach oben und daneben stand "kein Anstieg". aretrend.de 1.10.0 behebt das auf dem Server, die Card verlässt sich trotzdem nicht mehr darauf.
- **Tests:** Der Testserver liefert für RSV Deutschland diesen widersprüchlichen Fall, `tests/ui.mjs` prüft den waagerechten Pfeil.

## 0.10.2 (04.12.2026)

- **Hinweis nach dem Einrichten:** Die Meldung am Ende von "Integration hinzufügen" sagt jetzt, dass die Seite einmal neu geladen werden muss (Strg+F5, in der App neu öffnen). Ohne Neuladen meldet das Dashboard "Custom element doesn't exist: aretrend-card", weil Home Assistant die Card nur beim Laden der Seite einbindet.
- **README:** neuer Abschnitt "Fehlerbehebung".

## 0.10.1 (04.12.2026)

- **Icon und Logo** für die Integration, aus dem Icon von aretrend.de. Home Assistant zeigt sie ab 2026.3 auf der Seite der Integration statt "icon not available".
- **Card leichter finden:** Im Dialog "Zum Dashboard hinzufügen" schlägt Home Assistant die Card jetzt im Reiter "Nach Entität" zu jedem Sensor von AREtrend vor, vollständig und kompakt. Im Reiter "Nach Karte" zeigt sie eine Vorschau für das eingerichtete Land.
- **Beispiel-Dashboard** `beispiele/dashboard.yaml` mit den Ansichten Übersicht, Verlauf und Kompakt. Anleitung im README.

Getestet mit Home Assistant 2026.12.

## 0.10.0 (04.12.2026)

Integration statt YAML-Pakete: Niemand muss mehr Dateien oder `configuration.yaml` anfassen.

- **Installation** über HACS (Typ Integration), Einrichtung über "Integration hinzufügen" mit der Wahl des Landes.
- **Je Land ein Eintrag** mit eigenem Gerät: Deutschland 6 Sensoren, Schweiz 10.
- **Card inklusive:** Die Integration liefert die Card selbst aus, eine Ressource im Dashboard ist nicht nötig.
- **Sensoren** mit denselben entity_ids und Attributen wie 0.9.0. Abruf wie bisher stündlich zur Minute 25 bzw. 50, die Anfragen eines Abrufs laufen gleichzeitig.
- **Datenbank geschont:** Verlauf und Stufen speichert Home Assistant nicht mehr in seiner Datenbank.
- **Neu:** Diagnosedaten je Eintrag.

Wer 0.9.0 eingebunden hat: Pakete und Ressource vorher entfernen. Korrektur: 0.9.0 nannte für die Schweiz 11 Sensoren, es waren 10.

## 0.9.0 (04.12.2026)

Erste Fassung.

- **Pakete** `aretrend_de.yaml` (6 Sensoren) und `aretrend_ch.yaml` (10 Sensoren) mit stündlichem Abruf über `rest_command` und trigger-basierten Template-Sensoren.
- **Card** `custom:aretrend-card` für beide Länder: Stufe, Trend, Skala, Datenalter und Verlauf der letzten 26 Wochen, Formular im Card-Editor.

Getestet mit Home Assistant 2026.2 gegen einen Testserver mit den Feldern von aretrend.de 1.9.1 und aretrend.ch 1.8.8.
