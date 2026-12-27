"""Import Wikiru costume pictures identified by the game's Japanese skin table."""
from collections import defaultdict
import json
import re
import unicodedata
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import quote


ROOT = Path(__file__).parent / 'cache/gallery'
MEDIA = ROOT / 'media'
BASE = 'https://azurlane.wikiru.jp/'
INDEX = BASE + '?' + quote('着せ替え一覧')


def read(path):
    return json.loads((ROOT / path).read_bytes())


def norm(name):
    return ''.join(c for c in unicodedata.normalize('NFKC', name).casefold() if c.isalnum())


class Pictures(HTMLParser):
    def __init__(self):
        super().__init__()
        self.link = {}
        self.images = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == 'a':
            self.link = attrs
        if tag == 'img':
            path = attrs.get('data-src', attrs.get('src', ''))
            if re.fullmatch(r'attach2/[a-fA-F0-9_]+\.(?:jpe?g|png|webp)', path, re.I):
                self.images.append((self.link, attrs, path))

    def handle_endtag(self, tag):
        if tag == 'a':
            self.link = {}


def pictures(html):
    parser = Pictures()
    parser.feed(html)
    return parser.images


def main():
    ships = read('public-ships.json')
    groups = defaultdict(set)
    designs = read('media/designs.json')
    by_name, pages = {}, {}
    jp = read('wikiru-jp-skins.json')
    for record in jp.values():
        if not isinstance(record, dict):
            continue
        gid = str(record['ship_group'])
        skin = designs.get(gid, {}).get(record['painting'])
        if not skin or skin[0] != str(record['id']):
            continue
        by_name[gid, norm(record['name'])] = skin
        if record['group_index'] == 0 and '{' not in record['name']:
            pages[gid] = record['name']
            groups[norm(record['name'])].add(gid)
    for ship in ships:
        if ship.get('_gid') and ship['names'].get('jp'):
            pages[str(ship['_gid'])] = ship['names']['jp']
            groups[norm(ship['names']['jp'])].add(str(ship['_gid']))

    entries = {}
    for link, img, path in pictures((ROOT/'wikiru.html').read_text('utf8')):
        if not link.get('href', '').startswith('./?') or img.get('width') != '150':
            continue
        ship_name = link.get('title', '')
        candidates = groups[norm(ship_name)] or groups[norm(ship_name.split('（')[0])]
        title = img.get('alt', '')
        match = re.search('『(.+)』', title)
        name = match[1] if match else re.sub(r'\.(jpg|png)$', '', title, flags=re.I)
        matches = [(gid, by_name[gid, norm(name)]) for gid in candidates if (gid, norm(name)) in by_name]
        if len(matches) == 1:
            gid, skin = matches[0]
            entries[gid, skin[0], path] = (skin[1], INDEX, 'Miniatura')
    for gid, filename in [('10517', 'wikiru-nj.html')]:
        url = BASE + '?' + quote(pages[gid])
        for link, img, path in pictures((ROOT/filename).read_text('utf8')):
            name = re.sub(r'\.(jpg|jpeg|png|webp)$', '', img.get('alt', ''), flags=re.I)
            skin = by_name.get((gid, norm(name)))
            if skin and skin[0] != gid+'0' and 'openfile=' in link.get('href', ''):
                entries[gid, skin[0], path] = (skin[1], url, 'Ilustración')
    catalog = {}
    for (gid, skin, path), (title, source, kind) in entries.items():
        catalog.setdefault(gid, []).append([skin, title, BASE+path, source, kind])
    if not catalog:
        raise ValueError('No hay coincidencias verificadas')
    output = MEDIA/'wikiru.json'
    output.with_suffix('.tmp').write_text(json.dumps(catalog, ensure_ascii=False), 'utf8')
    output.with_suffix('.tmp').replace(output)
    print(len(catalog), 'personajes,', len(entries), 'referencias')


if __name__ == '__main__':
    main()
