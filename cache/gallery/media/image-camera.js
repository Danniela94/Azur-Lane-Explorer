function imageCamera(view,source){
 const document=view.ownerDocument
 const sheet=document.createElement('link')
 if(!document.querySelector('link[data-image-camera]')){
  sheet.rel='stylesheet';sheet.href='/media/image-camera.css';sheet.dataset.imageCamera='';document.head.append(sheet)
 }
 view.classList.add('imageViewport')
 const controls=document.createElement('div');controls.className='imageCamera';controls.setAttribute('role','group');controls.setAttribute('aria-label','Cámara')
 let zoom=1,x=0,y=0,drag=null
 function apply(){const el=source();if(el)el.style.transform='translate('+x+'px,'+y+'px) scale('+zoom+')'}
 function fit(){zoom=1;x=y=0;apply()}
 const lens='M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0 M15 15l6 6 M7 10h6'
 for(const [label,path,action] of [
  ['Alejar',lens,()=>{zoom=Math.max(.25,zoom/1.4);apply()}],
  ['Acercar',lens+' M10 7v6',()=>{zoom=Math.min(32,zoom*1.4);apply()}],
  ['Ajustar al contenedor','M3 9V3h6 M15 3h6v6 M21 15v6h-6 M9 21H3v-6',fit]]){
  const b=document.createElement('button');b.type='button';b.title=label;b.setAttribute('aria-label',label)
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),p=document.createElementNS(svg.namespaceURI,'path')
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');p.setAttribute('d',path);svg.append(p);b.append(svg);b.onclick=action;controls.append(b)
 }
 view.append(controls)
 view.addEventListener('dragstart',e=>e.preventDefault())
 view.addEventListener('pointerdown',e=>{
  if(e.button!==0||controls.contains(e.target)||!source())return
  drag={id:e.pointerId,x:e.clientX,y:e.clientY};view.setPointerCapture(e.pointerId)
 })
 view.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId)return
  x+=e.clientX-drag.x;y+=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY;apply()
 })
 view.addEventListener('lostpointercapture',()=>drag=null)
 return {fit,get zoom(){return zoom},get x(){return x},get y(){return y}}
}
