"""Diagnose: Stand des letzten Abrufs, ohne die langen Reihen."""

from __future__ import annotations

from typing import Any

from homeassistant.core import HomeAssistant

from .const import BASIS_URL, VERSION
from .coordinator import AretrendConfigEntry


async def async_get_config_entry_diagnostics(hass: HomeAssistant, entry: AretrendConfigEntry) -> dict[str, Any]:
    c = entry.runtime_data
    d = c.data
    u = dict(d.uebersicht) if d else {}
    # Lange Reihen kürzen, sie helfen bei der Fehlersuche nicht.
    if isinstance(u.get("schaetzung"), dict):
        u["schaetzung"] = {k: v for k, v in u["schaetzung"].items() if k != "serie"}
    for k in ("daten", "anlagen", "dzf", "varianten"):
        u.pop(k, None)
    return {
        "integration": VERSION,
        "land": c.land,
        "quelle": BASIS_URL[c.land],
        "letzter_abruf_erfolgreich": c.last_update_success,
        "letzte_ausnahme": repr(c.last_exception) if c.last_exception else None,
        "verlaeufe": {k: len(v) for k, v in (d.verlaeufe.items() if d else [])},
        "uebersicht": u,
    }
