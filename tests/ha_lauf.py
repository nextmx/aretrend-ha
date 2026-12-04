#!/usr/bin/env python3
"""Prüft die Integration in einem echten Home Assistant gegen den Testserver (tests/mock_api.py).

Ablauf: Home Assistant mit custom_components/aretrend in einem leeren Konfigurationsordner starten, Onboarding über die
API, beide Länder über den Einrichtungsdialog hinzufügen (wie in der Oberfläche), Sensoren prüfen, einen Eintrag neu
laden, die Auslieferung der Card prüfen. Mit --ui zusätzlich die Card im echten Frontend (tests/ui.mjs, Playwright).

Aufruf:
  HASS=/pfad/zur/venv/bin/hass python3 tests/ha_lauf.py [--fehler] [--ui] [--zustaende datei.json] [--bilder ordner]

--fehler: Der Testserver antwortet auf overview mit HTTP 500. Die Einträge müssen dann im Zustand "setup_retry"
stehen und es darf keine Sensoren geben.

Ausgang 0, wenn alle Prüfungen bestehen, sonst 1.
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

HIER = Path(__file__).resolve().parent
REPO = HIER.parent
PORT = 8124
BASIS = f"http://127.0.0.1:{PORT}"

ERWARTET = {
    "de": ["stand", "sars_cov_2", "influenza", "rsv", "are", "covid_schaetzung"],
    "ch": ["stand", "sars_cov_2", "influenza_a", "influenza_b", "rsv", "sentinella_sars_cov_2",
           "sentinella_influenza", "sentinella_rsv", "schaetzung_schweiz", "schaetzung_zuerich"],
}

fehler: list[str] = []


def pruefe(bedingung: bool, text: str) -> None:
    print(("  ok    " if bedingung else "  FEHLT ") + text)
    if not bedingung:
        fehler.append(text)


def anfrage(methode: str, pfad: str, token: str | None = None, daten: dict | None = None, roh: bool = False):
    req = urllib.request.Request(BASIS + pfad, method=methode)
    if token:
        req.add_header("Authorization", f"Bearer {token}")
    body = None
    if daten is not None:
        body = json.dumps(daten).encode()
        req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req, body, timeout=30) as r:
            inhalt = r.read()
            return r.status, (inhalt if roh else json.loads(inhalt or b"null"))
    except urllib.error.HTTPError as e:
        return e.code, e.read()


def formular(pfad: str, daten: dict) -> dict:
    req = urllib.request.Request(BASIS + pfad, data=urllib.parse.urlencode(daten).encode(), method="POST")
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read())


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--fehler", action="store_true")
    ap.add_argument("--ui", action="store_true")
    ap.add_argument("--zustaende")
    ap.add_argument("--bilder", default=str(REPO / "vorschau"))
    args = ap.parse_args()
    hass = os.environ.get("HASS", "hass")

    cfg = Path(tempfile.mkdtemp(prefix="aretrend-ha-"))
    prozesse: list[subprocess.Popen] = []
    try:
        shutil.copytree(REPO / "custom_components", cfg / "custom_components")
        (cfg / "configuration.yaml").write_text(
            "homeassistant:\n  name: Test\n  time_zone: Europe/Zurich\n  country: CH\n  language: de\n"
            f"http:\n  server_host: 127.0.0.1\n  server_port: {PORT}\n"
            "frontend:\nconfig:\nlovelace:\nrecorder:\nhistory:\nlogger:\n  default: warning\n"
        )
        modus = ["fehler"] if args.fehler else []
        for port, land in ((8801, "de"), (8802, "ch")):
            prozesse.append(subprocess.Popen([sys.executable, str(HIER / "mock_api.py"), str(port), land, *modus],
                                             stderr=open(cfg / f"mock_{land}.log", "w")))
        env = dict(os.environ, ARETREND_TEST_URL_DE="http://127.0.0.1:8801", ARETREND_TEST_URL_CH="http://127.0.0.1:8802")
        log = open(cfg / "hass.log", "w")
        prozesse.append(subprocess.Popen([hass, "-c", str(cfg)], stdout=log, stderr=subprocess.STDOUT, env=env))

        for _ in range(180):
            try:
                urllib.request.urlopen(BASIS + "/api/onboarding", timeout=2)
                break
            except Exception:
                time.sleep(1)
        else:
            print(open(cfg / "hass.log").read()[-3000:])
            return 1

        # Onboarding: Nutzer anlegen, Token holen, übrige Schritte abschliessen.
        _, r = anfrage("POST", "/api/onboarding/users", daten={
            "client_id": BASIS + "/", "name": "Test", "username": "test", "password": "testtest123", "language": "de"})
        token = formular("/auth/token", {"grant_type": "authorization_code", "code": r["auth_code"],
                                         "client_id": BASIS + "/"})["access_token"]
        for schritt in ("core_config", "analytics"):
            anfrage("POST", f"/api/onboarding/{schritt}", token, {})
        anfrage("POST", "/api/onboarding/integration", token,
                {"client_id": BASIS + "/", "redirect_uri": BASIS + "/?auth_callback=1"})

        print("== Einrichtungsdialog")
        for land in ("de", "ch"):
            _, f = anfrage("POST", "/api/config/config_entries/flow", token, {"handler": "aretrend"})
            pruefe(f.get("type") == "form" and f.get("step_id") == "user", f"Formular für {land} erscheint")
            optionen = f["data_schema"][0]["selector"]["select"]["options"]
            pruefe(land in optionen, f"{land} ist wählbar (Auswahl {optionen})")
            _, e = anfrage("POST", f"/api/config/config_entries/flow/{f['flow_id']}", token, {"land": land})
            pruefe(e.get("type") == "create_entry", f"Eintrag {land} angelegt: {e.get('title')}")
            pruefe(e.get("description") == "neu_laden", f"Meldung nach dem Einrichten weist auf Neuladen hin ({land})")
        _, f = anfrage("POST", "/api/config/config_entries/flow", token, {"handler": "aretrend"})
        pruefe(f.get("type") == "abort" and f.get("reason") == "already_configured",
               "dritter Versuch bricht ab, beide Länder vorhanden")

        time.sleep(4)
        _, eintraege = anfrage("GET", "/api/config/config_entries/entry?domain=aretrend", token)
        zustand = {e["title"]: e["state"] for e in eintraege}
        print("== Einträge", zustand)
        _, states = anfrage("GET", "/api/states", token)
        sensoren = {s["entity_id"]: s for s in states if s["entity_id"].startswith("sensor.aretrend_")}

        if args.fehler:
            pruefe(all(z == "setup_retry" for z in zustand.values()) and len(zustand) == 2,
                   "ohne Übersicht warten beide Einträge auf den nächsten Versuch (setup_retry)")
            pruefe(not sensoren, "keine Sensoren ohne Daten")
        else:
            pruefe(all(z == "loaded" for z in zustand.values()) and len(zustand) == 2, "beide Einträge geladen")
            print("== Sensoren")
            for land, keys in ERWARTET.items():
                for k in keys:
                    eid = f"sensor.aretrend_{land}_{k}"
                    s = sensoren.get(eid)
                    if not s:
                        pruefe(False, f"{eid} vorhanden")
                        continue
                    a = s["attributes"]
                    v = a.get("verlauf")
                    print(f"  {eid:42} {s['state']!r:14} verlauf={len(v) if isinstance(v, list) else '-':<3}"
                          f" {a.get('friendly_name')}")
                    pruefe(s["state"] not in ("unavailable", "unknown"), f"{eid} hat einen Zustand")
                    if k != "stand":
                        pruefe(isinstance(v, list) and len(v) == 26, f"{eid} hat 26 Wochen Verlauf")
            pruefe(len(sensoren) == 16, f"16 Sensoren insgesamt ({len(sensoren)})")
            if args.zustaende:
                Path(args.zustaende).write_text(json.dumps(sensoren, ensure_ascii=False, indent=1))

            # Neu laden eines Eintrags darf nichts verlieren.
            eid = next(e["entry_id"] for e in eintraege if e["title"] == "AREtrend Schweiz")
            anfrage("POST", f"/api/config/config_entries/entry/{eid}/reload", token, {})
            time.sleep(3)
            _, s = anfrage("GET", "/api/states/sensor.aretrend_ch_rsv", token)
            pruefe(s.get("state") not in (None, "unavailable"), "Schweiz nach Neuladen weiter verfügbar")

            _, d = anfrage("GET", f"/api/diagnostics/config_entry/{eid}", token)
            pruefe(isinstance(d, dict) and d.get("data", {}).get("land") == "ch", "Diagnose abrufbar")

        print("== Card")
        code, js = anfrage("GET", "/aretrend/aretrend-card.js", roh=True)
        pruefe(code == 200 and b"customElements.define('aretrend-card'" in js, "Card wird ausgeliefert")
        _, html = anfrage("GET", "/", roh=True)
        pruefe(b"/aretrend/aretrend-card.js?v=" in html, "Frontend lädt die Card ohne Ressource im Dashboard")

        # Ab Home Assistant 2026.3 zeigt die Oberfläche das Icon aus custom_components/aretrend/brand.
        code, bild = anfrage("GET", "/api/brands/integration/aretrend/icon.png", token, roh=True)
        if code == 404 and b"brands" not in bild:
            print("  (Home Assistant vor 2026.3 ohne eigene Brand-Bilder, Prüfung übersprungen)")
        else:
            lokal = (REPO / "custom_components" / "aretrend" / "brand" / "icon.png").read_bytes()
            pruefe(code == 200 and bild == lokal, "Icon der Integration kommt aus brand/icon.png")

        n_mock = sum(1 for z in open(cfg / "mock_ch.log") if "api.php" in z)
        print(f"== Anfragen an den Testserver CH: {n_mock}")

        if args.ui and not args.fehler:
            import yaml  # PyYAML, nur für den Test des Beispiel-Dashboards

            beispiel = cfg / "beispiel.json"
            beispiel.write_text(json.dumps(yaml.safe_load((REPO / "beispiele" / "dashboard.yaml").read_text())))
            r = subprocess.run(["node", str(HIER / "ui.mjs"), BASIS, args.bilder, str(beispiel)])
            pruefe(r.returncode == 0, "Card im echten Frontend ohne Fehler")

        print("== Warnungen und Fehler von Home Assistant")
        zeilen = [z for z in open(cfg / "hass.log") if ("WARNING" in z or "ERROR" in z)
                  and "custom integration" not in z and "We found a custom" not in z]
        eigene = [z for z in zeilen if "aretrend" in z]
        print("".join(eigene[:20]) or "  keine zu aretrend")
        if not args.fehler:
            pruefe(not eigene, "keine Warnungen zu aretrend im Log")
    finally:
        for p in reversed(prozesse):
            p.terminate()
        for p in prozesse:
            try:
                p.wait(timeout=20)
            except subprocess.TimeoutExpired:
                p.kill()
        shutil.rmtree(cfg, ignore_errors=True)

    print("\n" + ("ALLE PRÜFUNGEN BESTANDEN" if not fehler else f"{len(fehler)} PRÜFUNG(EN) FEHLGESCHLAGEN"))
    return 1 if fehler else 0


if __name__ == "__main__":
    sys.exit(main())
