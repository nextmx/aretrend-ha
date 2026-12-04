"""Einrichtung über die Oberfläche: Land wählen."""

from __future__ import annotations

from typing import Any

import voluptuous as vol

from homeassistant.config_entries import ConfigFlow, ConfigFlowResult
from homeassistant.helpers.selector import SelectSelector, SelectSelectorConfig, SelectSelectorMode

from .const import CONF_LAND, DOMAIN, TITEL


class AretrendConfigFlow(ConfigFlow, domain=DOMAIN):
    """Ein Eintrag je Land. Deutschland und Schweiz sind zwei Einträge derselben Integration."""

    VERSION = 1

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        if user_input is not None:
            land = user_input[CONF_LAND]
            await self.async_set_unique_id(land)
            self._abort_if_unique_id_configured()
            # Das Frontend lädt die Card nur beim Laden der Seite. War die Seite schon offen, bevor die Integration lief,
            # kennt sie die Card erst nach einem Neuladen. Darauf weist die Meldung nach dem Einrichten hin.
            return self.async_create_entry(
                title=TITEL[land], data={CONF_LAND: land}, description="neu_laden",
                description_placeholders={"titel": TITEL[land]},
            )

        schon = {e.unique_id for e in self._async_current_entries()}
        frei = [land for land in ("de", "ch") if land not in schon]
        if not frei:
            return self.async_abort(reason="already_configured")
        schema = vol.Schema(
            {
                vol.Required(CONF_LAND, default=frei[0]): SelectSelector(
                    SelectSelectorConfig(options=frei, translation_key=CONF_LAND, mode=SelectSelectorMode.LIST)
                )
            }
        )
        return self.async_show_form(step_id="user", data_schema=schema)
