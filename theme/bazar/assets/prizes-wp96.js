(()=>{
 const wp=window.wp;
 wp.customize.bind('ready',()=>{
  const id='bazar_settings[wheel_prizes]';
  wp.customize.control(id,c=>{
   const text=c.container[0].querySelector('textarea');if(!text)return;
   const box=SGPrizes96.editor({
    read:()=>c.setting.get(),
    write:value=>{c.setting.set(value);text.value=value},
    search:async(search,page)=>{
     const url=new URL(SG96WP.url);
     for(const [k,v] of Object.entries({search,page,status:'publish'}))url.searchParams.set(k,v);
     const res=await fetch(url,{headers:{'X-WP-Nonce':SG96WP.nonce}});
     const data=await res.json();if(!res.ok)throw Error(data.message||'خطا در دریافت کالاها');return data
    }
   });
   if(!box.root.querySelector('button'))return;
   text.hidden=true;text.style.display='none';
   c.container[0].append(box.root);c.setting.bind(box.display);
  });
 });
})();
