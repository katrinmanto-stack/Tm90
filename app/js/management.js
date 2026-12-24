import { ledger } from './ledger.js';
import { h } from './dom.js';

const number = n => Number(n).toLocaleString('fa-IR');
const button = (label, onclick, cls = 'btn ghost') => h('button', { type:'button', class:cls, onclick }, label);
const note = text => h('p', { class:'help' }, text);
function panel(title) {
  const box = h('div', {class:'ops-body'});
  const close = () => dialog.close();
  const dialog = h('dialog', { class:'change-review ops', 'aria-label':title },
    h('div',{class:'sheet-h'},h('h2',{},title),button('بستن',close)),box);
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  document.body.append(dialog);
  dialog.showModal();
  let sequence = 0;
  async function load(request, render, retry) {
    const current = ++sequence;
    box.replaceChildren(note('در حال دریافت…'));
    try {
      const result = await request();
      if (current === sequence && dialog.open) render(result);
    } catch (e) {
      if (dialog.open) box.replaceChildren(note(e.status===404?'افزونه Sungold Core و قالب ۷ را بررسی کنید.':e.message),button('تلاش دوباره',retry));
    }
  }
  return {box, close, load, dialog};
}

export function customers(C) {
  const {box, close, load} = panel('مشتریان و سفارش‌ها');
  const search = h('input',{class:'in',type:'search',placeholder:'جست‌وجوی مشتری','aria-label':'جست‌وجوی مشتری'});
  const type = h('select',{class:'in','aria-label':'نوع مشتری'},
    h('option',{value:'registered'},'ثبت‌نام‌شده'),h('option',{value:'guest'},'مهمان'));
  let page = 1;
  const list = () => load(()=>C.call('/bazar/v1/customers',{query:{type:type.value, search:search.value.trim(),page}}), data=>{
    const submit = e => { e.preventDefault(); page=1; list(); };
    box.replaceChildren(h('form',{onsubmit:submit},type,search,h('button',{class:'btn primary'},'جست‌وجو')),
      note(number(data.total)+' مشتری'+(data.truncated?' • از ۵۰۰ سفارش اخیر':'')),
      ...data.items.map(c=>h('section',{},h('strong',{},c.name || c.email,c.vip?' • ویژه':''),
        note([c.city,c.phone].filter(Boolean).join(' • ')),
        note(number(c.orders_count)+' سفارش • مجموع خرید '+number(c.total_spent)),
        c.id ? [button('سفارش‌های اخیر',()=>detail(c)),button('امتیاز و هدیه',()=>member(C,c.id))] : null)),
      h('div',{class:'ops-nav'},page>1?button('قبلی',()=>{page--; list();}):null,
        page<data.pages?button('بعدی',()=>{page++; list();}):null));
  },list);
  type.onchange=()=>{page=1; list();};
  function detail(c) {
    load(()=>C.call('/bazar/v1/customers/'+c.id),data=>{
      box.replaceChildren(button('بازگشت به فهرست',list),h('strong',{},data.name),note(data.email),
        note('تا ۱۰ سفارش اخیر'),...data.orders.map(o=>button('#'+o.number+' • '+o.status_label+' • '+number(o.total)+' '+o.currency,
          ()=>{close(); C.go('orders',{id:o.id});})));
    },list);
  }
  list();
}

export function historyPanel(C, restore) {
  const {box, close, load} = panel('نسخه‌های ظاهر فروشگاه');
  const list=()=>load(()=>C.call('/bazar/v1/history'),rows=>{
    box.replaceChildren(note(rows.length?'نسخهٔ پیش از هر انتشار را انتخاب کنید. تغییرات پس از مرور و انتشار اعمال می‌شوند.':'هنوز نسخه‌ای ثبت نشده است.'),
      ...rows.map(row=>button(new Date(row.time*1000).toLocaleString('fa-IR')+' • '+row.author+
        (row.count===null?' • بازنشانی':' • '+number(row.count)+' تغییر'),()=>
        load(()=>C.call('/bazar/v1/history',{query:{id:row.id}}),data=>{close();restore(data.values);},list))));
  },list);
  list();
}

export function performancePanel(C) {
  const {box, load} = panel('فروش، سود و موجودی');
  const show=()=>load(()=>C.call('/bazar/v1/performance'),d=>{
    const money = n=>number(n)+' '+d.currency;
    const metric = (name,value)=>h('section',{class:'ops-metric'},h('span',{},name),h('b',{},value));
    box.replaceChildren(note('از ۵۰ سفارش اخیر در حال انجام یا تکمیل‌شده، '+number(d.orders)+' سفارش بدون بازپرداخت با ارز فروشگاه محاسبه شد.'),
      metric('فروش کالا پس از تخفیف',money(d.sales)),
      metric('سود ناخالص اقلام دارای بهای ثبت‌شده',d.profit===null?'داده کافی نیست':money(d.profit)),
      note(number(d.known)+' از '+number(d.lines)+' ردیف با بهای ثبت‌شده • فروش این اقلام '+money(d.covered)),
      note('مالیات، ارسال و هزینه‌های عملیاتی لحاظ نشده‌اند. برای محاسبه سود، بهای خرید باید در سان‌گلد یا ووکامرس هنگام سفارش ثبت شده باشد.'),
      h('h3',{},'موجودی محصولات منتشرشده'),metric('موجود',number(d.stock.instock)),
      metric('ناموجود',number(d.stock.outofstock)),metric('قابل پیش‌خرید',number(d.stock.onbackorder)));
  },show);
  show();
}

export function bulkPrice(C, items, refresh, preset=0) {
  const {box,dialog} = panel('تغییر گروهی قیمت عادی');
  const percent = h('input',{class:'in',type:'number',step:'0.01',min:'-99',max:'1000',placeholder:'مثلاً ۱۰ یا ‎-۵','aria-label':'درصد تغییر'});
  const rows = items.filter(p=>p.type==='simple' && Number(p.regular_price)>0).map(p=>{
    const check=h('input',{type:'checkbox','aria-label':p.name});
    const label=note('');
    return {p,check,label,el:h('section',{},h('label',{},check,' ',p.name),label)};
  });
  const result=note('');
  const apply=button('اعمال برای انتخاب‌ها',async()=>{
    const chosen=rows.filter(r=>r.check.checked);
    if(!chosen.length || !percent.valueAsNumber || !percent.checkValidity()) {
      result.textContent='محصول و درصد معتبر انتخاب کنید.'; return;
    }
    if(chosen.some(r=>r.next<=Number(r.p.sale_price || 0))) {
      result.textContent='قیمت جدید باید مثبت و بالاتر از قیمت ویژه باشد.'; return;
    }
    if(!confirm('قیمت عادی '+number(chosen.length)+' محصول تغییر کند؟')) return;
    dialog.oncancel=e=>e.preventDefault();
    dialog.querySelectorAll('button,input').forEach(el=>el.disabled=true);
    let ok=0;
    for(const row of chosen) {
      try {
        await C.call('/bazar/v1/products/'+row.p.id+'/price',{method:'POST',body:{price:String(row.next),expected:String(row.p.regular_price)}});
        row.label.textContent='ذخیره شد • '+number(row.next); ok++;
      } catch(e) { row.label.textContent=e.message; }
    }
    result.textContent=number(ok)+' موفق • '+number(chosen.length-ok)+' ناموفق';
    dialog.oncancel=null;
    dialog.querySelector('button').disabled=false;
    refresh();
  },'btn primary');
  percent.oninput=()=>rows.forEach(r=>{
    r.next=Math.round(Number(r.p.regular_price)*(1+(percent.valueAsNumber||0)/100));
    r.label.textContent=number(r.p.regular_price)+' ← '+number(r.next);
  });
  if(preset)percent.value=String(preset);
  percent.oninput();
  box.replaceChildren(note('محصولات سادهٔ بارگذاری‌شده • درصد مثبت برای افزایش و منفی برای کاهش • گرد کردن به واحد کامل پول فروشگاه'),
    percent,button('انتخاب همه / لغو',()=>{const on=rows.some(r=>!r.check.checked); rows.forEach(r=>r.check.checked=on);}),
    ...rows.map(r=>r.el),rows.length?apply:note('محصول سادهٔ قیمت‌دار پیدا نشد.'),result);
}

const base='/bazar/v1/office/';
const post=body=>({method:'POST',body});
const input=(label,type='text',value='')=>h('input',{class:'in',type,value,placeholder:label,'aria-label':label});
const field=(label,control)=>h('label',{class:'office-field'},label,control);
const metric=(name,value)=>h('div',{class:'ops-metric'},h('span',{},name),h('strong',{},value));
const digits=s=>s.replace(/[۰-۹٠-٩]/g,d=>String(d.charCodeAt(0)&15)).replace(/[٬,]/g,'').trim();
function action(label,fn){
  const msg=h('div',{class:'help',role:'status'});
  const btn=button(label,async()=>{
    btn.disabled=true;msg.textContent='در حال پردازش…';
    try{msg.textContent=await fn()||'';}catch(e){msg.textContent=e.message;}
    finally{btn.disabled=false;}
  },'btn primary');
  return h('div',{class:'office-action'},btn,msg);
}
export function inventory(C,id,refresh){
  const {box,load}=panel('انبار و بهای خرید');
  const route=base+'stock/'+id;
  function show(d){
    const cost=input('بهای هر واحد','text',d.cost),delta=input('ورودی مثبت، خروجی منفی'),supplier=input('تأمین‌کننده','text',d.supplier),reason=input('مثلاً خرید عمده');
    const margin=input('درصد سود','number','30'),calc=note('');
    const update=()=>{
      const v=Number(digits(cost.value));
      calc.textContent=v>0?'قیمت پیشنهادی '+number(Math.round(v*(1+Number(margin.value)/100)))+' • اختلاف قیمت فعلی و بها '+number(Number(d.price)-v):'برای محاسبه بهای هر واحد را بنویسید.';
    };
    cost.oninput=margin.oninput=update;update();
    box.replaceChildren(h('strong',{},d.title),metric('موجودی',d.qty==null?'بدون شمارش':number(d.qty)),
      metric('قیمت فروش',number(d.price)+' '+d.currency),field('بهای خرید هر واحد',cost),field('درصد سود روی خرید',margin),calc,
      field('تأمین‌کننده',supplier),d.managed?field('تغییر تعداد',delta):note('برای ورود و خروج، ابتدا مدیریت موجودی کالا را فعال کنید.'),
      field('شرح تغییر',reason),action('ثبت تغییر',async()=>{
        const n=Number(digits(delta.value));
        if(!Number.isInteger(n))throw Error('تعداد صحیح وارد کنید.');
        if(!confirm('تغییر موجودی و بهای این کالا ثبت شود؟'))return;
        const next=await C.call(route,post({revision:d.revision,qty:d.qty,cost:digits(cost.value),delta:n,reason:reason.value,supplier:supplier.value}));
        refresh(next);show(next);box.prepend(note('تغییر ثبت شد.'));
      }),h('h3',{},'آخرین تغییرات دستی'),...stockRows(d.history)); 
  }
  function stockRows(history){
    const search=input('جست‌وجو در نام مدیر یا شرح تغییر','search');
    const list=h('div',{});let limit=25;
    function draw(){
      const matches=history.filter(r=>[r.author,r.reason].join(' ').includes(search.value.trim()));
      list.replaceChildren(note(number(matches.length)+' تغییر'),...matches.slice(0,limit).map(r=>h('section',{},new Date(r.time*1000).toLocaleString('fa-IR')+' • '+r.author,
        note('تغییر '+number(r.delta)+' • بهای واحد '+(r.cost?number(r.cost):'—')+' • '+r.reason))),matches.length>limit?button('نمایش بیشتر',()=>{limit+=25;draw();}):null);
    }
    search.oninput=()=>{limit=25;draw();};draw();return [search,list];
  }
  const get=()=>load(()=>C.call(route),show,get);get();
}
export function finance(C){
  const {box,load,dialog}=panel('دفتر مالی');
  let days=30;
  const get=()=>load(()=>ledger(query=>C.call(base+'finance',{query}),days,(page,pages)=>{if(!dialog.open)throw Error('بسته شد');box.replaceChildren(note('دریافت بخش '+number(page)+' از '+number(pages)));}),d=>{
    const money=n=>n===null?'ناقص':number(n)+' '+d.cur;
    const label=input('مانند بسته‌بندی'),amount=input('هزینه امروز');
    const daily=Object.entries(d.daily);
    const rows=[['فروش کالا',d.sales],['فروش دارای بها',d.covered],['بهای ثبت‌شده',d.cost],['سود ناخالص اقلام دارای بها',d.gross],['هزینه ثبت‌شده',d.spent],['مانده برآوردی',d.net]];
    if(d.receipts!=null)rows.unshift(['خالص سفارش‌های پرداخت‌شده با ارسال و مالیات پس از بازپرداخت',d.receipts]);
    const peak=Math.max(1,...daily.map(([,v])=>v));
    const chart=h('section',{class:'sg-chart'},h('strong',{},'فروش روزهای دارای سفارش'),
      daily.length?daily.map(([day,n])=>h('div',{},
        h('time',{datetime:day},new Date(day+'T12:00').toLocaleDateString('fa-IR',{month:'short',day:'numeric'})),
        h('progress',{value:Math.max(0,n),max:peak,'aria-label':day}),h('bdi',{},number(n)))):note('فروشی ثبت نشده است.'));
    rows.push(['بازپرداخت هم‌ارز (جدا از فروش)',d.refunds]);
    const csv=()=> {
      const file=new Blob(['\ufeff'+[['شاخص',d.cur],...rows,...daily].map(r=>r.join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
      const a=h('a',{href:URL.createObjectURL(file),download:'sungold-'+days+'.csv'});a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
    };
    box.replaceChildren(h('div',{class:'ops-nav'},[1,7,30,90].map(n=>button(n===1?'امروز':number(n)+' روز',()=>{days=n;get();},days===n?'btn primary':'btn ghost'))),
      note(number(d.count)+' سفارش در حال انجام یا تکمیل‌شده • '+number(d.known)+' از '+number(d.lines)+' ردیف دارای بها'),
      ...rows.map(([k,v])=>metric(k,money(v))),
      note('مبنای زمانی، تاریخ ایجاد سفارش است. فروش کالا پس از تخفیف بدون مالیات و ارسال محاسبه می‌شود. '+number(d.skipped)+' سفارش با بازپرداخت یا ارز دیگر از محاسبه سود کالا کنار گذاشته شد. جمع بازپرداخت هم‌ارز '+money(d.refunds)),
      note(d.truncated?'گزارش محدود به ۵۰۰ سفارش اخیر است.':'مانده فقط با پوشش کامل بها و سفارش‌ها محاسبه می‌شود.'),
      chart,
      d.returns?.length?h('details',{},h('summary',{},'سفارش‌های بازپرداخت‌شده • '+number(d.returns.length)),
        d.returns.map(r=>metric('#'+r.order+' • '+(r.full?'مسترد شده':'بازپرداخت جزئی'),money(r.amount)))):null,
      button('دریافت گزارش CSV',csv),
      h('details',{},h('summary',{},'فروش روزانه'),daily.map(([day,n])=>metric(new Date(day+'T12:00').toLocaleDateString('fa-IR'),money(n)))),
      h('h3',{},'ثبت هزینه امروز'),label,amount,action('ثبت هزینه',async()=>{
        const value=digits(amount.value);
        if(!label.value.trim()||!/^\d{1,13}(?:\.\d{1,4})?$/.test(value)||Number(value)<=0)throw Error('عنوان و مبلغ مثبت وارد کنید.');
        if(!confirm('هزینه «'+label.value+'» به مبلغ '+amount.value+' '+d.cur+' ثبت شود؟'))return;
        await C.call(base+'expenses',post({label:label.value,amount:digits(amount.value)}));get();
      }),...d.expenses.map(e=>metric(e.date.slice(0,10)+' • '+e.label,money(e.value))));
  },get);get();
}
export function campaigns(C){
  const {box,load}=panel('کمپین‌های تخفیف');
  let page=1;
  const get=()=>load(()=>C.call('/bazar/v1/coupons',{query:{page}}),d=>{
    const code=input('کد تخفیف'),rate=input('درصد','number'),min=input('حداقل خرید'),limit=input('کل دفعات مجاز','number','50'),expires=input('انقضا','date');
    box.replaceChildren(field('کد تخفیف',code),field('درصد',rate),field('حداقل خرید',min),field('سقف استفاده در کل فروشگاه',limit),field('تاریخ انقضا',expires),
      action('انتشار کوپن',async()=>{
        if(!code.value.trim()||!(+rate.value>0 && +rate.value<=100)||!(+limit.value>0))throw Error('کد، درصد و سقف استفاده را بررسی کنید.');
        if(!confirm('این کوپن برای هر مشتری یک بار فعال شود؟'))return;
        await C.call('/bazar/v1/coupons',post({code:code.value.trim(),type:'percent',amount:rate.value,minimum_amount:digits(min.value),usage_limit:limit.value,usage_limit_per_user:1,individual_use:true,expires:expires.value}));
        page=1;get();
      }),h('h3',{},'کوپن‌ها'),...d.items.map(c=>h('section',{},metric(c.code,number(c.amount)+(c.type==='percent'?'٪':'')),note(({active:'فعال',expired:'منقضی',exhausted:'تمام‌شده',draft:'پیش‌نویس'})[c.state]||c.state))),
      h('div',{class:'ops-nav'},page>1?button('قبلی',()=>{page--;get();}):null,page<d.pages?button('بعدی',()=>{page++;get();}):null));
  },get);get();
}
function member(C,id){
  const {box,load}=panel('باشگاه مشتریان');
  const route=base+'club/'+id;
  function draw(d){
    const credit=input('اعتبار خرید','number'),rate=input('درصد هدیه','number','10');
    box.replaceChildren(metric('سطح',d.level),metric('امتیاز',number(d.points)),note('هر '+number(d.step)+' '+d.currency+' خرید یک امتیاز • ۳۰ نقره‌ای، ۱۰۰ طلایی'),
      note(d.gift?'آخرین کد فعال '+d.gift+' • '+number(d.amount)+(d.fixed?' '+d.currency:'٪'):'هدیه‌ای ثبت نشده است.'),...(d.gifts||[]).map(g=>note(g.code+' · '+number(g.amount)+(g.fixed?' '+d.currency:'٪')+' · '+g.state+' · '+g.until)),
      field('درصد تخفیف',rate),
      note('کوپن اختصاصی ایمیل این عضو، یک بار تا ۱۴ روز در حساب او نمایش داده می‌شود.'),
      field('اعتبار یک‌بارمصرف در واحد فروشگاه',credit),
      action('صدور اعتبار خرید',async()=>{
        if(!confirm('کوپن اعتباری '+credit.value+' '+d.currency+' یک‌بار مصرف تا ۱۴ روز برای این مشتری صادر شود؟'))return;
        draw(await C.call(route,post({kind:'credit',percent:credit.value})));
      }),
      action('صدور هدیه',async()=>{
        if(!confirm('کوپن '+rate.value+' درصدی برای عضو صادر شود؟'))return;
        draw(await C.call(route,post({percent:rate.value})));
      }));
  }
  const get=()=>load(()=>C.call(route),draw,get);get();
}
export function suggest(C,v,apply){
  const {box,close}=panel('دستیار محصول');
  const facts=h('textarea',{class:'in',rows:5,'aria-label':'اطلاعات محصول'},v.short_description||v.description);
  const tone=h('select',{class:'in'},[['standard','معمولی'],['friendly','صمیمی'],['technical','فنی']].map(([value,label])=>h('option',{value},label)));
  box.append(h('strong',{},v.name),field('مشخصات واقعی کالا',facts),field('لحن متن',tone),
    note('نام و متن بالا برای تولید پیشنهاد به OpenAI فرستاده می‌شود و ممکن است هزینه داشته باشد. اطلاعات شخصی وارد نکنید.'),
    action('ارسال و دریافت پیشنهاد',async()=>{
      if(!v.name.trim())throw Error('ابتدا نام کالا را وارد کنید.');
      const r=await C.call(base+'assistant',post({name:v.name,facts:facts.value,tone:tone.value}));
      box.replaceChildren(h('h3',{},r.name),note(r.short_description),h('p',{},r.description),note('سئو • '+r.seo_title+' / '+r.seo_desc+' / '+r.kw),
        button('جایگزینی متن‌ها در پیش‌نویس',()=>{apply(r);close();},'btn primary'));
    }));
}
export function dispatchSms(C,id){
  const {box,load}=panel('پیامک رهگیری');
  const route=base+'shipment/'+id;
  const get=()=>load(()=>C.call(route),d=>{
    box.replaceChildren(h('bdi',{},d.phone),h('pre',{},d.text),
      !d.tracking?note('ابتدا کد رهگیری را ذخیره کنید.'):d.sent?note('این کد قبلاً ارسال شده است.'):!d.enabled?note('تنظیمات کاوه‌نگار روی سرور لازم است.'):
      action('ارسال پیامک',async()=>{
        if(!confirm('پیامک به شماره '+d.phone+' ارسال شود؟'))return;
        await C.call(route,post({phone:d.phone,text:d.text}));box.replaceChildren(note('پیامک در کاوه‌نگار ثبت شد.'));
      }));
  },get);get();
}

export function paper(C,o,label){
  const {box,dialog}=panel((label?'برچسب ارسال':'صورتحساب')+' • '+o.number);
  dialog.classList.add('paper-copy');
  const ci=o.customer_info||{}, t=o.totals||{};
  box.append(h('strong',{},C.siteName),metric('گیرنده',ci.name||o.customer),metric('تلفن',ci.phone||'—'),
    h('p',{},o.shipping_address||''),metric('کد پستی',o.postcode||'—'));
  if(!label){
    for(const i of o.items||[])box.append(metric(i.name+' × '+number(i.qty),number(i.total)));
    box.append(metric('هزینه ارسال',number(t.shipping||0)),metric('مالیات',number(t.tax||0)),
      metric('جمع کل سفارش',number(t.total)+' '+o.currency));
  }
  box.append(button('چاپ یا ذخیره PDF در مرورگر',()=>window.print(),'btn primary'));
}
