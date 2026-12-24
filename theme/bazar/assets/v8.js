(()=>{
'use strict';
const cfg=window.sg8cfg;if(!cfg)return;
const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const el=(tag,text)=>{const a=document.createElement(tag);if(text)a.textContent=text;return a};
const key=k=>'sg8:'+cfg.shop+':'+k;
function read(k){try{let a=JSON.parse(localStorage.getItem(key(k)));return Array.isArray(a)?a:[]}catch{return []}}
function save(k,a){try{localStorage.setItem(key(k),JSON.stringify(a))}catch{}}
function remember(k,v){if(v)save(k,[...new Set([v,...read(k)])].slice(0,10))}
const stories=all('[data-story]');
if(stories.length&&window.HTMLDialogElement){
 const d=el('dialog');d.className='sg8-story';document.body.append(d);
 let n,touch;
 function show(i){
  n=(i+stories.length)%stories.length;
  const a=stories[n],media=el(a.dataset.video?'video':'img'),buy=el('a','مشاهده محصول'),close=el('button','بستن ×'),next=el('button','بعدی ←'),prev=el('button','→ قبلی');
  media.src=a.dataset.video||a.dataset.story;media.controls=true;media.playsInline=true;media.alt=a.textContent;
  if(a.dataset.video){media.muted=true;media.autoplay=true;media.onerror=()=>{const img=el('img');img.src=a.dataset.story;img.alt=a.textContent;media.replaceWith(img)}}
  buy.href=a.href;buy.className='btn btn-a';close.onclick=()=>d.close();next.onclick=()=>show(n+1);prev.onclick=()=>show(n-1);
  const bar=el('div');bar.append(prev,close,next);
  d.replaceChildren(bar,media,el('b',a.textContent),el('p',a.dataset.price),buy);
  if(!d.open)d.showModal();
  close.focus();
 }
 stories.forEach((a,i)=>a.onclick=e=>{if(e.ctrlKey||e.metaKey)return;e.preventDefault();show(i)});
 d.onclose=()=>d.replaceChildren();
 d.onkeydown=e=>{if(e.key==='ArrowLeft')show(n+1);if(e.key==='ArrowRight')show(n-1)};
 d.ontouchstart=e=>touch=e.target.tagName==='VIDEO'?null:e.touches[0];
 d.ontouchend=e=>{if(!touch)return;const x=e.changedTouches[0].clientX-touch.clientX,y=touch.clientY-e.changedTouches[0].clientY;touch=null;const move=Math.abs(y)>Math.abs(x)?y:x;if(Math.abs(move)>60)show(n+Math.sign(move))};
}
async function load(target,params){
 const ai=!!params.question;const url=new URL(ai?cfg.advisor:cfg.url);if(!ai)for(const [k,v] of Object.entries(params))if(v)url.searchParams.set(k,v);
 target.textContent='در حال جستجو…';
 try{
  const res=await fetch(url,ai?{method:'POST',headers:{'X-WP-Nonce':cfg.nonce,'Content-Type':'application/json'},body:JSON.stringify(params)}:{});
  if(!res.ok){target.textContent=ai?'راهنمای هوشمند در دسترس نیست. متن اختیاری را پاک کنید و دوباره امتحان کنید.':'دریافت محصولات انجام نشد.';return}
  const data=await res.json();const row=el('div');row.className='sg8-results';
  for(const p of data){
   const a=el('a'),img=el('img');img.src=p.image;img.alt='';img.loading='lazy';a.href=p.url;
   a.append(img,el('b',p.title),el('span',p.price));row.append(a);
  }
  target.replaceChildren(data.length?row:el('p','کالای متناسب پیدا نشد.'));
 }catch{target.textContent='دریافت محصولات انجام نشد.'}
}
const guide=$('#sg8-guide');
if(guide)guide.onsubmit=async e=>{
 e.preventDefault();
 const b=guide.elements.budget.value.replace(/[۰-۹٠-٩]/g,x=>x.charCodeAt(0)%16).replace(/[,٬ ]/g,'');
 const box=guide.nextElementSibling;
 if(!/^[0-9]{1,14}$/.test(b)||+b<=0){box.textContent='بودجه را به عدد وارد کنید.';return}
 guide.querySelector('button').disabled=true;await load(box,{budget:b,tag:guide.elements.tag.value,question:guide.elements.question?.value.trim()||''});guide.querySelector('button').disabled=false;
};
if(cfg.recent){
 if(+cfg.id)remember('recent',+cfg.id);
 const box=$('.sg8-recent'),ids=read('recent');
 if(box&&ids.length){box.hidden=false;
  const show=()=>load(box.querySelector('div'),{ids:ids.join(',')});
  let observer;
  if(window.IntersectionObserver){
    observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){observer.disconnect();show()}},{rootMargin:'350px'});observer.observe(box)
  }else show();
  box.querySelector('button').onclick=()=>{observer?.disconnect();save('recent',[]);box.hidden=true}}
}
for(const f of all('form.search')){
 const input=f.querySelector('input[type=search]');if(!input)continue;
 const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(cfg.voice&&Speech){
  const voice=el('button','صدا');voice.type='button';voice.className='sg8-voice';voice.title='جستجوی صوتی';
  voice.onclick=()=>{const r=new Speech();r.lang='fa-IR';r.onresult=e=>{input.value=e.results[0][0].transcript;input.dispatchEvent(new Event('input',{bubbles:true}))};r.onend=()=>voice.disabled=false;r.onerror=()=>voice.disabled=false;r.start();voice.disabled=true};
  input.after(voice);
 }
 if(!cfg.suggest)continue;
 const box=el('div');box.className='bz-sdrop sg8-hints';box.hidden=true;f.append(box);
 function hints(){
  const list=[...new Set([...read('queries'),...cfg.popular.split(/[,،]/).map(s=>s.trim())].filter(Boolean))].slice(0,10);
  box.hidden=!!input.value||!list.length;box.replaceChildren();
  for(const v of list){const b=el('button',v);b.type='button';b.onclick=()=>{input.value=v;input.focus();input.dispatchEvent(new Event('input',{bubbles:true}))};box.append(b)}
  if(read('queries').length){const clear=el('button','پاک کردن سابقه');clear.type='button';clear.onclick=()=>{save('queries',[]);hints()};box.append(clear)}
 }
 input.addEventListener('focus',hints);input.addEventListener('input',hints);
 f.addEventListener('submit',()=>remember('queries',input.value.trim().slice(0,60)));
 f.addEventListener('click',e=>{if(e.target.closest('.bz-sd-item'))remember('queries',input.value.trim().slice(0,60))});
 document.addEventListener('click',e=>{if(!f.contains(e.target))box.hidden=true});
 input.addEventListener('keydown',e=>{if(e.key==='Escape')box.hidden=true});
}
if(cfg.media)for(const select of all('.variations select')){
 if(!/color|colour|رنگ/i.test(select.name+' '+select.closest('tr')?.textContent))continue;
 const holder=el('div');holder.className='sg8-spec';select.after(holder);
 const paint=()=>{holder.replaceChildren();for(const opt of select.options){
  if(!opt.value)continue;const b=el('button',opt.text);b.type='button';b.disabled=opt.disabled;b.setAttribute('aria-pressed',String(opt.selected));
  b.onclick=()=>{select.value=opt.value;select.dispatchEvent(new Event('change',{bubbles:true}));paint()};holder.append(b)
 }};
 paint();select.addEventListener('change',paint);
 if(window.jQuery)window.jQuery(select.closest('form')).on('woocommerce_update_variation_values reset_data',paint);
}
$('#sg8-print')?.addEventListener('click',()=>window.print());
if($('.sg8-header-1 .hd')){
 let last=scrollY;addEventListener('scroll',()=>{if(Math.abs(scrollY-last)>10){$('.hd').classList.toggle('sg8-away',scrollY>180&&scrollY>last);last=scrollY}},{passive:true});
}
if($('.sg8-move')){
 for(const img of all('li.product img:not(.bz-img2)'))if(!img.complete){img.classList.add('sg8-wait');img.onload=img.onerror=()=>img.classList.remove('sg8-wait')}
 if(window.jQuery)window.jQuery(document.body).on('added_to_cart',()=>{if(!matchMedia('(prefers-reduced-motion: reduce)').matches)for(const b of all('.tb-ic,.hd-act [data-open="#drawer-cart"]'))b.animate?.([{transform:'scale(1)'},{transform:'scale(1.25)'},{transform:'scale(1)'}],{duration:420})});
}
})();
document.querySelector('#sg8-address')?.addEventListener('change',e=>{
 if(!e.target.value)return;
 const data=JSON.parse(e.target.value);
 for(const key of ['country','state','city','address_1','address_2','postcode']){
   const field=document.querySelector('#billing_'+key);
   if(field){field.value=data[key]||'';field.dispatchEvent(new Event('change',{bubbles:true}))}
 }
});
(function(){
const sg8photo=document.querySelector('#sg8-photo');
if(sg8photo?.form){
 sg8photo.form.enctype='multipart/form-data';
 sg8photo.onchange=()=>sg8photo.setCustomValidity(sg8photo.files[0]?.size>2097152?'حداکثر حجم عکس دو مگابایت است.':'');
}
for(const img of document.querySelectorAll('li.product img.bz-img2')){
 const card=img.closest('li.product');
 let start;
 card.addEventListener('touchstart',e=>{start=e.touches[0]},{passive:true});
 card.addEventListener('touchend',e=>{
  if(!start||card.closest('.sun-track'))return;
  const end=e.changedTouches[0];
  if(Math.abs(end.clientX-start.clientX)>45&&Math.abs(end.clientY-start.clientY)<25)card.classList.toggle('sg8-alt');
 },{passive:true});
}
})();
