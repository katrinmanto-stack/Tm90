document.querySelectorAll('[data-bz-share]').forEach(button=>{
  if(!navigator.share && !navigator.clipboard?.writeText)return;
  button.hidden=false;
  button.addEventListener('click',async()=>{
    const url=button.dataset.bzShare;
    try{
      if(navigator.share)await navigator.share({title:document.title,url});
      else{
        await navigator.clipboard.writeText(url);
        button.textContent='پیوند کپی شد';
        setTimeout(()=>button.textContent='اشتراک‌گذاری محصول',2200);
      }
    }catch(error){
      if(error.name!=='AbortError')window.prompt('پیوند محصول',url);
    }
  });
});
