"""Read selected expansion archives in place; member names never become output paths."""
import hashlib
import io
import json
import re
import zipfile
from collections import Counter, defaultdict
from pathlib import Path, PurePosixPath

import UnityPy

ROOT = Path(__file__).parent
STATE = ROOT / 'cache' / 'selected-obb.json'
PREFIX = 'assets/AssetBundles/'
active = None


class Expansion:
    def __init__(self, path):
        self.path = Path(path)
        if self.path.suffix.lower() != '.obb':
            raise ValueError('Selecciona un archivo .obb.')
        skins = json.loads((ROOT/'cache/gallery/ship_skin_template.json').read_bytes())
        aliases = defaultdict(set)
        titles = {}
        designs = {}
        codes=json.loads((ROOT/'cache/gallery/name_code.json').read_bytes())
        names=json.loads((ROOT/'cache/gallery/media/names.json').read_bytes())
        for skin in skins.values():
            if not isinstance(skin, dict):continue
            group = str(skin['ship_group'])
            if skin.get('group_index') == 0 or group not in titles:titles[group] = skin['name']
            skin_id=str(skin['id'])
            designs[skin_id]='Diseño base' if skin.get('group_index')==0 else re.sub(r'\{namecode:(\d+)\}',lambda m:codes.get(m[1],{}).get('name',skin['painting']),skin['name'])
            for alias in [skin['painting'],skin['prefab'],str(skin['id'])]:
                if alias:aliases[alias.lower()].add((group,skin_id))
        supplement = ROOT / 'cache/gallery/media/repo-skins.json'
        if supplement.exists():
            catalog = json.loads(supplement.read_bytes())
            for group, rows in catalog['skins'].items():
                for skin_id, title, *_ in rows:
                    aliases[skin_id].add((group, skin_id))
                    designs.setdefault(skin_id, title)
                    if skin_id == group + '0':
                        titles.setdefault(group, title)
                titles.setdefault(group, names.get(group, [group])[0])
            for group, (skin_id, keys, _) in catalog['portraits'].items():
                for key in keys:
                    aliases[key.lower()].add((group, skin_id))
        self.members = {}
        extras = {}
        shared = dict(loading=[], backgrounds=[], frames={}, portraits={})
        chars = {}
        folders = Counter()
        stamp = self.path.stat()
        self.token = hashlib.sha256(f'{self.path.resolve()}:{stamp.st_size}:{stamp.st_mtime_ns}'.encode()).hexdigest()[:20]
        with zipfile.ZipFile(path) as archive:
            for entry in archive.infolist():
                if not entry.filename.startswith(PREFIX) or entry.is_dir():continue
                rel = PurePosixPath(entry.filename[len(PREFIX):])
                if rel.parts[0] in ('loadingbg','loadingbg_hx','newshipbg','shipyardicon') or rel.name=='shipframe.ys':
                    extras[entry.filename]=rel
                if len(rel.parts)<2:continue
                folder = rel.parts[0]
                folders[folder]+=1
                matches={}
                for segment in rel.with_suffix('').parts[1:]:
                    tokens=re.findall(r'[a-z0-9]+',segment.lower())
                    for start in range(len(tokens)):
                        for end in range(min(len(tokens),start+6),start,-1):
                            alias='_'.join(tokens[start:end])
                            hits=aliases.get(alias,set())
                            if not hits and alias.endswith('_younv'):
                                base=alias[:-6]
                                owners={g for g,_ in aliases.get(base,())}
                                base_names={names[g][0] for g in owners if g in names}
                                if len(base_names)==1:
                                    group='chan_'+alias
                                    titles[group]=next(iter(base_names))+'-chan'
                                    hits={(group,group)}
                                    designs[group]='Diseño base'
                            if not hits:continue
                            owners={g for g,_ in hits}
                            if len(owners)==1:
                                group=next(iter(owners))
                                skin_id=min(k for _,k in hits)
                                matches.setdefault(group,[]).append((end-start,skin_id,alias))
                            break
                if not matches:continue
                index=len(self.members)
                self.members[index]=entry.filename
                for group,hits in matches.items():
                    length,skin_id,alias=max(hits)
                    if '_younv' not in alias and any(h[2].startswith(alias+'_younv') for items in matches.values() for h in items):continue
                    char=chars.setdefault(group,dict(name=titles[group],files=[],card=None))
                    char['files'].append([index,rel.as_posix(),skin_id,designs[skin_id]])
                    if folder=='shipyardicon' and (char['card'] is None or rel.stem==str(group)+'0' or rel.stem==skins.get(group+'0',{}).get('painting')):char['card']=index
            indexed={name:i for i,name in self.members.items()}
            for name,rel in extras.items():
                i=indexed.get(name)
                if i is None:
                    i=len(self.members)
                    self.members[i]=name
                folder=rel.parts[0]
                if folder=='shipyardicon':
                    shared['portraits'][rel.stem.lower()]=i
                elif folder=='shipframe.ys':
                    objects=UnityPy.load(archive.read(name)).objects
                    pictures=[o for o in objects if o.type.name in ('Sprite','Texture2D')]
                    for slot,obj in enumerate(pictures):
                        if obj.type.name=='Sprite' and obj.peek_name() in ('1','2','3','4','5'):
                            shared['frames'][obj.peek_name()]=[i,slot]
                else:
                    group='backgrounds' if folder=='newshipbg' else 'loading'
                    shared[group].append([i,rel.as_posix()])
            if not folders:raise ValueError('El archivo no contiene assets/AssetBundles.')
            bad=archive.testzip()
            if bad:raise ValueError('CRC incorrecto en '+bad)
        self.archive=zipfile.ZipFile(path)
        self.catalog=dict(name=self.path.name,token=self.token,folders=len(folders),entries=sum(folders.values()),characters=chars,shared=shared)

    def objects(self,index):
        item=self.archive.getinfo(self.members[index])
        if item.file_size>256*1024*1024:raise ValueError('Paquete demasiado grande para la vista previa.')
        return list(UnityPy.load(self.archive.read(item)).objects)

    def preview(self,index,slot,mode="preview"):
        objects=self.objects(index)
        pictures=[o for o in objects if o.type.name in ('Sprite','Texture2D')]
        if slot is None:return dict(types=dict(Counter(o.type.name for o in objects)),images=[o.peek_name() or o.type.name for o in pictures])
        buf=io.BytesIO()
        image=pictures[slot].read().image
        if mode=='png':
            image.save(buf,format='PNG')
            return buf.getvalue()
        image.thumbnail((192,192) if mode=='thumb' else (1600,1600))
        image.save(buf,format='WEBP',quality=88)
        return buf.getvalue()


def select(path):
    global active
    loaded=Expansion(path)
    tmp=STATE.with_suffix('.tmp')
    tmp.write_text(json.dumps(str(loaded.path.resolve())),encoding='utf8')
    tmp.replace(STATE)
    active=loaded
    return active.catalog


def current():
    global active
    if active is None and STATE.exists():
        path=Path(json.loads(STATE.read_bytes()))
        if path.is_file():active=Expansion(path)
    return active.catalog if active else {}
