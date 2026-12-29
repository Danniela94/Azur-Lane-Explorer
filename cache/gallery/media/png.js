function pngButton(parent, source, filename){
 const button=document.createElement('button')
 button.textContent='Exportar PNG'
 parent.append(button)
 button.onclick=async()=>{
  try{
   const image=source()
   if(image instanceof HTMLImageElement)await image.decode()
   const original=document.createElement('canvas')
   original.width=image.naturalWidth||image.width
   original.height=image.naturalHeight||image.height
   original.getContext('2d').drawImage(image,0,0)
   const dialog=document.createElement('dialog')
   dialog.innerHTML='<h3>Exportar PNG</h3><label>Escala <select><option value="1">1×</option><option value="2">2×</option></select></label> <label>Reducción de ruido <select><option value="0">Sin filtro</option><option value="12">Baja</option><option value="28">Media</option><option value="48">Alta</option></select></label><p></p><canvas style="display:block;max-width:min(75vw,800px);max-height:50vh;background:repeating-conic-gradient(#aaa 0 25%,#ddd 0 50%) 0/16px 16px"></canvas><button>Guardar PNG</button> <button>Cancelar</button>'
   const [scale,noise]=dialog.querySelectorAll('select')
   const preview=dialog.querySelector('canvas')
   function render(){
    const filtered=document.createElement('canvas')
    filtered.width=original.width
    filtered.height=original.height
    const ctx=filtered.getContext('2d')
    ctx.drawImage(original,0,0)
    if(+noise.value){
     const pixels=ctx.getImageData(0,0,filtered.width,filtered.height)
     const src=pixels.data.slice(), stride=filtered.width*4
     for(let y=1;y<filtered.height-1;y++)for(let x=1;x<filtered.width-1;x++){
      const i=y*stride+x*4
      if(!src[i+3])continue
      for(let channel=0;channel<3;channel++){
       const k=i+channel
       let sum=src[k]*2,count=2
       for(const offset of [-stride,stride,-4,4]){
        if(src[i+offset+3]===src[i+3] && Math.abs(src[k+offset]-src[k])<=+noise.value){
         sum+=src[k+offset];count++
        }
       }
       pixels.data[k]=sum/count
      }
     }
     ctx.putImageData(pixels,0,0)
    }
    preview.width=filtered.width*scale.value
    preview.height=filtered.height*scale.value
    const output=preview.getContext('2d')
    output.imageSmoothingQuality='high'
    output.drawImage(filtered,0,0,preview.width,preview.height)
    dialog.querySelector('p').textContent=preview.width+' × '+preview.height+' px'
   }
   const name=filename().replace(/[\\/:*?"<>|]/g,'_')+'.png'
   const [save,cancel]=dialog.querySelectorAll('button')
   save.onclick=()=>preview.toBlob(blob=>{
    if(!blob){alert('No se pudo generar el PNG.');return}
    const link=document.createElement('a')
    link.href=URL.createObjectURL(blob)
    link.download=name
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),30000)
    dialog.close()
   },'image/png')
   cancel.onclick=()=>dialog.close()
   dialog.onchange=render
   dialog.onclose=()=>dialog.remove()
   render()
   document.body.append(dialog)
   dialog.showModal()
  }catch(e){alert('No se pudo exportar la imagen. '+e.message)}
 }
}
