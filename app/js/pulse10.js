import {h} from './dom.js'
import {btn,format,clean,valid,cents,calc} from './price10.js'
import {instagram,panel,input,picker,field} from './ig10.js'
import {campaigns,finance,customers} from './management.js'
import {icon} from './icons.js'
const post=body=>({method:'POST',body})
const plugin=()=>window.Capacitor?.Plugins?.PulseExport
async function save(blob,name){
 if(plugin()){
  const data=await new Promise((ok,no)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result.split(',')[1]);reader.onerror=no;reader.readAsDataURL(blob)})
  await plugin().save({name,data})
 }else{
  const a=h('a',{href:URL.createObjectURL(blob),download:name});a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
 }
}
export async function studio10(C,p){
 const {body,d}=panel('استودیو محتوا')
 d.classList.add('creator10')
 body.textContent='آماده‌سازی…'
 const frame=h('iframe',{title:'استودیوی پالس'})
 const source={brand:C.siteName,name:p?.name,price:p?.price,currency:'',detail:(p?.short_description||'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim().slice(0,62)}
 try{source.currency=(await C.call('/bazar/v1/products/meta')).currency}catch{source.price=''}
 const url=p?.image?.url
 if(url&&/^https:\/\//.test(url)){
  try{
   const r=await fetch(url,{credentials:'omit',signal:AbortSignal.timeout(8000)})
   const file=await r.blob()
   if(r.ok&&file.size<13000000&&/^image\/(jpeg|png|webp|avif)/.test(file.type))source.photo=URL.createObjectURL(file)
  }catch{}
 }
 if(!d.open){if(source.photo)URL.revokeObjectURL(source.photo);return}
 d.addEventListener('close',()=>{if(source.photo)URL.revokeObjectURL(source.photo)})
 frame.source10=source
 if(plugin())frame.export10=save
 frame.src='creator10.html'
 body.replaceChildren(frame)
}
function store(C,k){
 const key='pulse10:'+C.profile91+':'+k
 return [()=>JSON.parse(localStorage.getItem(key)||'[]'),v=>localStorage.setItem(key,JSON.stringify(v))]
}
export function csv(rows){
 return '\ufeff'+rows.map(r=>r.map(v=>'"'+String(v??'').replace(/^\s*[=+@-]/,"'$&").replace(/"/g,'""')+'"').join(',')).join('\r\n')
}
function calendar(C){
 const {body}=panel('تقویم و تحلیل محتوا'),[read,write]=store(C,'plans')
 const labels=['عنوان','تاریخ و ساعت','قالب','هوک یا یادداشت','بازدید','پاسخ','کلیک','سفارش','مبلغ فروش']
 function edit(i=-1){
  const rows=read(),data=rows[i]||['','','استوری','','0','0','0','0','0']
  const fields=data.map((v,j)=>j===2?h('select',{class:'in'},['استوری','پست','ریلز'].map(x=>h('option',{selected:x===v},x))):input(labels[j],v))
  fields[1].type='datetime-local'
  body.replaceChildren(...fields.map((f,j)=>field(labels[j],f)),btn('ذخیره در این دستگاه',()=>{
   const r=fields.map((f,j)=>j>3?clean(f.value):f.value.trim())
   if(!r[0]||!r[1]||r.slice(4).some((n,j)=>!valid(n)||(j<4&&!Number.isInteger(+n))))return alert('عنوان، زمان یا آمار معتبر نیست.')
   rows[i<0?rows.length:i]=r;write(rows);list()
  }),btn('بازگشت',list))
  if(i>=0)body.append(btn('حذف',()=>{if(confirm('برنامه حذف شود؟')){rows.splice(i,1);write(rows);list()}}))
 }
 function list(){
  const rows=read()
  body.replaceChildren(h('small',{},'ثبت دستی روی این دستگاه • تاریخ میلادی • انتشار خودکار انجام نمی‌شود.'),btn('＋ برنامه جدید',()=>edit()),...rows.map((r,i)=>({r,i})).sort((a,b)=>a.r[1].localeCompare(b.r[1])).map(({r,i})=>btn(r[1].replace('T',' ')+' • '+r[2]+' • '+r[0]+(+r[4]?' | کلیک '+format((100*r[6]/r[4]).toFixed(1))+'٪ • سفارش '+format((100*r[7]/r[4]).toFixed(1))+'٪ نسبت به بازدید':''),()=>edit(i))))
  if(rows.length)body.append(btn('خروجی CSV',()=>save(new Blob([csv([labels,...rows])],{type:'text/csv'}),'Pulse-Calendar.csv').catch(e=>alert(e.message))))
 }
 list()
}
async function target(C){
 const {body}=panel('هدف فروش ۷ روز اخیر'),[get,set]=store(C,'goal')
 try{
  const r=await C.call('/bazar/v1/orders/stats'),n=input('هدف',get()[0]||''),out=h('div',{class:'p10result'})
  const refresh=()=>{const v=clean(n.value);out.textContent=valid(v)&&+v?format((100*r.week.revenue/v).toFixed(1))+'٪ تحقق • باقی‌مانده '+format(Math.max(0,+v-r.week.revenue).toFixed(2)):'هدف مثبت وارد کنید.'}
  n.oninput=refresh
  body.append('فروش '+format(r.week.revenue)+' '+r.currency,field('هدف • '+r.currency,n),out,btn('ذخیره روی دستگاه',()=>{let v=clean(n.value);if(valid(v)&&+v){set([v]);out.append(' • ذخیره شد')}}));refresh()
 }catch(e){body.textContent=e.message}
}
function offers(C){
 const {body}=panel('پیشنهاد فروش و پک ترکیبی'),[read,save]=store(C,'offers')
 let selected=[]
 function start(){
  const opts=read()
  body.replaceChildren(btn('ساخت پیشنهاد',()=>{selected=[];select()}),h('small',{},'پیش‌نویس محلی است. تخفیف در فروشگاه اعمال نمی‌شود.'),...opts.map((t,i)=>btn(t.slice(0,66),()=>view(t,i))))
 }
 function view(t,i){
  const f=h('textarea',{class:'in',rows:6},t)
  body.replaceChildren(f,btn('کپی متن',async()=>{try{await navigator.clipboard.writeText(f.value);C.toast('کپی شد')}catch{f.select()}}),btn('ذخیره متن',()=>{let l=read();l[i??l.length]=f.value;save(l);start()}),btn('بازگشت',start))
  if(i!=null)body.append(btn('حذف',()=>{if(confirm('حذف شود؟')){let a=read();a.splice(i,1);save(a);start()}}))
 }
 function select(){picker(C,async p=>{
  try{
   if(selected.some(x=>x.id===p.id))return alert('محصول تکراری است.')
   const item=await C.call('/bazar/v1/products/'+p.id)
   selected.push(item);draw()
  }catch(e){alert(e.message)}
 })}
 function draw(){
  const rate=input('درصد تخفیف','10'),fee=input('هزینه اضافه','0'),hours=input('مدت اعتبار به ساعت','24'),out=h('div',{class:'p10result'})
  const costs=selected.map(p=>input('قیمت خرید',p.terms10?.cost||''))
  const update=()=>{
   try{
    if(![rate,fee,...costs].every(f=>valid(clean(f.value)))||!valid(clean(hours.value))||!+clean(hours.value))throw Error('مبلغ، مدت و درصد را تکمیل کنید.')
    let total=0,gross=0,base=0
    selected.forEach((p,i)=>{
     let x=calc({auto:true,rate:clean(rate.value),regular_price:p.regular_price})
     let unit=cents(x.sale_price||x.regular_price)
     if(unit<cents(clean(costs[i].value))+cents(p.terms10?.wanted||0))throw Error('پیشنهاد زیر بهای خرید یا سود هدف است.')
     total+=unit;gross+=unit-cents(clean(costs[i].value));base+=cents(p.price)
    })
    let profit=gross-cents(clean(fee.value))
    if(total>base)throw Error('پیشنهاد گران‌تر از قیمت فعلی سایت است.')
    if(profit<0)throw Error('پیشنهاد زیان‌ده است.')
    out.textContent='مبلغ '+format(total/100)+' • سود برآوردی '+format(profit/100)
    return total
   }catch(e){out.textContent=e.message}
  }
  for(const f of [rate,fee,hours,...costs])f.oninput=update
  body.replaceChildren(...selected.map((p,i)=>field(p.name+' • خرید',costs[i])),field('درصد تخفیف روی قیمت اصلی',rate),field('سایر هزینه‌ها',fee),field('اعتبار به ساعت',hours),out,btn('آماده کردن متن',async()=>{
   let total=update();if(!total)return
   try{const meta=await C.call('/bazar/v1/products/meta');view(selected.map(p=>p.name).join(' + ')+' با قیمت '+format(total/100)+' '+meta.currency+' تا '+format(hours.value)+' ساعت آینده')}catch(e){alert(e.message)}
  }),btn('بازگشت',start))
  if(selected.length===1)body.append(btn('افزودن کالای مکمل',select))
  update()
 }
 start()
}
export function pulse10(C){
 const actions=[
 ['image','استودیو محتوا',()=>picker(C,p=>studio10(C,p),false)],
 ['bag','سفارش اینستاگرام',()=>instagram(C,id=>C.go('orders',{id}))],
 ['clock','تقویم و تحلیل',()=>calendar(C)],['trend','هدف فروش',()=>target(C)],
 ['tag','پیشنهاد و پک',()=>offers(C)],['chart','مسیر خرید',()=>C.go('stats')],
 ['card','سود و هزینه',()=>finance(C)],['chat','مشتریان',()=>customers(C)],
 ['wand','کمپین و اعتبار',()=>campaigns(C)],['box','ابزار انبار و سبد',()=>import('./office8.js').then(m=>m.office8(C))],
 ['palette','پوسته‌ها',()=>C.tools9('build')],['store','گردونه',()=>C.tools9('prizes')]
 ]
 const list=a=>a.map(([ic,title,fn])=>h('button',{type:'button',onclick:fn},icon(ic,23),title))
 return h('section',{class:'pulsegrid'},h('div',{},list(actions.slice(0,4))),h('details',{},h('summary',{},'رشد فروش و ابزارهای بیشتر'),h('div',{},list(actions.slice(4)))))
}
