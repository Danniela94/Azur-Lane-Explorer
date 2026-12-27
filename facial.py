"""Read original blend shapes and map Timeline time back to source clip time."""
from functools import lru_cache
import UnityPy
from motion import packed
import library


def shapes(mesh):
    result=[]
    for channel in mesh.m_Shapes.channels:
        frame=mesh.m_Shapes.shapes[channel.frameIndex]
        entries=mesh.m_Shapes.vertices[frame.firstVertex:frame.firstVertex+frame.vertexCount]
        delta=[v for v in entries if any((v.vertex.x,v.vertex.y,v.vertex.z))]
        result.append(dict(hash=channel.nameHash,name=channel.name,
            weight=mesh.m_Shapes.fullWeights[channel.frameIndex],
            ids=[v.index for v in delta],
            xyz=packed('f',[x for v in delta for x in (v.vertex.x,v.vertex.y,v.vertex.z)])))
    return result


@lru_cache(maxsize=1)
def expressions(path):
    return {o.peek_name().lower():curve(o.read()) for o in UnityPy.load(path.read_bytes()).objects
            if o.type.name=='AnimationClip'}


def curve(c):
    a=c.m_MuscleClip
    b=a.m_Clip.data
    s,d,k=b.m_StreamedClip,b.m_DenseClip,b.m_ConstantClip
    bindings=c.m_ClipBindingConstant.genericBindings
    channels=[]
    offset=0
    for g in bindings:
        channels.append((offset,g))
        offset+=({1:3,2:4,3:3,4:3}.get(g.attribute,1) if g.typeID==4 else 1)
    if offset!=s.curveCount+d.m_CurveCount+len(k.data):
        raise ValueError('Curvas faciales incompatibles')
    return dict(tracks=[],duration=a.m_StopTime-a.m_StartTime,start=a.m_StartTime,
                dense=packed('f',d.m_SampleArray),rate=d.m_SampleRate,begin=d.m_BeginTime,
                stride=d.m_CurveCount,frames=d.m_FrameCount,constant=packed('f',k.data),
                streamed=packed('I',s.data),channels=s.curveCount,
                morph={g.attribute:i for i,g in channels if g.typeID==137},
                cheek={g.attribute:i for i,g in channels if g.typeID==114 and g.path})


def scene_for(name):
    name=name.lower()
    if name=='dance_01':
        return 'dance_10517'
    if name.startswith(('qihe_','ffliwu_')):
        return name.split('_')[0]+'_10517_'+name.split('_')[1]
    return {'cdj_shinei':'xiangban_personal_10517','cdj_shiwai':'xiangban_cafe_10517'}.get(name)


@lru_cache(maxsize=2)
def timeline(path):
    groups={}
    env=UnityPy.load(path.read_bytes())
    for o in env.objects:
        if o.type.name!='MonoBehaviour':
            continue
        objects=o.assets_file.objects
        script=o.read().m_Script
        if script.file_id or script.path_id not in objects or objects[script.path_id].peek_name()!='AnimationTrack':
            continue
        track=o.read_typetree()
        parent=objects.get(track['m_Parent']['m_PathID'])
        if not parent:continue
        for _ in range(12):
            up=parent.read_typetree().get('m_Parent',{}).get('m_PathID')
            if not up:break
            parent=objects[up]
        group=groups.setdefault(parent.path_id,dict(title=parent.peek_name(),body=[],face=[]))
        for a in track['m_Clips']:
            if a['m_Asset']['m_PathID'] not in objects:continue
            asset=objects[a['m_Asset']['m_PathID']].read_typetree()
            ref=asset.get('m_Clip',{})
            if not ref.get('m_PathID'):continue
            seg=dict(at=a['m_Start'],length=a['m_Duration'],offset=a['m_ClipIn'],rate=a['m_TimeScale'])
            if ref['m_FileID']:
                name=a['m_DisplayName'].lower()
                if name.startswith('face_'):
                    group['face'].append(dict(**seg,key=name))
                else:
                    group['body'].append(dict(**seg,oid=str(ref['m_PathID'])))
            else:
                obj=objects[ref['m_PathID']]
                if obj.type.name=='AnimationClip' and any(g.typeID==137 for g in obj.read().m_ClipBindingConstant.genericBindings):
                    group['face'].append(dict(**seg,curve=curve(obj.read())))
    return list(groups.values())


def matches(item,local_file):
    result=[]
    for p in item.get('scenes',[]):
        for group in timeline(local_file(p)):
            body=[s for s in group['body'] if s['oid']==item['oid']]
            if body and group['face']:
                result.append(dict(title=group['title'],body=body,face=group['face']))
    return sorted(result,key=lambda g:g['title'])


def scene_index(folder,rows,local_file,cache):
    import json
    files=[p for p in rows if p.startswith(folder+'timeline/') and p.endswith('_scene')]
    signature=[rows[p][1] for p in files]
    dest=cache/(folder.split('/')[2]+'-scenes.json')
    if dest.exists():
        data=json.loads(dest.read_text(encoding='utf8'))
        if data['signature']==signature:return data['index']
    index={}
    for p in files:
        path=local_file(p)
        if not path:continue
        for group in timeline(path):
            if group['face']:
                for s in group['body']:
                    paths=index.setdefault(s['oid'],[])
                    if p not in paths:paths.append(p)
    dest.write_text(json.dumps(dict(signature=signature,index=index)),encoding='utf8')
    return index
