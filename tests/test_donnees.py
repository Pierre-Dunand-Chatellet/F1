import json
import re
import sys
import unittest
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))

from fetch_data import chain_ways, dedupe_drivers, simplify, to_trace
from fetch_images import pick

PAGES = [ROOT / name for name in ('index.html', 'ecuries/index.html', 'calendrier/index.html', 'histoire/index.html')]
SANS_VIRAGES = {'sepang', 'madring'}


def read_json(name):
    return json.loads((ROOT / 'data' / name).read_text(encoding='utf-8'))


def coords(path):
    return [float(n) for n in re.findall(r'-?\d+(?:\.\d+)?', path)]


class Traces(unittest.TestCase):
    def test_points_alignes_supprimes(self):
        carre = [(0, 0), (5, 0), (10, 0), (10, 5), (10, 10), (5, 10), (0, 10), (0, 5)]
        simplifie = simplify(carre, 0.5)
        self.assertLess(len(simplifie), len(carre))
        self.assertEqual(simplifie[0], (0, 0))
        self.assertEqual(simplifie[-1], (0, 5))

    def test_epingle_conservee(self):
        epingle = [(0, 0), (5, 4), (10, 0)]
        self.assertEqual(len(simplify(epingle, 0.5)), 3)
        self.assertEqual(len(simplify(epingle, 10)), 2)

    def test_trace_dans_le_cadre(self):
        trace = to_trace({
            'circuitName': 'Test',
            'rotation': 0,
            'x': [0, 10_000, 10_000, 0],
            'y': [0, 0, 5_000, 5_000],
            'corners': [{'number': 1, 'trackPosition': {'x': 10_000, 'y': 0}}],
        })
        self.assertGreaterEqual(min(coords(trace['path'])), 0)
        self.assertLessEqual(max(coords(trace['path'])), 1000)
        self.assertTrue(trace['path'].startswith('M') and trace['path'].endswith('Z'))
        self.assertEqual(trace['corners'][0]['n'], 1)

    def test_segments_osm_raccordes(self):
        boucle = chain_ways([
            [(0, 0), (1, 0)],
            [(0, 1), (1, 1)],
            [(1, 0), (1, 1)],
            [(0, 1), (0, 0)],
        ])
        self.assertEqual(boucle, [(0, 0), (1, 0), (1, 1), (0, 1), (0, 0)])

    def test_segments_osm_discontinus(self):
        with self.assertRaisesRegex(ValueError, 'discontinu'):
            chain_ways([[(0, 0), (1, 0)], [(5, 5), (6, 6)]])


class Donnees(unittest.TestCase):
    def test_circuits_enregistres(self):
        circuits = read_json('circuits.json')
        self.assertGreaterEqual(len(circuits), 20)
        for circuit_id, trace in circuits.items():
            with self.subTest(circuit_id):
                self.assertGreaterEqual(min(coords(trace['path'])), 0)
                self.assertLessEqual(max(coords(trace['path'])), 1000)
                self.assertTrue(trace['path'].endswith('Z'))
                if circuit_id not in SANS_VIRAGES:
                    self.assertTrue(trace['corners'])

    def test_trace_de_chaque_grand_prix(self):
        circuits = read_json('circuits.json')
        for race in read_json('saison.json')['races']:
            trace = circuits.get(race['Circuit']['circuitId'])
            if trace:
                self.assertGreater(len(trace['path']), 50, race['raceName'])

    def test_pilotes_dedoublonnes(self):
        drivers = dedupe_drivers([
            {'driver_number': 1, 'team_name': 'McLaren'},
            {'driver_number': 1, 'team_name': 'Ferrari'},
            {'driver_number': 44, 'team_name': 'Ferrari'},
        ])
        self.assertEqual([(d['driver_number'], d['team_name']) for d in drivers], [(1, 'Ferrari'), (44, 'Ferrari')])


class Images(unittest.TestCase):
    def image(self, licence, width=1000, height=700):
        return {
            'url': 'https://exemple.test/a.jpg',
            'descriptionurl': 'https://exemple.test/a',
            'width': width,
            'height': height,
            'extmetadata': {'LicenseShortName': {'value': licence}, 'Artist': {'value': '<b>Anefo</b>'}},
        }

    def test_seulement_les_licences_libres_en_paysage(self):
        self.assertIsNone(pick([self.image('CC BY-SA 4.0'), self.image('CC0', 700, 1000)]))
        self.assertEqual(pick([self.image('CC BY 2.0'), self.image('CC0')])['credit'], 'Anefo')


class Photos(HTMLParser):
    def __init__(self, page):
        super().__init__()
        self.photos = []
        self.credits = []
        self.in_link = False
        self.feed(page.read_text(encoding='utf-8'))

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == 'img':
            self.photos.append(attrs)
        self.in_link = tag == 'a' and 'wikimedia.org' in attrs.get('href', '')

    def handle_data(self, data):
        if self.in_link:
            self.credits.append(data)
            self.in_link = False


class Pages(unittest.TestCase):
    def test_photos_d_archive(self):
        page = Photos(ROOT / 'histoire' / 'index.html')
        self.assertEqual(len(page.photos), 2)
        self.assertEqual(len(page.credits), 2)
        for photo in page.photos:
            self.assertTrue((ROOT / photo['src'].removeprefix('/f1/')).exists(), photo['src'])
            self.assertGreater(len(photo['alt']), 30)
        for credit in page.credits:
            self.assertRegex(credit, r'CC0|[Pp]ublic domain')

    def test_meme_version_partout(self):
        pattern = r'''(?:from '\./|"/f1/)[^'"?]+\.(?:js|css|json)(\?v=[\w-]+)?['"]'''
        files = [*PAGES, *(ROOT / 'js').glob('*.js')]
        versions = {v for f in files for v in re.findall(pattern, f.read_text(encoding='utf-8'))}
        self.assertNotIn('', versions)
        self.assertEqual(len(versions), 1, versions)

    def test_fichiers_lies_presents(self):
        for page in PAGES:
            for link in re.findall(r'(?:href|src)="/f1/([^"?#]*)', page.read_text(encoding='utf-8')):
                self.assertTrue((ROOT / link).exists(), f'{page.name} : {link}')

    def test_aucun_html_injecte(self):
        for script in (ROOT / 'js').glob('*.js'):
            self.assertNotRegex(script.read_text(encoding='utf-8'), r'innerHTML|outerHTML|insertAdjacentHTML|document\.write')


if __name__ == '__main__':
    unittest.main()
