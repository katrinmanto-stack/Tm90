import {h} from './dom.js'
import {panel,input} from './ig10.js'
import {btn,format,clean} from './price10.js'
export async function group10(C,stock,refresh){
 const {d,body}=panel(stock?'افزایش موجودی کمتر از ۴':'تکمیل سفارش‌های در حال انجام')
 async function load(page){
  body.textContent='در حال دریافت…'
  try{
   const r=await C.call(stock?'/bazar/v1/products':'/bazar/v1/orders',{query:stock?{page,stock_below:4}:{page,status:'processing'}})
   const rows=r.items.filter(p=>stock?p.type==='simple'&&p.manage_stock:p.status==='processing'&&p.paid)
   const state=rows.map(p=>({p,el:stock?input('تعداد افزوده','0'):h('input',{type:'checkbox'})}))
   body.replaceChildren(h('small',{},stock?'تعداد اضافه‌شده به موجودی هر کالا را بنویسید.':'فقط سفارش‌های پرداخت‌شده‌ای را انتخاب کنید که تحویل داده‌اید.'))
   if(!rows.length)body.append('موردی در این صفحه نیست.')
   if(rows.length){
    body.append(...state.map(({el,p})=>h('label',{class:'row10'},el,stock?p.name+' • '+format(p.stock_quantity):'#'+p.number+' • '+p.customer)))
    body.append(btn(stock?'افزودن ۱۰ عدد به هر ردیف':'انتخاب همه',()=>state.forEach(({el})=>stock?el.value='10':el.checked=true)),btn('پاک کردن انتخاب‌ها',()=>state.forEach(({el})=>stock?el.value='0':el.checked=false)),btn('ثبت تغییرات',async()=>{
     let todo=state.filter(({el})=>stock?Number(clean(el.value))!==0:el.checked)
     if(!todo.length)return
     if(stock&&todo.some(({el})=>!/^\d{1,6}$/.test(clean(el.value))))return alert('تعداد صحیح و مثبت وارد کنید.')
     if(!confirm((stock?'افزایش واقعی موجودی':'تکمیل واقعی سفارش و اجرای اعلان‌های ووکامرس')+' برای '+todo.length+' مورد؟ بازگشت خودکار ندارد.'))return
     body.inert=true;d.oncancel=e=>e.preventDefault();d.querySelector('header button').disabled=true
     let count=0,errors=[]
     for(let {p,el} of todo){
      try{
       const route=(stock?'/bazar/v1/office/stock/':'/bazar/v1/orders/')+p.id
       const current=await C.call(route)
       if(stock?current.qty!==p.stock_quantity:current.status!=='processing'||!current.paid)throw Error('وضعیت تغییر کرده است')
       await C.call(route,{method:'POST',body:stock?{revision:current.revision,qty:current.qty,cost:current.cost,supplier:current.supplier,reason:'شارژ گروهی',delta:Number(clean(el.value))}:{status:'completed',expected10:'processing'}})
       count++
      }catch(e){errors.push(h('p',{},'#'+p.id+' '+e.message))}
     }
     body.inert=false;d.oncancel=null;d.querySelector('header button').disabled=false
     body.replaceChildren('تعداد ثبت تأییدشده '+format(count),...errors)
     refresh()
    }))
   }
   if(page>1)body.append(btn('صفحه قبل',()=>load(page-1)))
   if(page<r.pages)body.append(btn('صفحه بعد',()=>load(page+1)))
  }catch(e){body.textContent=e.message}
 }
 await load(1)
}
