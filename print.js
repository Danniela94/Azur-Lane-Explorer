'use strict'
function trianglesForPrint(model,T){
 const points=new T.Vector3(),arrays=[]
 for(const mesh of model.children){
  if(!mesh.visible||!mesh.isMesh)continue
  const g=mesh.geometry,idx=g.index.array
  const vertices=new Float32Array(3*g.attributes.position.count)
  for(let i=0;i<vertices.length/3;i++){
   mesh.getVertexPosition(i,points).applyMatrix4(mesh.matrixWorld)
   vertices.set([points.x,-points.z,points.y],3*i)
  }
  const tris=new Float32Array(idx.length*3)
  for(let i=0;i<idx.length;i++){
   const k=3*idx[i]
   tris.set(vertices.subarray(k,k+3),3*i)
  }
  arrays.push(tris)
 }
 const result=new Float32Array(arrays.reduce((n,a)=>n+a.length,0))
 let offset=0
 for(const a of arrays){result.set(a,offset);offset+=a.length}
 return result
}
if(typeof module!=='undefined')module.exports={trianglesForPrint}
else{
 const dialog=$('#printDialog'),status=$('#printStatus'),save=$('#makeSTL')
 let snapshot,name
 $('#printPose').onclick=()=>{
  const seconds=player.pause()
  scene.updateMatrixWorld(true)
  snapshot=trianglesForPrint(model,T)
  const clip=$('#clip').selectedOptions[0]?.text.split(' · ')[0]||'Pose'
  name=[$('#title').textContent,clip,seconds.toFixed(3)+'s'].join('_').replace(/[^a-zA-Z0-9_-]+/g,'_')
  $('#snapshot').textContent=$('#title').textContent+' · '+clip+' · '+seconds.toFixed(3)+' s · '+num(snapshot.length/9)+' triángulos visibles'
  status.textContent=snapshot.length?'Se guardará en azur-explorer/exports.':'Activa al menos una malla.'
  save.disabled=!snapshot.length;dialog.showModal()
 }
 $('#closePrint').onclick=()=>dialog.close()
 dialog.oncancel=e=>{if($('#closePrint').disabled)e.preventDefault()}
 save.onclick=async()=>{
  const height=$('#printHeight'),mode=$('#printMode')
  if(!height.value||!height.reportValidity())return
  save.disabled=$('#closePrint').disabled=height.disabled=mode.disabled=true
  status.textContent='Generando la malla y verificando el STL…'
  try{
   const r=await fetch('/print',{method:'POST',headers:{'X-Explorer':'local','X-Name':name,'X-Mode':mode.value,'X-Height':height.value},body:snapshot})
   const d=await r.json()
   if(!r.ok)throw Error(d.error)
   status.textContent=(d.closed?'Malla cerrada':'Superficie abierta o irregular')+' · '+d.dimensions.join(' × ')+' mm · '+num(d.triangles)+' triángulos · '+d.parts+(d.parts===1?' componente.':' componentes.')
   add(status,'p','Revisa las piezas independientes, el grosor y los soportes en el laminador.')
   const link=add(status,'a','Descargar '+d.name)
   link.href='/exports/'+d.name;link.download=d.name
  }catch(e){status.textContent=e.message}
  finally{save.disabled=$('#closePrint').disabled=height.disabled=mode.disabled=false}
 }
}
