'use strict'
const dock=$('#dock'),ids={xinzexi:'10517',aijier:'49905',ankeleiqi:'19903',dafeng:'30707',naximofu:'79902',nengdai:'30221',tianlangxing:'20220',yuanchou:'20707',zhihuiguan:'9001'}
const startup=document.querySelector('#startup'),meter=startup.querySelector('progress'),loadStatus=startup.querySelector('[role=status]')
const pendingCatalogs=new Set(),failedCatalogs=[]
function loading(text){if(startup.isConnected)loadStatus.textContent=text}
async function catalogFile(file,label){
 pendingCatalogs.add(label);loading('Cargando '+[...pendingCatalogs].join(', ')+'…')
 try{const response=await fetch('/media/'+file+'.json');if(!response.ok)throw Error();return await response.json()}
 catch{failedCatalogs.push(label);return {}}
 finally{pendingCatalogs.delete(label);meter.value++;loading(pendingCatalogs.size?'Cargando '+[...pendingCatalogs].join(', ')+'…':'Leyendo índice de modelos 3D…')}
}
let skinScenes={}
const scenesReady=catalogFile('skin-scenes','escenarios de trajes').then(data=>{skinScenes=data})
const mediaCatalog=catalogFile('catalog','recursos locales')
let sheet=null,category=null,assetTable={},dockReady=false
const islandCatalog=catalogFile('island','isla')
let islands={},obb={},obbCodes=[],meshOnly=new Set()
function hasNoImages(info){
 return !info.error&&Array.isArray(info.images)&&info.images.length===0&&info.types&&Object.keys(info.types).length>0
}
function staticImage(content,label){
 content.classList.add('staticImageView')
 const image=add(content,'img');image.alt=label
 const camera=imageCamera(content,()=>image)
 image.addEventListener('load',camera.fit)
 return image
}
const obbUrl=(id,part)=>'/obb/'+obb.token+'/'+id+'/'+part
function applyObb(data){
 for(const code of obbCodes)delete ids[code]
 obbCodes=[];obb=data
 try{meshOnly=new Set(JSON.parse(localStorage.getItem('azur-mesh-only/'+obb.token)||'[]'))}catch{meshOnly=new Set()}
 const present=new Set(Object.values(ids))
 for(const [id,c] of Object.entries({...repoSkins,...faceMap,...nagamiGallery,...wikiGallery,...publicGallery,...data.characters})){
  if(!present.has(id)){const code='obb_'+id;ids[code]=id;obbCodes.push(code)}
 }
}
$('#selectObb').onclick=async function(){
 this.disabled=true;this.textContent='Seleccionando…'
 try{const data=await api('obb-select');applyObb(data);roster()}
 catch(err){alert('No se pudo validar el OBB. '+err.message)}
 finally{this.disabled=false;this.textContent='Seleccionar OBB'}
}
const nameCatalog=catalogFile('names','nombres')
const designCatalog=catalogFile('designs','trajes')
const outfitCatalog=catalogFile('outfits','modelos 3D')
const publicCatalog=catalogFile('public-gallery','galería pública')
const wikiCatalog=catalogFile('wikiru','Wikiru')
const nagamiCatalog=catalogFile('nagami','Nagami')
const spriteCatalog=catalogFile('complete-sprites','sprites')
const dynamicCatalog=catalogFile('dynamic-skins','skins dinámicas')
const faceCatalog=catalogFile('face-map','expresiones')
let faceMap={},dynamicSkins={},completeSprites={},nagamiGallery={},wikiGallery={},shipNames={},skinDesigns={},outfits3D={},publicGallery={}
const originalTitle=code=>verifiedNames[ids[code]]||aliases[code+'_db']||shipNames[ids[code]]?.[0]||islands[ids[code]]?.name||obb.characters?.[ids[code]]?.name||publicGallery[ids[code]]?.name||nagamiGallery[ids[code]]?.name||faceMap[ids[code]]?.name||repoSkins[ids[code]]?.find(row=>row[0]===ids[code]+'0')?.[1]||code
const editsKey='azur-collection-corrections-v1'
let edits={}
try{edits=JSON.parse(localStorage.getItem(editsKey)||'{}')||{}}catch{}
const titleFor=code=>edits['ship/'+ids[code]]?.name||originalTitle(code)
const organizationKey='azur-organization-v2'
let undoLog=[]
try{const saved=JSON.parse(localStorage.getItem(organizationKey));if(saved){edits=saved.edits;undoLog=saved.history}}catch{}
function commitOrganization(next,history){
 localStorage.setItem(organizationKey,JSON.stringify({edits:next,history}))
 edits=next;undoLog=history
}
function undoButton(parent,refresh,compact=false){
 const last=undoLog.at(-1);if(!last)return
 const button=btn(parent,compact?'↶':'Deshacer último cambio',()=>{const next={...edits};for(const change of last.changes||[last]){if(change.before)next[change.key]=change.before;else delete next[change.key]}
  try{commitOrganization(next,undoLog.slice(0,-1));refresh()}catch{alert('No se pudo guardar la restauración.')}})
 if(compact){button.title='Deshacer último cambio';button.setAttribute('aria-label',button.title);button.className='sheetIcon'}
}
function collectionCodes(){
 const groups=new Map()
 for(const code of Object.keys(ids)){
  const key=identityFor(code),id=ids[code],current=groups.get(key)
  const rank=(identityLinks[id]?-8:0)+(nagamiGallery[id]?4:0)+(verifiedNames[id]?2:0)+(fleet[id]?.every((v,i)=>i>2||v)?1:0)
  if(!current||rank>current.rank)groups.set(key,{code,rank})
 }
 return Array.from(groups.values(),group=>group.code)
}
function editEntry(key,original,refresh,object){
 const old=edits[key]||{},dialog=add(document.body,'dialog');dialog.className='editEntry'
 add(dialog,'h2','Organizar entrada');add(dialog,'p',original)
 function field(title,tag){const label=add(dialog,'label',title);return add(label,tag)}
 const name=field('Nombre corregido','input');name.value=old.name||''
 const type=field('Clasificación','select')
 for(const value of ['','Mueble','Sprite independiente','Personaje','Traje','Accesorio','Mal asociado','Por revisar'])type.add(new Option(value||'Sin clasificar',value))
 type.value=old.type||''
 const note=field('Nota o personaje al que pertenece','textarea');note.value=old.note||''
 let reviewed,categoryField
 const traits=[]
 if(key.startsWith('ship/')){
  reviewed=field('Ficha revisada manualmente','input');reviewed.type='checkbox';reviewed.checked=Boolean(old.reviewed)
  const id=key.slice(5)
  categoryField=field('Categoría de la ficha','select')
  categoryField.add(new Option('Del catálogo · '+categoryLabels[catalogCategory(id)],''))
  for(const [value,label] of Object.entries(categoryLabels))categoryField.add(new Option(label,value))
  categoryField.value=old.entryCategory||''
  for(const [i,label] of ['Facción','Tipo de buque','Rareza'].entries()){
   const sel=field(label,'select');sel.add(new Option('Del catálogo · '+(fleet[id]?.[i]||'Sin datos'),''))
   for(const value of new Set(Object.values(fleet).map(row=>row[i]).concat(i===0?wikiNations:[]).filter(Boolean).sort()))sel.add(new Option(value))
   sel.value=old.traits?.[i]||'';traits.push(sel)
  }
 }
 let owner,outfit
 if(object){
  owner=field('Personaje de destino','select');outfit=field('Traje de destino','select')
  for(const c of collectionCodes().sort((a,b)=>titleFor(a).localeCompare(titleFor(b))))owner.add(new Option(titleFor(c),c))
  owner.value=old.destination?.code||(object.sourceCode===loadingCode?owner.options[0]?.value:object.sourceCode)
  function fill(){
   const options=new Map(nativeFiles(owner.value).map(f=>[f.design,f.designName]))
   outfit.replaceChildren()
   for(const [id,title] of options)outfit.add(new Option(edits['skin/'+ids[owner.value]+'/'+id]?.name||title,id))
  }
  fill();outfit.value=old.destination?.design||object.sourceDesign
  owner.onchange=fill
  function toggle(){owner.disabled=outfit.disabled=isSeparate(type.value)}
  type.onchange=toggle;toggle()
 }
 const actions=add(dialog,'div');btn(actions,'Cancelar',()=>dialog.close())
 btn(actions,'Guardar',()=>{const record={...(old.similar?{similar:old.similar}:{}),original,name:name.value.trim(),type:type.value,note:note.value.trim()}
  if(categoryField?.value)record.entryCategory=categoryField.value
  if(reviewed?.checked)record.reviewed=true
  if(traits.some(sel=>sel.value))record.traits=traits.map(sel=>sel.value)
  if(object){
   record.sourceCode=object.sourceCode
   if(!isSeparate(type.value)){
    if(!owner.value||!outfit.value){alert('Selecciona un personaje y un traje de destino.');return}
    if(owner.value!==object.sourceCode||outfit.value!==object.sourceDesign)record.destination={code:owner.value,design:outfit.value}
   }
  }
  const next={...edits};if(record.entryCategory||record.reviewed||record.traits||record.name||record.type||record.note||record.destination||record.similar)next[key]=record;else delete next[key]
  try{commitOrganization(next,[...undoLog,{key,before:edits[key]||null}])}catch{add(dialog,'p','No se pudo guardar la corrección.');return}
  dialog.close();if(object&&isSeparate(record.type))detail(null,key,record.type);else if(object)detail(owner.value,outfit.value);else refresh()})
 dialog.onclose=()=>dialog.remove();dialog.showModal()
}
function batchMove(files,code,section){
 const dialog=add(document.body,'dialog');dialog.className='editEntry batchMove'
 add(dialog,'h2','Mover varios objetos')
 const list=add(dialog,'div');list.className='batchTiles'
 const selected=new Map()
 const unique=new Map(files.map(f=>[f.objectKey,f]))
 for(const f of unique.values()){
  const label=add(list,'label'),check=add(label,'input');check.type='checkbox'
  const src=f.kind==='obb'?obbUrl(f.id,'thumb'):f.kind==='image'?'/media/'+f.asset+'/art.webp':f.thumb
  if(src){const img=add(label,'img');img.loading='lazy';img.alt='';img.src=src;img.onerror=()=>img.hidden=true}
  add(label,'b',edits[f.objectKey]?.name||f.label||f.path||f.asset);add(label,'small',f.designName);if(edits[f.objectKey]?.similar)add(label,'small','Grupo · '+edits[f.objectKey].similar)
  check.onchange=()=>{if(check.checked)selected.set(f.objectKey,f);else selected.delete(f.objectKey);update()}
 }
 const dest=add(dialog,'select');dest.ariaLabel='Categoría de destino'
 for(const [label,value] of [['Personaje y traje',''],['Muebles','Mueble'],['Sprites independientes','Sprite independiente']])dest.add(new Option(label,value))
 const owner=add(dialog,'select');owner.ariaLabel='Personaje de destino'
 for(const c of collectionCodes().sort((a,b)=>titleFor(a).localeCompare(titleFor(b))))owner.add(new Option(titleFor(c),c))
 owner.value=(code===loadingCode?owner.options[0]?.value:code)||files[0].sourceCode
 const outfit=add(dialog,'select');outfit.ariaLabel='Traje de destino'
 function fill(){outfit.replaceChildren();for(const [id,title] of new Map(nativeFiles(owner.value).map(f=>[f.design,f.designName])))outfit.add(new Option(edits['skin/'+ids[owner.value]+'/'+id]?.name||title,id))}
 owner.onchange=()=>{fill();update()};fill()
 const footer=add(dialog,'div');btn(footer,'Cancelar',()=>dialog.close())
 const groupName=add(dialog,'input');groupName.placeholder='Nombre del grupo de similares';groupName.ariaLabel=groupName.placeholder;groupName.maxLength=80
 const mark=btn(dialog,'Marcar como similares',()=>{
  const name=groupName.value.trim();if(!name||!selected.size)return
  const next={...edits},changes=[]
  for(const [key,f] of selected){changes.push({key,before:edits[key]||null});next[key]={...edits[key],original:edits[key]?.original||f.label||f.path||f.asset,sourceCode:f.sourceCode,similar:name}}
  try{commitOrganization(next,[...undoLog,{changes}])}catch{alert('No se pudo guardar el grupo.');return}
  dialog.close();detail(code,null,section)
 })
 groupName.oninput=()=>update()
 const save=btn(footer,'Mover',()=>{
  const next={...edits},changes=[]
  for(const [key,f] of selected){
   const before=edits[key],record={...before,sourceCode:f.sourceCode,original:before?.original||f.label||f.path||f.asset}
   delete record.destination
   if(dest.value)record.type=dest.value
   else{
    if(isSeparate(record.type))delete record.type
    if(owner.value!==f.sourceCode||outfit.value!==f.sourceDesign)record.destination={code:owner.value,design:outfit.value}
   }
   changes.push({key,before:before||null});next[key]=record
  }
  try{commitOrganization(next,[...undoLog,{changes}])}catch{alert('No se pudo guardar el lote.');return}
  dialog.close();if(dest.value)detail(null,null,dest.value);else detail(owner.value,outfit.value)
 })
 function update(){mark.disabled=!selected.size||!groupName.value.trim();owner.hidden=outfit.hidden=!!dest.value;save.disabled=!selected.size||(!dest.value&&!outfit.value);save.textContent='Mover ('+selected.size+')'}
 dest.onchange=update;update();dialog.onclose=()=>dialog.remove();dialog.showModal()
}
function exportEdits(){
 const url=URL.createObjectURL(new Blob([JSON.stringify(edits,null,2)],{type:'application/json'}))
 const a=document.createElement('a');a.href=url;a.download='correcciones-azur-lane.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
let fleet={},entryCategories={}
const categoryLabels={ship:'Buques',story:'Personajes narrativos',resident:'Habitantes de la isla',animal:'Animales',object:'Objetos',unknown:'Por identificar'}
function catalogCategory(id){
 return entryCategories[id]||entryCategories[identityLinks[id]?.[0]]||(verifiedNames[id]||fleet[id]?.slice(0,3).some(Boolean)||nagamiGallery[id]?'ship':'unknown')
}
function entryCategory(id){return edits['ship/'+id]?.entryCategory||catalogCategory(id)}
let repoSkins={},retroPortraits={},verifiedNames={},identityLinks={}
const repoReady=catalogFile('repo-skins','trajes del repositorio').then(data=>{repoSkins=data.skins||{};retroPortraits=data.portraits||{}})
let wikiNations=['Siren'],retrofits=new Set()
const wikiReady=catalogFile('wiki-factions','naciones y retrofits').then(data=>{
 entryCategories=data.entryCategories||{};identityLinks=data.identityLinks||{};verifiedNames=data.names||{};wikiNations=data.nations||wikiNations;retrofits=new Set(data.retrofits||[])
})
const fleetReady=catalogFile('fleet','facciones y rarezas').then(v=>fleet=v)
const namesakes=new Map()
function indexNamesakes(){
 namesakes.clear()
 const groups=new Map()
 for(const [gid,ship] of Object.entries(nagamiGallery)){
  if(!fleet[gid]||!ship.name)continue
  const key=ship.name.normalize('NFKC').trim().toLowerCase()
  if(!groups.has(key))groups.set(key,[])
  groups.get(key).push(gid)
 }
 for(const [key,group] of groups)if(group.length>1)namesakes.set(key,group)
}
function identityFor(code){
 const linked=identityLinks[ids[code]],gid=linked?.[0]||ids[code],alias=shipNames[gid]?.[1]
 const name=(linked?(verifiedNames[gid]||shipNames[gid]?.[0]||faceMap[gid]?.name||gid):originalTitle(code)).normalize('NFKC').trim().toLowerCase()
 if(/younv/i.test(alias||gid))return gid
 if(/^[?？？\s]+$/.test(name))return code
 const group=namesakes.get(name)
 if(group)return group.includes(gid)?gid:group.find(id=>alias&&shipNames[id]?.[1]===alias)||gid
 return name
}
function btn(parent,text,fn){const b=add(parent,'button',text);b.onclick=fn;return b}
const publicImageBase='https://raw.githubusercontent.com/AzurAPI/azurapi-js-setup/master/'
function externalCover(code){
 const picture=publicGallery[ids[code]]?.assets.find(a=>a[2]==='image')
 return picture?publicImageBase+picture[3]:''
}
function art(code){const set=assetTable[code]||{},p=set[code]?.painting||Object.values(set).find(s=>s.painting)?.painting;return p?'/media/'+p+'/card.webp':islandArt(code)||(obb.characters?.[ids[code]]?.card!=null?obbUrl(obb.characters[ids[code]].card,0):externalCover(code))}
function islandArt(code){
 const asset=Object.keys(islands[ids[code]]?.images||{})[0]
 const card=islands[ids[code]]?.card;return asset?'/media/'+asset+'/art.webp':card?'/media/'+card:''
}
function clearTopline(){document.querySelector('body > header > .topline')?.remove()}
function studio(item){clearTopline();document.body.dataset.view='studio';document.body.classList.add('characterStudio');$('#sheetBack').hidden=!sheet;openItem({...item,title:titleFor(sheet)+' · '+item.title})}
function dockMode(){clearTopline();delete dock.dataset.rarity;document.body.classList.remove('characterStudio');player.pause();document.body.dataset.view='dock';$('#sheetBack').hidden=true;dock.replaceChildren();window.scrollTo(0,0)}
function isSeparate(type){return type==='Mueble'||type==='Sprite independiente'}
const covers=new Map()
const coverStore=new Promise((resolve,reject)=>{
 const req=indexedDB.open('azur-card-images',1)
 req.onupgradeneeded=()=>req.result.createObjectStore('covers')
 req.onerror=()=>reject(req.error)
 req.onsuccess=()=>{const db=req.result,cursor=db.transaction('covers').objectStore('covers').openCursor()
  cursor.onerror=()=>reject(cursor.error)
  cursor.onsuccess=()=>{const c=cursor.result;if(!c){resolve(db);return}covers.set(c.key,URL.createObjectURL(c.value));c.continue()}
 }
})
coverStore.catch(()=>{})
async function updateCover(id,blob){
 const db=await coverStore
 await new Promise((resolve,reject)=>{const tx=db.transaction('covers','readwrite'),store=tx.objectStore('covers')
  if(blob)store.put(blob,id);else store.delete(id)
  tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error)})
 if(covers.has(id))URL.revokeObjectURL(covers.get(id))
 if(blob)covers.set(id,URL.createObjectURL(blob));else covers.delete(id)
}
async function saveCard(code,content,file,button){
 button.disabled=true
 try{
  const doc=content.querySelector('iframe')?.contentDocument
  let image=doc?.querySelector('canvas')||doc?.querySelector('#view img')||content.querySelector('img')
  if(!image&&file.thumb){image=new Image();image.crossOrigin='anonymous';image.src=file.thumb}
  if(!image)throw Error('Espera a que cargue una imagen.')
  if(image.tagName==='IMG')await image.decode()
  const w=image.naturalWidth||image.width,h=image.naturalHeight||image.height
  if(!w||!h)throw Error('La imagen todavía no está lista.')
  // Freeze the current image before opening the editor, including animated canvases.
  const snapshot=document.createElement('canvas'),factor=Math.min(1,2800/Math.max(w,h))
  snapshot.width=Math.max(1,Math.round(w*factor));snapshot.height=Math.max(1,Math.round(h*factor))
  snapshot.getContext('2d').drawImage(image,0,0,snapshot.width,snapshot.height)
  const dialog=add(document.body,'dialog');dialog.className='editEntry coverEditor'
  add(dialog,'h2','Encuadrar portada')
  const preview=add(dialog,'div');preview.className='charCard coverPreview'
  const card=add(preview,'canvas');card.width=450;card.height=600
  add(preview,'b',titleFor(code));cardTrim(preview,code,traitsFor(code));frameCard(preview,traitsFor(code)[2])
  const label=add(dialog,'label','Zoom'),zoom=add(label,'input');zoom.type='range';zoom.min=1;zoom.max=5;zoom.step=.01;zoom.value=1
  add(dialog,'small','Arrastra la imagen para ajustar el encuadre.')
  const controls=add(dialog,'div');controls.className='coverActions'
  let x=.5,y=.5,drag=null
  function draw(){
   const scale=Math.max(card.width/snapshot.width,card.height/snapshot.height)*Number(zoom.value)
   const dw=snapshot.width*scale,dh=snapshot.height*scale
   x=Math.min(1-card.width/(2*dw),Math.max(card.width/(2*dw),x))
   y=Math.min(1-card.height/(2*dh),Math.max(card.height/(2*dh),y))
   const ctx=card.getContext('2d');ctx.clearRect(0,0,card.width,card.height);ctx.drawImage(snapshot,card.width/2-x*dw,card.height/2-y*dh,dw,dh)
   return [dw,dh]
  }
  zoom.oninput=draw
  preview.onpointerdown=e=>{if(e.button!==0)return;drag=[e.clientX,e.clientY];preview.setPointerCapture(e.pointerId)}
  preview.onpointermove=e=>{if(!drag)return;const [dw,dh]=draw(),box=preview.getBoundingClientRect()
   x-=(e.clientX-drag[0])*card.width/(box.width*dw);y-=(e.clientY-drag[1])*card.height/(box.height*dh);drag=[e.clientX,e.clientY];draw()}
  preview.onlostpointercapture=()=>{drag=null}
  btn(controls,'Centrar',()=>{x=y=.5;zoom.value=1;draw()})
  btn(controls,'Cancelar',()=>dialog.close())
  const save=btn(controls,'Guardar portada',async()=>{
   save.disabled=true
   try{const blob=await new Promise(r=>card.toBlob(r,'image/png'));if(!blob)throw Error('Imagen no disponible.')
    await updateCover(ids[code],blob);button.textContent='Portada guardada';dialog.close()}
   catch(e){save.disabled=false;add(dialog,'p','No se pudo guardar: '+e.message)}
  })
  dialog.onclose=()=>dialog.remove();dialog.showModal();draw()
 }catch(e){button.textContent='Reintentar portada';alert('No se pudo guardar la portada. '+e.message)}
 finally{button.disabled=false}
}
function roster(){
 sheet=null;dockMode()
 add(dock,'h1','Colección del puerto');if(obb.name)add(dock,'p',obb.name+' · '+obb.folders+' carpetas · '+obb.entries.toLocaleString('es')+' recursos validados')
 const browser=add(dock,'div');browser.className='fleetBrowser';const top=add(browser,'section');top.className='fleetFilters';const label=add(top,'b')
 const search=add(top,'input');search.type='search';search.placeholder='Buscar personaje…';search.ariaLabel='Buscar personaje'
 const filterIcons=[]
 function filter(title,values,symbol){
  const label=add(top,'label',title),field=add(label,'span'),select=add(field,'select')
  field.className='filterField'
  select.add(new Option('Todos',''))
  for(const value of values){
   const option=new Option(value,value)
   if(symbol){
    const url=loadingReference.icons[value]
    if(url){const image=document.createElement('img');image.src=url;image.alt='';option.prepend(image)}
   }
   select.add(option)
  }
  if(symbol){
   field.classList.add('withIcon');if(title==='Facción')field.classList.add('factionField')
   const icon=add(field,'span');icon.className='filterGlyph';icon.setAttribute('aria-hidden','true')
   filterIcons.push(()=>{icon.replaceChildren();traitIcon(icon,select.value,symbol)})
  }
  select.onchange=draw;return select
 }
 const values=i=>[...new Set(Object.values(fleet).map(x=>x[i]).concat(i===0?wikiNations:[]).filter(Boolean))].sort()
 const faction=filter('Facción',values(0),'⚑'),hull=filter('Tipo de buque',values(1),'⚓'),rarity=filter('Rareza',values(2),'✦')
 const categoryFilter=filter('Categoría',Object.values(categoryLabels));categoryFilter.options[0].text='Todas'
 const order=filter('Orden',['Nombre','Rareza']);order.remove(0);order.value='Rareza'
 btn(top,'Limpiar filtros',()=>{search.value=faction.value=hull.value=rarity.value=categoryFilter.value='';empty.checked=onlyRetro.checked=pending.checked=false;draw()})
 const emptyLabel=add(top,'label'),empty=add(emptyLabel,'input');empty.type='checkbox';emptyLabel.append(' Solo fichas vacías');empty.onchange=draw
 function check(title){const label=add(top,'label'),input=add(label,'input');input.type='checkbox';label.append(' '+title);input.onchange=draw;return input}
 const onlyRetro=check('Solo retrofit'),pending=check('Pendientes de ajuste')
 pending.onchange=()=>{if(pending.checked)categoryFilter.value=categoryLabels.ship;draw()}
 categoryFilter.onchange=()=>{if(categoryFilter.value!==categoryLabels.ship)pending.checked=false;draw()}
 const availability=new Map()
 btn(top,'Ilustraciones de carga',()=>detail(loadingCode))
 btn(top,'Sprites independientes',()=>detail(null,null,'Sprite independiente'))
 btn(top,'Muebles',()=>detail(null));undoButton(top,roster);btn(top,'Exportar correcciones',exportEdits)
 const grid=add(browser,'div');grid.className='roster'
 function draw(){filterIcons.forEach(update=>update());grid.replaceChildren();const clean=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
 const query=clean(search.value),matches=new Map()
 for(const code of collectionCodes()){
  const name=titleFor(code),alias=shipNames[ids[code]]?.[1]||code
  const info=traitsFor(code),gid=ids[code],edit=edits['ship/'+gid]
  if(onlyRetro.checked&&!retrofits.has(gid))continue
  const category=entryCategory(gid)
  if(categoryFilter.value&&categoryLabels[category]!==categoryFilter.value)continue
  if(pending.checked&&(category!=='ship'||info.every(value=>typeof value==='string'&&value.trim())))continue
  if([faction,hull,rarity].some((sel,i)=>sel.value&&sel.value!==info[i]))continue
  if([name,originalTitle(code),alias].some(v=>clean(v).includes(query))){
   const key=identityFor(code);if(!matches.has(key))matches.set(key,code)
  }
 }
 const rank=c=>['Common','Normal','Rare','Elite','Super Rare','Priority','Ultra Rare','Decisive'].indexOf(traitsFor(c)[2])
 const codes=[...matches.values()].filter(c=>{if(!availability.has(c))availability.set(c,visibleFiles(c).length>0);return availability.get(c)!==empty.checked}).sort((a,b)=>(order.value==='Rareza'?rank(b)-rank(a):0)||titleFor(a).localeCompare(titleFor(b)))
 label.textContent=codes.length+(codes.length===1?' ficha':' fichas')
 for(const code of codes){const b=btn(grid,'',()=>detail(code));b.className='charCard';const info=traitsFor(code),cover=covers.get(ids[code])||shipyardCover(code);if(cover){const img=add(b,'img');img.loading='lazy';img.alt='';img.onerror=()=>{img.onerror=null;if(art(code))img.src=art(code)};img.src=cover}add(b,'b',titleFor(code));cardTrim(b,code,info);frameCard(b,info[2])}

 if(!codes.length)add(grid,'p','No hay fichas que coincidan con estos filtros.')}
 search.oninput=draw;draw()
}
const loadingCode='__loading_gallery'
function traitsFor(code){const id=ids[code];return [0,1,2].map(i=>edits['ship/'+id]?.traits?.[i]||fleet[id]?.[i])}
let loadingReference={rows:{},icons:{},stars:{}}
const referenceReady=fetch('/media/loading-associations.json').then(r=>r.json()).then(d=>loadingReference=d).catch(()=>{})
const associationKey=path=>'illustration/'+obb.token+'/'+path
function associations(path){return edits[associationKey(path)]?.links??(obb.token===loadingReference.token?loadingReference.rows[path]:null)??[]}
function illustrationEditor(file,refresh){
 const key=associationKey(file.path),links=associations(file.path).map(x=>({...x}))
 const dlg=add(document.body,'dialog');dlg.className='editEntry';add(dlg,'h2','Personajes de la ilustración')
 const image=add(dlg,'img');image.className='associationPreview';image.src=obbUrl(file.id,0);image.alt=file.path
 const list=add(dlg,'div'),codes=collectionCodes().sort((a,b)=>titleFor(a).localeCompare(titleFor(b)))
 const owner=add(dlg,'select');owner.ariaLabel='Personaje';const outfit=add(dlg,'select');outfit.ariaLabel='Traje'
 for(const c of codes)owner.add(new Option(titleFor(c)+' · '+ids[c],c))
 function choices(){outfit.replaceChildren(new Option('Traje sin identificar',''));for(const [id,title] of new Map(nativeFiles(owner.value).map(f=>[f.design,f.designName])))outfit.add(new Option(title,id))}
 owner.onchange=choices;choices()
 function draw(){list.replaceChildren();links.forEach((link,i)=>{const row=add(list,'div'),c=codes.find(c=>String(ids[c])===link.id);const title=link.design&&c?nativeFiles(c).find(f=>f.design===link.design)?.designName:null
  add(row,'span',(c?titleFor(c):link.id)+' · '+(title||'Traje sin identificar'));btn(row,'Quitar',()=>{links.splice(i,1);draw()})})}
 btn(dlg,'Añadir asociación',()=>{const id=String(ids[owner.value]),design=outfit.value;if(!links.some(x=>x.id===id&&x.design===design))links.push({id,design});draw()})
 btn(dlg,'Cancelar',()=>dlg.close());btn(dlg,'Guardar asociaciones',()=>{
  try{commitOrganization({...edits,[key]:{links}},[...undoLog,{key,before:edits[key]||null}])}catch(e){alert(e.message);return}
  dlg.close();refresh()})
 draw();dlg.onclose=()=>dlg.remove();dlg.showModal()
}
function traitIcon(parent,value,fallback){
 const url=loadingReference.icons[value];if(!url){add(parent,'i',fallback);return}
 const img=add(parent,'img');img.src=url;img.alt=value;img.title=value;img.className='traitIcon';img.loading='lazy';img.onerror=()=>{img.hidden=true;add(parent,'i',fallback)}
}
function cardTrim(card,code,info){
 const strip=add(card,'div');strip.className='cardTop'
 traitIcon(strip,info[1],'◆')
 const faction=add(strip,'div');faction.className='cardFaction';traitIcon(faction,info[0],'⚑')
 traitIcon(strip,info[2],'✦');add(strip,'small',String(ids[code]))

}
function shipHeading(code){
 const [faction,hull,rarity]=traitsFor(code)
 const banner=add(dock,'section');banner.className='shipHeading';banner.setAttribute('aria-labelledby','shipName')
 const cover=covers.get(ids[code])||shipyardCover(code)
 if(cover){const image=add(banner,'img');image.className='headingArt';image.alt='';image.src=cover;image.onerror=()=>image.remove()}
 if(faction){const line=add(banner,'div');line.className='headingFaction';traitIcon(line,faction,'⚑');add(line,'span',faction)}
 const title=add(banner,'h1',titleFor(code));title.id='shipName'
 const row=add(banner,'div');row.className='headingTraits'
 const category=entryCategory(ids[code]);if(category!=='ship')add(row,'b',categoryLabels[category])
 for(const [value,label,icon] of [[hull,'Tipo de buque','◆'],[rarity,'Rareza','✦']]){
  if(!value)continue
  const badge=add(row,'span');badge.className=label==='Rareza'?'headingRarity':'headingHull';badge.title=label
  traitIcon(badge,value,icon);add(badge,'b',value)
 }
}
function shipyardCover(code){
 const id=ids[code],alias=shipNames[id]?.[1]||nagamiGallery[id]?.skins?.[0]?.[2]||code
 const retrofit=retroPortraits[id]
 if(retrofit){
  const local=retrofit[1].map(key=>obb.shared?.portraits?.[key]).find(index=>index!=null)
  if(local!=null)return obbUrl(local,'thumb')
  if(retrofit[2])return retrofit[2]
 }
 const index=obb.shared?.portraits?.[alias.toLowerCase()]??obb.characters?.[id]?.card
 return index!=null?obbUrl(index,'thumb'):fleet[id]?.[3]||art(code)
}
function frameCard(card,rarity){
 const grade={Common:1,Normal:1,Rare:2,Elite:3,'Super Rare':4,Priority:4,'Ultra Rare':5,Decisive:5}[rarity]
 const frame=obb.shared?.frames?.[grade];if(frame)card.style.setProperty('--ship-frame','url("'+obbUrl(...frame)+'")')
}
window.shipBackgroundOptions=()=> (obb.shared?.backgrounds||[]).map(([id,path])=>[path.split('/').pop().replace('.ys',''),obbUrl(id,0)])
function nativeFiles(code){
 if(code===loadingCode)return (obb.shared?.loading||[]).map(([id,path])=>({kind:'obb',id,path,design:path.split('/')[0],designName:path.startsWith('loadingbg_hx/')?'Loading HX':'Loading',sourceCode:code,sourceDesign:path.split('/')[0],objectKey:'object/loading/'+path}))
 const files=[]
 for(const member of Object.keys(ids).filter(k=>identityFor(k)===identityFor(code))){
  const id=ids[member],skins=skinDesigns[id]||{},island=islands[id]
  const alias=shipNames[id]?.[1]||member
  const base=skins[alias]||[id+'0','Diseño base']
  function push(design,resource){
   const link=identityLinks[id],single=link&&(design[0]===id||design[0]===id+'0'||design[1]==='Diseño base'||design[1]===originalTitle(member))
   files.push({originalDesign:design[0],originId:id,design:single?link[1]:design[0],designName:single?link[2]:design[1],...resource})
  }
  const islandOutfit=n=>outfits3D.island[id+String(n).padStart(2,'0')]
  function islandDesign(n){
   if(!n)return base
   const outfit=islandOutfit(n)
   return outfit?['island-'+outfit[0],outfit[1]]:[id+'-isla-'+n,'Isla · Variante '+n]
  }
  for(const path of island?.models||[]){
   const item=items.find(i=>i.path===path),variant=Number(path.match(/_(\d+)(?:_fbx)?$/)?.[1]||0)
   if(item)push(islandDesign(variant),{item,thumb:'/media/model-previews/'+path.split('/').pop()+'.webp',label:islandOutfit(variant)?.[2]?'Chibi 3D · Recolor':'Chibi 3D · Isla'})
  }
  for(const [asset,label] of Object.entries(island?.images||{})){
   const unit=label.split(' · ').pop()
   push(unit.startsWith(id)&&unit.length===id.length+2?islandDesign(Number(unit.slice(-2))):base,{asset,label,kind:'image'})
  }
  for(const o of avatars.options){
   if(!o.value.includes('/'+member+'_db/'))continue
   const item=items.find(i=>i.path===o.value),suffix=o.value.split('/').pop().replace(member+'_','')
   const linked={xinzexi_bunny:'xinzexi_2',tianlangxing_bunny:'tianlangxing_5',nengdai_swim:'nengdai_3',ankeleiqi_swim:'ankeleiqi_2',tianlangxing_swim:'tianlangxing_3'}
   const label=o.text.split(' · ').slice(1).join(' · ')
   const family=suffix.replace(/_noshoes$|_carwash$/,'')
   const dormName=outfits3D.dorm[member+'_'+family+'_noshoes']||outfits3D.dorm[member+'_'+family]||label
   const roomwear=['noshoes','stock'].includes(suffix)
   const design=skins[linked[member+'_'+family]]||(roomwear?base:[member+'-'+family,'Dormitorio · '+dormName])
   if(item)push(design,{item,label:'Modelo 3D · '+label})
  }
  for(const [key,entry] of Object.entries(assetTable[member]||{})){
   for(const [kind,label] of Object.entries({painting:'Ilustración',live2d:'Live2D',char:'Chibi animado',image:'Imagen'})){
    const asset=entry[kind];if(!asset)continue
    const unit=key.match(/_(\d+)$/)?.[1]
    const design=skins[key]||(kind==='image'&&unit?.startsWith(id)&&unit.length===id.length+2?islandDesign(Number(unit.slice(-2))):base)
    push(design,{asset,label:kind==='image'?key.replace(member+'_',''):label,kind,thumb:entry.painting?'/media/'+entry.painting+'/card.webp':null})
   }
  }
  for(const [design,name,url,source,kind] of wikiGallery[id]||[]){
   push([design,name],{asset:url,thumb:url,kind:'wikiru',label:kind+' · Wikiru',wiki:source})
  }
  for(const [key,name,painting,live] of nagamiGallery[id]?.skins||[]){
   const remote=(kind,prefab,label)=>push([key,name],{kind,asset:kind+'-'+prefab,label,thumb:completeSprites[key]?.[0]})
   if(!files.some(f=>f.design===key&&f.kind==='char'))remote('chibi',painting,'Chibi animado')
   if(live)remote('cubism',painting,'Live2D · Nagami')
   if(dynamicSkins[key])remote('dynamic',dynamicSkins[key],'Skin dinámica')

  }
  const layered=new Set()
  for(const [official,painting,title] of faceMap[id]?.skins||[]){
   const linked=skins[painting]||nagamiGallery[id]?.skins.find(r=>r[2].toLowerCase()===painting.toLowerCase())||[official,title]
   const pictures=completeSprites[official]
   push(linked,{asset:pictures?.[0]||'layers-'+painting,thumb:pictures?.[0],painting,kind:'sprite',label:/_asmr$/i.test(painting)?'Sprite y rostros · ASMR':'Sprite y rostros'})
   layered.add(linked[0])
  }
  for(const [design,name] of Object.values(skins)){
   const pictures=completeSprites[design]
   if(pictures&&!layered.has(design))push([design,name],{asset:pictures[0],thumb:pictures[0],alternate:pictures[1],kind:'sprite',label:'Sprite completo'})
  }
  const illustrated=new Set(files.filter(f=>['sprite','painting','external'].includes(f.kind)).map(f=>String(f.design)))
  for(const [key,title,url,alternate,thumb] of repoSkins[id]||[]){
   if(illustrated.has(key))continue
   const design=Object.values(skins).find(row=>row[0]===key)||[key,key===id+'0'?'Diseño base':title]
   push(design,{asset:url,thumb:thumb||url,alternate,kind:'sprite',label:'Ilustración · Fernando2603'})
  }
  const gallery=publicGallery[id]
  for(const [design,name,kind,path] of gallery?.assets||[]){
   const url=publicImageBase+path
   push([design,name],{asset:url,thumb:url,kind:'external',label:kind==='chibi'?'Chibi · Galería':'Ilustración · Galería',wiki:gallery.wiki+'/Gallery'})
  }
  for(const [index,path,design,designName] of obb.characters?.[id]?.files||[])push([design,designName],{id:index,path,kind:'obb'})
 }
 const baseDesign=files.find(f=>f.designName==='Diseño base')?.design
 return files.map(f=>{
  const design=f.designName==='Diseño base'?baseDesign:f.design
  const suffix='/'+f.originalDesign+'/'+(f.path||f.item?.path||f.asset)
  const originKey='object/'+f.originId+suffix,groupKey='object/'+ids[code]+suffix
  const objectKey=edits[originKey]||identityLinks[f.originId]&&!edits[groupKey]?originKey:groupKey
  return {...f,design,sourceCode:code,sourceDesign:design,objectKey}
 })
}
function visibleFiles(code,section){
 const native=code?nativeFiles(code):[],files=native.filter(f=>!edits[f.objectKey]?.destination&&!isSeparate(edits[f.objectKey]?.type))
 if(code&&code!==loadingCode){
  const owner=String(ids[code])
  for(const [id,path] of obb.shared?.loading||[])for(const link of associations(path)){
   if(link.id!==owner&&identityLinks[link.id]?.[0]!==owner)continue
   const design=link.design||'loading-illustrations',title=link.design?native.find(f=>f.design===design)?.designName:null
   files.push({id,path,kind:'obb',sourceCode:loadingCode,sourceDesign:path.split('/')[0],objectKey:'object/loading/'+path,design,designName:title||(link.design===owner+'0'?'Diseño base':'Ilustraciones de carga'),label:'Ilustración · '+path.split('/').pop().replace('.ys','')})
  }
 }
 const sources=new Map()
 for(const [key,edit] of Object.entries(edits)){
  if(!key.startsWith('object/'))continue
  if(code?(!edit.destination||identityFor(edit.destination.code)!==identityFor(code)||isSeparate(edit.type)):edit.type!==section)continue
  const origin=edit.sourceCode||Object.keys(ids).find(c=>String(ids[c])===key.split('/')[1])
  if(!origin||(!ids[origin]&&origin!==loadingCode))continue
  if(!sources.has(origin))sources.set(origin,new Map(nativeFiles(origin).map(f=>[f.objectKey,f])))
  const file=sources.get(origin).get(key);if(!file)continue
  const target=code?(native.find(f=>f.objectKey.startsWith('object/'+ids[code]+'/'+edit.destination.design+'/'))?.design||edit.destination.design):key
  files.push({...file,design:target,designName:code?(native.find(f=>f.design===target)?.designName||target):(edit.name||file.label||file.path||file.asset)})
 }
 return files.filter(f=>f.kind!=='obb'||!meshOnly.has(f.id))
}
const sheetIcons={
 'Volver a la colección':'M20 12H4m7-7-7 7 7 7',
 'Deshacer último cambio':'M9 5 3 11l6 6 M4 11h10a6 6 0 0 1 6 6',
 'Muebles':'M4 12V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4 M2 11h3v4h14v-4h3v8H2z M5 19v2m14-2v2',
 'Sprites independientes':'M3 4h18v16H3z M3 17l6-6 4 4 3-3 5 5 M16 8h.1',
 'Organizar ficha':'M4 20l1-5L16 4l4 4L9 19z M14 6l4 4',
 'Restablecer portada':'M3 10a9 9 0 1 1 1 8 M3 4v6h6 M9 15l3-4 4 5',
 'Organizar varios objetos':'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 17l3 3 5-6'
}
function compactSheetActions(top){
 for(const button of top.querySelectorAll('button')){
  const label=button.title||button.textContent
  const icon=document.createElementNS('http://www.w3.org/2000/svg','svg')
  icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true')
  const path=document.createElementNS(icon.namespaceURI,'path');path.setAttribute('d',sheetIcons[label]);icon.append(path)
  button.title=label;button.setAttribute('aria-label',label);button.replaceChildren(icon)
 }
}
function detail(code,initial,section='Mueble'){
 sheet=code;dockMode()
 const character=Boolean(code&&code!==loadingCode)
 const top=add(document.querySelector('body > header'),'div');top.className='topline';top.setAttribute('role','group');top.setAttribute('aria-label','Acciones de la ficha')
 btn(top,'Volver a la colección',roster)
 undoButton(top,()=>detail(code,category||initial,section),true)
 if(!character){
  if(code||section!=='Mueble')btn(top,'Muebles',()=>detail(null))
  if(code||section!=='Sprite independiente')btn(top,'Sprites independientes',()=>detail(null,null,'Sprite independiente'))
 }
 if(character)dock.dataset.rarity=traitsFor(code)[2]||''

 if(character){
  shipHeading(code)
  btn(top,'Organizar ficha',()=>editEntry('ship/'+ids[code],originalTitle(code),()=>detail(code,initial)))
 }else add(dock,'h1',code===loadingCode?'Ilustraciones de carga':section==='Mueble'?'Muebles':'Sprites independientes')
 if(code&&code!==loadingCode)btn(top,'Restablecer portada',async()=>{try{await updateCover(ids[code],null);detail(code,initial,section)}catch(e){alert(e.message)}})
 const files=visibleFiles(code,section)
 if(files.length)btn(top,'Organizar varios objetos',()=>batchMove(files,code,section))
 compactSheetActions(top)
 if(!files.length){
  const empty=add(dock,'section');empty.className='collectionEmpty'
  add(empty,'h2',code?'No quedan recursos en esta ficha.':'Todavía no hay objetos en esta categoría.')
  if(!code)add(empty,'p','Desde Organizar objeto puedes mover '+(section==='Mueble'?'un mueble':'un sprite')+' a esta categoría.')
  return
 }
 const grid=add(dock,'div');grid.className=character?'sheetGrid characterSheet':'sheetGrid'
 const choices=add(grid,'div');choices.className='shelfList';const preview=add(grid,'div');preview.className='mediaBox'
 if(character){
  choices.setAttribute('role','tablist');choices.setAttribute('aria-label','Trajes')
  preview.id='designPanel';preview.setAttribute('role','tabpanel')
  choices.addEventListener('keydown',event=>{
   const tabs=[...choices.children],index=tabs.indexOf(document.activeElement)
   const next={ArrowRight:(index+1)%tabs.length,ArrowLeft:(index+tabs.length-1)%tabs.length,Home:0,End:tabs.length-1}[event.key]
   if(next===undefined)return
   event.preventDefault();tabs[next].focus();tabs[next].click()
  })
 }
 function renderDesigns(){
  const groups=new Map()
  const groupForDesign=new Map()
  const normalize=value=>String(value||'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase()
  const ownerNames=new Set([code&&originalTitle(code),code&&titleFor(code),nagamiGallery[ids[code]]?.name,shipNames[ids[code]]?.[0]].filter(Boolean).map(normalize))
  const byTitle=new Map()
  for(const file of files){
   const design=String(file.design),edited=edits['skin/'+ids[code]+'/'+design]?.name
   const title=edited||file.designName
   const base=character&&!edited&&(design===ids[code]+'0'||normalize(title)==='diseño base'||ownerNames.has(normalize(title)))
   const label=base?'Diseño base':title
   const key=character&&label?normalize(label):design
   let group=byTitle.get(key)
   if(!group){group={label,ids:new Set(),assets:[]};byTitle.set(key,group)}
   group.ids.add(design);group.assets.push(file)
  }
  for(const group of byTitle.values()){
   const idsInGroup=[...group.ids]
   const design=idsInGroup.find(id=>group.label==='Diseño base'&&id===ids[code]+'0')||idsInGroup.filter(id=>/^\d+$/.test(id)).sort()[0]||idsInGroup[0]
   const seen=new Set(),assets=[]
   for(const file of group.assets){
    const key=file.kind+'|'+(file.path||file.item?.path||file.asset)
    if(seen.has(key))continue
    seen.add(key);assets.push({...file,design,designName:group.label})
   }
   groups.set(design,assets)
   for(const id of idsInGroup)groupForDesign.set(id,design)
  }
  const types={painting:'Ilustración',qicon:'Chibi',squareicon:'Icono',herohrzicon:'Retrato horizontal',shipyardicon:'Retrato',char:'Chibi',dorm3dchar:'Dormitorio',actgiftpackages:'Tarjeta'}
  function openDesign(assets,button){
   assets=[...assets].sort((a,b)=>Number(a.kind==='nagami')-Number(b.kind==='nagami'))
   for(const b of choices.children){
    b.classList.toggle('active',b===button)
    if(character){b.setAttribute('aria-selected',String(b===button));b.tabIndex=b===button?0:-1}
   }
   if(character)preview.setAttribute('aria-labelledby',button.id)
   category=assets[0].design;preview.replaceChildren()
   const layout=add(preview,'div');layout.className='designGallery'
   const rail=add(layout,'aside');rail.className='assetRail'
   const designKey='skin/'+ids[code]+'/'+category
   add(rail,'h2',edits[designKey]?.name||assets[0].designName)
   if(code&&code!==loadingCode)btn(rail,'Organizar traje',()=>editEntry(designKey,assets[0].designName,()=>detail(code,category)))
   const tiles=add(preview,'div');tiles.className='assetTiles';preview.prepend(tiles)
   const tools=add(rail,'div');tools.className='assetControls'
   function mountViewer(frame){
    frame.addEventListener('load',()=>{
     if(!frame.isConnected)return
     const doc=frame.contentDocument,panel=doc.querySelector('aside,#bar')
     if(!panel)return
     doc.body.style.gridTemplateColumns='minmax(0,1fr)'
     tools.replaceChildren(panel)
    },{once:true})
   }
   const stage=add(layout,'div');stage.className='assetStage'
   const sceneParams={ship:ids[code]||'',design:category,scene:character?(skinScenes[category]||''):''}
   const sceneOptions=window.shipBackgroundOptions()
   if(character){
    const saved=localStorage.getItem('azur-design-bg/'+ids[code]+'/'+category)
    const name=saved??localStorage.getItem('azur-ship-bg/'+ids[code])??sceneParams.scene
    const scene=sceneOptions.find(([id])=>id===name)
    if(scene)stage.style.backgroundImage='url("'+scene[1]+'")'
   }
   const objectKey=f=>f.objectKey
   let coverButton,editObject
   const token=obb.token
   function omitMesh(file,tile,info){
    if(token!==obb.token||!hasNoImages(info))return false
    meshOnly.add(file.id)
    try{localStorage.setItem('azur-mesh-only/'+token,JSON.stringify([...meshOnly]))}catch{}
    if(tile.isConnected){
     const active=tile.getAttribute('aria-pressed')==='true'
     tile.remove()
     if(!tiles.children.length)detail(code,category,section)
     else if(active)tiles.firstElementChild.click()
    }
    return true
   }
   async function selectAsset(file,tile,label){
    editObject?.remove()
    editObject=btn(rail,'Organizar objeto',()=>editEntry(objectKey(file),file.path||file.item?.path||file.label||label,()=>detail(code,category),file))
    rail.querySelector('.associationButton')?.remove()
    if(file.sourceCode===loadingCode){const manage=btn(rail,'Corregir asociaciones',()=>illustrationEditor(file,()=>detail(code,category,section)));manage.className='associationButton';rail.insertBefore(manage,tools)}
    rail.insertBefore(editObject,tools)
    for(const el of tiles.children)el.setAttribute('aria-pressed',String(el===tile))
    tools.replaceChildren();stage.replaceChildren()
    const content=add(stage,'div');content.textContent='Cargando…'
    coverButton?.remove()
    if(code&&code!==loadingCode&&!file.item){coverButton=btn(rail,'Usar como portada',()=>saveCard(code,content,file,coverButton));rail.insertBefore(coverButton,tools)}
    if(file.item){content.replaceChildren();btn(tools,'Abrir visor 3D →',()=>studio({...file.item,title:label}));return}
    if(file.kind==='wikiru'){
     content.replaceChildren()
     const im=staticImage(content,file.designName)
     im.onerror=()=>{im.hidden=true;add(content,'p','La wiki no ha podido mostrar esta imagen aquí.')}
     im.src=file.asset
     const actions=add(tools,'div');actions.className='assetActions'
     for(const [text,url] of [['Abrir imagen en Wikiru',file.asset],['Ver fuente japonesa',file.wiki]]){
      const a=add(actions,'a',text);a.href=url;a.target='_blank';a.rel='noopener noreferrer'
     }
     return
    }
    if(file.kind==='sprite'){
     content.replaceChildren()
     const frame=add(content,'iframe');frame.title='Sprite · '+file.designName
     mountViewer(frame);frame.src='/media/layer-view.html?'+new URLSearchParams({...sceneParams,painting:file.painting||'',fallback:file.asset.startsWith('layers-')?'':file.asset,alternate:file.alternate||'',title:file.designName})
     return
    }
    if(file.kind==='external'){
     content.replaceChildren()
     const im=staticImage(content,label);im.crossOrigin='anonymous';im.alt=label;im.src=file.asset
     im.onerror=()=>{im.hidden=true;add(content,'p','Imagen externa no disponible.')}
     const actions=add(tools,'div');actions.className='assetActions'
     pngButton(actions,()=>im,()=>titleFor(code)+' '+file.designName+' '+label)
     const source=add(actions,'a','Galería de la wiki');source.href=file.wiki;source.target='_blank';source.rel='noopener noreferrer'
     add(actions,'small','Imagen de AzurAPI');return
    }
    if(file.kind==='image'){content.replaceChildren();const im=staticImage(content,label);im.src='/media/'+file.asset+'/art.webp';im.alt=label;pngButton(tools,()=>im,()=>titleFor(code)+' '+label);return}
    if(file.kind!=='obb'){content.replaceChildren();const f=add(content,'iframe');f.title=label;mountViewer(f);f.src='/media.html?'+new URLSearchParams({...sceneParams,kind:file.kind,asset:file.asset});f.allowFullscreen=true;return}
    try{
     const info=await (await fetch(obbUrl(file.id,'info'))).json()
     if(omitMesh(file,tile,info)||!content.isConnected)return
     content.replaceChildren()
     if(!info.images?.length){content.textContent=info.error||'Sin imágenes · '+Object.keys(info.types||{}).join(', ');return}
     const im=staticImage(content,label)
     const controls=add(tools,'div');controls.className='assetActions'
     const sel=add(controls,'select');sel.ariaLabel='Imagen del recurso'
     info.images.forEach((name,i)=>sel.add(new Option(name,i)))
     sel.hidden=info.images.length<2
     const link=add(controls,'a','Exportar PNG')
     sel.onchange=()=>{im.src=obbUrl(file.id,sel.value)+'.png';link.href=im.src;link.download=[titleFor(code),file.designName,label,sel.value].join(' - ')+'.png'}
     sel.onchange()
    }catch(e){content.textContent=e.message}
   }
   for(const file of assets){
    const folder=file.path?.split('/')[0],label=edits[objectKey(file)]?.name||file.label||types[folder]||folder
    const tile=btn(tiles,'',()=>selectAsset(file,tile,label))
    tile.title=file.path||label
    if(file.kind==='nagami'){add(tile,'span',label);continue}
    const image=add(tile,'img');image.loading='lazy';image.alt='';image.src=file.kind==='obb'?obbUrl(file.id,'thumb'):file.kind==='image'?'/media/'+file.asset+'/art.webp':file.thumb||art(code);image.onerror=async()=>{
     image.hidden=true
     if(file.kind!=='obb'||!tile.isConnected)return
     try{const response=await fetch(obbUrl(file.id,'info'));if(response.ok)omitMesh(file,tile,await response.json())}catch{}
    }
    add(tile,'span',label);if(edits[file.objectKey]?.similar)add(tile,'small','Grupo · '+edits[file.objectKey].similar)
   }
   const sprite=assets.findIndex(f=>f.kind==='sprite')
   const motion=['dynamic','cubism','live2d','char','chibi'].map(kind=>assets.findIndex(f=>f.kind===kind)).find(i=>i>=0)
   const cover=motion>=0?motion:sprite>=0?sprite:assets.findIndex(f=>f.kind==='painting'||f.kind==='image'||f.path?.startsWith('shipyardicon/'))
   ;(tiles.children[cover]||tiles.firstChild)?.click()
  }
  for(const assets of [...groups.values()].sort((a,b)=>Number(b[0].designName==='Diseño base')-Number(a[0].designName==='Diseño base')||a[0].design.localeCompare(b[0].design,undefined,{numeric:true}))){
   const b=btn(choices,edits['skin/'+ids[code]+'/'+assets[0].design]?.name||assets[0].designName,()=>openDesign(assets,b));b.dataset.design=assets[0].design
   if(character){b.id='designTab'+choices.children.length;b.setAttribute('role','tab');b.setAttribute('aria-controls',preview.id)}
  }
  const tabs=[...choices.children]
  const retrofit=retroPortraits[ids[code]]?.[0]
  const selected=tabs.find(b=>b.dataset.design===(groupForDesign.get(String(initial))||initial))||tabs.find(b=>b.dataset.design===retrofit)||choices.firstChild
  selected?.click()
  if(!code){
   const filter=add(choices.parentElement,'label','Buscar en '+(section==='Mueble'?'muebles':'sprites'))
   filter.className='objectFilter'
   const input=add(filter,'input');input.type='search';input.placeholder='Nombre del objeto'
   const shelf=add(grid,'div');shelf.className='objectShelf';grid.prepend(shelf);shelf.append(filter,choices)
   const count=add(filter,'small');count.setAttribute('role','status')
   const buttons=[...choices.children]
   const update=()=>{
    const query=input.value.trim().toLocaleLowerCase()
    const matches=buttons.filter(button=>{
     button.hidden=!button.textContent.toLocaleLowerCase().includes(query)
     return !button.hidden
    })
    count.textContent=matches.length+' de '+buttons.length
    preview.hidden=!matches.length
    if(matches.length&&!matches.some(button=>button.classList.contains('active')))matches[0].click()
   }
   input.oninput=update;update()
  }
 }
 renderDesigns()
}
$('#dockHome').onclick=roster
$('#sheetBack').onclick=()=>detail(sheet,category)
$('#rawMode').onclick=()=>{clearTopline();document.body.classList.remove('characterStudio');document.body.dataset.view='studio';$('#sheetBack').hidden=!sheet;if(!current&&items.length)openItem(items.find(i=>i.rank===0)||items[0])}
async function initDock(){await Promise.all([scenesReady,referenceReady,wikiReady,repoReady,fleetReady,coverStore.catch(()=>{})]);[assetTable,islands,shipNames,skinDesigns,outfits3D,publicGallery,wikiGallery,nagamiGallery,completeSprites,dynamicSkins,faceMap]=await Promise.all([mediaCatalog,islandCatalog,nameCatalog,designCatalog,outfitCatalog,publicCatalog,wikiCatalog,nagamiCatalog,spriteCatalog,dynamicCatalog,faceCatalog]);for(const [id,data] of Object.entries(islands)){if(!Object.values(ids).includes(id))ids['island_'+id]=id;aliases[id]=data.name}if(!dockReady){meter.value=13;loading('Abriendo el índice del OBB seleccionado…')}
 indexNamesakes();applyObb(await api('obb-current'));if(!dockReady){meter.value=14;loading('Organizando las cartas de personajes…');await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));roster();dockReady=true;meter.value=15;if(failedCatalogs.length)loading('Catálogos no disponibles: '+failedCatalogs.join(', '));else startup.remove()}else if(document.body.dataset.view==='dock'){if(sheet)detail(sheet,category);else roster()}}
function startDock(){initDock().catch(e=>loading('No se pudo abrir la colección: '+e.message))}
window.addEventListener('catalog-ready',startDock)
if(document.querySelector('#device').dataset.catalogReady)startDock()
const themeButton=$('#theme')
function applyTheme(theme){
 document.documentElement.dataset.theme=theme
 themeButton.textContent=theme==='dark'?'☾ Oscuro':'☀ Claro'
 themeButton.setAttribute('aria-pressed',String(theme==='dark'))
 for(const frame of document.querySelectorAll('.mediaBox iframe'))frame.contentDocument.documentElement.dataset.theme=theme
}
applyTheme(localStorage.getItem('port-theme')||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'))
themeButton.onclick=()=>{
 const next=document.documentElement.dataset.theme==='dark'?'light':'dark'
 localStorage.setItem('port-theme',next)
 applyTheme(next)
}


