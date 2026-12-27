"""Discover local dormitory avatars and animation tracks by serialized object."""
import json
import UnityPy

ROOT='dorm3d/character/'
NAMES={'xinzexi':'New Jersey','aijier':'Ägir','ankeleiqi':'Anchorage','dafeng':'Taihou',
       'naximofu':'Admiral Nakhimov','nengdai':'Noshiro','tianlangxing':'Sirius',
       'yuanchou':'Implacable','zhihuiguan':'Commander'}


def base(p):
    return '/'.join(p.split('/')[:3])+'/'


def models(rows):
    return [p for p in sorted(rows) if p.startswith(ROOT) and p.count('/')==4 and
            '/res/' in p and p.split('/')[2].removesuffix('_db') in NAMES and rows[p][0]>1000000]


def variants(rows):
    return {p:p.replace('/prefabs/','/res/').removesuffix('_noshoes') for p in rows
            if p.startswith(ROOT) and '/prefabs/' in p and p.endswith('_racing_noshoes')} | {
            p:base(p)+'res/zhihuiguan_classic' for p in rows if p.endswith('/pre_char_zhihuiguan_handr_mod')}


def sources(folder,rows,local_file,cache):
    files=[p for p in rows if p.startswith(folder+'res/common/ani/') or p==folder+'res/ani']
    signature=[rows[p][1] for p in files]
    dest=cache/(folder.split('/')[2]+'-clips.json')
    if dest.exists():
        saved=json.loads(dest.read_text(encoding='utf8'))
        if saved['signature']==signature:return saved['clips']
    clips=[]
    for path in files:
        f=local_file(path)
        if not f:continue
        env=UnityPy.load(f.read_bytes())
        for o in env.objects:
            if o.type.name!='AnimationClip':continue
            c=o.read()
            keys={t.path for t in c.m_ClipBindingConstant.genericBindings if t.typeID==4}
            clip=c.m_MuscleClip
            if not keys or clip.m_StopTime<=clip.m_StartTime:continue
            clips.append(dict(path=path,oid=str(o.path_id),name=c.m_Name,keys=sorted(keys),
                              section=path.split('/')[-2],duration=clip.m_StopTime-clip.m_StartTime))
    dest.write_text(json.dumps(dict(signature=signature,clips=clips)),encoding='utf8')
    return clips


def compatible(path,rig,rows,local_file,cache):
    import facial
    folder=base(path)
    known={x[1] for x in rig}
    scenes=facial.scene_index(folder,rows,local_file,cache)
    result=[]
    for n,c in enumerate(sources(folder,rows,local_file,cache)):
        keys=c['keys']
        missing=set(keys)-known
        if len(keys)<30 or len(missing)>len(keys)*.06:continue
        if 'xinzexi_db/' in path and missing:continue
        if 'bunny' in c['name'].lower() and not path.endswith('bunny'):continue
        if path.endswith('bunny') and 'bunny' not in c['name'].lower() and missing:continue
        if path.endswith('_noshoes') and 'racing' not in path and c['name'].lower().startswith(('sc_','xc_','ggx_')):continue
        item={k:v for k,v in c.items() if k!='keys'}
        item.update(id=rows[path][1]+'-'+str(n),skip=sorted(missing),scenes=scenes.get(c['oid'],[]))
        result.append(item)
    return result


if __name__=='__main__':
    import server,warnings
    warnings.simplefilter('ignore')
    for folder in sorted({base(p) for p in models(server.rows)}):
        clips=sources(folder,server.rows,server.local_file,server.CACHE)
        print(folder,len(clips),flush=True)
