#!/usr/bin/env python3
"""Testserver mit der Form der API von aretrend.de und aretrend.ch.

Die Felder folgen Snapshot::present(), Snapshot::virusHistory(), Snapshot::areHistory(), Schaetzung::build() und
Schaetzung::verlauf() der beiden Projekte (Stand aretrend.de 1.9.1, aretrend.ch 1.8.8). Die Zahlen sind erfunden,
die Namen der Felder und ihre Typen nicht.

Aufruf: python3 tests/mock_api.py <port> de|ch [fehler]
"fehler" antwortet auf overview mit HTTP 500, damit sich das Verhalten ohne Daten prüfen lässt.
"""
import json
import math
import sys
from datetime import date, timedelta
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import parse_qs, urlparse

PORT = int(sys.argv[1])
LAND = sys.argv[2]
FEHLER = len(sys.argv) > 3 and sys.argv[3] == 'fehler'

HEUTE = date.today()


def wochen(n, ende=None):
    ende = ende or (HEUTE - timedelta(days=HEUTE.weekday() + 7))
    return [(ende - timedelta(weeks=n - 1 - i)).isoformat() for i in range(n)]


def welle(n, basis, hoehe, phase=0.0):
    return [basis + hoehe * (1 + math.sin(i / 8 + phase)) / 2 for i in range(n)]


STUFEN_DE = [{'name': 'Grundniveau', 'bis': 20}, {'name': 'moderat', 'bis': 40}, {'name': 'mittel', 'bis': 60},
             {'name': 'hoch', 'bis': 80}, {'name': 'sehr hoch', 'bis': 100}]
STUFEN_CH = [{'name': 'Grundniveau', 'bis': 20}, {'name': 'moderat', 'bis': 40}, {'name': 'erhöht', 'bis': 60},
             {'name': 'stark', 'bis': 80}, {'name': 'sehr stark', 'bis': 100}]


def stufe(pos, stufen):
    for i, s in enumerate(stufen[:-1]):
        if pos < s['bis']:
            return i
    return len(stufen) - 1


def virus_de(vid, label, pos, trend, aenderung, alter, grund=False):
    i = stufe(pos, STUFEN_DE)
    return {
        'id': vid, 'label': label, 'typ': label, 'datum': (HEUTE - timedelta(days=alter)).isoformat(),
        'wert': 90160.61, 'geglaettet': 77656.05, 'p10': 13995.97, 'p90': 102508.7, 'p10_alle': 1345.5,
        'n_referenz': 82, 'grenzen': {'basis': 'bereinigt', 'n_wochen': 82, 'n_ausgeschlossen': 23, 'zensiert': False},
        'bg_anteil': 0, 'position': pos, 'position_linear': pos, 'rang': 89.0, 'grundniveau': grund,
        'trend': trend, 'aenderung': aenderung, 'alter_tage': alter, 'anzeige': pos, 'einstufung': STUFEN_DE[i]['name'],
        'stufe': i, 'ton': i, 'text': STUFEN_DE[i]['name'] + ', ' + trend,
    }


def virus_ch(vid, label, pos, trend, aenderung, alter, loq):
    i = stufe(pos, STUFEN_CH)
    return {
        'id': vid, 'label': label, 'virus': vid, 'unter_loq_anteil': loq, 'kw': '2026-W48',
        'datum': (HEUTE - timedelta(days=alter)).isoformat(), 'wert': 14850873643720.07, 'geglaettet': 1.5e13,
        'p10': 2.35e12, 'p90': 1.23e13, 'n_referenz': 80, 'p10_alle': 5.3e11,
        'grenzen': {'basis': 'bereinigt', 'n_wochen': 80, 'n_ausgeschlossen': 23, 'zensiert': False}, 'skala': 'log',
        'position': pos, 'trend': trend, 'aenderung': aenderung,
        'abdeckung': {'anlagen': 6, 'aktiv': 11, 'bev': 1052369, 'bev_aktiv': 2012193, 'anteil': 0.52},
        'unvollstaendig': None, 'alter_tage': alter, 'anzeige': pos, 'einstufung': STUFEN_CH[i]['name'], 'stufe': i,
        'ton': i, 'text': STUFEN_CH[i]['name'] + ', ' + trend,
    }


def overview_de():
    serie = [[w, m, m * 0.75, m * 1.46, m * 0.8, m * 0.007] for w, m in zip(wochen(240), welle(240, 300, 1800))]
    return {
        'version': '2026-12-02T10:15:00+01:00', 'built_at': '2026-12-02T10:15:00+01:00', 'stand': '2026-11-29',
        'daten': {}, 'stufen': STUFEN_DE, 'zuletzt_abgerufen': '2026-12-04 14:15:02',
        'are': {'kalenderwoche': '2026-W48', 'wochenstart': '2026-11-23', 'inzidenz': 7733, 'skala_min': 2547.5,
                'skala_max': 8093, 'position': 93.5, 'n_wochen': 53,
                'saison': {'woche': 48, 'median': 6764.5, 'einordnung': 'ueblich'},
                'anzeige': 93.5, 'einstufung': 'sehr hoch', 'stufe': 4, 'ton': 4},
        'viren': {
            'sars-cov-2': virus_de('sars-cov-2', 'SARS-CoV-2', 93.55, 'steigend', 0.8727, 9),
            'influenza': virus_de('influenza', 'Influenza', 31.2, 'stabil', 0.04, 9),
            # Wie aretrend.de bis 1.9.1 bei Influenza: am Grundniveau, aber mit gerechneter Richtung. Die Card muss den
            # Pfeil trotzdem waagerecht zeichnen (tests/ui.mjs prüft das).
            'rsv': virus_de('rsv', 'RSV', 8.0, 'steigend', None, 16, grund=True),
        },
        'anlagen': {}, 'dzf': None, 'dzf_fehler': None,
        'schaetzung': {'woche': '2026-W48', 'wochenstart': '2026-11-23', 'wochenende': '2026-11-29',
                       'datum': '2026-11-25', 'viruslast': 90160.61, 'mittel': 724.44, 'niedrig': 540.5,
                       'hoch': 1058.4, 'bevoelkerung': 84358845, 'trend': 'steigend', 'grundniveau': False,
                       'vergleich': None, 'verhaeltnis_median': 1.26, 'k': {}, 'serie': serie},
        'schaetzung_fehler': None,
    }


def overview_ch():
    def sn(rate, label):
        return {'proben': 459, 'nachweise': round(rate * 4.59), 'rate': rate, 'ci_unten': rate * 0.8,
                'ci_oben': rate * 1.2, 'trend': {'label': label, 'p': 0.11, 'k': 41, 'n': 459, 'rate': rate / 100,
                                                 'von': '2026-W41', 'bis': '2026-W48'}}

    def region(label, wert, trend, aenderung):
        return {'region': label.lower(), 'label': label, 'kw': '2026-W47', 'wochenstart': '2026-11-16',
                'wochenende': '2026-11-22', 'wert': wert, 'von': wert * 0.57, 'bis': wert * 1.85, 'trend': trend,
                'aenderung': aenderung, 'trend_von_kw': '2026-W45', 'trend_bis_kw': '2026-W47', 'faktor': 128.9,
                'letzter_messtag': '2026-11-23'}

    return {
        'version': 41, 'built_at': '2026-12-02T10:42:00+01:00', 'stand': '2026-11-29', 'daten': {}, 'anlagen': {},
        'stufen': STUFEN_CH, 'zuletzt_abgerufen': '2026-12-04 14:42:03',
        'viren': {
            'sars-cov-2': virus_ch('sars-cov-2', 'SARS-CoV-2', 100, 'stabil', -0.0007, 8, 0.25),
            'influenza-a': virus_ch('influenza-a', 'Influenza A', 45.0, 'steigend', 0.62, 8, 0.6),
            'influenza-b': virus_ch('influenza-b', 'Influenza B', 12.0, 'fallend', -0.31, 16, 0.8),
            'rsv': virus_ch('rsv', 'RSV', 66.0, 'steigend', 0.18, 23, 0.4),
        },
        'sentinella': {'kw': '2026-W48', 'wochenstart': '2026-11-23',
                       'erreger': {'influenza': sn(8.9, 'kein klarer Trend'),
                                   'respiratory_syncytial_virus': sn(4.1, 'steigend'),
                                   'sars-cov-2': sn(17.3, 'fallend')},
                       'influenza': None},
        'varianten': None, 'varianten_fehler': None,
        'schaetzung': {'stand': '2026-11-23', 'regionen': {
            'schweiz': region('Schweiz (10 Anlagen)', 2142.55, 'steigend', 0.3519),
            'zuerich': region('Zürich', 2511.0, 'stabil', 0.05)}},
        'schaetzung_fehler': None,
    }


def virus_hist(vid, land):
    n = 105
    w = wochen(n)
    if land == 'de':
        vals = welle(n, 2000, 120000, hash(vid) % 7)
        pts = [[d, v, v * 0.95] for d, v in zip(w, vals)]
        pts[-10][1] = None  # Lücke wie eine fehlende Woche
        return {'id': vid, 'label': vid, 'bereich': '2j', 'einheit': 'Genkopien pro Liter', 'punkte': pts}
    vals = welle(n, 5e11, 1.6e13, hash(vid) % 7)
    pts = [[d, v, v * 0.95, 11] for d, v in zip(w, vals)]
    pts[-3][1] = None
    return {'id': vid, 'label': vid, 'bereich': '2j', 'einheit': 'x', 'punkte': pts}


def respiratory():
    w = wochen(105)
    return {'id': 'respiratory', 'punkte': [[d, v, v * 0.3, 6000] for d, v in zip(w, welle(105, 3000, 6000))]}


def sentinella(eid):
    w = wochen(105)
    return {'id': eid, 'punkte': [[d, 400, 40, r, r * 0.8, r * 1.2] for d, r in zip(w, welle(105, 1, 20, 1))]}


def schaetzung_ch(region):
    w = wochen(105)
    vals = welle(105, 200, 2500, 2)
    pts = [[d, v, None, round(v * 0.57), round(v * 1.85), True] for d, v in zip(w, vals)]
    pts[-1] = [w[-1], None, vals[-1], None, None, False]
    return {'id': region, 'label': region, 'punkte': pts}


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        sys.stderr.write('[mock %s] %s\n' % (LAND, self.path))

    def do_GET(self):
        q = parse_qs(urlparse(self.path).query)
        typ = q.get('type', ['overview'])[0]
        i = q.get('id', [''])[0]
        body, code = None, 200
        if typ == 'overview':
            if FEHLER:
                body, code = {'error': 'Interner Fehler.'}, 500
            else:
                body = overview_de() if LAND == 'de' else overview_ch()
        elif typ == 'virus':
            body = virus_hist(i, LAND)
        elif typ == 'respiratory' and LAND == 'de':
            body = respiratory()
        elif typ == 'sentinella' and LAND == 'ch':
            body = sentinella(i)
        elif typ == 'schaetzung' and LAND == 'ch':
            body = schaetzung_ch(i)
        else:
            body, code = {'error': 'Unbekannter Typ.'}, 400
        raw = json.dumps(body, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)


HTTPServer(('127.0.0.1', PORT), H).serve_forever()
