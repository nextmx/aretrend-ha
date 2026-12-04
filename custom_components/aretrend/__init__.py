"""AREtrend: Einstufung von aretrend.de und aretrend.ch in Home Assistant."""

from __future__ import annotations

from datetime import datetime
from pathlib import Path

from homeassistant.components.frontend import add_extra_js_url
from homeassistant.components.http import StaticPathConfig
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.event import async_track_time_change
from homeassistant.helpers.typing import ConfigType

from .const import ABRUF_MINUTE, CARD_URL, DOMAIN, VERSION
from .coordinator import AretrendConfigEntry, AretrendCoordinator

PLATFORMS: list[Platform] = [Platform.SENSOR]

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Liefert die Card aus und meldet sie im Frontend an, einmal für alle Einträge.

    Damit braucht es keine Ressource im Dashboard. Der Parameter v sorgt dafür, dass Browser nach einem Update die
    neue Fassung laden.
    """
    datei = Path(__file__).parent / "frontend" / "aretrend-card.js"
    await hass.http.async_register_static_paths([StaticPathConfig(CARD_URL, str(datei), cache_headers=False)])
    add_extra_js_url(hass, f"{CARD_URL}?v={VERSION}")
    return True


async def async_setup_entry(hass: HomeAssistant, entry: AretrendConfigEntry) -> bool:
    """Richtet ein Land ein: erster Abruf, Sensoren, stündlicher Abruf zur festen Minute."""
    coordinator = AretrendCoordinator(hass, entry)
    await coordinator.async_config_entry_first_refresh()
    entry.runtime_data = coordinator

    async def _abruf(_: datetime) -> None:
        await coordinator.async_refresh()

    entry.async_on_unload(
        async_track_time_change(hass, _abruf, minute=ABRUF_MINUTE[coordinator.land], second=0)
    )
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    return True


async def async_unload_entry(hass: HomeAssistant, entry: AretrendConfigEntry) -> bool:
    """Entfernt die Sensoren eines Landes."""
    return await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
