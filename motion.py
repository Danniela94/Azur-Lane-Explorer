"""Local New Jersey skeletons and Unity AnimationClip curves."""
import array
import base64
import json
import zlib
import UnityPy

ROOT = 'dorm3d/character/xinzexi_db/res/'
MODELS = [ROOT+'xinzexi_'+s for s in ('noshoes','bunny')]
ANIM = ROOT+'common/ani/'


def index(rows, local_file, cache):
    files = [p for p in rows if p.startswith(ANIM) and '/10517@' in p]
    signature = [rows[p][1] for p in MODELS+files]
    dest = cache/'motion-v1.json'
    if dest.exists():
        saved = json.loads(dest.read_text(encoding='utf8'))
        if saved['signature']==signature:
            return saved['clips']
    avatars = []
    for p in MODELS:
        env = UnityPy.load(local_file(p).read_bytes())
        avatars.append(dict(next(o.read().m_TOS for o in env.objects if o.type.name=='Avatar')))
    clips = []
    for path in files:
        env = UnityPy.load(local_file(path).read_bytes())
        for o in env.objects:
            if o.type.name!='AnimationClip':
                continue
            c = o.read()
            keys = {t.path for t in c.m_ClipBindingConstant.genericBindings if t.typeID==4}
            hits = [len(keys.intersection(avatar)) for avatar in avatars]
            # Exclude prop-only clips and tracks for other actors.
            if max(hits)<30 or max(hits)!=len(keys):
                continue
            clip = c.m_MuscleClip
            clips.append(dict(id=len(clips),path=path,oid=str(o.path_id),name=c.m_Name,
                              section=path.split('/')[-2],duration=clip.m_StopTime-clip.m_StartTime,
                              model=hits.index(max(hits))))
    dest.write_text(json.dumps(dict(signature=signature,clips=clips)),encoding='utf8')
    return clips


def skeleton(env,selected=None):
    transforms = {o.path_id:o.read() for o in env.objects if o.type.name=='Transform'}
    renderers=[o.read() for o in env.objects if o.type.name=='SkinnedMeshRenderer']
    if selected:
        renderers=[r for r in renderers if r.m_Mesh.path_id in selected]
        def top(key):
            while transforms[key].m_Father.path_id:
                key=transforms[key].m_Father.path_id
            return key
        roots={top(b.path_id) for r in renderers for b in r.m_Bones}
        transforms={k:v for k,v in transforms.items() if top(k) in roots}
    ids = {k:i for i,k in enumerate(transforms)}
    def path(t):
        if not t.m_Father.path_id:
            return ''
        return (path(transforms[t.m_Father.path_id])+'/'+t.m_GameObject.read().m_Name).lstrip('/')
    bones = []
    for t in transforms.values():
        p,q,s = t.m_LocalPosition,t.m_LocalRotation,t.m_LocalScale
        name=path(t)
        bones.append([ids.get(t.m_Father.path_id,-1),zlib.crc32(name.encode()),name.split('/')[-1],
                      [p.x,p.y,p.z],[q.x,q.y,q.z,q.w],[s.x,s.y,s.z]])
    skins={}
    for r in renderers:
        skins[r.m_Mesh.path_id]=[ids[b.path_id] for b in r.m_Bones]
    return bones,skins


def skin(m,h,ids):
    if not ids:
        return None
    n=len(h.m_Vertices)
    inverse=[[getattr(b,f'e{r}{c}') for c in range(4) for r in range(4)] for b in m.m_BindPose]
    def four(v):
        return (list(v)+[0]*4)[:4]
    weights=h.m_BoneWeights or [(1,)]*n
    indices=h.m_BoneIndices or [(0,)]*n
    return dict(ids=ids,inverse=inverse,indices=[four(v) for v in indices],weights=[four(v) for v in weights])


def packed(kind,values):
    return base64.b64encode(array.array(kind,values)).decode('ascii')


def load(item,local_file):
    env=UnityPy.load(local_file(item['path']).read_bytes())
    c=next(o for o in env.objects if str(o.path_id)==item['oid']).read()
    clip=c.m_MuscleClip
    data=clip.m_Clip.data
    stream,dense,constant=data.m_StreamedClip,data.m_DenseClip,data.m_ConstantClip
    offset=0
    tracks=[]
    for binding in c.m_ClipBindingConstant.genericBindings:
        if binding.typeID==4:
            if binding.path not in item.get('skip',()):
                tracks.append([binding.path,binding.attribute,offset])
            offset+= {1:3,2:4,3:3,4:3}[binding.attribute]
        else:
            offset+=1
    if offset!=stream.curveCount+dense.m_CurveCount+len(constant.data):
        raise ValueError('Formato de curvas incompatible')
    return dict(tracks=tracks,duration=item['duration'],start=clip.m_StartTime,
                dense=packed('f',dense.m_SampleArray),rate=dense.m_SampleRate,begin=dense.m_BeginTime,
                stride=dense.m_CurveCount,frames=dense.m_FrameCount,constant=packed('f',constant.data),
                streamed=packed('I',stream.data),channels=stream.curveCount)
