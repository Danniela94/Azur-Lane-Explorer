"""Exercise the viewer's real Three.js skinning and STL capture without a browser."""
import gc,json,subprocess,tempfile,warnings
from pathlib import Path
import server,library,motion,facial

warnings.simplefilter('ignore')
checker=r"""
const fs=require('fs'),T=require('./three.min.js')
const scene=new T.Scene(),model=new T.Group()
scene.add(model)
const {trianglesForPrint}=require('./print.js')
const data=JSON.parse(fs.readFileSync(0,'utf8'))
const {createRig,decodeMotion}=new Function('T','scene',fs.readFileSync('motion.js','utf8')+';return {createRig,decodeMotion}')(T,scene)
const rig=createRig(data.rig)
for(const m of data.meshes){
 if(!m.binding.active)continue
 if(!m.skin||m.binding.slots.some(x=>!x))throw Error(m.name)
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(m.pos.flat(),3))
 g.setIndex(m.idx)
 const mesh=rig.bind(g,[new T.MeshBasicMaterial()],m.skin)
 mesh.name=m.name
 model.add(mesh)
}
const box=new T.Box3()
const pose=data.motion?decodeMotion(data.motion,rig.nodes):null
for(const t of [0,.5,1]){
 pose?.(t*data.motion.duration)
 scene.updateMatrixWorld(true)
 for(const m of model.children){m.computeBoundingBox();box.union(m.boundingBox)}
}
if(!Number.isFinite(box.max.x+box.max.y+box.max.z)||box.isEmpty())throw Error('Invalid box')
const buf=trianglesForPrint(model,T)
if(!buf.every(Number.isFinite))throw Error('Nonfinite STL')
fs.writeFileSync(process.argv[1],Buffer.from(buf.buffer))
console.log(box.getSize(new T.Vector3()).toArray().map(x=>x.toFixed(2)).join('x'))
"""

def verify(p,tmp,solid=False):
    import printing
    d=server.inspect(p)
    assert not d['errors'],d['errors']
    clips=d['clips']
    if 'zhihuiguan' not in p:
        assert clips and d['expressions']
        hashes={s['hash'] for m in d['meshes'] for s in m['shapes']}
        assert min(len(hashes.intersection(v['morph'])) for v in d['expressions'].values())>=40
    if clips:
        import re
        def rank(c):
            n=c['name'].lower()
            return (0 if re.fullmatch(r'(?:(?:bunny|ab|sc|xc|ggx|nd|swim|zhan)_)*idle(?:_?0?1)?',n) else 1 if 'dance' in n else 2 if 'idle' in n else 3,len(c['skip']),len(n))
        item=min(clips,key=rank)
        d['motion']=motion.load(item,server.local_file)
        facial.matches(item,server.local_file)
    f=tmp/'pose.bin'
    res=subprocess.run(['node','-e',checker,str(f)],capture_output=True,input=json.dumps(d,allow_nan=False).encode())
    if res.returncode:raise RuntimeError(res.stderr.decode()[-800:])
    stl=printing.export(f.read_bytes(),'solid' if solid else 'raw',150,p.split('/')[-1],tmp)
    print(p.split('/')[-1],len(clips),len(d['expressions']),item['name'] if clips else '-',res.stdout.decode().strip(),stl['triangles'],stl['closed'],flush=True)

if __name__=='__main__':
    import traceback,sys
    failures=[]
    with tempfile.TemporaryDirectory() as folder:
        for p in library.models(server.rows)+list(library.variants(server.rows)):
            if len(sys.argv)>1 and not any(key in p for key in sys.argv[1:]):continue
            try:verify(p,Path(folder),'solid' in sys.argv)
            except Exception:
                failures.append(p)
                traceback.print_exc()
            gc.collect()
    assert not failures,failures
