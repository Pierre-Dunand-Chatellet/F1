import json
import math
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

SEASON = 2026
VIEWBOX = 1000
PADDING = 48
USER_AGENT = 'f1-site/1.0'
DATA = Path(__file__).resolve().parent.parent / 'data'

CIRCUIT_KEYS = {
    'albert_park': 10,
    'shanghai': 49,
    'suzuka': 46,
    'miami': 151,
    'villeneuve': 23,
    'monaco': 22,
    'catalunya': 15,
    'red_bull_ring': 19,
    'silverstone': 2,
    'spa': 7,
    'hungaroring': 4,
    'zandvoort': 55,
    'monza': 39,
    'madring': 153,
    'baku': 144,
    'sepang': 12,
    'marina_bay': 61,
    'americas': 9,
    'rodriguez': 65,
    'interlagos': 14,
    'vegas': 152,
    'losail': 150,
    'yas_marina': 70,
}

FALLBACKS = {
    'sepang': lambda: osm_circuit(284496),
    'madring': lambda: openf1_circuit(session=11365, driver=63, lap=21, name='Madring'),
}


def get_json(url):
    request = urllib.request.Request(url, headers={'User-Agent': USER_AGENT})
    with urllib.request.urlopen(request, timeout=60) as response:
        return json.load(response)


def rdp(points, tolerance):
    if len(points) < 3:
        return points
    keep = {0, len(points) - 1}
    stack = [(0, len(points) - 1)]

    while stack:
        first, last = stack.pop()
        ax, ay = points[first]
        bx, by = points[last]
        dx, dy = bx - ax, by - ay
        norm = math.hypot(dx, dy) or 1
        worst, worst_at = 0, -1

        for i in range(first + 1, last):
            px, py = points[i]
            distance = abs(dy * px - dx * py + bx * ay - by * ax) / norm
            if distance > worst:
                worst, worst_at = distance, i

        if worst > tolerance and worst_at > 0:
            keep.add(worst_at)
            stack += [(first, worst_at), (worst_at, last)]

    return [points[i] for i in sorted(keep)]


def simplify(points, tolerance):
    if len(points) < 3:
        return points
    if math.dist(points[0], points[-1]) >= tolerance:
        return rdp(points, tolerance)

    cut = max(range(1, len(points)), key=lambda i: math.dist(points[i], points[0]))
    return rdp(points[: cut + 1], tolerance) + rdp(points[cut:], tolerance)[1:]


def round1(value):
    rounded = math.floor(value * 10 + 0.5) / 10
    return int(rounded) if rounded.is_integer() else rounded


def to_trace(raw):
    angle = math.radians(raw['rotation'])
    cos, sin = math.cos(angle), math.sin(angle)

    def rotate(x, y):
        return x * cos - y * sin, x * sin + y * cos

    points = [rotate(x, y) for x, y in zip(raw['x'], raw['y'])]
    xs = [x for x, _ in points]
    ys = [y for _, y in points]
    min_x, max_x, min_y, max_y = min(xs), max(xs), min(ys), max(ys)

    room = VIEWBOX - PADDING * 2
    scale = room / max(max_x - min_x, max_y - min_y)
    off_x = PADDING + (room - (max_x - min_x) * scale) / 2
    off_y = PADDING + (room - (max_y - min_y) * scale) / 2

    def project(point):
        x, y = point
        return round1(off_x + (x - min_x) * scale), round1(off_y + (max_y - y) * scale)

    shape = simplify([project(p) for p in points], 1.2)
    path = 'M' + 'L'.join(f'{x} {y}' for x, y in shape) + 'Z'

    corners = []
    for corner in raw['corners']:
        x, y = project(rotate(corner['trackPosition']['x'], corner['trackPosition']['y']))
        corners.append({'n': corner['number'], 'x': x, 'y': y})

    return {'name': raw['circuitName'], 'path': path, 'corners': corners}


def iso(date):
    return date.isoformat(timespec='milliseconds').replace('+00:00', 'Z')


def openf1_circuit(session, driver, lap, name):
    base = 'https://api.openf1.org/v1'
    info = get_json(f'{base}/laps?session_key={session}&driver_number={driver}&lap_number={lap}')[0]
    start = datetime.fromisoformat(info['date_start']).astimezone(timezone.utc)
    end = start + timedelta(seconds=info['lap_duration'])
    positions = get_json(
        f'{base}/location?session_key={session}&driver_number={driver}&date>={iso(start)}&date<={iso(end)}'
    )
    return {
        'circuitName': name,
        'rotation': 0,
        'x': [p['x'] for p in positions],
        'y': [p['y'] for p in positions],
        'corners': [],
    }


def chain_ways(ways):
    rest = [list(way) for way in ways]
    loop = rest.pop(0)

    while rest:
        end = loop[-1]
        index = next((i for i, way in enumerate(rest) if end in (way[0], way[-1])), None)
        if index is None:
            raise ValueError('Tracé OSM discontinu : un segment ne se raccorde à aucun autre.')
        way = rest.pop(index)
        loop += (way if way[0] == end else way[::-1])[1:]

    return loop


def overpass(query, tries=3):
    body = urllib.parse.urlencode({'data': query}).encode()
    request = urllib.request.Request(
        'https://overpass-api.de/api/interpreter', data=body, headers={'User-Agent': USER_AGENT}
    )
    for attempt in range(1, tries + 1):
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                if 'json' in response.headers.get('Content-Type', ''):
                    return json.load(response)
                reason = 'réponse non JSON'
        except (urllib.error.URLError, TimeoutError) as error:
            reason = error
        if attempt < tries:
            time.sleep(15)
    raise RuntimeError(f'Overpass indisponible ({reason}), relancer plus tard.')


def osm_circuit(relation_id):
    relation = overpass(f'[out:json][timeout:25];relation({relation_id});out geom;')['elements'][0]
    members = relation['members']

    loop = chain_ways(
        [(node['lon'], node['lat']) for node in member['geometry']]
        for member in members
        if member['type'] == 'way' and not member['role']
    )

    start = next((m for m in members if m['type'] == 'node' and m['role'] == 'start'), None)
    if start:
        origin = (start['lon'], start['lat'])
        at = min(range(len(loop)), key=lambda i: math.dist(loop[i], origin))
        loop = loop[at:] + loop[1 : at + 1]

    k = math.cos(math.radians(loop[0][1]))
    return {
        'circuitName': relation['tags']['name'],
        'rotation': 0,
        'x': [lon * k for lon, _ in loop],
        'y': [lat for _, lat in loop],
        'corners': [],
    }


def fetch_trace(circuit_id):
    url = f'https://api.multiviewer.app/api/v1/circuits/{CIRCUIT_KEYS[circuit_id]}/{SEASON}'
    try:
        return to_trace(get_json(url))
    except urllib.error.HTTPError:
        fallback = FALLBACKS.get(circuit_id)
        return to_trace(fallback()) if fallback else None


def dedupe_drivers(drivers):
    return list({driver['driver_number']: driver for driver in drivers}.values())


def write_json(name, content):
    text = json.dumps(content, ensure_ascii=False, separators=(',', ':'))
    (DATA / name).write_text(text + '\n', encoding='utf-8', newline='\n')


def main():
    jolpica = f'https://api.jolpi.ca/ergast/f1/{SEASON}'
    print(f'Saison {SEASON}\n')

    races = get_json(f'{jolpica}/races/?format=json&limit=50')['MRData']['RaceTable']['Races']
    print(f'  {len(races)} Grands Prix')

    circuit_ids = [race['Circuit']['circuitId'] for race in races]
    unknown = [circuit_id for circuit_id in circuit_ids if circuit_id not in CIRCUIT_KEYS]
    if unknown:
        raise SystemExit(
            f"Circuits sans clé connue : {', '.join(unknown)}.\n"
            f'Ajoute-les dans CIRCUIT_KEYS (la clé est sur api.openf1.org/v1/meetings?year={SEASON}).'
        )

    traces = {circuit_id: fetch_trace(circuit_id) for circuit_id in circuit_ids}
    missing = [circuit_id for circuit_id, trace in traces.items() if trace is None]
    traces = {circuit_id: trace for circuit_id, trace in traces.items() if trace}
    print(f'  {len(traces)} tracés récupérés')
    if missing:
        print(f"  sans géométrie publiée : {', '.join(missing)}")

    def standings(kind):
        lists = get_json(f'{jolpica}/{kind}/?format=json&limit=60')['MRData']['StandingsTable']['StandingsLists']
        return lists[0] if lists else None

    season = {
        'generatedAt': iso(datetime.now(timezone.utc)),
        'season': str(SEASON),
        'races': races,
        'driverStandings': standings('driverstandings'),
        'constructorStandings': standings('constructorstandings'),
        'drivers': dedupe_drivers(get_json('https://api.openf1.org/v1/drivers?meeting_key=latest')),
    }
    last_round = (season['driverStandings'] or {}).get('round', 'aucune')
    print(f"  {len(season['drivers'])} pilotes, classement arrêté à la manche {last_round}")

    write_json('circuits.json', traces)
    write_json('saison.json', season)
    print('\nÉcrit : data/circuits.json, data/saison.json')


if __name__ == '__main__':
    main()
