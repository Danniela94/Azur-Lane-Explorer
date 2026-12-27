from functools import lru_cache
from collections import defaultdict
from pathlib import Path
import json
import re
import UnityPy

@lru_cache(maxsize=1024)
def bindings(path, version, file):
    result=[]
    for obj in UnityPy.load(file.read_bytes()).objects:
        if obj.type.name!='AnimationClip':continue
        clip=obj.read()
        keys={b.path for b in clip.m_ClipBindingConstant.genericBindings if b.typeID==4}
        duration=clip.m_MuscleClip.m_StopTime-clip.m_MuscleClip.m_StartTime
        if keys and duration>0:result.append((str(obj.path_id),keys,duration,clip.m_Name))
    return result

@lru_cache(maxsize=1)
def controllers():
    path=Path(__file__).parent/'cache/gallery/island_unit_character.json'
    return {v['model']:v['animator'] for v in json.loads(path.read_bytes()).values() if isinstance(v,dict)}

def compatible(path,key,rig,rows,local_file):
    group=path.split('/')[2]
    outfit='/'.join(path.split('/')[:4])+'/'
    family='02' if group=='9001' else '01'
    outfit_id=path.split('/')[3]
    controller=controllers().get(outfit+'prefab/pre_char_'+outfit_id)
    keys={bone[1] for bone in rig}
    grouped=defaultdict(list)
    for source,(_,version) in rows.items():
        own=source.startswith(outfit) and source.count('/')==4 and not source.endswith('/texture')
        shared=source.startswith('island/ani/'+family+'/01/') and '/all@' in source
        animal=group.startswith('3') and len(group)==4 and source.startswith(('island/ani/03/01/','island/ani/30021/'))
        personal=source==controller or source.startswith('island/animator/ani_role_'+group+'_')
        related=group in {'3012','3014','3015','3017','3018','3019','3021','3022'} and re.match(r'island/animator/ani_role_30\d\d_',source)
        if not (own or shared or animal or personal or related):continue
        file=local_file(source)
        if not file:continue
        for oid,targets,duration,name in bindings(source,version,file):
            matched=keys & targets
            if related and not personal and (len(matched)<4 or matched!=targets):continue
            threshold=.75 if source==controller else .85
            if len(matched)<max(1,len(targets)*threshold):continue
            label=re.sub('_(upper|lower)(_fbx)?$','',name.split('@')[-1],flags=re.I)
            # Only pair matching upper/lower files from the same animation family.
            if shared:
                pair=source.replace('/upper/','/layer/').replace('/lower/','/layer/')
                pair=re.sub(r'_(upper|lower)_fbx$','',pair)
            else:
                pair=source+'#'+oid
                label=name
            grouped[(label,pair)].append(dict(path=source,oid=oid,skip=sorted(targets-keys),duration=duration))
    return [dict(**layers[0],id=key+'-i'+str(i),name=name,section='ani',scenes=[],layers=layers[1:]) for i,((name,_),layers) in enumerate(sorted(grouped.items()))]
