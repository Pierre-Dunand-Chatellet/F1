import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
METADATA = ROOT / 'scripts' / 'images.json'
API = 'https://commons.wikimedia.org/w/api.php'
USER_AGENT = 'f1-site/1.0 (projet personnel; contact via dunandchatellet.fr)'
WIDTH = 1000

FREE_LICENCES = re.compile(r'^cc0$|public domain|^pd', re.IGNORECASE)

QUERIES = {
    'pionniers': ['Fangio Mercedes 1955 Zandvoort Anefo', 'Grand Prix Zandvoort 1955 Anefo'],
    'moteur-arriere': ['Jim Clark Lotus Zandvoort Anefo', 'Grote Prijs Zandvoort 1963 Anefo'],
    'ailerons': [
        'Grote Prijs van Nederland 1973 Anefo',
        'Grote Prijs van Nederland 1975 Anefo',
        'autoraces Zandvoort 1971 Anefo',
    ],
    'turbo': [
        'Grote Prijs van Nederland 1983 Anefo',
        'Grote Prijs van Nederland 1985 Anefo',
        'Formule 1 Zandvoort 1982 Anefo',
    ],
    'electronique': [
        'Formula One 1994 Nationaal Archief',
        'Formule 1 1990 Anefo',
        'Formula One car 2004 public domain',
    ],
    'aero': ['Formula One 2010 public domain'],
    'hybride': ['Formula One 2016 public domain'],
}


def strip_html(text):
    return re.sub(r'\s+', ' ', re.sub(r'<[^>]*>', '', text or '')).strip()


def download(url, tries=4):
    request = urllib.request.Request(url, headers={'User-Agent': USER_AGENT})
    for attempt in range(tries):
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                return response.read()
        except urllib.error.HTTPError as error:
            if error.code != 429 or attempt == tries - 1:
                raise
            time.sleep(5 * 2**attempt)


def search(term):
    query = urllib.parse.urlencode({
        'action': 'query',
        'format': 'json',
        'origin': '*',
        'generator': 'search',
        'gsrsearch': term,
        'gsrnamespace': 6,
        'gsrlimit': 12,
        'prop': 'imageinfo',
        'iiprop': 'url|extmetadata',
        'iiurlwidth': WIDTH,
    })
    answer = json.loads(download(f'{API}?{query}'))
    if 'error' in answer:
        raise ValueError(answer['error'].get('info', 'erreur Wikimedia'))
    pages = sorted(answer.get('query', {}).get('pages', {}).values(), key=lambda page: page['pageid'])
    images = [page['imageinfo'][0] for page in pages if page.get('imageinfo')]
    return [i for i in images if re.search(r'\.jpe?g$', urllib.parse.urlsplit(i['url']).path, re.IGNORECASE)]


def pick(candidates):
    for image in candidates:
        metadata = image.get('extmetadata') or {}

        def read(key):
            return strip_html(str(metadata.get(key, {}).get('value') or ''))

        licence = read('LicenseShortName')
        if not FREE_LICENCES.search(licence):
            continue
        width = image.get('thumbwidth') or image.get('width')
        height = image.get('thumbheight') or image.get('height')
        if width and height and width / height < 1.15:
            continue

        return {
            'url': image.get('thumburl') or image['url'],
            'page': image['descriptionurl'],
            'licence': licence,
            'credit': read('Artist') or 'auteur inconnu',
            'date': read('DateTimeOriginal')[:40],
        }
    return None


def find(terms):
    for term in terms:
        hit = pick(search(term))
        if hit:
            return hit
        time.sleep(1.5)
    return None


def main():
    sys.stdout.reconfigure(errors='replace')
    found = json.loads(METADATA.read_text(encoding='utf-8')) if METADATA.exists() else {}

    for era, terms in QUERIES.items():
        if era in found:
            print(f'  {era:<16} déjà récupérée, ignorée')
            continue
        try:
            hit = find(terms)
            if not hit:
                print(f'  {era:<16} aucune image CC0 ou domaine public')
                continue
            (ROOT / 'img' / f'{era}.jpg').write_bytes(download(hit['url']))
            found[era] = {'src': f'img/{era}.jpg', **hit}
            print(f"  {era:<16} {hit['licence']}, {hit['credit'][:40]}")
            time.sleep(1.5)
        except (OSError, ValueError) as error:
            print(f'  {era:<16} échec : {error}')

    METADATA.write_text(json.dumps(found, ensure_ascii=False, indent=2) + '\n', encoding='utf-8', newline='\n')
    print(f'\n{len(found)} image(s). Métadonnées : scripts/images.json')


if __name__ == '__main__':
    main()
