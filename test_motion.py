r"""Run from azur-explorer with .venv\Scripts\python.exe test_motion.py."""
import json
import subprocess
import warnings
import server
import motion

warnings.simplefilter('ignore')
checker = """
const {decodeMotion}=require('./motion.js')
const {Bone}=require('./three.min.js')
const lines=require('readline').createInterface({input:process.stdin})
let count=0
lines.on('line',line=>{
 const [name,keys,data]=JSON.parse(line)
 const nodes=new Map(keys.map(k=>[k,new Bone()]))
 const sample=decodeMotion(data,nodes)
 for(const t of [0,data.duration*.5,data.duration]){
  sample(t)
  for(const b of nodes.values()){
   if(![...b.position,...b.quaternion,...b.scale].every(Number.isFinite))throw Error(name+' '+t)
  }
 }
 count++
})
lines.on('close',()=>console.log(count,'clips checked'))
"""
with subprocess.Popen(['node','-e',checker],stdin=subprocess.PIPE,text=True) as proc:
    for p in motion.MODELS:
        d=server.inspect(p)
        assert d['clips'] and not d['errors'],d['errors']
        keys=[b[1] for b in d['rig']]
        for m in d['meshes']:
            s=m['skin']
            assert len(s['ids'])==len(s['inverse'])
            assert len(m['pos'])==len(s['indices'])==len(s['weights'])
            assert all(sum(w)>0 for w in s['weights'])
            assert all(max(i)<len(s['ids']) for i in s['indices'])
        for item in d['clips']:
            data=motion.load(item,server.local_file)
            print(json.dumps([item['name'],keys,data]),file=proc.stdin)
    proc.stdin.close()
    assert proc.wait()==0
