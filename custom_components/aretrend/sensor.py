"""Sensoren je Land. Namen, Zustände und Attribute liest die Card custom:aretrend-card."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from datetime import date
from typing import Any

from homeassistant.components.sensor import SensorDeviceClass, SensorEntity, SensorStateClass
from homeassistant.core import HomeAssistant
from homeassistant.helpers.device_registry import DeviceEntryType, DeviceInfo
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import DOMAIN, TITEL, VERSION, WOCHEN
from .coordinator import AretrendConfigEntry, AretrendCoordinator, AretrendDaten

PARALLEL_UPDATES = 0

EINHEIT_SCHAETZUNG = "Infektionen/100k"


def _verlauf(daten: AretrendDaten, schluessel: str, spalte: int) -> dict[str, list[Any]]:
    """Letzte Wochen einer Reihe: Werte und zugehörige Daten. Fehlende Werte bleiben None (Lücke in der Sparkline)."""
    punkte = daten.verlaeufe.get(schluessel, [])[-WOCHEN:]
    return {
        "verlauf": [p[spalte] if len(p) > spalte else None for p in punkte],
        "verlauf_daten": [p[0] for p in punkte],
    }


def _runde(wert: Any, stellen: int = 0) -> float | int | None:
    if not isinstance(wert, (int, float)):
        return None
    return round(wert) if stellen == 0 else round(wert, stellen)


@dataclass(frozen=True, kw_only=True)
class Beschreibung:
    """Ein Sensor: Schlüssel (Teil der entity_id), Name, Verfügbarkeit, Zustand und Attribute aus den Daten."""

    key: str
    name: str
    icon: str
    da: Callable[[AretrendDaten], bool]
    wert: Callable[[AretrendDaten], Any]
    attribute: Callable[[AretrendDaten], dict[str, Any]]
    einheit: str | None = None
    klasse: SensorDeviceClass | None = None
    zustandsklasse: SensorStateClass | None = None


# ------------------------------------------------------------------ Bausteine

def _stand(land: str) -> Beschreibung:
    def wert(d: AretrendDaten) -> date | None:
        try:
            return date.fromisoformat(str(d.uebersicht.get("stand"))[:10])
        except ValueError:
            return None

    def attr(d: AretrendDaten) -> dict[str, Any]:
        u = d.uebersicht
        a = {
            "land": land,
            "quelle": f"https://aretrend.{land}",
            "daten": "Robert Koch-Institut (RKI), CC BY 4.0"
            if land == "de"
            else "Bundesamt für Gesundheit (BAG). Die Abwasserdaten enthalten eine Anlage in Liechtenstein.",
            "stufen": u.get("stufen") or [],
            "zuletzt_abgerufen": u.get("zuletzt_abgerufen"),
            "integration": VERSION,
        }
        if land == "de":
            a["datenversion"] = u.get("version")
        return a

    return Beschreibung(
        key="stand", name="Stand", icon="mdi:calendar-check", klasse=SensorDeviceClass.DATE,
        da=lambda d: wert(d) is not None, wert=wert, attribute=attr,
    )


def _virus(land: str, vid: str, key: str, name: str) -> Beschreibung:
    def v(d: AretrendDaten) -> dict[str, Any]:
        return (d.uebersicht.get("viren") or {}).get(vid) or {}

    def attr(d: AretrendDaten) -> dict[str, Any]:
        x = v(d)
        a = {
            "label": x.get("label"),
            "stufe": x.get("stufe"),
            "ton": x.get("ton"),
            "position": x.get("anzeige"),
            "trend": x.get("trend"),
            "aenderung": x.get("aenderung"),
        }
        if land == "de":
            a |= {"grundniveau": bool(x.get("grundniveau", False)), "wert": x.get("wert"),
                  "einheit": "Genkopien pro Liter", "datum": x.get("datum")}
        else:
            a |= {"wert": x.get("wert"), "einheit": "Genkopien pro Tag und 100'000 Einwohner", "kw": x.get("kw"),
                  "datum": x.get("datum"), "unter_bestimmungsgrenze": x.get("unter_loq_anteil")}
        return a | _verlauf(d, f"virus:{vid}", 1)

    return Beschreibung(
        key=key, name=name, icon="mdi:virus",
        da=lambda d: bool(v(d).get("einstufung")), wert=lambda d: v(d).get("einstufung"), attribute=attr,
    )


def _are() -> Beschreibung:
    def x(d: AretrendDaten) -> dict[str, Any]:
        return d.uebersicht.get("are") or {}

    def attr(d: AretrendDaten) -> dict[str, Any]:
        a = x(d)
        saison = a.get("saison")
        return {
            "label": "Akute Atemwegserkrankungen",
            "stufe": a.get("stufe"),
            "ton": a.get("ton"),
            "position": a.get("anzeige"),
            "inzidenz": a.get("inzidenz"),
            "einheit": "Erkrankungen pro 100.000 Menschen und Woche",
            "kalenderwoche": a.get("kalenderwoche"),
            "wochenstart": a.get("wochenstart"),
            "saison": saison.get("einordnung") if isinstance(saison, dict) else None,
        } | _verlauf(d, "are", 1)

    return Beschreibung(
        key="are", name="Atemwegserkrankungen", icon="mdi:account-group",
        da=lambda d: bool(x(d).get("einstufung")), wert=lambda d: x(d).get("einstufung"), attribute=attr,
    )


def _schaetzung_de() -> Beschreibung:
    def x(d: AretrendDaten) -> dict[str, Any]:
        s = d.uebersicht.get("schaetzung")
        return s if isinstance(s, dict) else {}

    def attr(d: AretrendDaten) -> dict[str, Any]:
        s = x(d)
        serie = [p for p in (s.get("serie") or []) if isinstance(p, list) and p][-WOCHEN:]
        return {
            "label": "COVID-19-Schätzung",
            "methode": "Dominik Steiger",
            "niedrig": _runde(s.get("niedrig")),
            "hoch": _runde(s.get("hoch")),
            "einheit": "Infektionen pro 100.000 Menschen und Woche",
            "woche": s.get("woche"),
            "wochenstart": s.get("wochenstart"),
            "datum": s.get("datum"),
            "trend": s.get("trend"),
            "grundniveau": bool(s.get("grundniveau", False)),
            "verlauf": [p[1] if len(p) > 1 else None for p in serie],
            "verlauf_daten": [p[0] for p in serie],
        }

    return Beschreibung(
        key="covid_schaetzung", name="COVID-19-Schätzung", icon="mdi:chart-bell-curve-cumulative",
        einheit=EINHEIT_SCHAETZUNG, zustandsklasse=SensorStateClass.MEASUREMENT,
        da=lambda d: isinstance(x(d).get("mittel"), (int, float)), wert=lambda d: _runde(x(d).get("mittel")),
        attribute=attr,
    )


def _sentinella(eid: str, key: str, label: str) -> Beschreibung:
    def x(d: AretrendDaten) -> dict[str, Any]:
        s = d.uebersicht.get("sentinella")
        return ((s.get("erreger") or {}).get(eid) or {}) if isinstance(s, dict) else {}

    def attr(d: AretrendDaten) -> dict[str, Any]:
        e = x(d)
        s = d.uebersicht.get("sentinella") or {}
        trend = e.get("trend")
        return {
            "label": label,
            "proben": e.get("proben"),
            "nachweise": e.get("nachweise"),
            "ci_unten": e.get("ci_unten"),
            "ci_oben": e.get("ci_oben"),
            "kw": s.get("kw"),
            "wochenstart": s.get("wochenstart"),
            "trend": trend.get("label", "unbekannt") if isinstance(trend, dict) else "unbekannt",
        } | _verlauf(d, f"sentinella:{eid}", 3)

    return Beschreibung(
        key=key, name=f"Sentinella {label}", icon="mdi:test-tube", einheit="%",
        zustandsklasse=SensorStateClass.MEASUREMENT,
        da=lambda d: isinstance(x(d).get("rate"), (int, float)), wert=lambda d: _runde(x(d).get("rate"), 1),
        attribute=attr,
    )


def _schaetzung_ch(region: str, key: str, name: str) -> Beschreibung:
    def x(d: AretrendDaten) -> dict[str, Any]:
        s = d.uebersicht.get("schaetzung")
        r = (s.get("regionen") or {}).get(region) if isinstance(s, dict) else None
        return r if isinstance(r, dict) else {}

    def attr(d: AretrendDaten) -> dict[str, Any]:
        r = x(d)
        return {
            "label": r.get("label"),
            "methode": "Dominik Steiger",
            "von": _runde(r.get("von")),
            "bis": _runde(r.get("bis")),
            "einheit": "Infektionen pro 100'000 Menschen und Woche",
            "kw": r.get("kw"),
            "wochenstart": r.get("wochenstart"),
            "trend": r.get("trend"),
            "aenderung": r.get("aenderung"),
            "trend_von_kw": r.get("trend_von_kw"),
            "trend_bis_kw": r.get("trend_bis_kw"),
            "letzter_messtag": r.get("letzter_messtag"),
        } | _verlauf(d, f"schaetzung:{region}", 1)

    return Beschreibung(
        key=key, name=name, icon="mdi:chart-bell-curve-cumulative", einheit=EINHEIT_SCHAETZUNG,
        zustandsklasse=SensorStateClass.MEASUREMENT,
        da=lambda d: isinstance(x(d).get("wert"), (int, float)), wert=lambda d: _runde(x(d).get("wert")),
        attribute=attr,
    )


SENSOREN: dict[str, list[Beschreibung]] = {
    "de": [
        _stand("de"),
        _virus("de", "sars-cov-2", "sars_cov_2", "SARS-CoV-2"),
        _virus("de", "influenza", "influenza", "Influenza"),
        _virus("de", "rsv", "rsv", "RSV"),
        _are(),
        _schaetzung_de(),
    ],
    "ch": [
        _stand("ch"),
        _virus("ch", "sars-cov-2", "sars_cov_2", "SARS-CoV-2"),
        _virus("ch", "influenza-a", "influenza_a", "Influenza A"),
        _virus("ch", "influenza-b", "influenza_b", "Influenza B"),
        _virus("ch", "rsv", "rsv", "RSV"),
        _sentinella("sars-cov-2", "sentinella_sars_cov_2", "SARS-CoV-2"),
        _sentinella("influenza", "sentinella_influenza", "Influenza"),
        _sentinella("respiratory_syncytial_virus", "sentinella_rsv", "RSV"),
        _schaetzung_ch("schweiz", "schaetzung_schweiz", "COVID-19-Schätzung Schweiz"),
        _schaetzung_ch("zuerich", "schaetzung_zuerich", "COVID-19-Schätzung Zürich"),
    ],
}


async def async_setup_entry(
    hass: HomeAssistant, entry: AretrendConfigEntry, async_add_entities: AddConfigEntryEntitiesCallback
) -> None:
    coordinator = entry.runtime_data
    async_add_entities(AretrendSensor(coordinator, b) for b in SENSOREN[coordinator.land])


class AretrendSensor(CoordinatorEntity[AretrendCoordinator], SensorEntity):
    """Ein Wert von aretrend.de oder aretrend.ch."""

    _attr_has_entity_name = True
    # Verlauf und Stufen ändern sich höchstens wöchentlich und stehen jederzeit frisch im Zustand. Sie sollen die
    # Datenbank von Home Assistant nicht bei jedem Abruf füllen.
    _unrecorded_attributes = frozenset({"verlauf", "verlauf_daten", "stufen"})

    def __init__(self, coordinator: AretrendCoordinator, b: Beschreibung) -> None:
        super().__init__(coordinator)
        land = coordinator.land
        self._b = b
        self._attr_unique_id = f"{land}_{b.key}"
        self._attr_name = b.name
        self._attr_icon = b.icon
        self._attr_native_unit_of_measurement = b.einheit
        self._attr_device_class = b.klasse
        self._attr_state_class = b.zustandsklasse
        # Gleiche entity_id wie in den früheren YAML-Paketen, damit Card und Automationen sie ohne Einstellung finden.
        self.entity_id = f"sensor.aretrend_{land}_{b.key}"
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, land)},
            name=TITEL[land],
            manufacturer="AREtrend",
            model="Daten von RKI" if land == "de" else "Daten von BAG",
            sw_version=VERSION,
            entry_type=DeviceEntryType.SERVICE,
            configuration_url=f"https://aretrend.{land}",
        )

    @property
    def available(self) -> bool:
        return super().available and self.coordinator.data is not None and self._b.da(self.coordinator.data)

    @property
    def native_value(self) -> Any:
        return self._b.wert(self.coordinator.data) if self.coordinator.data else None

    @property
    def extra_state_attributes(self) -> dict[str, Any] | None:
        return self._b.attribute(self.coordinator.data) if self.coordinator.data else None
