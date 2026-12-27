"""Build the external gallery index from AzurAPI's ships.json and repository tree."""
import json,re,unicodedata
from pathlib import Path
from urllib.parse import quote,unquote

root=Path(__file__).parent/'cache/gallery'
read=lambda file:json.loads((root/file).read_bytes())
tree=read('azurapi-files.json')
available={f['path'] for f in tree['tree'] if f['type']=='blob'}
designs=read('media/designs.json')
def norm(s):
    return ''.join(c for c in unicodedata.normalize('NFKD',s.casefold()) if c.isalnum())
prefix='https://raw.githubusercontent.com/AzurAPI/azurapi-js-setup/master/'
catalog={}
for ship in read('public-ships.json'):
    gid=str(ship.get('_gid') or '')
    if not gid.isdigit():continue
    known=designs.get(gid,{})
    by_name={norm(v[1]):v for v in known.values()}
    records=[]
    for skin in ship.get('skins',[]):
        name=skin['name']
        keys={'Default':'','Retrofit':'_g','Wedding':'_h'}
        match=by_name.get(norm(name))
        if name in keys:
            base=next((k for k,v in known.items() if v[0]==gid+'0'),None)
            match=known.get((base or '')+keys[name]) or match
        design,title=match or ('gallery-'+gid+'-'+norm(name),name)
        for kind in ('image','chibi'):
            url=skin.get(kind,'')
            if not url or not url.startswith(prefix):continue
            path=unquote(url[len(prefix):])
            if path in available:
                records.append([design,title,kind,quote(path,safe='/')])
    wiki=ship.get('wikiUrl','')
    if records and wiki.startswith('https://azurlane.koumakan.jp/wiki/'):
        catalog[gid]={'name':ship['names']['en'],'wiki':wiki,'assets':records}
(root/'media/public-gallery.json').write_text(json.dumps(catalog,ensure_ascii=True,separators=(',',':')),'utf8')
print(len(catalog),sum(len({a[0] for a in c['assets']}) for c in catalog.values()),sum(len(c['assets']) for c in catalog.values()))
