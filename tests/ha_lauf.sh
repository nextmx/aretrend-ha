#!/usr/bin/env bash
# Startet ein echtes Home Assistant mit beiden Paketen gegen den Testserver (tests/mock_api.py) und gibt die Zustände
# der Sensoren aus. Voraussetzung: Home Assistant in einer eigenen Python-Umgebung, Pfad in HASS (Standard: hass).
#
# Aufruf: tests/ha_lauf.sh [fehler]
#   ohne Argument: Testserver liefert Daten, alle Sensoren müssen einen Zustand haben
#   fehler:        overview antwortet mit HTTP 500, alle Sensoren müssen "unavailable" sein
# Mit ZUSTAENDE=<datei.json> schreibt das Skript die Zustände zusätzlich als JSON, für tests/vorschau.html.
set -euo pipefail

HIER="$(cd "$(dirname "$0")/.." && pwd)"
HASS="${HASS:-hass}"
MODUS="${1:-}"
CFG="$(mktemp -d)"
trap 'kill $(jobs -p) 2>/dev/null || true; rm -rf "$CFG"' EXIT

mkdir -p "$CFG/packages"
sed 's#https://aretrend.de/api.php#http://127.0.0.1:8801/api.php#' "$HIER/packages/aretrend_de.yaml" > "$CFG/packages/aretrend_de.yaml"
sed 's#https://aretrend.ch/api.php#http://127.0.0.1:8802/api.php#' "$HIER/packages/aretrend_ch.yaml" > "$CFG/packages/aretrend_ch.yaml"
cat > "$CFG/configuration.yaml" <<'YAML'
homeassistant:
  name: Test
  time_zone: Europe/Zurich
  packages: !include_dir_named packages
recorder:
  db_url: !secret db
  commit_interval: 0
logger:
  default: warning
YAML
echo "db: sqlite:///$CFG/test.db" > "$CFG/secrets.yaml"

python3 "$HIER/tests/mock_api.py" 8801 de $MODUS 2>"$CFG/mock_de.log" &
python3 "$HIER/tests/mock_api.py" 8802 ch $MODUS 2>"$CFG/mock_ch.log" &
sleep 1

"$HASS" -c "$CFG" --script check_config
"$HASS" -c "$CFG" > "$CFG/hass.log" 2>&1 &
HPID=$!
for _ in $(seq 1 90); do
  if grep -q "Home Assistant initialized\|Starting Home Assistant" "$CFG/hass.log" && [ -s "$CFG/test.db" ]; then
    break
  fi
  sleep 1
done
sleep 15
kill "$HPID"; wait "$HPID" 2>/dev/null || true

echo "== Anfragen an den Testserver"
cat "$CFG/mock_de.log" "$CFG/mock_ch.log" | sort | uniq -c
echo "== Warnungen und Fehler von Home Assistant (ohne Anlaufmeldungen)"
grep -E "WARNING|ERROR" "$CFG/hass.log" | grep -v "custom integration\|We found a custom\|http\.ban\|frontend\|cloud\|go2rtc" || echo "keine"
echo "== Zustände"
python3 - "$CFG/test.db" "${ZUSTAENDE:-}" <<'PY'
import json, sqlite3, sys
db = sqlite3.connect(sys.argv[1])
rows = db.execute("""
  SELECT m.entity_id, s.state, a.shared_attrs FROM states s
  JOIN states_meta m ON m.metadata_id = s.metadata_id
  LEFT JOIN state_attributes a ON a.attributes_id = s.attributes_id
  WHERE m.entity_id LIKE 'sensor.aretrend_%'
    AND s.state_id = (SELECT MAX(state_id) FROM states s2 WHERE s2.metadata_id = s.metadata_id)
  ORDER BY m.entity_id""").fetchall()
for eid, state, attrs in rows:
    a = json.loads(attrs or '{}')
    v = a.get('verlauf')
    kurz = {k: a[k] for k in a if k not in ('verlauf', 'verlauf_daten', 'stufen', 'friendly_name', 'icon')}
    print(f"{eid:45} {state!r:22} verlauf={len(v) if isinstance(v, list) else v!r:4} {json.dumps(kurz, ensure_ascii=False)[:230]}")
print(len(rows), 'Sensoren')
ziel = sys.argv[2] if len(sys.argv) > 2 else ''
if ziel:
    out = {eid: {'entity_id': eid, 'state': st, 'attributes': json.loads(at or '{}'), 'last_updated': 'test'} for eid, st, at in rows}
    open(ziel, 'w').write(json.dumps(out, ensure_ascii=False, indent=1))
    print('Zustände geschrieben nach', ziel)
PY
