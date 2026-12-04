# CLAUDE.md: AREtrend für Home Assistant

Card und Sensorpakete für Home Assistant zu aretrend.de (`nextmx/aretrend-de`) und aretrend.ch (`nextmx/aretrend-ch`).
Eigenes Repository, kein gemeinsamer Code mit den beiden Projekten, eigene Versionsnummern. Die Regeln für Menschen
stehen im README.

## Wo was steht

| Datei | Inhalt |
| --- | --- |
| `packages/aretrend_de.yaml`, `aretrend_ch.yaml` | `rest_command` und trigger-basierte Template-Sensoren je Land |
| `dist/aretrend-card.js` | Card `custom:aretrend-card`, ohne Framework; `LAENDER` hält alles, was je Land verschieden ist |
| `hacs.json` | Angaben für HACS (Typ Dashboard) |
| `tests/mock_api.py` | Testserver mit den Feldern beider APIs |
| `tests/ha_lauf.sh` | echtes Home Assistant gegen den Testserver, gibt die Zustände aus |
| `tests/vorschau.mjs` | Card im Browser, hell und dunkel, mit Screenshots |

## Regeln für jede Änderung

1. Version an allen Stellen gleich setzen: `VERSION` in `dist/aretrend-card.js`, Kopf und User-Agent beider Pakete,
   oberste Zeile in `CHANGELOG.md`. Vor jedem Release nach der Versionsnummer fragen, mit Vorschlag.
2. Wortlaut von Trend und Datenalter folgt den Seiten: DE wie `public/index.php` von aretrend-de, CH wie
   `Web::changeText()` und `Web::sentinellaTrendBadge()` von aretrend-ch. Ändert sich dort etwas, hier nachziehen.
3. Texte für die Schweiz ohne ß. Personen neutral ohne Doppelpunkt. Kein Komma vor "und", "oder", "sowie".
4. Die Abwasserdaten der Schweiz enthalten eine Anlage in Liechtenstein; das steht in der Quellenangabe der Card. Die
   Covid-Schätzung "Schweiz" rechnet ohne sie. Dominik Steiger wird bei der Schätzung als Urheber der Methode genannt.
5. Ändert sich ein Feld der API in einem der beiden Projekte, Pakete, Testserver und die Tabelle "Abhängigkeiten" im
   README anpassen.
6. Tests laufen lassen (README, Abschnitt "Tests").

## Lieferung an den Betreiber

- Git: lokal committen und den Diff zeigen ist erlaubt, vor jedem Push fragen. Autor ist der Betreiber wie in
  aretrend-de und aretrend-ch, Claude steht als `Co-Authored-By` im Commit. Gearbeitet wird direkt in `main`.
- HACS installiert aus GitHub-Releases, wenn es welche gibt, sonst aus `main`. Nach einem Push mit neuer Version ein
  Release mit dem Tag `v<Version>` anlegen.
- Nach jeder freigegebenen Version eine kurze Zusammenfassung für Discord im Chat zeigen: fette Überschrift
  **AREtrend HA <Version>**, zwei bis drei Punkte mit 🔹, kurz die Wirkung.
