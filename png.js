function pngButton(parent, source, filename){
 const button=document.createElement('button')
 button.textContent='Exportar PNG'
 parent.append(button)
 button.onclick=async()=>{
  try{
   const image=source()
   if(image instanceof HTMLImageElement)await image.decode()
   const canvas=document.createElement('canvas')
   canvas.width=image.naturalWidth||image.width
   canvas.height=image.naturalHeight||image.height
   canvas.getContext('2d').drawImage(image,0,0)
   canvas.toBlob(blob=>{
    if(!blob)return
    const link=document.createElement('a')
    link.href=URL.createObjectURL(blob)
    link.download=filename().replace(/[\\/:*?"<>|]/g,'_')+'.png'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),30000)
   },'image/png')
  }catch(e){alert('No se pudo exportar la imagen. '+e.message)}
 }
}
