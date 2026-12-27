import collections,json,re,struct,zlib,warnings
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw
import server,library
warnings.simplefilter("ignore")
ROOT=server.CACHE/'gallery'
OUT=ROOT/'media'
OUT.mkdir(exist_ok=True)
def save(path,obj):path.write_text(json.dumps(obj,ensure_ascii=True,separators=(',',':')),encoding='utf8')
def painting(e,d):
    tex=next(o.read().image.convert('RGBA') for o in e.objects if o.type.name=='Texture2D')
    mesh=next((o.read() for o in e.objects if o.type.name=='Mesh'),None)
    if mesh:
        h=server.MeshHandler(mesh);h.process()
        xy=np.array(h.m_Vertices)[:,:2];xy[:,1]*=-1;xy-=xy.min(axis=0)
        uv=np.array(h.m_UV0)[:,:2];uv[:,1]=1-uv[:,1];uv*=tex.size
        canvas=Image.new('RGBA',tuple(np.maximum(1,np.ceil(xy.max(axis=0)).astype(int))))
        for grp in h.get_triangles():
            for tri in grp:
                t=list(tri);dst=xy[t];src=uv[t];lo=np.floor(dst.min(axis=0));wh=np.ceil(dst.max(axis=0)-lo).astype(int)
                if min(wh)<1:continue
                local=dst-lo
                try:aff=np.linalg.solve(np.column_stack((local,np.ones(3))),src).T.ravel()
                except np.linalg.LinAlgError:continue
                tile=tex.transform(tuple(wh),Image.Transform.AFFINE,aff,Image.Resampling.BILINEAR)
                mask=Image.new('L',tuple(wh));ImageDraw.Draw(mask).polygon(list(map(tuple,local)),fill=255)
                canvas.paste(tile,tuple(lo.astype(int)),mask)
        tex=canvas
    tex=tex.crop(tex.getbbox());tex.save(d/'art.webp',lossless=True,method=3)
    tex.thumbnail((460,540));tex.save(d/'card.webp',quality=84)
def spine(e,d):
    for o in e.objects:
        if o.type.name=='TextAsset':
            a=o.read();(d/Path(a.m_Name).name).write_bytes(a.m_Script.encode('utf8','surrogateescape'))
        if o.type.name=='Texture2D':
            o.read().image.save(d/(Path(o.peek_name()).name+'.png'))
def live(e,d):
    refs={o.path_id:o for o in e.objects}
    scripts={o.path_id:o.peek_name() for o in e.objects if o.type.name=='MonoScript'}
    paths={};textures=[];motions={}
    for o in e.objects:
        if o.type.name=='Texture2D':
            name=Path(o.peek_name()).name+'.png';o.read().image.save(d/name);textures.append(name)
        if o.type.name!='MonoBehaviour':continue
        a=o.read();kind=scripts.get(a.m_Script.path_id)
        if kind=='CubismMoc':(d/'model.moc3').write_bytes(bytes(o.read_typetree()['_bytes']))
        if kind=='CubismParameter':
            name=a.m_GameObject.read().m_Name
            paths[zlib.crc32(('Parameters/'+name).encode())]=name
    for o in e.objects:
        if o.type.name!='AnimationClip':continue
        c=o.read();mus=c.m_MuscleClip;b=mus.m_Clip.data;st=b.m_StreamedClip;de=b.m_DenseClip;const=b.m_ConstantClip.data
        g=c.m_ClipBindingConstant.genericBindings
        if not all(v.typeID!=4 for v in g) or len(g)!=st.curveCount+de.m_CurveCount+len(const):continue
        ids=[(i,paths[v.path]) for i,v in enumerate(g) if v.path in paths and v.attribute==3702945584]
        duration=mus.m_StopTime-mus.m_StartTime
        if not ids or duration<=0:continue
        fps=24;n=max(2,int(np.ceil(duration*fps))+1);times=np.linspace(0,duration,n)
        vals=np.zeros((n,len(g)),np.float32)
        if de.m_CurveCount:
            samples=np.array(de.m_SampleArray).reshape(-1,de.m_CurveCount)
            for j in range(de.m_CurveCount):vals[:,st.curveCount+j]=np.interp(times,np.arange(len(samples))/de.m_SampleRate+de.m_BeginTime,samples[:,j])
        if const:vals[:,-len(const):]=const
        raw=np.array(st.data,dtype='<u4').tobytes();k=0;keys=collections.defaultdict(list)
        while k<len(raw):
            t,count=struct.unpack_from('<fi',raw,k);k+=8
            for _ in range(count):
                idx,*coef=struct.unpack_from('<i4f',raw,k);k+=20
                keys[idx].append((t,coef))
        for idx,ks in keys.items():
            ts=np.array([v[0] for v in ks]);sel=np.clip(np.searchsorted(ts,times,side='right')-1,0,len(ts)-1);dt=np.where(ts[sel]<-1e20,0,times-ts[sel]);a,b1,c1,v=np.array([v[1] for v in ks])[sel].T
            vals[:,idx]=((a*dt+b1)*dt+c1)*dt+v
        keep=[(i,name) for i,name in ids if np.ptp(vals[:,i])>.0001 or abs(vals[0,i])>.0001]
        if not keep:continue
        arr=vals[:,[i for i,_ in keep]].astype('<f4')
        f='move'+str(len(motions))+'.bin';(d/f).write_bytes(arr.tobytes())
        motions[c.m_Name]=dict(file=f,n=n,duration=duration,ids=[name for _,name in keep])
    save(d/'model.model3.json',dict(Version=3,FileReferences=dict(Moc='model.moc3',Textures=sorted(textures))))
    save(d/'moves.json',motions)
def build():
    catalog={}
    for file in sorted(ROOT.iterdir()):
        if not file.is_file() or '-' not in file.name:continue
        group,name=file.name.split('-',1)
        if group not in ('painting','char','live2d'):continue
        if group=='painting' and not name.endswith('_tex'):continue
        name=name.removesuffix('_tex');code=name.split('_')[0]
        if code not in library.NAMES:continue
        dest=OUT/(group+'-'+name);dest.mkdir(exist_ok=True);done=dest/'ok'
        if not done.exists():
            e=server.UnityPy.load(file.read_bytes())
            {'painting':painting,'char':spine,'live2d':live}[group](e,dest)
            done.touch()
        catalog.setdefault(code,{}).setdefault(name,{})[group]=dest.name
    save(OUT/'catalog.json',catalog)
if __name__=='__main__':build()
