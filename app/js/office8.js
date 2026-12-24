import {h} from './dom.js';
import {removeBg} from './matting.js';
const button=(s,onclick)=>h('button',{class:'btn',type:'button',onclick},s);
const text=s=>h('p',{class:'help'},s);
const input=(s,t='text')=>h('input',{type:t,class:'in','aria-label':s,placeholder:s});
const digits=s=>s.replace(/[۰-۹٠-٩]/g,x=>x.charCodeAt(0)%16).replace(/[,٬ ]/g,'');
const num=n=>(+n).toLocaleString('fa-IR');
export function converted(unit,rate,percent){
 if(![unit,rate,percent].every(Number.isFinite)||unit<=0||rate<=0||percent<0||percent>1000)return 0;
 const v=Math.round(unit*rate*(1+percent/100));return Number.isSafeInteger(v)?v:0;
}
export function office8(C){
 const body=h('div',{class:'ops-body'}),status=h('p',{role:'status'});
 const d=h('dialog',{class:'change-review ops'},h('div',{class:'sheet-h'},h('h2',{},'ابزارهای فروشگاه'),button('بستن',()=>d.close())),status,body);
 const route='/bazar/v1/office/',urls=[],basket=new Map();
 let seq=0,stream,token=crypto.randomUUID?.()||String(Date.now()),saving=false;
 const stop=()=>{stream?.getTracks().forEach(t=>t.stop());stream=null};
 const clear=()=>{stop();urls.splice(0).forEach(u=>URL.revokeObjectURL(u));status.textContent='';seq++};
 d.onclose=()=>{clear();d.remove()};document.body.append(d);d.showModal();
 const call=async(fn,cb)=>{
  const current=++seq;status.textContent='در حال پردازش…';
  try{const data=await fn();if(current===seq){status.textContent='';cb(data)}}
  catch(e){if(current===seq)status.textContent=e.message}
 };
 const post=(path,b)=>C.call(route+path,{method:'POST',body:b});
 function home(){
  clear();body.replaceChildren(button('کالاها، بارکد و حاشیه سود',()=>catalog()),button('سبدهای دارای یادآوری',reminders),button('سفارش تلفنی ('+num(basket.size)+')',order),button('تأمین‌کنندگان و حساب اشخاص',partners),button('حذف گروهی پس‌زمینه',batch),button('طراحی بنر با پیشنهاد متن',banner),C.siteUrl&&/^https:\/\//.test(C.siteUrl)?h('a',{class:'btn',href:C.siteUrl.replace(/\/$/,'')+'/wp-admin/users.php',target:'_blank',rel:'noopener'},'مدیریت دسترسی در وردپرس'):null);
 }
 const back=()=>button('بازگشت',home);
 function reminders(){
  clear();body.replaceChildren(back());
  call(()=>C.call(route+'reminders'),r=>body.append(text('فقط سبدهای اعضایی که یادآوری خواسته‌اند، در زمان درخواست'),...r.rows.map(x=>h('section',{},x.time+' · '+num(x.count)+' عدد · '+num(x.sum)+' '+x.currency)),...(!r.rows.length?[text('درخواستی وجود ندارد.')]:[])));
 }
 const sku=input('کد کالا یا بارکد');
 let ranking='';
 function catalog(page=1){
  clear();
  const rows=h('div'),video=h('video',{playsinline:true,muted:true,hidden:true,style:{width:'100%'}});
  const scan=async()=>{
   if(!window.BarcodeDetector||!navigator.mediaDevices)return status.textContent='اسکن پشتیبانی نمی‌شود. کد را بنویسید.';
   stop();const s=seq;
   try{
    const det=new BarcodeDetector();
    const source=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}});
    if(s!==seq){source.getTracks().forEach(t=>t.stop());return}
    stream=source;video.srcObject=source;video.hidden=false;await video.play();
    while(stream===source&&s===seq){
     const result=await det.detect(video);
     if(stream!==source)return;
     if(result.length){sku.value=result[0].rawValue;stop();catalog();break}
     await new Promise(r=>setTimeout(r,240));
    }
   }catch{stop();status.textContent='دوربین یا خواندن کد در دسترس نیست.'}
  };
  body.replaceChildren(back(),sku,h('div',{class:'ops-nav'},button('جستجو',()=>catalog()),button('اسکن',scan),button('همه',()=>{sku.value='';catalog()}),button('سفارش تلفنی',order)),video,rows);
  call(()=>C.call(route+'catalog8',{query:{page,sku:sku.value.trim(),sort:ranking}}),data=>{
   const draw=()=>rows.replaceChildren(text('صفحه '+num(page)+' از '+num(data.pages)+' • مرتب‌سازی روی کل فهرست • '+data.currency),
    ...data.rows.map(x=>h('section',{},h('b',{},x.name),text('#'+x.id+' • '+x.sku+' • فروش '+num(x.sold)+' عدد • '+num(x.price)),text((x.supplier||'')+' • حاشیه ناخالص '+(x.margin==null?'نامشخص':num(x.margin)+'٪'+(x.margin<15?' ⚠ کمتر از ۱۵ درصد':''))),
    x.simple?button('افزودن به سفارش',()=>{basket.set(x.id,{...x,qty:(basket.get(x.id)?.qty||0)+1});status.textContent='به فهرست اضافه شد'}):null,x.simple?button('قیمت ارزی',()=>fx(x)):null)),
    h('div',{class:'ops-nav'},page>1?button('قبلی',()=>catalog(page-1)):null,page<data.pages?button('بعدی',()=>catalog(page+1)):null));
   const sort=dir=>{ranking=dir===-1?'high':'low';catalog(1)};
   rows.before(h('div',{class:'ops-nav'},button('پرفروش',()=>sort(-1)),button('کم‌فروش',()=>sort(1))));draw();
  });
 }
 function fx(x){
  clear();const unit=input('بهای ارزی','number'),rate=input('نرخ تبدیل به واحد فروشگاه','number'),pct=input('درصد افزایش','number'),result=text('');
  const total=()=>converted(+unit.value,+rate.value,+pct.value);
  for(const a of [unit,rate,pct])a.oninput=()=>result.textContent='قیمت پیشنهادی '+num(total());
  body.replaceChildren(back(),text(x.name),unit,rate,pct,result,button('ثبت قیمت عادی کالای ساده',()=>{
   const price=total();if(!price)return status.textContent='مبالغ را بررسی کنید';
   call(async()=>{
    const url='/bazar/v1/products/'+x.id;
    const p=await C.call(url);
    if(p.type!=='simple'||!confirm('قیمت عادی '+p.name+' از '+num(p.regular_price)+' به '+num(price)+' تغییر کند؟'))return false;
    return C.call(url+'/price',{method:'POST',body:{price:String(price),expected:String(p.regular_price)}})
   },ok=>{if(ok)catalog()});
  }));
 }
 const name=input('نام مشتری'),phone=input('تلفن','tel'),address=input('نشانی');
 function order(){
  clear();body.replaceChildren(back(),button('انتخاب کالا',()=>catalog()),...Array.from(basket.values(),x=>h('section',{},text(x.name+' × '+num(x.qty)+' · '+num(x.price*x.qty)),button('+',()=>{x.qty++;order()}),button('−',()=>{if(--x.qty<=0)basket.delete(x.id);order()}))),
   name,phone,address,text('فقط کالای ساده. سفارش مهمان در انتظار پرداخت ثبت می‌شود. مالیات، ارسال، نشانی کامل و موجودی را پیش از دریافت وجه کنترل کنید.'),
   button('ثبت سفارش تلفنی',async()=>{
    if(saving||!basket.size)return;
    saving=true;
    try{
     const data={name:name.value,phone:digits(phone.value),address:address.value,token,items:Array.from(basket.values(),({id,qty,price})=>({id,qty,price}))};
     const signature=JSON.stringify([...basket.values()]);
     const old=seq;
     const q=await post('telephone',{...data,preview:true});
     if(!d.open||old!==seq||signature!==JSON.stringify([...basket.values()])||data.name!==name.value||data.phone!==digits(phone.value)||data.address!==address.value)return;
     const lines=q.lines.map(l=>basket.get(l.id).name+' × '+num(l.qty)+' = '+num(l.total));
     if(!confirm(lines.join('\n')+'\nجمع کالا پس از تخفیف و پیش از مالیات و ارسال '+num(q.subtotal)+' '+q.currency+'\nسفارش ثبت شود؟'))return;
     const r=await post('telephone',{...data,stamp:q.stamp});
     basket.clear();token=String(Date.now());name.value=phone.value=address.value='';if(d.open){home();status.textContent='سفارش شماره '+r.number+' ثبت شد'}
    }catch(e){status.textContent=e.message}finally{saving=false}
   }));
 }
 function partners(){
  clear();const title=input('نام طرف حساب'),amount=input('مبلغ'),note=input('شرح یا راه تماس');
  const kinds={supplier:'معرفی تأمین‌کننده',debit:'طلب فروشگاه',credit:'بدهی فروشگاه'};
  const kind=h('select',{class:'in'},Object.entries(kinds).map(([v,l])=>h('option',{value:v},l)));
  const show=data=>body.replaceChildren(back(),title,kind,amount,note,button('ثبت ردیف',async e=>{
   if(!confirm('ردیف در دفتر اشخاص ثبت شود؟'))return;
   e.currentTarget.disabled=true;await call(()=>post('partners',{name:title.value,kind:kind.value,amount:digits(amount.value),note:note.value}),show);
   if(d.open&&body.contains(title))body.querySelectorAll('button').forEach(b=>b.disabled=false)
  }),text('۱۰۰ ردیف اخیر • '+data.currency+' • در صورت قطع ارتباط ابتدا فهرست را بازخوانی کنید.'),
  ...data.rows.map(r=>h('section',{},r.name+' · '+kinds[r.kind]+' '+num(r.amount),text(r.date+' '+r.note))));
  body.replaceChildren(back());call(()=>C.call(route+'partners'),show)
 }
 function download(canvas,name,where){
  canvas.toBlob(blob=>{if(!blob||!d.open||!where.isConnected)return;const url=URL.createObjectURL(blob);urls.push(url);where.append(h('a',{href:url,download:name,class:'btn'},'ذخیره '+name))});
 }
 async function matte(pixels,w,h){
  let worker;
  try{
   worker=new Worker(new URL('./matte-worker.js',import.meta.url),{type:'module'});
   return await new Promise((resolve,reject)=>{
    worker.onmessage=e=>resolve(e.data);worker.onerror=worker.onmessageerror=reject;
    worker.postMessage({pixels,w,h});
   });
  }catch{return removeBg(pixels,w,h).data}
  finally{worker?.terminate()}
 }
 function batch(){
  clear();const picker=h('input',{type:'file',multiple:true,accept:'image/jpeg,image/png,image/webp'}),out=h('div');
  body.replaceChildren(back(),text('تا ۱۲ عکس با پس‌زمینه ساده، خروجی PNG حداکثر ۱۲۰۰ پیکسل'),picker,out);
  picker.onchange=async()=>{
   clear();const s=seq;out.replaceChildren();
   for(const f of [...picker.files].slice(0,12)){
    try{
     const img=await createImageBitmap(f);if(seq!==s){img.close();return}
     const k=Math.min(1,1200/Math.max(img.width,img.height)),c=elCanvas(Math.max(1,Math.round(img.width*k)),Math.max(1,Math.round(img.height*k))),ctx=c.getContext('2d');
     try{ctx.drawImage(img,0,0,c.width,c.height)}finally{img.close()}
     const pix=ctx.getImageData(0,0,c.width,c.height);
     pix.data.set(await matte(pix.data,c.width,c.height));if(seq!==s)return;
     ctx.putImageData(pix,0,0);
     const thumb=elCanvas(160,160),scale=160/Math.max(c.width,c.height);
     thumb.getContext('2d').drawImage(c,0,0,c.width*scale,c.height*scale);
     const blob=await new Promise(r=>c.toBlob(r));c.width=c.height=0;
     if(seq!==s||!d.open)return;if(!blob)throw Error();
     const url=URL.createObjectURL(blob);urls.push(url);
     out.append(h('div',{},thumb,h('a',{href:url,download:f.name+'.png',class:'btn'},'ذخیره '+f.name+'.png')))
    }catch{if(seq!==s)return;out.append(text('خطا در '+f.name))}
   }
  };
 }
 function elCanvas(w,hg){const c=h('canvas',{width:w,height:hg,style:{maxWidth:'100%'}});return c}
 function banner(){
  clear();const title=input('عنوان'),sub=input('متن کوتاه یا مشخصات'),picker=h('input',{type:'file',accept:'image/*'}),c=elCanvas(1600,900),out=h('div');
  body.replaceChildren(back(),title,sub,picker,button('پیشنهاد متن هوش مصنوعی',()=>{
   if(confirm('عنوان و مشخصات برای پیشنهاد متن ارسال شود؟'))call(()=>post('assistant',{name:title.value,facts:sub.value,tone:'friendly'}),v=>{title.value=v.seo_title;sub.value=v.seo_desc})
  }),button('ساخت بنر',async()=>{
   try{
    const ctx=c.getContext('2d');ctx.fillStyle='#141938';ctx.fillRect(0,0,1600,900);
    if(picker.files[0]){const img=await createImageBitmap(picker.files[0]);const k=Math.min(600/img.width,760/img.height);ctx.drawImage(img,360-img.width*k/2,450-img.height*k/2,img.width*k,img.height*k);img.close()}
    ctx.direction='rtl';ctx.textAlign='right';ctx.fillStyle='#ffc24e';ctx.font='bold 72px Vazirmatn,sans-serif';ctx.fillText(title.value,1510,350,770);
    ctx.fillStyle='white';ctx.font='40px Vazirmatn,sans-serif';
    const words=sub.value.split(' ');let line='',y=460;
    for(const word of words){if(ctx.measureText(line+' '+word).width>740){ctx.fillText(line,1510,y,740);y+=65;line=''}line+=word+' '}
    if(y>820)return status.textContent='متن را کوتاه‌تر کنید';
    ctx.fillText(line,1510,y,740);out.replaceChildren();download(c,'banner.png',out)
   }catch{status.textContent='عکس قابل خواندن نیست.'}
  }),c,out);
 }
 home();
}
