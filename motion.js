'use strict'
if(typeof module!=='undefined')module.exports={decodeMotion}
// Unity stores streamed cubic curves, dense samples and constants consecutively.
function decodeMotion(data,nodes){
 const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer
 const dense=new Float32Array(bytes(data.dense)),fixed=new Float32Array(bytes(data.constant))
 const stream=bytes(data.streamed),ints=new Uint32Array(stream),floats=new Float32Array(stream)
 const curves=Array.from({length:data.channels},()=>[])
 for(let i=0;i<ints.length;){
  const time=floats[i++],count=ints[i++]
  for(let j=0;j<count;j++,i+=5){
   const list=curves[ints[i]]
   if(time>=-0.00001||!list.length)list.push({time,i:i+1})
  }
 }
 const values=new Float32Array(data.channels+data.stride+fixed.length)
 values.set(fixed,data.channels+data.stride)
 const tracks=data.tracks.map(([hash,type,k])=>[nodes.get(hash),type,k])
 if(tracks.some(([node])=>!node))throw Error('Hay huesos sin correspondencia en esta variante.')
 return t=>{
  t+=data.start
  const frame=Math.max(0,Math.min(data.frames-1,(t-data.begin)*data.rate))
  const a=Math.floor(frame),b=Math.min(a+1,data.frames-1),f=frame-a
  for(let i=0;i<data.stride;i++)values[data.channels+i]=dense[a*data.stride+i]*(1-f)+dense[b*data.stride+i]*f
  for(let c=0;c<curves.length;c++){
   const keys=curves[c]
   let lo=0,hi=keys.length
   while(lo+1<hi){
    const mid=(lo+hi)>>1
    if(keys[mid].time<=t)lo=mid
    else hi=mid
   }
   const {time,i}=keys[lo],dt=time< -1e20?0:Math.max(0,t-time)
   values[c]=((floats[i]*dt+floats[i+1])*dt+floats[i+2])*dt+floats[i+3]
  }
  for(const [bone,type,k] of tracks){
   if(type===4)bone.rotation.set(values[k]*Math.PI/180,values[k+1]*Math.PI/180,values[k+2]*Math.PI/180,'ZXY')
   else if(type===2)bone.quaternion.fromArray(values,k).normalize()
   else (type===1?bone.position:bone.scale).fromArray(values,k)
  }
  return values
 }
}

function createRig(data){
 const bones=data.map(row=>{const node=new T.Bone();node.name=row[2];return node})
 const nodes=new Map(),root=new T.Group()
 data.forEach(([parent,hash],i)=>{
  nodes.set(hash,bones[i])
  ;(parent<0?root:bones[parent]).add(bones[i])
 })
 function reset(){
  data.forEach((row,i)=>{
   bones[i].position.fromArray(row[3]);bones[i].quaternion.fromArray(row[4]);bones[i].scale.fromArray(row[5])
  })
  root.updateMatrixWorld(true)
 }
 reset()
 scene.add(root)
 const helper=new T.SkeletonHelper(root)
 helper.visible=false;helper.renderOrder=1000;helper.material.depthTest=false;helper.frustumCulled=false
 scene.add(helper)
 function bind(g,mats,skin){
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(skin.indices.flat(),4))
  g.setAttribute('skinWeight',new T.Float32BufferAttribute(skin.weights.flat(),4))
  const mesh=new T.SkinnedMesh(g,mats)
  mesh.normalizeSkinWeights()
  const skeleton=new T.Skeleton(skin.ids.map(i=>bones[i]),skin.inverse.map(a=>new T.Matrix4().fromArray(a)))
  mesh.bind(skeleton,new T.Matrix4())
  mesh.frustumCulled=false
  return mesh
 }
 function rigid(g,mats,index){
  const bone=bones[index]
  // FBX eye meshes may live under the face renderer, outside the animated head.
  // Keep their local animation channels and their original bind-space offset.
  if(/^mesh_pupil_[lr]$/i.test(bone.name)&&/face_lod0$/i.test(bone.parent.name)){
   const head=bones.find(b=>b.name==='Bip001 Head')
   if(head){
    const mount=new T.Group()
    mount.matrixAutoUpdate=false
    mount.matrix.copy(head.matrixWorld).invert().multiply(bone.parent.matrixWorld)
    head.add(mount);mount.add(bone)
    root.updateMatrixWorld(true)
   }
  }
  const count=g.attributes.position.count
  const weights=new Float32Array(count*4)
  for(let i=0;i<count;i++)weights[i*4]=1
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(new Uint16Array(count*4),4))
  g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
  const mesh=new T.SkinnedMesh(g,mats)
  mesh.bind(new T.Skeleton([bones[index]],[new T.Matrix4()]),new T.Matrix4())
  mesh.frustumCulled=false
  return mesh
 }
 return {nodes,bind,rigid,reset,helper,root,dispose(){
  scene.remove(root,helper);helper.geometry.dispose();helper.material.dispose()
 }}
}

function playback(){
 const panel=$('#player'),select=$('#clip'),play=$('#play'),seek=$('#seek'),time=$('#time')
 $('#center').insertBefore(panel,$('footer'))
 let rig,face,version=0,playing=false,pose=null,elapsed=0,duration=0,previous=0
 function toggle(on){
  playing=on;previous=performance.now();play.textContent=playing?'Pausar':'Reproducir'
 }
 function sample(t){
  elapsed=t;pose?.(t);face?.sample(t);seek.value=t
  time.textContent=t.toFixed(1)+' / '+duration.toFixed(1)+' s'
  dirty=true
 }
 function tick(){
  if(!playing||!pose)return
  const now=performance.now()
  let t=elapsed+(now-previous)*Number($('#speed').value)/1000
  previous=now
  if(t>=duration){
   if(enabled('repeat'))t%=duration
   else{t=duration;toggle(false)}
  }
  sample(t)
 }
 function clear(){
  version++;toggle(false);pose=null;panel.hidden=true
  rig?.dispose();rig=null;face=null;select.replaceChildren();$('#bones').classList.remove('active')
 }
 async function choose(){
  const id=++version
  toggle(false);pose=null;play.disabled=seek.disabled=true
  rig.reset();face?.setClip(null);dirty=true;msg.textContent=''
  if(!select.value){duration=0;sample(0);fit();return}
  time.textContent='Cargando…'
  try{
   const data=await api('motion',select.value)
   if(id!==version)return
   const layers=[data,...(data.layers||[])].map(d=>decodeMotion(d,rig.nodes))
   pose=t=>layers.forEach(fn=>fn(t))
   face?.setClip(data)
   duration=data.duration;seek.max=duration
   play.disabled=seek.disabled=false
   sample(0);fit();toggle(true)
  }catch(e){if(id===version){msg.textContent=e.message;time.textContent='Error'}}
 }
 function setup(next,clips,data){
  rig=next;panel.hidden=false
  const hasFace=data.meshes.some(m=>m.shapes?.length)&&Object.keys(data.expressions).length
  face=hasFace?facePlayer(data,()=>{face.sample(elapsed);dirty=true}):null
  $('#expression').hidden=!hasFace
  $('#expression').previousElementSibling.hidden=!hasFace
  if(!hasFace)$('#faceStatus').textContent=''
  select.disabled=!clips.length
  $('#clipCount').textContent=clips.length+' clips'
  select.add(new Option('Pose de referencia',''))
  const labels={ani:'Gestos',ik:'Dormitorio · IK',ffliwu:'Interacciones',qihe:'Escenas',cdj:'CDJ',swim:'Piscina',xiche:'Lavado',slide:'Tobogán',pq:'Voleibol',yd:'Actividad'}
  for(const c of clips)labels[c.section]??=c.section.replace(/^tianlangxing_|^tlx_/,'').replaceAll('_',' ')
  const rank=c=>/^(?:(?:bunny|ab|sc|xc|ggx|nd|swim|zhan)_)*idle(?:_?0?1)?$/i.test(c.name)?0:/dance/i.test(c.name)?1:/idle/i.test(c.name)?2:3
  const order=c=>c.name.replace(/[-_](start|loop|end|edn)$/i,(_,s)=>({start:'1',loop:'2',end:'3',edn:'3'})[s.toLowerCase()])
  for(const [key,label] of Object.entries(labels)){
   const list=clips.filter(c=>c.section===key).sort((a,b)=>rank(a)-rank(b)||order(a).localeCompare(order(b)))
   if(!list.length)continue
   const group=add(select,'optgroup');group.label=label
   for(const c of list){
    const name=c.name.replace(/^bunny_/i,'').replace(/[-_]/g,' ').replace(/^./,x=>x.toUpperCase())
    const option=new Option(name+' · '+c.duration.toFixed(1)+' s'+(c.skip.length?' *':''),c.id)
    option.title=c.name+(c.skip.length?' · '+c.skip.length+' rutas sin hueso coincidente':'');group.append(option)
   }
  }
  const preferred=[...clips].sort((a,b)=>rank(a)-rank(b)||a.skip.length-b.skip.length||a.name.length-b.name.length)[0]
  select.value=preferred?.id||'';choose()
 }
 select.onchange=choose
 play.onclick=()=>{if(elapsed>=duration)sample(0);toggle(!playing)}
 seek.oninput=()=>{toggle(false);sample(Number(seek.value))}
 $('#repeat').onclick=e=>e.target.setAttribute('aria-pressed',e.target.classList.toggle('active'))
 $('#bones').onclick=e=>{rig.helper.visible=e.target.classList.toggle('active');dirty=true}
 return {setup,clear,tick,pause(){toggle(false);return elapsed}}
}
