'use strict'
function facePlayer(data,redraw){
 const mesh=model.children.find(m=>m.name==='face')
 const cheek=model.children.find(m=>m.name==='mesh_cheek_m')
 const geo=mesh.geometry,attr=geo.attributes.position,base=attr.array.slice()
 const shapes=data.meshes.find(m=>m.name==='face').shapes.map(s=>({
  ...s,delta:new Float32Array(Uint8Array.from(atob(s.xyz),c=>c.charCodeAt(0)).buffer)
 }))
 const select=$('#expression'),status=$('#faceStatus')
 const names={yihuo:'Duda',amazed:'Sorpresa',think:'Pensativa',smile:'Sonrisa',happy:'Alegría',helpless:'Desánimo',shame:'Vergüenza',shy:'Timidez',sleep:'Sueño',blink:'Parpadeo',common:'Normal'}
 Object.assign(names,{angry:'Enfado',xinxu:'Inseguridad',renzhen:'Seriedad',jingxi:'Sorpresa alegre',biyan:'Ojos cerrados',beishang:'Tristeza',blink1:'Parpadeo 2',danxin:'Preocupación',deyi:'Orgullo',shuijiao:'Dormida',zhengyan:'Abrir los ojos',shiluo:'Decepción'})
 const aliases={kaixin:'happy',kaixing:'happy',gaoxing:'happy',jingya:'amazed',haixiu:'shy',weixiao:'smile',sikao:'think',wunai:'helpless',shengqi:'angry'}
 const link={hello:'smile',encourage:'smile',excited:'happy',satisfied:'smile',invite:'smile',enquire:'think',doubt:'yihuo',refuse:'helpless',sad:'helpless',emotion:'think',nod:'smile',shake:'yihuo'}
 const prepare=d=>({...d,read:decodeMotion(d,new Map())})
 Object.assign(link,{anger:'angry',scared:'amazed',enjoy:'happy',buhaoyisi:'shy',dazhaohu:'smile',jidong:'happy',jinzhang:'shy',jujue:'helpless',diantou:'smile',yaotou:'yihuo',qidai:'happy',gandong:'shy',chongbai:'amazed'})
 const bank={},available=new Set()
 for(const [key,d] of Object.entries(data.expressions)){
  const code=key.replace(/^face_/,'').replace(/_(start|loop|end)$/,'')
  const canonical=aliases[code]||code
  bank[key]=bank[key.replace(code,canonical)]=prepare(d)
  available.add(canonical)
  names[canonical]??=code.replaceAll('_',' ')
 }
 const fallback=available.has('blink')?'blink':'common'
 function find(code,phase='loop'){
  return bank['face_'+code+'_'+phase]||bank['face_'+code+'_loop']||bank['face_'+code]||bank['face_'+code+'_start']||bank['face_'+code+'_end']
 }
 let clip,scenes=[],last=''
 function setClip(d){
  clip=d;scenes=d?.scenes||[]
  for(const scene of scenes)for(const f of scene.face)f.track=f.curve?prepare(f.curve):bank[f.key]
  select.replaceChildren(new Option('Automática','auto'))
  scenes.forEach((s,i)=>select.add(new Option('Toma '+(i+1)+' · '+s.title,'scene'+i)))
  for(const [k,v] of Object.entries(names))if(available.has(k))select.add(new Option(v,k))
  select.add(new Option('Sin expresión','none'))
 }
 function result(t){
  const mode=select.value
  if(mode==='none'||(!clip&&mode==='auto'))return [null,0,'Neutral']
  if(!clip){
   const track=find(mode)
   return [track,track.duration/2,'Manual · '+names[mode]]
  }
  const auto=mode==='auto'||mode.startsWith('scene')
  if(auto&&scenes.length){
   const first=mode==='auto'?0:Number(mode.slice(5))
   const pool=mode==='auto'?scenes:[scenes[first]]
   for(const s of pool)for(const b of s.body){
    if(!b.rate)continue
    const dt=(t-b.offset)/b.rate
    if(dt<0||dt>b.length)continue
    const clock=b.at+dt
    for(const f of s.face){
     if(!f.track||clock<f.at||clock>f.at+f.length)continue
     const local=(clock-f.at)*f.rate+f.offset
     const title='Original · Toma '+(scenes.indexOf(s)+1)
     return [f.track,f.curve?Math.min(f.track.duration,local):local%f.track.duration,title]
    }
   }
  }
  const action=clip.name.toLowerCase().split(/[-_]/).find(x=>names[x]||link[x]||aliases[x])
  const mapped=aliases[action]||link[action]||action
  const code=auto?(available.has(mapped)?mapped:fallback):mode
  const label=(auto?'Asociada · ':'Manual · ')+names[code]
  const single=bank['face_'+code]
  if(single)return [single,t/clip.duration*single.duration,label]
  const part=auto&&clip.name.match(/[-_](start|loop|end|edn)$/i)
  const phase=part?part[1].toLowerCase().replace('edn','end'):'loop'
  const track=find(code,phase)
  if(!track)return [null,0,'Neutral']
  return [track,t/clip.duration*track.duration,label]
 }
 function sample(t){
  const [track,local,label]=result(t)
  if(label!==last){status.textContent=last=label;status.title=label}
  const weights=track?.read(local)
  attr.array.set(base)
  if(track)for(const s of shapes){
   const w=weights[track.morph[s.hash]]/s.weight
   if(!Number.isFinite(w)||Math.abs(w)<0.00001)continue
   for(let j=0;j<s.ids.length;j++){
    const i=s.ids[j]*3,k=j*3
    attr.array[i]+=w*s.delta[k];attr.array[i+1]+=w*s.delta[k+1];attr.array[i+2]+=w*s.delta[k+2]
   }
  }
  attr.needsUpdate=true
  if(cheek){
   const index=track&&weights[track.cheek[2155046657]]
   const opacity=track&&weights[track.cheek[4159085377]]
   cheek.visible=cheek.userData.override??(!!track&&Number.isFinite(index)&&index>=-0.49)
   if(cheek.userData.toggle)cheek.userData.toggle.checked=cheek.visible
   cheek.material[0].opacity=Number.isFinite(opacity)?Math.min(1,Math.max(0,opacity)):1
  }
 }
 select.onchange=redraw
 return {sample,setClip}
}
