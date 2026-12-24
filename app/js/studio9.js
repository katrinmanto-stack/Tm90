import {h} from './dom.js';
import {bulkPrice} from './management.js';
const button=(l,on,c='btn ghost')=>h('button',{class:c,type:'button',onclick:on},l);
const note=l=>h('p',{class:'help'},l);
const num=v=>Number(v).toLocaleString('fa-IR');
export function digits9(s){return String(s||'').replace(/[۰-۹٠-٩]/g,x=>x.charCodeAt(0)%16)}
export function ids9(s){return [...new Set(digits9(s).split(/[,،\s]+/).filter(x=>/^\d+$/.test(x)).map(Number).filter(x=>x>0&&Number.isSafeInteger(x)))].slice(0,12)}
export function parse9(text){
 const q=digits9(text).trim().replace(/\s+/g,' ');
 let m=q.match(/^(افزایش|کاهش) قیمت (\d{1,2})\s*(?:درصد|٪|%)$/);
 if(m&&+m[2])return {kind:'price',value:(m[1]==='کاهش'?-1:1)*Number(m[2])};
 m=q.match(/^موجودی(?: کمتر از (\d{1,7}))?$/);
 if(m)return {kind:'low',value:Number(m[1]??5)};
 if(/^سفارش[‌ ]?(ها|های جدید)?$/.test(q))return {kind:'orders'};
 if(q==='فروش امروز')return {kind:'sales'};
 if(q.startsWith('کپشن '))return {kind:'caption',value:q.slice(5).trim()};
 return {kind:'search',value:q};
}
export function builder9(S,change,go){
 const opts=S.fields.get('studio_style')?.options||[];

 const covers=['focus95','market95','edit95','aftab94','gallery94','pulse94'];
 const tiles=opts.map(([key,label])=>{
 const b=button(label,()=>change('studio_style',key),'skin9');
 b.setAttribute('aria-pressed',String(S.values.studio_style===key));b.prepend(covers.includes(key)?h('img',{src:'skins/'+key+'.svg',alt:'',loading:'lazy'}):h('i',{class:'sw9-'+key}));return b});
 return h('section',{class:'builder9'},h('h2',{},'استودیوی ویترین'),
 note('منتشرشده · '+(opts.find(x=>x[0]===S.base?.studio_style)?.[1]||'—')+'   /   انتخاب شما · '+(opts.find(x=>x[0]===S.values.studio_style)?.[1]||'—')),
 h('div',{class:'skins9'},tiles),
 h('div',{class:'ops-nav'},S.fields.has(S.values.studio_style+'_title')&&button('شخصی‌سازی ویترین',()=>go(S.values.studio_style+'_title'),'btn primary'),button('طرح قبلی',()=>go('previous95')),button('تاریخچه',()=>go('history'))),
 h('div',{class:'ops-nav'},button('ترتیب بخش‌ها',()=>go('home_sections')),button('هدر و کارت‌ها',()=>go('sg8_header')),button('استوری‌ها',()=>go('sg8_stories')),button('پیش‌نمایش',()=>go('preview'),'btn primary')),
 note('برای انتشار، تغییرات را در نوار پایین بررسی و ذخیره کنید.'));
}
export async function upload9(call,file){
 if(!file||file.type!=='video/mp4'||file.size<=0||file.size>32*1024*1024)throw Error('فایل MP4 تا ۳۲ مگابایت انتخاب کنید.');
 const r=await call('/wp/v2/media',{method:'POST',body:file,headers:{'Content-Type':'video/mp4','Content-Disposition':'attachment; filename="story-'+Date.now()+'.mp4"'}});
 if(!/^https:\/\/.+\.mp4(?:\?.*)?$/i.test(r.source_url||''))throw Error('نشانی فایل در رسانه‌های وردپرس را بررسی کنید.');
 return r.source_url;
}
export function studio9(C,mode){
 const story=mode==='story',out=h('div',{class:'ops-body','aria-live':'polite'}),body=h('div',{class:'ops-body'});
 const d=h('dialog',{class:'change-review ops nine9','aria-label':story?'استوری خرید':'سان‌یار'},h('div',{class:'sheet-h'},h('h2',{},story?'استوری خرید':'سان‌یار'),button('بستن',()=>d.close())),body);
 document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();
 const saved=ids9(C.ids).join(',');let selected=ids9(C.ids),meta={},seq=0;
 let ready=false;
 const chips=h('div',{class:'ops-nav'}),cat=h('select',{class:'in','aria-label':'دستهٔ تغییر قیمت'},h('option',{value:''},'دستهٔ تغییر قیمت را انتخاب کن'));
 function redraw(){
 chips.replaceChildren(...selected.map((id,i)=>h('div',{class:'pick9'},button('#'+id+' ×',()=>{selected.splice(i,1);redraw()}),i?button('→',()=>{selected.splice(i-1,0,...selected.splice(i,1));redraw()}):null)));
 if(!selected.length)chips.append(note('فهرست خالی یعنی جدیدترین محصولات موجود.'));
 }
 const input=h('input',{class:'in',type:'search',placeholder:story?'نام محصول':'محصول، مشتری، شماره سفارش یا دستور','aria-label':'جست‌وجو',maxlength:120});
 const form=h('form',{onsubmit:e=>{e.preventDefault();run()}},input,h('button',{type:'submit',class:'btn primary'},story?'جست‌وجوی کالا':'بررسی'));
 if(story){
 redraw();body.append(note('حداکثر ۱۲ کالا. فلش ترتیب را تغییر می‌دهد. برای افزودن ویدئو، ویرایش کالا را باز کن. قبل از خروج، فهرست را به پیش‌نویس بفرست.'),chips,
 button('انتقال به پیش‌نویس ظاهر',()=>{C.stage(selected);d.close()},'btn primary'));
 }else{
 body.append(note('دستورات محلی روی اطلاعات فروشگاه اجرا می‌شوند. برای کپشن، بعد از «کپشن» نام محصول را بنویس.'),h('div',{class:'ops-nav'},['فروش امروز','سفارش‌های جدید','موجودی کمتر از ۵','کپشن ','افزایش قیمت ۱۰ درصد'].map(q=>button(q,()=>{input.value=q;if(q.endsWith(' '))input.focus();else run()}))),cat);
 }
 body.append(form,out);
 const path='/bazar/v1/';
 async function run(page=1){
 const n=++seq,cmd=story?{kind:'search',value:input.value.trim()}:parse9(input.value);
 const show=(...content)=>{if(d.open&&seq===n)out.replaceChildren(...content.filter(Boolean))};
 show(note('در حال دریافت…'));
 try{
 if(cmd.kind==='sales'){
 const a=await C.call(path+'orders/stats');return show(h('strong',{},num(a.today.revenue)+' '+a.currency),note(num(a.today.count)+' سفارش پرداخت‌شدهٔ امروز'));
 }
 if(cmd.kind==='orders'){
 const r=await C.call(path+'orders',{query:{page:1}});
 return show(note('آخرین سفارش‌ها در همه وضعیت‌ها'),...r.items.map(o=>button('سفارش '+num(o.id)+' · '+(o.customer||'بدون نام'),()=>{d.close();C.go('orders',{id:o.id})})),button('همه سفارش‌ها',()=>{d.close();C.go('orders')}));
 }
 const q={page,status:'publish'};
 if(cmd.kind==='price'){
 if(!ready||!Number(cat.value))return show(note('اول دسته را انتخاب کن و دوباره بررسی را بزن.'));
 q.category=Number(cat.value);
 }else if(cmd.kind==='low')q.stock_below=String(cmd.value);
 else q.search=cmd.value;
 const r=await C.call(path+'products',{query:q});
 if(!d.open||seq!==n)return;
 if(cmd.kind==='low'&&r.stock_filter!==true)throw Error('برای فیلتر موجودی، قالب بازار ۹ را نصب کنید.');
 let matches=[];
 if(cmd.kind==='search'&&!story&&cmd.value){
   try{
    const orders=await C.call(path+'orders',{query:{search:cmd.value,page:1}});
    matches=orders.items.slice(0,5).map(o=>button('سفارش '+num(o.id)+' · '+(o.customer||'بدون نام'),()=>{d.close();C.go('orders',{id:o.id})}));
   }catch{matches=[note('جست‌وجوی سفارش در دسترس نیست.')]}
 }
 const rows=r.items.map(p=>{
 const open=()=>{
 if(story&&selected.join(',')!==saved){
   if(!confirm('فهرست استوری‌ها به پیش‌نویس ظاهر منتقل شود؟ بعد از ویرایش محصول از بخش ظاهر، آن را منتشر کن.'))return;
   C.stage(selected);
 }
 d.close();C.edit(p.id)
};
 const action=story?button('افزودن',()=>{if(selected.includes(p.id))return C.toast('قبلاً انتخاب شده');if(selected.length>=12)return C.toast('حداکثر ۱۲ استوری','warn');selected.push(p.id);redraw()}):null;
 const details=cmd.kind==='caption'?h('textarea',{class:'in',rows:5,readonly:true},p.name+' ✨\n'+(p.price!==''&&meta.currency?'قیمت '+num(p.price)+' '+meta.currency+'\n':'')+'جزئیات و سفارش از '+C.siteName+'\n'+p.permalink+'\n#'+p.name.replace(/[^\p{L}\p{N}]+/gu,'_')):null;
 return h('section',{class:'result9'},h('div',{class:'ops-nav'},p.image?.url?h('img',{src:p.image.url,width:48,height:48,loading:'lazy',alt:''}):null,h('strong',{},p.name)),note('#'+p.id+' · '+(p.stock_quantity==null?'بدون تعداد ثبت‌شده':num(p.stock_quantity)+' عدد')),details,h('div',{class:'ops-nav'},action,button(story?'ویرایش کالا و ویدئو':'ویرایش کالا',open)));
 });
 show(...matches,note(num(r.total)+' کالا · صفحه '+num(page)+(cmd.kind==='low'?' · فقط کالاهای دارای مدیریت عددی موجودی':'')),
 cmd.kind==='price'&&rows.length?button('پیش‌نمایش '+num(cmd.value)+'٪ برای همین صفحه',()=>{d.close();bulkPrice(C,r.items,C.invalidate,cmd.value)},'btn primary'):null,...rows,
 h('div',{class:'ops-nav'},page>1?button('قبلی',()=>run(page-1)):null,page<r.pages?button('بعدی',()=>run(page+1)):null));
 }catch(e){show(note(e.message))}
 }
 const reset=()=>{seq++;out.replaceChildren()};
 cat.onchange=reset;input.oninput=reset;
 if(story)run();
 else C.call(path+'products/meta').then(m=>{meta=m;ready=true;cat.append(...m.categories.map(c=>h('option',{value:c.id},c.name)))}).catch(e=>C.toast(e.message,'bad'));
}

