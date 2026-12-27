function shipBackground(panel,change){
 const options=parent.shipBackgroundOptions?.()||[]
 const query=new URLSearchParams(location.search),ship=query.get('ship')||'default',legacy='azur-ship-bg/'+ship
 const key=query.get('design')?'azur-design-bg/'+ship+'/'+query.get('design'):legacy
 const label=document.createElement('label'),select=document.createElement('select')
 label.textContent='Escenario';select.add(new Option('Sin fondo',''))
 for(const [name,url] of options)select.add(new Option(name,url))
 label.append(select);panel.append(label)
 const saved=localStorage.getItem(key)??localStorage.getItem(legacy)??query.get('scene');if(options.some(([name])=>name===saved))select.selectedIndex=1+options.findIndex(([name])=>name===saved)
 let generation=0
 async function apply(){
  const token=++generation,value=select.value
  if(!value){change(null);return}
  const image=new Image();image.src=value
  try{await image.decode();if(token===generation)change(image)}catch{if(token===generation){select.value='';change(null)}}
 }
 select.onchange=()=>{localStorage.setItem(key,select.value?select.selectedOptions[0].text:'');const stage=window.frameElement?.closest('.assetStage');if(stage)stage.style.backgroundImage=select.value?'url('+select.value+')':'none';apply()}
 apply()
}
function drawShipBackground(ctx,image,w,h){
 if(!image)return
 const scale=Math.max(w/image.width,h/image.height)
 ctx.drawImage(image,(w-image.width*scale)/2,(h-image.height*scale)/2,image.width*scale,image.height*scale)
}
