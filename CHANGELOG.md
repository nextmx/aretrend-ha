# Versionen von AREtrend für Home Assistant

Schema und Regeln im README, Abschnitt "Version". Neueste Version zuerst.

| Version | Datum | Änderung |
| --- | --- | --- |
| 0.9.0 | 04.12.2026 | Erste Fassung. Pakete `aretrend_de.yaml` (6 Sensoren) und `aretrend_ch.yaml` (11 Sensoren) mit stündlichem Abruf über `rest_command` und trigger-basierte Template-Sensoren. Card `custom:aretrend-card` für beide Länder mit Stufe, Trend, Skala, Datenalter und Verlauf der letzten 26 Wochen, Formular im Card-Editor. Getestet mit Home Assistant 2026.2 gegen einen Testserver mit den Feldern von aretrend.de 1.9.1 und aretrend.ch 1.8.8. |
