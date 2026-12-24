import {h} from './dom.js';
const btn=(text,onclick)=>h('button',{class:'btn',type:'button',onclick},text);
const note=text=>h('p',{class:'help'},text);
const fa=n=>Number(n).toLocaleString('fa-IR');
export function summary93(rows){
 return [rows.length,new Set(rows.map(r=>r.phone)).size,rows.reduce((s,r)=>s+Number(r.n),0)];
}
export function festival93(C){
 const path='/bazar/v1/festival93';
 const box=h('div',{class:'ops-body',style:{display:'grid',gap:'12px',minWidth:'0'}});
 const root=h('dialog',{class:'change-review ops','aria-label':'جشنواره'},
  h('div',{class:'sheet-h'},h('h2',{},'جشنواره و گردونه'),btn('بستن',()=>root.close())),box);
 document.body.append(root);root.showModal();
 root.onclose=()=>root.remove();
 let busy=false;
 async function load(payload,archive=''){
   if(busy)return;
   busy=true;box.replaceChildren(note('در حال بررسی…'));
   try{
     if(payload)await C.call(path,{method:'POST',body:payload});
     const data=await C.call(path,archive?{query:{archive}}:{});
     if(root.open)render(data,archive);
   }catch(err){box.replaceChildren(note(err.message),btn('تازه‌سازی گزارش',()=>load()))}
   finally{busy=false}
 }
 function render({event:e,now,zone,currency,sms,wheel:w,history},archive){
   const date=t=>new Date(t*1000).toLocaleString('fa-IR',{timeZone:'UTC',hour12:false})+' UTC';
   const send=(op,label,more={})=>{if(window.confirm(label))load({...more,id:e.id||'',op})};
   const section=(title,items)=>h('details',{},h('summary',{},title),items);
   const report=(title,list,format)=>{
     const body=h('div',{});let i=0;
     const more=btn('ادامه',()=>{
       body.append(...list.slice(i,i+40).map(r=>note(format(r))));i+=40;more.hidden=i>=list.length;
     });
     more.click();return section(title,[body,more]);
   };
   box.replaceChildren(btn('تازه‌سازی',()=>load()),note('پیامک کاوه‌نگار · '+(sms?'تنظیم شده':'نیازمند تنظیم کلید و خط ارسال')));
   box.append(btn('ویرایش جایزه‌ها و شانس‌ها',()=>{root.close();C.tools9('prizes')}));
   if(Object.keys(history).length)box.append(section('بایگانی جشنواره‌ها',Object.entries(history).reverse().map(([id,title])=>btn(title,()=>load(null,id)))));
   if(archive)box.append(btn('مشاهده دوره جاری',()=>load()));
   if(e.id){
     const rows=e.rows||[],[orders,people,total]=summary93(rows);
     const phase=e.published?'منتشر شده':e.drawn?'منتظر انتشار':now>e.end?'پایان یافته':now<e.start?'زمان‌بندی شده':'در حال اجرا';
     box.append(h('h3',{},e.title+' · '+phase),note(e.prize+' · هر '+fa(e.step)+' '+e.currency+' یک شانس'),
       note(date(e.start)+' — '+date(e.end)),note(fa(e.main)+' برنده و '+fa(e.extra)+' ذخیره'),
       note(fa(orders)+' سفارش · '+fa(people)+' شماره · '+fa(total)+' شانس'),
       report('فهرست سفارش‌ها و شانس‌ها',rows,r=>'#'+r.order+' · '+r.phone+' · '+fa(r.sum)+' '+e.currency+' · '+fa(r.n)+' شانس'));
     if(now<e.start)box.append(btn('لغو برنامه',()=>send('cancel','این جشنواره لغو شود؟')));
     if(!e.drawn&&now>e.end)box.append(btn('قرعه‌کشی',()=>send('draw','قرعه‌کشی فقط یک بار انجام می‌شود. حتی فهرست خالی هم نهایی می‌شود. ادامه می‌دهید؟')));
     if(e.drawn){
       const screen=h('div',{style:{background:'linear-gradient(125deg,#201833,#47315c)',color:'#ffdc81',padding:'20px',borderRadius:'18px',textAlign:'center',lineHeight:'2'}});
       const reveal=()=>{
         const picks=e.published?e.winners:e.picks;
         screen.replaceChildren(h('strong',{},e.published?'نتایج نهایی':'نتایج اولیه'));
         if(!picks.length)screen.append(note('شرکت‌کننده واجد شرایطی نبود.'));
         picks.forEach((r,i)=>{
           const line=h('div',{},(i<e.main?'برنده ':'ذخیره '),h('bdi',{dir:'ltr'},r.phone.slice(0,4)+'••••'+r.phone.slice(-3)+' · '+r.ticket));
           screen.append(line);
           if(!matchMedia('(prefers-reduced-motion: reduce)').matches)line.animate?.([{opacity:0,transform:'translateY(12px)'},{opacity:1,transform:'none'}],{duration:650,delay:Math.min(i*550,4500),fill:'both'});
         });
       };
       box.append(screen,btn('بازپخش اعلام نتیجه',reveal));reveal();
       box.append(section('فهرست اولیه و ذخیره‌ها · '+date(e.drawn),e.picks.map((r,i)=>note((i<e.main?'برنده ':'ذخیره ')+r.phone+' · '+r.ticket))));
       if(!e.published)box.append(btn('انتشار نتایج',()=>send('publish','پس از بررسی مجدد سفارش‌ها و جایگزینی ذخیره‌ها، نتیجه عمومی شود؟')));
       else{
         box.append(note('انتشار · '+date(e.published)),...e.winners.map(r=>note(r.phone+' · '+r.ticket+' · '+(e.sms[r.ticket]||'ارسال نشده'))));
         const pending=e.winners.find(r=>!e.sms[r.ticket]);
         if(!archive&&pending&&sms)box.append(btn('پیامک برنده بعدی',()=>send('sms','ارسال پیامک به '+pending.phone+' تأیید می‌شود؟',{ticket:pending.ticket})));
       }
     }
   }
   if(!archive&&(!e.id||e.published)){
     const fields={};
     function input(name,label,type='text',value='',min=1){
       fields[name]=h('input',{type,value,required:true,min:type==='number'?min:null,max:type==='number'&&name!=='step'?50:null,
        style:{width:'100%',padding:'10px',borderRadius:'10px',border:'1px solid #9998',background:'transparent',color:'inherit',font:'inherit'}});
       return h('label',{},label,fields[name]);
     }
     box.append(h('form',{style:{display:'grid',gap:'10px'},onsubmit:ev=>{
       ev.preventDefault();send('start','زمان و قواعد بعد از شروع قفل می‌شود. جشنواره جدید جایگزین نمایش دوره قبلی شود؟',Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.value])));
     }},h('h3',{},'جشنواره جدید'),note('تاریخ میلادی به وقت فروشگاه · '+zone),input('title','عنوان'),input('prize','جایزه برای هر برنده'),
       input('start','شروع','datetime-local'),input('end','پایان','datetime-local'),
       input('step','مبلغ هر شانس در یک سفارش · '+currency,'number',currency==='IRR'?5000000:currency==='IRT'?500000:''),
       input('main','برنده','number',1),input('extra','ذخیره','number',1,0),h('button',{class:'btn'},'ثبت جشنواره')));
   }
   box.append(h('h3',{},'گردونه · '+(w.active?'فعال':'غیرفعال')),note(fa(w.total||0)+' بار چرخش'),
     ...w.ps.map(p=>note(p.label+' · ثبت '+fa(p.used||0)+' از '+(p.cap?fa(p.cap):'نامحدود')+' · وزن '+fa(p.weight))),
     report('۱۰۰ نتیجه اخیر',w.recent||[],r=>date(r.stamp)+' · '+r.phone+' · '+r.label),
     btn('تنظیمات گردونه در بخش تعامل',()=>{root.close();C.tools9('wheel')}));
 }
 load();
}
