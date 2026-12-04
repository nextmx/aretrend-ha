# Versionen von AREtrend für Home Assistant

Schema und Regeln im README, Abschnitt "Version". Neueste Version zuerst.

| Version | Datum | Änderung |
| --- | --- | --- |
| 0.10.0 | 04.12.2026 | Integration statt YAML-Pakete, damit niemand Dateien oder `configuration.yaml` anfassen muss. Installation über HACS (Typ Integration), Einrichtung über "Integration hinzufügen" mit der Wahl des Landes, je Land ein Eintrag mit eigenem Gerät. Die Integration liefert die Card selbst aus und meldet sie im Frontend an, die Ressource im Dashboard entfällt. Sensoren mit denselben entity_ids und Attributen wie 0.9.0 (DE 6, CH 10). Abruf wie bisher stündlich zur Minute 25 bzw. 50, die Anfragen eines Abrufs laufen gleichzeitig. Verlauf und Stufen werden nicht mehr in der Datenbank von Home Assistant gespeichert. Neu: Diagnosedaten je Eintrag. Pakete `packages/` und `dist/` entfernt. Korrektur: 0.9.0 nannte für die Schweiz 11 Sensoren, es waren 10. |
| 0.9.0 | 04.12.2026 | Erste Fassung. Pakete `aretrend_de.yaml` (6 Sensoren) und `aretrend_ch.yaml` (11 Sensoren) mit stündlichem Abruf über `rest_command` und trigger-basierte Template-Sensoren. Card `custom:aretrend-card` für beide Länder mit Stufe, Trend, Skala, Datenalter und Verlauf der letzten 26 Wochen, Formular im Card-Editor. Getestet mit Home Assistant 2026.2 gegen einen Testserver mit den Feldern von aretrend.de 1.9.1 und aretrend.ch 1.8.8. |
