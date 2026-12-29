'use strict'
const $=s=>document.querySelector(s), num=n=>n.toLocaleString('es-ES'), mb=n=>n<1e6?Math.ceil(n/1000)+' KB':(n/1e6).toFixed(1)+' MB'
function add(parent,tag,text=''){
 const el=document.createElement(tag);el.textContent=text;parent.append(el);return el
}
async function api(url,body=''){
 const r=await fetch('/'+url,{method:'POST',body,headers:{'X-Explorer':'local'}})
 const data=await r.json();if(!r.ok)throw Error(data.error);return data
}
const T=THREE, canvas=$('canvas'), scene=new T.Scene(), camera=new T.PerspectiveCamera(32,1,.001,1000)
const model=new T.Group(),target=new T.Vector3(),floor=new T.GridHelper(20,80,0x90a9c3,0xb5c6d8)
scene.add(model,floor,new T.HemisphereLight(0xffffff,0xa6b4ca,1.65))
const light=new T.DirectionalLight(0xfffaf4,2.1);light.position.set(-3,6,4);scene.add(light)
let renderer,angle=Math.PI,tilt=.1,distance=4,scale=1,dirty=true
try{renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2))}catch{}
const enabled=id=>$('#'+id).classList.contains('active')
const player=playback()
let trackedFace=null
function bounds(m){
 scene.updateMatrixWorld(true)
 if(m.isSkinnedMesh)m.computeBoundingBox()
 return new T.Box3().setFromObject(m)
}
function fit(){
 trackedFace=null
 portrait.classList.remove('active')
 const box=new T.Box3()
 for(const m of model.children)if(m.visible)box.union(bounds(m))
 if(box.isEmpty())return
 box.getCenter(target);scale=box.getSize(new T.Vector3()).length()||1
 distance=scale*(canvas.clientHeight<550?2.14:1.85)/Math.min(camera.aspect,1)
 floor.position.set(target.x,box.min.y-.002*scale,target.z);floor.scale.setScalar(scale*.45)
 angle=0;tilt=.07;dirty=true
}
new ResizeObserver(()=>{
 const w=canvas.clientWidth,h=canvas.clientHeight;if(!h||!w)return
 renderer?.setSize(w,h,false);camera.aspect=w/h;fit();dirty=true
}).observe($('#stage'))
let drag
canvas.oncontextmenu=e=>e.preventDefault()
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=e.button+1}
canvas.onlostpointercapture=()=>drag=0
canvas.onpointermove=e=>{
 if(!drag)return
 if(drag===1&&!e.shiftKey){
  angle-=e.movementX*.008;tilt=Math.max(-1.56,Math.min(1.56,tilt+e.movementY*.008))
 }else{
  trackedFace=null;portrait.classList.remove('active')
  target.add(new T.Vector3(-e.movementX,e.movementY,0).applyQuaternion(camera.quaternion).multiplyScalar(distance*.6/canvas.clientHeight))
 }
 dirty=true
}
canvas.onwheel=e=>{e.preventDefault();distance=Math.min(scale*50,Math.max(scale*.015,distance*Math.exp(e.deltaY*.001)));dirty=true}
$('#fit').onclick=fit
const portrait=add($('#tools'),'button','Rostro')
portrait.hidden=true
portrait.onclick=()=>{
 const face=model.children.find(m=>m.visible&&/^(face|mesh_.*_face_lod0)$/i.test(m.name))
 if(!face)return
 trackedFace=face;portrait.classList.add('active')
 const box=bounds(face)
 box.getCenter(target)
 distance=box.getSize(new T.Vector3()).length()*2.05/Math.min(camera.aspect,1)
 tilt=0;angle=0;dirty=true
}
for(const id of ['wire','spin','grid'])$('#'+id).onclick=e=>{
 e.target.classList.toggle('active');floor.visible=enabled('grid')
 model.children.forEach(m=>[m.material].flat().forEach(mat=>mat.wireframe=enabled('wire')));dirty=true
}
function frame(){
 requestAnimationFrame(frame)
 player.tick()
 if(enabled('spin')){angle+=.006;dirty=true}
 if(!dirty||!renderer)return
 if(trackedFace?.visible)bounds(trackedFace).getCenter(target)
 camera.near=.0005*scale;camera.far=scale*100;camera.updateProjectionMatrix()
 camera.position.setFromSphericalCoords(distance,Math.PI/2-tilt,angle).add(target)
 camera.lookAt(target);renderer.render(scene,camera);dirty=false
}
frame()
const list=$('#list'),info=$('#details'),msg=$('#msg')
let items=[],area=0,current='',serial=0
const favorites=['/res/xinzexi_noshoes','/res/xinzexi_bunny','/fbx_char_10517_00_fbx','/fbx_char_1002_00_fbx','/pre_db_pillow_01','/map_coffeeshop_01_scene']
const aliases={xinzexi_db:'New Jersey',10517:'New Jersey',aijier_db:'Ägir',ankeleiqi_db:'Anchorage',dafeng_db:'Taihou',naximofu_db:'Admiral Nakhimov',nengdai_db:'Noshiro',tianlangxing_db:'Sirius',yuanchou_db:'Implacable',zhihuiguan_db:'Commander'}
const outfits={noshoes:'Casual',bunny:'Bunny',stock:'Stockings',swim:'Swimsuit',racing:'Racing',racing_noshoes:'Racing · Indoor',towel:'Towel',classic:'Hands',body:'Body'}
function avatarName(path){
 const code=path.split('/')[2],file=path.split('/').pop()
 const key=file.replace(code.replace(/_db$/,'')+'_','')
 return aliases[code]+' · '+(outfits[key]||'Right hand')
}
const avatars=$('#avatars')
avatars.onchange=()=>{
 const item=items.find(i=>i.path===avatars.value)
 if(!item)return
 $('#q').value='';$('#kind').selectedIndex=$('#order').selectedIndex=0
 document.querySelectorAll('nav button')[1].click()
 openItem(item)
 list.querySelector('.active')?.scrollIntoView({block:'nearest'})
}
function displayName(path){
 const [,category,code,folder]=path.split('/'),name=category==='character'&&aliases[code]
 const file=path.split('/').pop()
 if(!name)return file
 const variant=file.replace(code.replace(/_db$/,'')+'_','').replace('noshoes','Casual').replace('bunny','Bunny')
 if(file==='fbx_char_10517_00_fbx')return 'New Jersey · Island'
 return name+' · '+(folder==='prefabs'?'Prefab · ':'')+variant
}
function render(){
 const q=$('#q').value.toLowerCase().trim(),kind=$('#kind').selectedIndex,order=$('#order').selectedIndex
 const plain=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
 const matches=items.filter(i=>(!area||i.area===area)&&(!kind||kind===i.kind)&&(i.path.includes(q)||plain(i.title).includes(plain(q)))&&(order!==3||i.cached))
 matches.sort((a,b)=>order===1?b.size-a.size:order===2?a.path.localeCompare(b.path):a.rank-b.rank||b.size-a.size)
 $('#count').textContent=num(matches.length)+' paquetes · '+mb(matches.reduce((n,i)=>n+i.size,0))
 list.replaceChildren();list.scrollTop=0
 if(!matches.length)add(list,'section','Sin coincidencias')
 let n=0
 function more(){
  for(const i of matches.slice(n,n+100)){
   const b=add(list,'button');b.title=i.path;b.dataset.path=i.path
   if(i.path===current)b.className='active'
   if(i.cached)add(b,'em','Local')
   add(b,'b',i.title);add(b,'small',(i.area===1?'Dormitorio':'Isla')+' · '+i.path.split('/')[1]+' · '+mb(i.size))
   b.onclick=()=>openItem(i)
  }
  n+=100
  if(n<matches.length){const b=add(list,'button','Mostrar más');b.id='more';b.onclick=()=>{b.remove();more()}}
 }
 more()
}
document.querySelectorAll('nav button').forEach((b,n)=>b.onclick=()=>{
 $('nav .active').classList.remove('active');b.classList.add('active');area=n;render()
})
for(const id of ['q','kind','order'])$('#'+id).oninput=render
async function refresh(event){
 $('#refresh').disabled=true
 try{
  const data=await api(event?'refresh':'catalog')
  $('#device').textContent=data.device?'● ADB · '+data.device:data.library?'● PC · azurlaneobb':'Sin conexión · Caché'
  const models=new Set(data.avatars)
  avatars.replaceChildren(new Option('Personajes del dormitorio',''))
  for(const path of [...models].sort((a,b)=>avatarName(a).localeCompare(avatarName(b))))avatars.add(new Option(avatarName(path),path))
  avatars.value=models.has(current)?current:''
  items=data.items.map(([path,size,cached])=>{
   if(models.has(path))return {path,title:avatarName(path),size,cached,area:1,kind:1,rank:path.endsWith('xinzexi_noshoes')?0:path.endsWith('xinzexi_bunny')?1:2.5}
   const part=path.split('/')[1],rank=favorites.findIndex(s=>path.endsWith(s))
   return {path,title:displayName(path),size,cached,area:path.startsWith('island/')?2:1,kind:part==='character'?1:part==='scenesres'?2:['item','furniture','unit_item'].includes(part)?3:4,rank:rank>=0?rank:/\/model\/fbx_|_db\/res\/[^/]+$/.test(path)?6:7}
  })
  render()
  $('#device').dataset.catalogReady='true'
  window.dispatchEvent(new Event('catalog-ready'))
  if(!items.length)msg.textContent='Conecta el teléfono por ADB y pulsa Actualizar.'
  else if(!current&&document.body.dataset.view==='studio')openItem(items.find(i=>i.rank===0)||items.find(i=>i.cached)||items[0])
 }catch(e){msg.textContent=e.message;const status=document.querySelector('#startup [role=status]');if(status)status.textContent='No se pudo leer la biblioteca: '+e.message}finally{$('#refresh').disabled=false}
}
function group(title,values,show=false){
 if(!values.length)return
 const d=add(info,'details');d.open=show;add(d,'summary',title+' · '+values.length)
 for(const v of values)add(d,'div',v).className='entry'
 return d
}
// Unity's custom shaders are approximated using their own ramp, ILM and fabric inputs.
function shade(mat,s,maps){
 const aux=Object.entries(s.aux).filter(([,v])=>maps.has(v.url))
 mat.userData.images=aux.map(([,v])=>maps.get(v.url))
 mat.customProgramCacheKey=()=>aux.map(([k])=>k).join(',')
 mat.onBeforeCompile=shader=>{
  let header='varying vec3 vLightNormal;\nuniform float thickness;\n'
  shader.uniforms.thickness={value:s.thickness}
  for(const [k,v] of aux){
   header+='#define USE_'+k+'\nuniform sampler2D al_'+k+';\n'
   shader.uniforms['al_'+k]={value:maps.get(v.url)}
  }
  shader.vertexShader='varying vec3 vLightNormal;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n#ifdef USE_SKINNING\n vLightNormal = normalMatrix * objectNormal;\n#else\n vLightNormal = normalMatrix * normal;\n#endif')
  shader.fragmentShader=header+shader.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   vec3 N=normalize(vLightNormal);
   float d=dot(N,normalize(vec3(-0.4,0.75,0.6)));
   #ifdef USE_layer
    float weight=clamp(thickness+0.12*(1.0-abs(N.z)),0.0,1.0);
    #ifdef USE_mask
     weight*=texture2D(al_mask,vMapUv).r;
    #endif
    diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(al_layer,vMapUv).rgb,weight);
   #endif
   float lightLevel=smoothstep(-0.35,0.55,d);
   #ifdef USE_ilm
    vec3 ilm=texture2D(al_ilm,vMapUv).rgb;
    lightLevel*=mix(0.84,1.0,ilm.g);
   #endif
   #ifdef USE_ramp
    vec3 rampValue=texture2D(al_ramp,vec2(mix(0.13,0.96,lightLevel),0.5)).rgb;
    diffuseColor.rgb*=mix(vec3(1.0),rampValue,0.55);
   #else
    diffuseColor.rgb*=0.79+0.21*lightLevel;
   #endif
  `)
 }
}
async function openItem(i){
 const id=++serial;current=i.path
 avatars.value=i.path
 if(avatars.selectedIndex<0)avatars.selectedIndex=0
 player.clear()
 trackedFace=null
 list.querySelectorAll('button').forEach(b=>b.classList.toggle('active',b.dataset.path===current))
 for(const m of [...model.children]){
  m.geometry.dispose();m.skeleton?.dispose()
  for(const mat of [m.material].flat()){mat.map?.dispose();mat.userData.images?.forEach(t=>t.dispose());mat.dispose()}
  model.remove(m)
 }
 dirty=true;info.replaceChildren();portrait.hidden=true
 $('#title').textContent=i.title;$('#path').textContent=current;$('#path').title=current
 msg.textContent=i.cached?'Leyendo del PC…':'Leyendo por ADB…'
 try{
  const d=await api('inspect',current)
  i.cached=true
  if(id!==serial)return
  const selected=$('#list .active')
  if(selected&&!selected.querySelector('em'))selected.prepend(Object.assign(document.createElement('em'),{textContent:'Local'}))
  msg.textContent=!d.meshes.length?'Sin geometría interna visible. Consulta el inspector.':!renderer?'WebGL no disponible. Prueba en Edge o Chrome.':''
  add(info,'small','Unity · '+mb(i.size)+' · Archivo local')
  const stats=add(info,'div');stats.id='stats'
  const slots=d.meshes.flatMap(m=>m.binding?.slots||[]).filter(Boolean)
  const urls=new Map()
  for(const s of slots){
   urls.set(s.url,'base')
   for(const [k,v] of Object.entries(s.aux))if(!urls.has(v.url))urls.set(v.url,k)
  }
  for(const [key,value] of [['Mallas',d.meshes.length],urls.size?['Mapas usados',urls.size]:['Texturas',d.counts.Texture2D||0],['Vértices',d.meshes.reduce((a,b)=>a+b.pos.length,0)],['Triángulos',d.meshes.reduce((a,b)=>a+b.idx.length/3,0)]]){
   const cell=add(stats,'div');add(cell,'b',num(value));add(cell,'small',key)
  }
  const maps=new Map(),loader=new T.TextureLoader()
  if(slots.length){
   msg.textContent='Cargando texturas…'
   const loaded=await Promise.allSettled([...urls].map(async ([url,kind])=>{
    const tex=await loader.loadAsync(url)
    if(!['ilm','mask'].includes(kind))tex.colorSpace=T.SRGBColorSpace
    if(kind!=='ramp')tex.wrapS=tex.wrapT=T.RepeatWrapping
    tex.anisotropy=Math.min(4,renderer?.capabilities.getMaxAnisotropy()||1)
    maps.set(url,tex)
   }))
   if(id!==serial){maps.forEach(t=>t.dispose());return}
   if(loaded.some(r=>r.status==='rejected'))d.errors.push('No se pudieron leer todas las texturas.')
   msg.textContent=renderer?'':'WebGL no disponible'
  }
  add(info,'p',maps.size?maps.size+' mapas originales · Iluminación aproximada en WebGL.':'Vista estática de geometría sin texturas.')
  if(d.clips.some(c=>c.skip.length))add(info,'small','* El clip utiliza únicamente los huesos coincidentes con esta variante.')
  if(d.meshes.length){
   const rig=d.rig?.length?createRig(d.rig):null
   const panel=add(info,'details');panel.open=true;add(panel,'summary','Mallas visibles')
   const lodFamily=name=>name.toLowerCase().replace(/^mesh_\d+_\d+_/,'mesh_').replace(/_?lod\d+$/,'')
   const island=i.path.startsWith('island/character/')
   const lowest=new Map()
   for(const m of d.meshes){
    const lod=m.name.match(/lod(\d+)$/i)
    if(lod&&m.binding?.active!==false){
     const family=lodFamily(m.name)
     lowest.set(family,Math.min(lowest.get(family)??Infinity,Number(lod[1])))
    }
   }
   d.meshes.forEach((m,n)=>{
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(m.pos.flat(),3));g.setIndex(m.idx)
    if(m.normals?.length===m.pos.length)g.setAttribute('normal',new T.Float32BufferAttribute(m.normals.flatMap(v=>v.slice(0,3)),3))
    else g.computeVertexNormals()
    if(m.uv.length===m.pos.length)g.setAttribute('uv',new T.Float32BufferAttribute(m.uv.flat(),2))
    if(!rig||(!m.skin&&m.attachment==null))for(const [p,q,s] of m.chain||[])g.applyMatrix4(new T.Matrix4().compose(new T.Vector3(...p),new T.Quaternion(...q),new T.Vector3(...s)))
    const color=[0x8caac9,0x54779d,0xc1d3df,0x7192b3,0xbacddd,0x617c9f,0x9bbcd3][n%7]
    const common={side:T.DoubleSide,wireframe:enabled('wire')}
    let start=0
    const mats=m.sizes.map((size,index)=>{
     g.addGroup(start,size,index);start+=size
     const s=m.binding?.slots[index],map=maps.get(s?.url)
     if(!map||!g.attributes.uv)return new T.MeshStandardMaterial({...common,color})
     map.offset.fromArray(s.offset);map.repeat.fromArray(s.repeat)
     const overlay=/highlight|_hl$|cheek|opacity|eyelash|brow|transparent/i.test(s.name)
     const transparent=overlay||s.color[3]<1
     const mat=new T.MeshBasicMaterial({...common,map,color:new T.Color(...s.color.slice(0,3)),
       opacity:s.color[3],transparent,depthWrite:!transparent,alphaTest:transparent?.015:0})
     mat.name=s.name
     shade(mat,s,maps)
     return mat
    })
    const mesh=rig&&m.skin?rig.bind(g,mats,m.skin):rig&&m.attachment!=null?rig.rigid(g,mats,m.attachment):new T.Mesh(g,mats)
    mesh.name=m.name
    const lod=m.name.match(/lod(\d+)$/i)
    const pupil=island&&/^mesh_pupil_[lr]$/i.test(m.name)&&m.binding?.slots.some(s=>s?.url)
    mesh.visible=((m.binding?.active??true)||pupil)&&(island?(!lod||Number(lod[1])===lowest.get(lodFamily(m.name))):(!/lod[1-9]/i.test(m.name)||!d.meshes.some(x=>/lod0/i.test(x.name))))
    model.add(mesh)
    const label=add(panel,'label'),box=add(label,'input');box.type='checkbox';box.checked=mesh.visible
    label.append(' '+m.name);add(label,'small',num(m.pos.length)+' vértices · '+m.bones+' matrices de enlace')
    for(const s of m.binding?.slots||[])if(s)add(label,'small',s.name+' → '+s.texture)
    if(mesh.name==='mesh_cheek_m')mesh.userData.toggle=box
    box.onchange=()=>{mesh.visible=box.checked;mesh.userData.override=box.checked;dirty=true}
   })
   portrait.hidden=!model.children.some(m=>m.visible&&/^(face|mesh_.*_face_lod0)$/i.test(m.name))
   fit()
   if(rig)player.setup(rig,d.clips,d)
  }
  group('Avisos',d.errors,true)
  group('Objetos Unity',Object.entries(d.counts).map(([k,v])=>k+' · '+v),!d.meshes.length)
  group('Materiales activos',[...new Set(slots.map(s=>s.name))])
  group('Materiales internos',d.materials);group('Texturas internas',d.textures);group('Dependencias',d.deps)
 }catch(e){if(id===serial)msg.textContent=e.message}
}
$('#refresh').onclick=refresh;refresh()
