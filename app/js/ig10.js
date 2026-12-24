import {h} from './dom.js'
import {btn,priceBox,clean,format,cents,valid,digits} from './price10.js'
export function panel(title){
 const body=h('div',{class:'p10body'}),d=h('dialog',{class:'pulse10','aria-label':title})
 d.append(h('header',{},h('b',{},title),btn('بستن',()=>d.close())),body)
 d.onclose=()=>d.remove();document.body.append(d);d.showModal();return {body,d}
}
export const field=(title,node)=>h('label',{},title,node)
export const input=(ph,v='')=>h('input',{class:'in',placeholder:ph,value:v,autocomplete:'off'})
export function picker(C,pick,simple=true){
 const {d,body}=panel('انتخاب محصول'),q=input('جستجوی نام محصول'),results=h('div',{});let seq=0
 async function run(page=1){
  const id=++seq;results.textContent='در حال دریافت…'
  try{
   const r=await C.call('/bazar/v1/products',{query:{search:q.value.trim(),status:'publish',page}})
   if(id!==seq||!d.open)return
   const rows=r.items.filter(x=>!simple||x.type==='simple'&&x.stock_status!=='outofstock'&&+x.regular_price>0&&+x.price>0)
   results.replaceChildren(...rows.map(p=>btn(p.name+' • '+format(p.price),()=>{d.close();pick(p)})))
   if(!rows.length)results.textContent='در این صفحه کالای مناسب پیدا نشد.'
   if(page>1)results.append(btn('قبلی',()=>run(page-1)))
   if(page<r.pages)results.append(btn('بعدی',()=>run(page+1)))
  }catch(e){results.textContent=e.message}
 }
 q.onkeydown=e=>{if(e.key==='Enter')run()}
 body.append(q,btn('جستجو',()=>run()),results);run()
}
export function cartTotals(lines,ship){
 const gross=lines.reduce((s,l)=>s+cents(l.base)*l.qty,0),net=lines.reduce((s,l)=>s+cents(l.unit)*l.qty,0)
 if(!Number.isSafeInteger(gross)||!Number.isSafeInteger(net+cents(ship))||gross>9e14)throw Error('مبلغ خارج از محدوده است.')
 return {off:(gross-net)/100,total:(net+cents(ship))/100}
}
export function instagram(C,done,show=false){
 const {body,d}=panel('سفارش اینستاگرام'),route='/bazar/v1/instagram'
 let meta
 async function list(page=1){
  body.textContent='در حال دریافت…'
  try{
   meta=await C.call(route,{query:{page}})
   if(!d.open)return
   if(!show){show=true;return form()}
   body.replaceChildren(btn('＋ سفارش جدید',form),...meta.items.map(o=>btn('#'+o.id+' • '+o.name+' '+o.handle+' • '+format(o.total)+' '+meta.currency+' • '+o.status,()=>{d.close();done(o.id)})))
   if(!meta.items.length)body.append('هنوز سفارشی وجود ندارد.')
   if(page>1)body.append(btn('قبلی',()=>list(page-1)))
   if(page<meta.pages)body.append(btn('بعدی',()=>list(page+1)))
  }catch(e){body.textContent=e.message+' • قالب نسخه ۱۰ و دسترسی مدیریت فروشگاه لازم است.'}
 }
 function form(){
  if(meta.tax){body.textContent='ثبت این نسخه برای فروشگاه دارای مالیات فعال نیست.';return}
  const name=input('نام و نام خانوادگی'),phone=input('موبایل'),handle=input('آیدی اینستاگرام'),address=input('نشانی و کد پستی'),shipping=input('هزینه ارسال','0'),paid=h('input',{type:'checkbox'}),rows=h('div',{}),summary=h('p',{class:'p10result'}),error=h('p',{role:'alert'}),lines=[]
  let token='',last='',busy=false
  const currency=meta.currency
  function redraw(){
   error.textContent=''
   rows.replaceChildren(...lines.map((l,i)=>h('div',{},l.name+' × '+format(l.qty)+' • '+format(cents(l.unit)*l.qty/100),btn('حذف',()=>{lines.splice(i,1);redraw()}))))
   try{
    let ship=clean(shipping.value)||'0'
    if(!valid(ship)||+Number(ship).toFixed(meta.dp)!==+ship)throw Error('مبلغ ارسال را بررسی کنید.')
    let t=cartTotals(lines,ship)
    summary.textContent='تخفیف '+format(t.off)+' • قابل پرداخت '+format(t.total)+' '+currency
    return +ship
   }catch(e){summary.textContent=e.message}
  }
  shipping.inputMode='decimal';shipping.oninput=()=>{shipping.value=format(shipping.value);redraw()}
  function line(x){
   if(lines.some(l=>l.id===x.id)){error.textContent='این کالا در سبد است؛ برای اصلاح، ردیف قبلی را حذف کنید.';return}
   const {body:b,d:pop}=panel(x.name),qty=input('تعداد','1'),info=h('p',{}),v={regular_price:x.regular_price,sale_price:+x.price<+x.regular_price?x.price:''}
   const pricing=priceBox(v,{currency,precision:meta.dp,order10:true},()=>{})
   pricing.querySelector('input').readOnly=true
   b.append(pricing,field('تعداد',qty),info,btn('افزودن به سبد',()=>{
    let n=Number(digits(qty.value)),unit=v.sale_price||v.regular_price
    if(v.priceError||!valid(unit)||+unit<=0||!Number.isInteger(n)||n<1||n>99999||x.manage_stock&&x.stock_quantity!=null&&n>x.stock_quantity){info.textContent='تعداد، موجودی یا قیمت را بررسی کنید.';return}
    lines.push({id:x.id,name:x.name,qty:n,unit,base:x.regular_price,active:x.price});pop.close();redraw()
   }))
  }
  const submit=btn('ثبت در ووکامرس',async()=>{
   if(busy)return
   const ship=redraw()
   if(!lines.length||!name.value.trim()||!(handle.value.trim()||phone.value.trim())||ship===undefined){error.textContent='نام، یک راه تماس، مبلغ ارسال و کالا لازم است.';return}
   const payload={lines,name:name.value.trim(),handle:handle.value.trim(),phone:digits(phone.value).replace(/[\s-]/g,''),address:address.value,shipping:ship,currency,paid:paid.checked}
   if(!confirm(summary.textContent+'\n'+(payload.paid?'دریافت وجه را تأیید می‌کنید؟':'در انتظار بررسی پرداخت')+'\nسفارش واقعی ثبت و موجودی طبق تنظیمات ووکامرس کم می‌شود.'))return
   if(last!==JSON.stringify(payload)){last=JSON.stringify(payload);token=Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')}
   busy=true;body.inert=true;d.oncancel=e=>e.preventDefault();d.querySelector('header button').disabled=true
   try{
    const r=await C.call(route,{method:'POST',body:{...payload,token}})
    const receipt=h('textarea',{readonly:true,rows:7});receipt.value=['سفارش #'+r.id,...lines.map(l=>l.name+' × '+l.qty+' = '+format(l.qty*cents(l.unit)/100)), 'ارسال '+format(ship),summary.textContent].join('\n')
    body.replaceChildren(h('b',{},'سفارش #'+r.id+' ثبت شد. وضعیت پرداخت را در جزئیات بررسی کنید.'),receipt,btn('کپی خلاصه',async()=>{try{await navigator.clipboard.writeText(receipt.value);C.toast('کپی شد')}catch{receipt.select()}}),btn('مشاهده سفارش',()=>{d.close();done(r.id)}))
    d.addEventListener('close',()=>{if(!body.dataset.opened)done()},{once:true})
    body.lastChild.addEventListener('click',()=>body.dataset.opened='1')
   }catch(e){error.textContent=e.message+' • در صورت قطع ارتباط، قبل از ثبت دوباره فهرست را بررسی کنید.'}
   finally{busy=false;body.inert=false;d.oncancel=null;d.querySelector('header button').disabled=false}
  })
  submit.classList.add('main10')
  body.replaceChildren(h('small',{},'ورود دستی • فقط محصولات ساده • واحد '+currency),name,phone,handle,address,btn('＋ افزودن کالا',()=>picker(C,line)),rows,field('هزینه ارسال',shipping),h('label',{},paid,' وجه را دریافت کرده‌ام'),summary,error,submit,btn('سوابق اینستاگرام',()=>{if(!lines.length||confirm('سبد فعلی کنار گذاشته شود؟'))list()}));redraw()
 }
 list()
}
