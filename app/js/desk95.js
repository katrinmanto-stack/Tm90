import {h} from './dom.js';
import {icon} from './icons.js';
import {customers,performancePanel,finance,campaigns} from './management.js';
const fa=n=>Number(n).toLocaleString('fa-IR');
const btn=(label,fn,cls='btn ghost')=>h('button',{type:'button',class:cls,onclick:fn},label);
const group=(...children)=>h('div',{class:'ops-nav'},...children);
const note=s=>h('p',{class:'help'},s);
const post=body=>({method:'POST',body});
export function norm95(s){return String(s??'').replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[‌\s]+/g,'').toLowerCase()}
export function readPins(key,actions){
 try{const a=JSON.parse(localStorage.getItem(key));if(Array.isArray(a))return [...new Set(a)].filter(id=>actions.some(x=>x[0]===id)).slice(0,4)}catch{}
 return ['new','orders','design','reviews'];
}
function sheet(title){
 const body=h('div',{class:'ops-body list95'});
 const d=h('dialog',{class:'change-review ops desk95','aria-label':title},h('div',{class:'sheet-h'},h('h2',{},title),btn('بستن',()=>d.close())),body);
 d.onclose=()=>d.remove();document.body.append(d);d.showModal();return {d,body};
}
export function manager95(C,kind){
 const cats=kind==='cats',url='/bazar/v1/'+(cats?'categories':'reviews');
 const {d,body}=sheet(cats?'دسته‌بندی محصولات':'دیدگاه‌های محصولات');
 let page=1,status='hold',busy=false;
 const msg=h('div',{role:'status',class:'help'}),out=h('div',{class:'list95'});body.append(msg,out);
 async function send(path,payload,question){
  if(busy||!confirm(question))return;
  busy=true;msg.textContent='در حال ثبت…';
  try{await C.call(path,post(payload));if(cats)C.resetCats();C.toast('ذخیره شد','ok');busy=false;if(d.open)await load()}
  catch(e){busy=false;msg.textContent=e.message;body.scrollTop=0}
 }
 function edit(items,item={}){
  const name=h('input',{class:'in',required:true,maxlength:80,value:item.name||'',placeholder:'نام دسته'});
  const parent=h('select',{class:'in'},h('option',{value:0},'بدون والد'),items.filter(x=>x.id!==item.id).map(x=>h('option',{value:x.id,selected:x.id===item.parent},'— '.repeat(x.depth)+x.name)));
  const desc=h('textarea',{class:'in',maxlength:500,rows:4},item.description||'');
  out.replaceChildren(h('form',{class:'list95',onsubmit:e=>{
   e.preventDefault();if(!name.value.trim())return;
   const data={name:name.value.trim(),parent:Number(parent.value)};
   if(desc.value!==(item.description||''))data.description=desc.value;
   send(url+(item.id?'/'+item.id:''),data,'دسته «'+data.name+'» ذخیره شود؟')
  }},h('label',{},'نام دسته',name),h('label',{},'دسته مادر',parent),h('label',{},'توضیحات',desc),
  group(h('button',{type:'submit',class:'btn primary'},'ذخیره'),btn('انصراف',()=>categories(items)))));
  name.focus();
 }
 function categories(items){
  const input=h('input',{class:'in',placeholder:'جست‌وجوی دسته',type:'search'}),list=h('div',{class:'list95'});
  function show(){
   const matches=items.filter(x=>norm95(x.name).includes(norm95(input.value)));
   list.replaceChildren(...matches.map(x=>btn('— '.repeat(x.depth)+x.name+' · '+fa(x.count)+' کالا',()=>edit(items,x),'cat95')));
   if(!matches.length)list.append(note('دسته‌ای پیدا نشد.'));
  }
  input.oninput=show;out.replaceChildren(btn('ساخت دسته جدید',()=>edit(items),'btn primary'),input,list);show();
 }
 function reviews(data){
  if(!data.items.length&&page>1){page--;busy=false;return load()}
  const tabs=group(...[['hold','منتظر بررسی'],['approve','تأییدشده'],['spam','هرزنامه']].map(([key,l])=>btn(l,()=>{status=key;page=1;load()},key===status?'btn primary':'btn ghost')));
  out.replaceChildren(tabs,note(fa(data.total)+' دیدگاه'));
  for(const x of data.items){
   const path=url+'/'+x.id;
   const row=h('article',{class:'review95'},h('strong',{},x.product_name),note(x.author+(x.rating?' · '+fa(x.rating)+' از ۵':'')+(x.verified?' · خریدار':'')),h('p',{},x.content),x.replies.map(r=>h('blockquote',{},r.author+' · '+r.content)));
   const action=(s,l)=>btn(l,()=>send(path,{status:s},'وضعیت این دیدگاه به «'+l+'» تغییر کند؟'));
   row.append(group(status!=='approve'&&action('approve','تأیید'),status!=='hold'&&action('hold','در انتظار بررسی'),status!=='spam'&&action('spam','هرزنامه')));
   if(status==='approve'){
    const text=h('textarea',{class:'in',maxlength:2000,placeholder:'پاسخ عمومی فروشگاه'});
    row.append(h('details',{},h('summary',{},'نوشتن پاسخ'),text,btn('انتشار پاسخ',()=>{if(text.value.trim())send(path+'/reply',{text:text.value.trim()},'پاسخ به نام مدیر منتشر شود؟')},'btn primary')));
   }
   out.append(row);
  }
  out.append(group(page>1&&btn('قبلی',()=>{page--;load()}),page<data.pages&&btn('بعدی',()=>{page++;load()})));
 }
 async function load(){
  if(busy||!d.open)return;busy=true;msg.textContent='در حال دریافت…';out.replaceChildren();
  try{
   const data=await C.call(url,cats?{}:{query:{page,status}});
   if(!d.open)return;msg.textContent='';if(cats)categories(data.items);else await reviews(data);body.scrollTop=0;
  }catch(e){msg.textContent=e.message;out.replaceChildren(btn('تلاش دوباره',load))}finally{busy=false}
 }
 load();
}
export function desk95(C){
 const actions=[
 ['new','محصول جدید','plus',()=>C.go('products',{action:'new'})],
 ['orders','سفارش‌ها','receipt',()=>C.go('orders')],
 ['design','طرح فروشگاه','palette',()=>C.tools9('build')],
 ['reviews','دیدگاه‌ها','chat',()=>manager95(C,'reviews')],
 ['cats','دسته‌بندی‌ها','layout',()=>manager95(C,'cats')],
 ['products','کالاها','bag',()=>C.go('products')],
 ['banner','بنرها','image',()=>C.go('banners')],
 ['import','ورود از PDF','file',()=>C.go('products',{action:'import'})],
 ['helper','جست‌وجو و قیمت گروهی','wand',()=>C.tools9('helper')],
 ['story','استوری خرید','image',()=>C.tools9('story')],
 ['stats','آمار بازدید','chart',()=>C.go('stats')],
 ['customers','مشتریان','bag',()=>customers(C)],
 ['sale','کوپن و کمپین','tag',()=>campaigns(C)],
 ['cash','دفتر مالی','card',()=>finance(C)],
 ['profit','سود و موجودی','trend',()=>performancePanel(C)],
 ['prizes','جایزه‌ها و شانس‌ها','tag',()=>C.tools9('prizes')],
 ['festival','جشنواره و گردونه','store',()=>import('./festival93.js').then(m=>m.festival93(C)).catch(e=>C.toast(e.message,'bad'))],
 ['office','ابزارهای فروشگاه','box',()=>import('./office8.js').then(m=>m.office8(C)).catch(e=>C.toast(e.message,'bad'))],
 ['history','بازیابی تنظیمات','undo',C.history],['bells','اعلان‌ها','bell',C.alerts],['site','مشاهده سایت','external',()=>C.tools9('view')]
 ];
 const key='sg95-pins:'+C.profile91;
 let pins=readPins(key,actions);
 const root=h('section',{class:'desk95'}),quick=h('div',{class:'quick95'});
 const tile=([id,label,name,fn])=>btn([icon(name,22),h('span',{},label)],fn,'tool95');
 function paint(){quick.replaceChildren(...pins.map(k=>tile(actions.find(x=>x[0]===k))))}
 function open(){
  const {d,body}=sheet('مرکز مدیریت');
  const input=h('input',{class:'in',type:'search',placeholder:'جست‌وجوی ابزار یا تنظیمات…','aria-label':'جست‌وجو'});
  const results=h('div',{class:'list95'});
  function filter(){
   const term=norm95(input.value);
   results.replaceChildren();
   for(const a of actions.filter(a=>norm95(a[1]).includes(term))){
    const [id,label,ic,fn]=a,on=pins.includes(id);
    const star=btn(on?'★':'☆',()=>{
     if(!on&&pins.length>=4)return C.toast('اول یکی از چهار ستاره را بردارید.','warn');
     pins=on?pins.filter(x=>x!==id):[...pins,id];
     try{localStorage.setItem(key,JSON.stringify(pins))}catch{C.toast('میان‌برها در این دستگاه ذخیره نشدند.','warn')}
     filter();paint();
    },'star95');
    star.setAttribute('aria-label','میان‌بر '+label);star.setAttribute('aria-pressed',String(on));
    results.append(h('div',{class:'act95'},btn([icon(ic,19),label],()=>{d.close();fn()},'pick95'),star));
   }
   if(term)for(const f of (C.fields||[]).filter(f=>norm95(f.label).includes(term)).slice(0,12)){
    results.append(btn([icon('gear',17),f.label],()=>{d.close();C.jump(f)},'pick95'));
   }
   if(!results.childElementCount)results.append(note('ابزار یا تنظیمی پیدا نشد.'));
  }
  input.oninput=filter;body.append(input,note('تا چهار ابزار را برای صفحه اول ستاره‌دار کنید.'),results);filter();
 }
 paint();root.append(btn([icon('search',20),'همه ابزارها و تنظیمات',icon('back',17)],open,'open95'),quick);
 return root;
}
