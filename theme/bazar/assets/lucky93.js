(()=>{
 const m=document.querySelector('.bz-wm');
 if(!m)return;
 const q=s=>m.querySelector(s), form=q('.bz-wform'), msg=q('.bz-wmsg'),rot=q('.bz-wrot');
 document.querySelector('.bz-wfab').onclick=()=>m.showModal();
 if(!form)return;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const attempt=Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
 let busy=false,audio;
 function beep(hz,delay){
   if(!audio||!form.elements.music.checked)return;
   try{
    const osc=audio.createOscillator(),gain=audio.createGain(),t=audio.currentTime+delay;
    osc.frequency.value=hz;osc.connect(gain);gain.connect(audio.destination);
    gain.gain.setValueAtTime(.055,t);gain.gain.exponentialRampToValueAtTime(.001,t+.11);
    osc.start(t);osc.stop(t+.12);
   }catch{}
 }
 function celebrate(){
   [523,659,784,1046].forEach((f,i)=>beep(f,i*.14));
   if(reduced||!m.animate)return;
   for(let i=0;i<42;i++){
     const bit=document.createElement('i');bit.className='sg93-bit';
     bit.style.left=Math.random()*100+'%';bit.style.background=['#ffc838','#fd4878','#8874fd'][i%3];
     m.append(bit);
     bit.animate([{transform:'translateY(0)'},{transform:'translateY(70vh) rotate(620deg)',opacity:0}],1000+Math.random()*1200).onfinish=()=>bit.remove();
   }
 }
 function result(d){
   form.hidden=true;msg.textContent=d.label;
   if(!d.code)return;
   const code=document.createElement('bdi'),count=document.createElement('div'),link=document.createElement('a');
   code.dir='ltr';code.textContent=d.code;
   const url=new URL(m.dataset.cart);url.searchParams.set('bz_coupon',d.code);
   link.href=d.url||url.href;link.textContent=d.url?'کالا را به سبد اضافه کنید و کد را وارد کنید':'اعمال در سبد خرید';
   msg.append(code,link,count);celebrate();
   function tick(){
     const s=Math.floor(d.expires-Date.now()/1000);
     if(s<=0){count.textContent='زمان استفاده پایان یافت';link.hidden=true;return}
     count.textContent='اعتبار باقی‌مانده '+[Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(n=>String(n).padStart(2,'0')).join(':');
     setTimeout(tick,1000);
   }
   tick();
 }
 async function play(op){
   if(busy)return;
   busy=true;
   const body=new FormData(form);body.set('op',op);body.set('attempt',attempt);
   const fields=[...form.elements];fields.forEach(el=>el.disabled=true);
   msg.textContent='در حال بررسی…';
   try{
     if(op==='spin'&&form.elements.music.checked)try{audio??=new AudioContext();audio.resume()}catch{}
     const res=await fetch(m.dataset.spin,{method:'POST',credentials:'same-origin',headers:{'X-WP-Nonce':m.dataset.nonce},body});
     const d=await res.json();
     if(!res.ok)throw Error(d.message||'صفحه را تازه کنید.');
     if(d.sent){msg.textContent='کد تا ۵ دقیقه معتبر است.';return}
     msg.textContent='در حال چرخش…';
     rot.style.transform='rotate('+(1800-d.index*d.step)+'deg)';
     if(!reduced){
       for(let i=0;i<23;i++)beep(680+i*8,.048*i+.005*i*i);
       await new Promise(resolve=>setTimeout(resolve,4050));
     }
     result(d);
   }catch(e){msg.textContent=e.message+' در صورت قطع ارتباط، بخش حساب را بررسی کنید.'}
   finally{busy=false;fields.forEach(el=>el.disabled=false)}
 }
 form.onsubmit=e=>{e.preventDefault();play('spin')};
 if(q('.sg93-pin'))q('.sg93-pin').onclick=()=>{if(form.elements.mobile.reportValidity())play('otp')};
})();
