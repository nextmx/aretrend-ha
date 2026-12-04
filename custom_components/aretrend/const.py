"""Konstanten der Integration AREtrend."""

from __future__ import annotations

import os
from typing import Final

DOMAIN: Final = "aretrend"
VERSION: Final = "0.10.0"

CONF_LAND: Final = "land"

# Basisadressen der beiden Projekte. Die Umgebungsvariablen dienen nur den Tests (tests/ha_lauf.sh), die einen
# Testserver statt der echten Seiten verwenden.
BASIS_URL: Final = {
    "de": os.environ.get("ARETREND_TEST_URL_DE", "https://aretrend.de"),
    "ch": os.environ.get("ARETREND_TEST_URL_CH", "https://aretrend.ch"),
}

TITEL: Final = {"de": "AREtrend Deutschland", "ch": "AREtrend Schweiz"}

# Minute des stündlichen Abrufs. aretrend.de importiert zwischen Minute 10 und 20, aretrend.ch zur Minute 42.
ABRUF_MINUTE: Final = {"de": 25, "ch": 50}

# Wochen im Attribut "verlauf" (Sparkline der Card).
WOCHEN: Final = 26

USER_AGENT: Final = f"AREtrend-HA/{VERSION} (+https://github.com/nextmx/aretrend-ha)"

# Abrufe je Land neben der Übersicht: Schlüssel im Ergebnis, Typ und id für api.php.
VERLAEUFE: Final = {
    "de": {
        "virus:sars-cov-2": ("virus", "sars-cov-2"),
        "virus:influenza": ("virus", "influenza"),
        "virus:rsv": ("virus", "rsv"),
        "are": ("respiratory", None),
    },
    "ch": {
        "virus:sars-cov-2": ("virus", "sars-cov-2"),
        "virus:influenza-a": ("virus", "influenza-a"),
        "virus:influenza-b": ("virus", "influenza-b"),
        "virus:rsv": ("virus", "rsv"),
        "sentinella:sars-cov-2": ("sentinella", "sars-cov-2"),
        "sentinella:influenza": ("sentinella", "influenza"),
        "sentinella:respiratory_syncytial_virus": ("sentinella", "respiratory_syncytial_virus"),
        "schaetzung:schweiz": ("schaetzung", "schweiz"),
        "schaetzung:zuerich": ("schaetzung", "zuerich"),
    },
}

# Adresse, unter der die Integration die Card ausliefert.
CARD_URL: Final = "/aretrend/aretrend-card.js"
