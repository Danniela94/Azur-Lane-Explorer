"""Associate Nagami's English chibi and Live2D catalogs with local costume IDs."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).parent / 'cache/gallery'
MEDIA = ROOT / 'media'


def dataset(view, filename):
    html = (ROOT / f'nagami-{view}.html').read_text('utf8')
    for url, body in re.findall(r'data-url="([^"]+)"[^>]*>(.*?)</script>', html, re.S):
        if url.split('?')[0].endswith('/'+filename):
            return json.loads(json.loads(body)['body'])
    raise ValueError(filename)


def main():
    characters = dataset('chibi', 'chibi_mapping.json')
    codes = dataset('chibi', 'name_code.json')
    live = dataset('live2d', 'index.json')['skins']
    designs = json.loads((MEDIA/'designs.json').read_bytes())
    public = json.loads((MEDIA/'public-gallery.json').read_bytes())
    catalog = {}
    for gid, character in characters.items():
        if not gid.isdigit() or character.get('type') != 1:
            continue
        ship = character.get('names', {}).get('EN')
        if not ship:
            continue
        def resolve(name):
            return re.sub(r'\{namecode:(\d+)\}', lambda m: codes.get(m[1], {}).get('EN') or m[0], name)
        records = []
        previous = {a[1].casefold(): a[:2] for a in public.get(gid, {}).get('assets', [])}
        for skin in character.get('skins', []):
            title = skin['names'].get('EN')
            prefab = skin['prefab']
            if not title or 'EN' not in skin['servers']:
                continue
            title = resolve(title)
            design = designs.get(gid, {}).get(prefab) or previous.get(title.casefold())
            key, label = design or ('nagami-'+gid+'-'+prefab, title)
            records.append([key, label, prefab, prefab in live])
        if records:
            catalog[gid] = {'name': resolve(ship), 'skins': records}
    (MEDIA/'nagami.json').write_text(json.dumps(catalog, ensure_ascii=False, separators=(',', ':')), 'utf8')
    records = [r for c in catalog.values() for r in c['skins']]
    print(len(catalog), len(records), sum(r[3] for r in records))


if __name__ == '__main__':
    main()
