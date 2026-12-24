function bazarDesign94(){
 const d=document,one=(s,r=d)=>r.querySelector(s),all=(s,r=d)=>[...r.querySelectorAll(s)];
 const el=(tag,c,t)=>{const a=d.createElement(tag);a.className=c;if(t)a.textContent=t;return a};
 const mode=['aftab94','gallery94','pulse94'].find(k=>d.body.classList.contains('sg-style-'+k));
 if(!mode)return;
 const sun=mode==='aftab94',gallery=mode==='gallery94';
 const home=one('.storefront-v5'),hero=one('.hero,.bz-mosaic');
 if(home&&hero&&!one('.v94')){
 const seen=new Set(),cards=all('li.product:not(.outofstock)',home).filter(c=>{
   const a=one('a.woocommerce-LoopProduct-link,a.woocommerce-loop-product__link',c);
   if(!a||seen.has(a.href)||!one('img',a)||!one('.woocommerce-loop-product__title',a))return false;
   seen.add(a.href);return true;
 }).slice(0,4);
 if(cards.length){
 const frame=el('section','wrap v94'),deck=el('div','v94-deck'),controls=el('div','v94-controls');
 frame.setAttribute('aria-label','ویترین فروشگاه');
 const dots=[],slides=[];
 function show(i){
 slides.forEach((s,j)=>{s.hidden=i!==j;dots[j].setAttribute('aria-pressed',String(i===j))});index=i;
 }
 let index=0;
 cards.forEach((c,i)=>{
 const source=one('a.woocommerce-LoopProduct-link,a.woocommerce-loop-product__link',c);
 const card=source.cloneNode(false);card.className='v94-slide';card.removeAttribute('id');
 const photo=el('div','v94-photo'),img=one('img',source).cloneNode(false);
 img.removeAttribute('id');img.loading=i?'lazy':'eager';img.alt='';if(!i)img.fetchPriority='high';
 photo.append(img);
 const text=el('div','v94-caption'),title=one('.woocommerce-loop-product__title',source).textContent.trim();
 text.append(el('span','v94-kicker',sun?'پیشنهاد ویژه':gallery?'از مجموعهٔ منتخب':'انتخاب امروز'),el('h2','',title));
 const price=one('.price ins .amount',c)||one('.price .amount',c);
 if(price)text.append(el('strong','v94-cost',price.textContent.trim()));
 text.append(el('span','v94-link','دیدن محصول  ←'));
 card.append(text,photo);slides.push(card);deck.append(card);
 const dot=el('button','v94-dot');dot.type='button';dot.setAttribute('aria-label',title);dot.onclick=()=>show(i);dots.push(dot);controls.append(dot);
 });
 frame.append(deck);if(cards.length>1)frame.append(controls);show(0);
 let start;
 deck.addEventListener('touchstart',e=>{start=e.touches[0]},{passive:true});
 deck.addEventListener('touchend',e=>{if(!start)return;const t=e.changedTouches[0],x=t.clientX-start.clientX;if(Math.abs(x)>Math.max(45,Math.abs(t.clientY-start.clientY)))show((index+(x>0?1:-1)+cards.length)%cards.length);start=null},{passive:true});
 const fb=one('.hero-fb',hero);
 if(fb&&one('h2',fb)?.textContent.trim()==='استایل خودت را پیدا کن'&&one('p',fb)?.textContent.trim()==='لباس زنانه، اکسسوری و گجت‌های منتخب؛ با ارسال سریع و ضمانت اصالت کالا.'&&!one('.hero-main.is-gold',hero)){
  const row=one('.row',fb);if(row){row.className='v94-links';frame.append(row)}
  hero.replaceWith(frame)
 }else hero.after(frame);
 const cats=one('.cats',home);
 if(cats&&!sun&&cats.parentElement===home){
 if(gallery)frame.before(cats);
 else {const grid=el('div','wrap v94-grid');frame.before(grid);grid.append(frame,cats)}
 }
 }
 }
 const galleryBox=one('.single-product .woocommerce-product-gallery');
 if(galleryBox&&!one('.v94-counter',galleryBox)){
 const thumbs=all('.flex-control-thumbs img',galleryBox);
 if(thumbs.length>1){
 const counter=el('span','v94-counter');galleryBox.append(counter);
 const update=()=>{counter.textContent=(Math.max(0,thumbs.findIndex(t=>t.classList.contains('flex-active')))+1).toLocaleString('fa-IR')+' از '+thumbs.length.toLocaleString('fa-IR')};
 const obs=new MutationObserver(update);thumbs.forEach(t=>obs.observe(t,{attributes:true,attributeFilter:['class']}));update();
 }
 }
 const product=one('.single-product .entry-summary');
 if(product&&!one('.v94-jump',product)){
 if(!sun&&!one('.v94-features',product)){
 const rows=all('table.shop_attributes tr,table.woocommerce-product-attributes tr').slice(0,3);
 const specs=el('dl','v94-features');
 rows.forEach(row=>{
 const name=one('th',row)?.textContent.trim(),value=one('td',row)?.textContent.trim();
 if(!name||!value||value.length>85)return;
 const pair=el('div','');pair.append(el('dt','',name),el('dd','',value));specs.append(pair);
 });
 if(specs.childElementCount)one('form.cart',product)?.before(specs);
 }
 
 const bar=el('nav','v94-jump');
 for(const [selector,label] of [['.woocommerce-tabs','جزئیات'],['.related.products','محصولات مرتبط']]){
 const target=one(selector);if(!target)continue;
 const b=el('button','',label+' ↓');b.type='button';b.onclick=()=>target.scrollIntoView({block:'start'});bar.append(b);
 }
 if(bar.childElementCount)product.append(bar);
 }
}
if(document.readyState==='complete')bazarDesign94();else {document.addEventListener('DOMContentLoaded',bazarDesign94);window.addEventListener('load',bazarDesign94,{once:true})}
