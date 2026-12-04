"""Abruf der Daten von aretrend.de oder aretrend.ch."""

from __future__ import annotations

import asyncio
from dataclasses import dataclass, field
import logging
from typing import Any

import aiohttp

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed

from .const import BASIS_URL, CONF_LAND, DOMAIN, USER_AGENT, VERLAEUFE

_LOGGER = logging.getLogger(__name__)

TIMEOUT = aiohttp.ClientTimeout(total=30)


@dataclass
class AretrendDaten:
    """Ergebnis eines Abrufs: Übersicht und Verlaufsreihen (Spalten von "punkte" je Reihe)."""

    uebersicht: dict[str, Any]
    verlaeufe: dict[str, list[list[Any]]] = field(default_factory=dict)


type AretrendConfigEntry = ConfigEntry[AretrendCoordinator]


class AretrendCoordinator(DataUpdateCoordinator[AretrendDaten]):
    """Holt Übersicht und Verläufe eines Landes.

    Die Übersicht ist Pflicht: Fehlt sie, gilt der Abruf als gescheitert und alle Sensoren werden "nicht verfügbar".
    Ein alter Stand erscheint so nie als aktuell. Ein fehlender Verlauf lässt nur die Sparkline leer.
    Der Zeitpunkt der Abrufe steht in __init__.py (stündlich zur festen Minute), deshalb kein update_interval.
    """

    config_entry: AretrendConfigEntry

    def __init__(self, hass: HomeAssistant, entry: AretrendConfigEntry) -> None:
        self.land: str = entry.data[CONF_LAND]
        super().__init__(
            hass,
            _LOGGER,
            config_entry=entry,
            name=f"{DOMAIN}_{self.land}",
            update_interval=None,
        )
        self._session = async_get_clientsession(hass)
        self._basis = BASIS_URL[self.land].rstrip("/")

    async def _hole(self, typ: str, kennung: str | None) -> Any:
        params = {"type": typ}
        if kennung is not None:
            params["id"] = kennung
        async with self._session.get(
            f"{self._basis}/api.php",
            params=params,
            headers={"User-Agent": USER_AGENT, "Accept": "application/json"},
            timeout=TIMEOUT,
        ) as antwort:
            antwort.raise_for_status()
            return await antwort.json(content_type=None)

    async def _async_update_data(self) -> AretrendDaten:
        schluessel = list(VERLAEUFE[self.land])
        ergebnisse = await asyncio.gather(
            self._hole("overview", None),
            *(self._hole(*VERLAEUFE[self.land][s]) for s in schluessel),
            return_exceptions=True,
        )
        uebersicht = ergebnisse[0]
        if isinstance(uebersicht, BaseException) or not isinstance(uebersicht, dict) or "stand" not in uebersicht:
            raise UpdateFailed(f"Übersicht von {self._basis} nicht abrufbar: {uebersicht!r}")

        verlaeufe: dict[str, list[list[Any]]] = {}
        for s, e in zip(schluessel, ergebnisse[1:], strict=True):
            if isinstance(e, dict) and isinstance(e.get("punkte"), list):
                verlaeufe[s] = [p for p in e["punkte"] if isinstance(p, list) and p]
            else:
                _LOGGER.debug("Verlauf %s von %s fehlt: %r", s, self._basis, e)
        return AretrendDaten(uebersicht=uebersicht, verlaeufe=verlaeufe)
