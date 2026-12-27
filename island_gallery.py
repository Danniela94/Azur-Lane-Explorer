"""Index complete local island models and their associated artwork."""
import json
import re
from collections import defaultdict
from pathlib import Path

import gallery_assets as gallery
from server import LIBRARY, UnityPy

def model_card(path, dest):
    import numpy as np
    from PIL import Image, ImageDraw
    from server import MeshHandler
    surfaces=[]
    for obj in UnityPy.load(path.read_bytes()).objects:
        if obj.type.name!='Mesh' or re.search('lod[1-9]',obj.peek_name() or '',re.I):continue
        mesh=MeshHandler(obj.read());mesh.process()
        coords=np.array(mesh.m_Vertices)
        for group in mesh.get_triangles():
            if group:surfaces.append(coords[np.array(group)])
    if not surfaces:return
    tris=np.concatenate(surfaces)
    transform=np.array([[.94,0,.34],[0,-1,0],[-.34,0,.94]])
    tris=tris@transform
    extent=tris.reshape(-1,3)
    lo,hi=extent.min(axis=0),extent.max(axis=0)
    tris=(tris-(lo+hi)/2)*min(380/max(.001,hi[0]-lo[0]),430/max(.001,hi[1]-lo[1]))
    normals=np.cross(tris[:,1]-tris[:,0],tris[:,2]-tris[:,0])
    light=np.abs(normals@np.array([.4,-.5,.7]))/np.maximum(np.linalg.norm(normals,axis=1),.001)
    canvas=Image.new('RGB',(440,540),'#254154');draw=ImageDraw.Draw(canvas)
    for i in np.argsort(tris[:,:,2].mean(axis=1)):
        pts=tris[i,:,:2]+[220,245]
        draw.polygon([tuple(x) for x in pts],fill=tuple(int(c) for c in np.array([95,140,157])+light[i]*80))
    dest.mkdir(exist_ok=True)
    canvas.save(dest/'card.webp',quality=85)

def build():
    bundles = LIBRARY / 'AssetBundles'
    units = json.loads((gallery.ROOT / 'island_unit_character.json').read_bytes())
    skins = json.loads((gallery.ROOT / 'ship_skin_template.json').read_bytes())
    groups = defaultdict(list)
    for unit in units.values():
        if isinstance(unit, dict):
            groups[str(unit['group'])].append(unit)
    result = {}
    for root in sorted((bundles / 'island/character').iterdir()):
        if not root.name.isdigit():
            continue
        models = []
        for outfit in sorted(root.glob(root.name + '_*')):
            if not outfit.is_dir():
                continue
            model = outfit / 'model' / ('fbx_char_' + outfit.name + '_fbx')
            if not model.exists():
                model = outfit / 'prefab' / ('pre_char_' + outfit.name)
                if not model.exists() or not any(o.type.name == 'Mesh' for o in UnityPy.load(model.read_bytes()).objects):
                    continue
            models.append(model.relative_to(bundles).as_posix())
        for model in sorted(root.glob('prefab/pre_char_*')):
            if not models and any(o.type.name=='Mesh' for o in UnityPy.load(model.read_bytes()).objects):
                models.append(model.relative_to(bundles).as_posix())
        records = groups[root.name]
        unit = next((u for u in records if u['name']), {})
        skin = skins.get(root.name+'0', {})
        name = unit.get('name') or skin.get('name') or ('Commander' if root.name=='9001' else 'Isla '+root.name)
        names = {'30312':'Atago','49902':'Friedrich der Große','30311':'Takao'}
        if '{' in name: name = names.get(root.name,skin.get('name',name))
        images = {}
        for u in records or [{'id':int(root.name)*100,'IslandShipIcon':skin.get('painting','')}]:
            for folder,key in [('islandcharicon',str(u['id'])),('islandshipiconhalf',str(u['id'])),('islandshipicon',u['IslandShipIcon'])]:
                if not key or key=='1':continue
                file=bundles/'island'/folder/key
                if not file.is_file():continue
                asset=folder+'-'+key
                dest=gallery.OUT/asset
                dest.mkdir(exist_ok=True)
                if not (dest/'art.webp').exists():
                    tex=next((o for o in UnityPy.load(file.read_bytes()).objects if o.type.name=='Texture2D'),None)
                    if not tex:continue
                    tex.read().image.save(dest/'art.webp',quality=90)
                images[asset]=folder.replace('islandcharicon','Ilustración').replace('islandshipiconhalf','Busto').replace('islandshipicon','Retrato')+' · '+str(u['id'])
        if models or images:
            entry=dict(name=name,models=models,images=images)
            if not images and models:
                dest=gallery.OUT/('model-'+root.name)
                if not (dest/'card.webp').exists():model_card(bundles/models[0],dest)
                if (dest/'card.webp').exists():entry['card']=dest.name+'/card.webp'
            result[root.name]=entry
    gallery.save(gallery.OUT/'island.json',result)
    print(len(result),sum(len(x['models']) for x in result.values()),sum(len(x['images']) for x in result.values()))

if __name__=='__main__':build()
