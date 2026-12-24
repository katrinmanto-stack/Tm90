(()=>{
'use strict';
const kinds=['درصد','مبلغ','اعتبار','ارسال','کالا','پوچ'];
const titles=['تخفیف درصدی','تخفیف مبلغی','اعتبار خرید','ارسال رایگان','کالای هدیه','بدون جایزه'];
const marks=['٪','−','＋','↗','◆','○'];
const fa=n=>Number(n).toLocaleString('fa-IR');
const digits=v=>String(v).replace(/[۰-۹٠-٩]/g,x=>x.charCodeAt(0)%16);
function parse(text){
 return String(text).split(/\r\n?|\n/).filter(x=>x.trim()).map(line=>{
 const a=line.split('|').map(x=>x.trim());
 if(a.length<4||a.length>5||!kinds.includes(a[1]))throw Error('ساختار جایزه قبلی معتبر نیست.');
 return {label:a[0],kind:a[1],amount:digits(a[2]),weight:digits(a[3]),cap:digits(a[4]??'0'),original:line};
 });
}
function encode(rows){
 if(rows.length<2||rows.length>8)throw Error('بین دو تا هشت جایزه انتخاب کنید.');
 const seen=new Set();
 const value=rows.map(({label,kind,amount,weight,cap,original},i)=>{
 label=label.trim();const err=t=>{throw Error('گزینه '+fa(i+1)+' · '+t)};
 if(!label||/[|<>\r\n]/.test(label)||!kinds.includes(kind))err('عنوان یا نوع جایزه معتبر نیست.');
 if(![amount,weight,cap].every(n=>/^\d{1,12}$/.test(n)))err('عدد صحیح وارد کنید.');
 if(+weight<1||+weight>10000)err('وزن شانس بین ۱ تا ۱۰٬۰۰۰ است.');
 if(!+amount&&!['ارسال','پوچ'].includes(kind))err(kind==='کالا'?'کالا را انتخاب کنید.':'مقدار باید مثبت باشد.');
 if(kind==='درصد'&&+amount>90)err('تخفیف حداکثر ۹۰ درصد است.');
 const id=JSON.stringify([label,kind==='اعتبار'?'مبلغ':kind,+amount]);if(seen.has(id))err('عنوان و جایزه تکراری است.');seen.add(id);
 if(original){
  const r=parse(original)[0];
  if(label===r.label&&kind===r.kind&&+amount===+r.amount&&+weight===+r.weight&&+cap===+r.cap)return original;
 }
 return [label,kind,+amount,+weight,+cap].join(' | ');
 }).join('\n');
 if([...value].length>600)throw Error('عنوان‌ها را کوتاه‌تر کنید. مجموع اطلاعات از ۶۰۰ نویسه بیشتر شده است.');
 return value;
}
const el=(tag,c,t)=>{const a=document.createElement(tag);a.className=c;if(t!=null)a.textContent=t;return a};
const button=(text,action,c='')=>{const b=el('button',c,text);b.type='button';b.onclick=action;return b};
const label=(s,v)=>{const l=el('label','p96-label',s);l.append(v);return l};
function editor(config){
 const root=el('div','p96-box');root.dataset.key='wheel_prizes';
 function display(){
  root.replaceChildren(el('strong','','جایزه‌ها و شانس‌ها'));
  let rows;try{rows=parse(config.read())}catch(e){root.append(el('p','',e.message));return}
  rows.forEach((r,i)=>{
   const b=button('',()=>open(i),'p96-line');
   b.append(el('span','p96-icon',marks[kinds.indexOf(r.kind)]),el('span','',r.label),el('b','', 'شانس '+fa(r.weight)));root.append(b);
  });
  root.append(button('ویرایش گردونه',()=>open(0),'p96-main'));
 }
 function open(index){
  const initial=config.read(),rows=parse(initial);
  const dlg=el('dialog','p96-dialog');dlg.dir='rtl';dlg.setAttribute('aria-label','ویرایش جایزه‌ها');
  const nav=el('div','p96-nav'),panel=el('div','p96-panel'),err=el('div','p96-error'),foot=el('div','p96-foot'),header=el('header','');
  err.setAttribute('role','alert');
  let dirty=false,seq=0;
  function cancel(){if(!dirty||confirm('ویرایش‌های این پنجره کنار گذاشته شود؟'))dlg.close()}
  dlg.oncancel=e=>{e.preventDefault();cancel()};dlg.onclose=()=>{seq++;dlg.remove()};
  header.append(el('strong','','جایزه‌ها و شانس‌ها'),button('انصراف',cancel));
  foot.append(button('＋ افزودن',()=>{
   if(rows.length>=8){err.textContent='گردونه حداکثر ۸ خانه دارد.';return}
   rows.push({label:'',kind:'درصد',weight:'',cap:'0',amount:''});dirty=true;draw(rows.length-1)
  }),button('تأیید ویرایش‌ها',()=>{
   try{
    if(config.read()!==initial)throw Error('اطلاعات تغییر کرده است. پنجره را ببندید و دوباره باز کنید.');
    if(dirty)config.write(encode(rows));display();dlg.close();
   }catch(e){err.textContent=e.message}
  },'p96-main'));
  function draw(idx){
   index=idx;seq++;nav.replaceChildren();panel.replaceChildren();err.textContent='';
   rows.forEach((r,i)=>{
    const b=button(fa(i+1)+' · '+(r.label||'جدید'),()=>draw(i));b.setAttribute('aria-pressed',String(i===index));nav.append(b);
   });
   const r=rows[index];if(!r)return;
   nav.children[index].scrollIntoView?.({block:'nearest',inline:'nearest'});
   const change=()=>{dirty=true;err.textContent=''};
   const types=el('div','p96-types');
   kinds.forEach((k,i)=>{
    const b=button(titles[i],()=>{
     if(k===r.kind)return;
     change();r.kind=k;r.amount=['ارسال','پوچ'].includes(k)?'0':'';r.label=['ارسال','پوچ'].includes(k)?titles[i]:'';draw(index);
    });
    b.setAttribute('aria-pressed',String(k===r.kind));types.append(b);
   });
   panel.append(types);
   const name=el('input','');name.value=r.label;name.placeholder='نام روی گردونه';
   name.oninput=()=>{r.label=name.value;change();nav.children[index].textContent=fa(index+1)+' · '+(r.label||'جدید')};
   function number(key,title,min,max,suggestions){
    const wrap=el('div','p96-step'),input=el('input','');input.type='text';input.inputMode='numeric';input.dir='ltr';input.value=r[key];input.placeholder='انتخاب کنید';input.setAttribute('aria-label',title);
    const set=v=>{r[key]=digits(v);input.value=r[key];change()};
    input.oninput=()=>set(input.value);
    const tweak=d=>set(Math.max(min,Math.min(max,(Number(r[key])||0)+d)));
    const minus=button('−',()=>tweak(-1)),plus=button('＋',()=>tweak(1));
    minus.setAttribute('aria-label','کاهش '+title);plus.setAttribute('aria-label','افزایش '+title);
    wrap.append(minus,input,plus);panel.append(el('strong','p96-sub',title),wrap);
    const presets=el('div','p96-nav');suggestions.forEach(v=>presets.append(button(v===0?'نامحدود':fa(v),()=>set(v))));
    panel.append(presets);
   }
   if(r.kind==='کالا'){
    const q=el('input','');q.type='search';q.placeholder='جست‌وجوی نام کالا';
    const list=el('div','p96-list');
    async function search(page=1){
     const n=++seq;list.replaceChildren(el('small','','در حال جست‌وجو…'));
     try{
      const data=await config.search(q.value.trim(),page);if(n!==seq)return;
      list.replaceChildren();
      for(const p of data.items.filter(x=>x.type==='simple'&&x.status==='publish'&&x.stock_status==='instock'&&x.price!=='')){
       const b=button(p.name,()=>{r.amount=String(p.id);r.label=p.name.replace(/[|<>]/g,' ').slice(0,48);change();draw(index)});
       if(p.image?.url){const img=el('img','');img.src=p.image.url;img.alt='';b.prepend(img)}list.append(b)
      }
      if(!list.childElementCount)list.append(el('small','','کالای ساده و موجودی در این صفحه نیست.'));
      if(page>1)list.append(button('قبلی',()=>search(page-1)));if(page<data.pages)list.append(button('بعدی',()=>search(page+1)));
     }catch(e){if(n===seq)list.textContent=e.message}
    }
    q.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();search()}};
    panel.append(el('strong','p96-sub',r.amount?'کالای انتخاب‌شده · '+(r.label||'#'+r.amount):'انتخاب کالا'),q,button('جست‌وجو',()=>search()),list);
    if(!r.amount)search();
   }else if(!['پوچ','ارسال'].includes(r.kind)){
    const pct=r.kind==='درصد';number('amount',pct?'درصد تخفیف':'مبلغ به واحد فروشگاه',1,pct?90:999999999999,pct?[5,10,15,20]:[50000,100000,200000]);
   }
   panel.append(label('عنوان جایزه',name));
   if(['درصد','اعتبار','مبلغ'].includes(r.kind))panel.append(button('استفاده از عنوان متناسب با مقدار',()=>{
    if(!Number(r.amount)){err.textContent='اول مقدار جایزه را انتخاب کنید.';return}
    name.value=fa(r.amount)+(r.kind==='درصد'?'٪ تخفیف':r.kind==='اعتبار'?' اعتبار خرید':' تخفیف');name.oninput()
   }));
   number('weight','وزن شانس',1,10000,[1,5,10,15,20,25]);
   panel.append(el('small','','وزن ۱۰ از مجموع ۱۰۰ یعنی ۱۰٪. تغییر این خانه وزن بقیه را عوض نمی‌کند.'));
   number('cap','سقف کل جایزه · صفر یعنی نامحدود',0,999999999999,[0,1,5,10]);
   panel.append(el('small','','تغییر عنوان، نوع یا مقدار می‌تواند شمارندهٔ موجودی جایزه را از نو شروع کند.'));
   const actions=el('div','p96-nav');
   function move(to){[rows[index],rows[to]]=[rows[to],rows[index]];change();draw(to)}
   if(index>0)actions.append(button('یک خانه جلوتر',()=>move(index-1)));
   if(index<rows.length-1)actions.append(button('یک خانه عقب‌تر',()=>move(index+1)));
   if(rows.length>2)actions.append(button('حذف گزینه',()=>{if(confirm('این گزینه حذف شود؟')){rows.splice(index,1);change();draw(Math.min(index,rows.length-1))}},'p96-remove'));
   panel.append(actions);panel.scrollTop=0;
  }
  dlg.append(header,nav,panel,err,foot);document.body.append(dlg);dlg.showModal();draw(index)
 }
 display();return {root,display,open};
}
globalThis.SGPrizes96={parse,encode,editor};
})();
