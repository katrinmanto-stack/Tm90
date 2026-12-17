// ورود کاتالوگ PDF: استخراج جدول (قیمت، کد، نام، مشخصات و تصاویر اصلی)، قیمت‌گذاری، سئو و بازبینی پیش از ثبت.
// برای کاتالوگ «گجت هوم/پرودو» خواندن جدول دقیق است (pdf-table.js)؛ برای قالب ناشناخته فقط یک حدس متنی با قیمت خالی می‌دهد.
import { h } from './dom.js';
import { autoSeo } from './seo.js';
import { readPage, parsePage, looksLikeCatalog, repairPersian, imageToBlob } from './pdf-table.js';

let pdfjsPromise, tesseractPromise;
const fa = n => Number(n).toLocaleString('fa-IR');
// pdf.js داخل خود اپ است (app/vendor/pdfjs)؛ نیازی به اینترنت/CDN نیست.
async function pdfjs() {
  if (!pdfjsPromise) pdfjsPromise = import('../vendor/pdfjs/pdf.min.js').then(m => {
    m.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.min.js', import.meta.url).href; return m;
  });
  return pdfjsPromise;
}
async function tesseract() {
  if (!tesseractPromise) tesseractPromise = import('https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js');
  return tesseractPromise;
}
const digits = s => String(s ?? '').replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d));
const money = s => { const n=digits(s).replace(/[٬,،\s]/g,'').replace(/[^0-9]/g,''); return n && Number.isSafeInteger(Number(n)) ? Number(n) : null; };
const norm = s => String(s||'').replace(/\s+/g,' ').trim();
// ---- حدس متنی برای قالب‌های ناشناخته (قیمت عمداً خالی می‌ماند تا قیمت غلط ثبت نشود) ----
function pageLines(items) {
  const rows=new Map();
  for(const it of items){const t=norm(it.str);if(!t)continue;const y=Math.round(it.transform?.[5]||0);if(!rows.has(y))rows.set(y,[]);rows.get(y).push({x:it.transform?.[4]||0,t});}
  return [...rows.entries()].sort((a,b)=>b[0]-a[0]).map(([,p])=>p.sort((a,b)=>a.x-b.x).map(x=>x.t).join(' ').replace(/\s+/g,' ').trim()).filter(Boolean);
}
function candidates(lines,page) {
  const skuRe=/(?:[A-Z]{1,8}[-_])?[A-Z0-9]{3,}(?:[-_][A-Z0-9]+){0,4}/g, unknown='قالب PDF شناخته‌شده نیست؛ نام، SKU و قیمت را حتماً بررسی و قیمت را دستی وارد کنید.';
  const starts=[];
  lines.forEach((line,i)=>{const matches=[...line.matchAll(skuRe)];const m=matches.find(x=>/[A-Z]/.test(x[0])&&/\d/.test(x[0]));if(m)starts.push({i,sku:m[0]});});
  if(!starts.length)return [{name:'',sku:'',wholesale:'',description:'',page,images:[],raw:lines.join('\n'),warning:'SKU تشخیص داده نشد؛ فیلدها را دستی وارد کنید.'}];
  return starts.map((s,k)=>{
    const from=Math.max(0,s.i-3),to=starts[k+1]?.i??lines.length,block=lines.slice(from,to);
    const name=lines.slice(from,s.i).filter(x=>x.length>2).slice(-3).join(' ').replace(skuRe,'').trim();
    return {name,sku:s.sku,wholesale:'',description:block.filter(x=>x!==s.sku&& !/^[0-9۰-۹٠-٩,٬.\s]+$/.test(x)).join('\n'),page,images:[],raw:block.join('\n'),warning:unknown};
  });
}
// ---- کاتالوگ گجت هوم: ردیف‌های جدول + تصاویر اصلی به‌صورت فایل ----
async function imageFiles(r) {
  const list=[]; let k=0;
  for(const im of r.images){
    const out=await imageToBlob(im); im.data=null; im.bitmap=null; if(!out)continue; k++;
    const base=(r.sku||`p${r.page}`).replace(/[^A-Za-z0-9._-]+/g,'-');
    list.push({file:new File([out.blob],`${base}-${k}.${out.ext}`,{type:out.type}),url:URL.createObjectURL(out.blob),alt:r.name||r.sku,w:im.w,h:im.h});
  }
  return list;
}
async function catalogRows(data,pageNo) {
  const out=[];
  for(const r of parsePage(data,pageNo)){
    r.name=repairPersian(r.name); r.description=repairPersian(r.description);
    r.images=await imageFiles(r);
    out.push(r);
  }
  return out;
}
function inp(value,label,onInput,type='text') { const el=h('input',{class:'in',type,value:String(value??''),'aria-label':label});el.addEventListener('input',()=>onInput(el.value));return el; }
function area(value,label,onInput){const el=h('textarea',{class:'in','aria-label':label,rows:3});el.value=value||'';el.addEventListener('input',()=>onInput(el.value));return el;}
export function mountPdfImporter(host,ctx,onBack){
  let rows=[],busy=false,threshold=10000000,low=22,high=8,ocrOn=true,view='all';
  const needs=r=>!!r.warning||r.wholesale===''||r.duplicate||!r.sku;
  const shell=h('section',{class:'card'},h('h2',{},'ورود هوشمند محصولات از PDF'),h('p',{class:'help'},'استخراج اطلاعات و تمام تصاویر هر محصول از PDF، محاسبه قیمت و ساخت سئو؛ هیچ محصولی بدون تأیید شما ثبت یا منتشر نمی‌شود.'));
  const file=h('input',{class:'in',type:'file',accept:'application/pdf,.pdf','aria-label':'فایل PDF'}),settings=h('div',{class:'import-settings'}),preview=h('div',{class:'import-preview'}),status=h('div',{class:'msg',hidden:true});
  const parse=h('button',{class:'btn primary',type:'button'},'استخراج محصولات'),back=h('button',{class:'btn ghost',type:'button',onclick:onBack},'بازگشت'),create=h('button',{class:'btn primary',type:'button',disabled:true},'ثبت انتخاب‌شده‌ها به‌صورت پیش‌نویس');
  const show=(s,bad=false)=>{status.hidden=!s;status.className='msg '+(bad?'bad':'');status.textContent=s;};
  const priceFor=n=>n===''||n===null||!Number.isFinite(Number(n))?'':Math.round(Number(n)*(Number(n)<=threshold?1+low/100:1+high/100));
  function updateSeo(r){const seo=autoSeo({name:r.name,kw:r.seoKw||r.name,short_description:r.shortDescription||r.description,description:r.description},{siteName:ctx.siteName});if(!r.seoTitle)r.seoTitle=seo.title;if(!r.seoDesc)r.seoDesc=seo.desc;if(!r.slug)r.slug=seo.slug;if(!r.seoKw)r.seoKw=seo.kw;if(!r.alt)r.alt=seo.alts.main;}
  function renderSettings(){settings.replaceChildren(
    h('label',{class:'field'},h('span',{class:'lbl'},'آستانه قیمت (تومان)'),inp(threshold,'آستانه',v=>{threshold=money(v)||0;renderRows();})),
    h('label',{class:'field'},h('span',{class:'lbl'},'درصد افزایش تا آستانه'),inp(low,'درصد پایین',v=>{low=Math.max(0,Number(v)||0);renderRows();},'number')),
    h('label',{class:'field'},h('span',{class:'lbl'},'درصد افزایش بالای آستانه'),inp(high,'درصد بالا',v=>{high=Math.max(0,Number(v)||0);renderRows();},'number')),
    h('label',{class:'field'},h('span',{class:'lbl'},h('input',{type:'checkbox',checked:ocrOn,onchange:e=>ocrOn=e.target.checked}),' OCR (فقط برای PDF اسکن‌شده با قالب ناشناخته)'))
  );}
  function renderRows(){
    preview.replaceChildren();if(!rows.length){preview.append(h('p',{class:'help'},'هنوز محصولی استخراج نشده است.'));create.disabled=true;return;}
    const shown=rows.map((r,i)=>[r,i]).filter(([r])=>view==='all'||needs(r));
    const cards=shown.map(([r,i])=>{
      updateSeo(r);const check=h('input',{type:'checkbox',checked:r.selected!==false&&!r.duplicate,'aria-label':'انتخاب محصول'});check.addEventListener('change',()=>{r.selected=check.checked;updateCreate();});
      const field=(key,label,type='text')=>h('label',{class:'field'},h('span',{class:'lbl'},label),inp(r[key],label,v=>{r[key]=type==='number'?(v===''?'':Number(v)):v;if(['name','description','shortDescription'].includes(key)){r.seoTitle='';r.seoDesc='';r.seoKw='';r.slug='';updateSeo(r);}},type));
      const calc=h('b',{},priceFor(r.wholesale)===''?'—':Number(priceFor(r.wholesale)).toLocaleString('fa-IR'));
      const imgStatus=h('span',{class:'help'},r.images?.length?`${r.images.length} تصویر با کیفیت اصلی PDF؛ اولی تصویر شاخص و بقیه گالری`:'برای این محصول تصویری در PDF نیست');
      const imagePreview=h('div',{class:'row-actions'},...(r.images||[]).map((im,j)=>h('figure',{class:'import-image'},h('img',{src:im.url,alt:im.alt}),h('figcaption',{class:'help'},`تصویر ${j+1}${im.w?` · ${im.w}×${im.h}`:''}`))));
      return h('article',{class:'card import-row'},h('div',{class:'prow'},check,h('b',{},`محصول ${fa(i+1)} · صفحه ${fa(r.page)}`),r.duplicate?h('span',{class:'tag warn'},'SKU تکراری؛ انتخاب نکنید'):null),
        field('name','نام محصول'),field('sku','SKU'),field('wholesale','قیمت عمده (تومان)','number'),h('div',{class:'pprice'},'قیمت فروش: ',calc,' تومان'),
        field('description','توضیحات و مشخصات استخراج‌شده'),field('shortDescription','توضیحات کوتاه'),
        h('details',{},h('summary',{},'تنظیمات سئو (قابل ویرایش)'),field('seoTitle','عنوان سئو'),field('seoDesc','توضیحات متا'),field('seoKw','کلمه کلیدی اصلی'),field('slug','نامک انگلیسی'),field('alt','متن جایگزین تصویر (ALT)')),
        h('div',{class:'field'},h('span',{class:'lbl'},'تصاویر استخراج‌شده از PDF'),imgStatus,imagePreview),r.warning?h('p',{class:'help'},r.warning):null,
        h('details',{},h('summary',{},'متن خام PDF'),h('pre',{class:'help'},r.raw||'')));
    });
    const nNeeds=rows.filter(needs).length;
    const bar=h('div',{class:'row-actions import-bar'},
      h('button',{class:'chip'+(view==='all'?' on':''),type:'button','data-view-all':'',onclick:()=>{view='all';renderRows();}},`همه (${fa(rows.length)})`),
      h('button',{class:'chip'+(view==='check'?' on':''),type:'button','data-view-check':'',onclick:()=>{view='check';renderRows();}},`نیازمند بررسی (${fa(nNeeds)})`),
      h('button',{class:'btn ghost',type:'button','data-select-all':'',onclick:()=>{rows.forEach(r=>{if(!r.duplicate)r.selected=true;});renderRows();}},'انتخاب همه'),
      h('button',{class:'btn ghost',type:'button','data-select-none':'',onclick:()=>{rows.forEach(r=>r.selected=false);renderRows();}},'هیچ‌کدام'));
    preview.replaceChildren(h('p',{class:'help'},`${fa(rows.length)} رکورد شناسایی شد. قیمت‌ها و محتوای سئو را بازبینی کنید.`),bar,...cards);
    updateCreate();
  }
  function updateCreate(){create.disabled=busy||!rows.some(r=>r.selected!==false&&!r.duplicate&&r.name.trim()&&r.sku.trim()&&r.wholesale!==''&&Number.isFinite(Number(r.wholesale)));}
  parse.addEventListener('click',async()=>{
    const f=file.files?.[0];if(!f)return show('ابتدا فایل PDF را انتخاب کنید.',true);if(f.size>50*1024*1024)return show('حجم PDF نباید بیشتر از ۵۰ مگابایت باشد.',true);
    parse.disabled=true;show('در حال خواندن PDF…');
    try{
      const lib=await pdfjs(),pdf=await lib.getDocument({data:await f.arrayBuffer()}).promise;rows=[];view='all';
      let catalog=false,skuNote='';
      for(let p=1;p<=pdf.numPages;p++){
        show(`در حال پردازش صفحه ${fa(p)} از ${fa(pdf.numPages)}…`);const page=await pdf.getPage(p),data=await readPage(page,lib.OPS);
        if(p===1)catalog=looksLikeCatalog(data);
        if(catalog){rows.push(...await catalogRows(data,p));continue;}
        let lines=pageLines((await page.getTextContent()).items);
        if(lines.join('').replace(/\s/g,'').length<12&&ocrOn){const vp=page.getViewport({scale:1.8}),canvas=document.createElement('canvas');canvas.width=Math.ceil(vp.width);canvas.height=Math.ceil(vp.height);await page.render({canvasContext:canvas.getContext('2d'),viewport:vp}).promise;show(`OCR صفحه ${p}…`);const T=await tesseract();const res=await(T.default||T).recognize(canvas,'fas+eng');lines=String(res.data?.text||'').split('\n').map(norm).filter(Boolean);}
        rows.push(...candidates(lines,p));
      }
      const seen=new Set();for(const r of rows){const key=r.sku.toLowerCase();if(key&&seen.has(key)){r.duplicate=true;r.selected=false;r.warning=(r.warning?r.warning+' · ':'')+'SKU در همین PDF تکرار شده است.';}if(key)seen.add(key);}
      try{ // یک درخواست برای همه‌ی SKUها (قالب ۴٫۲۴+)
        const q=await ctx.call('/bazar/v1/products/sku-check',{method:'POST',body:{skus:[...new Set(rows.map(r=>r.sku).filter(Boolean))]}});
        for(const r of rows){if(r.sku&&q.existing&&q.existing[r.sku]){r.duplicate=true;r.selected=false;r.warning=(r.warning?r.warning+' · ':'')+'این SKU از قبل در فروشگاه وجود دارد.';}}
      }catch{skuNote=' بررسی SKUهای موجود در فروشگاه انجام نشد (به قالب بازار ۴٫۲۴ یا بالاتر نیاز دارد)؛ ثبت محصول تکراری را خود فروشگاه رد می‌کند.';}
      renderRows();const imageCount=rows.reduce((n,r)=>n+(r.images?.length||0),0),noPrice=rows.filter(r=>r.wholesale==='').length;
      if(!rows.length)show('هیچ محصولی پیدا نشد.',true);
      else show(`پردازش «${f.name}» تمام شد: ${fa(rows.length)} محصول، ${fa(imageCount)} تصویر${noPrice?`؛ ${fa(noPrice)} محصول قیمت عددی ندارد (call/N/A) و باید دستی قیمت بگیرد`:''}.${catalog?'':' قالب PDF ناشناخته بود؛ قیمت‌ها خالی ماندند.'}${skuNote}`,!catalog||!!skuNote);
    }catch(e){show('پردازش PDF ناموفق بود: '+(e.message||'خطای نامشخص'),true);}finally{parse.disabled=false;}
  });
  create.addEventListener('click',async()=>{
    const selected=rows.filter(r=>r.selected!==false&&!r.duplicate&&r.name.trim()&&r.sku.trim()&&r.wholesale!==''&&Number.isFinite(Number(r.wholesale)));
    if(!selected.length)return show('هیچ ردیف معتبر و انتخاب‌شده‌ای وجود ندارد.',true);
    const skipped=rows.filter(r=>r.selected!==false&&!r.duplicate&&!selected.includes(r)).length;
    if(!confirm(`${fa(selected.length)} محصول با قیمت‌های محاسبه‌شده به‌صورت پیش‌نویس ساخته شود؟`+(skipped?`\n(${fa(skipped)} ردیف انتخاب‌شده به‌خاطر نبود قیمت، نام یا SKU رد می‌شود.)`:'')))return;
    busy=true;create.disabled=true;let done=0,failed=[];
    for(const r of selected){try{
      updateSeo(r);const payload={name:r.name,sku:r.sku,regular_price:String(priceFor(r.wholesale)),status:'draft',description:r.description,short_description:r.shortDescription||r.description,slug:r.slug,seo:{title:r.seoTitle,desc:r.seoDesc,kw:r.seoKw}};
      if(r.images?.length){const uploaded=[];for(const im of r.images){const up=await ctx.upload(im.file);if(up?.id)uploaded.push({id:up.id,alt:r.alt||im.alt||r.name});}if(uploaded.length){payload.image={id:uploaded[0].id};payload.gallery=uploaded.slice(1).map(x=>({id:x.id}));payload.alts=Object.fromEntries(uploaded.map(x=>[x.id,x.alt]));}}
      await ctx.call('/bazar/v1/products',{method:'POST',body:payload});done++;
    }catch(e){failed.push(`${r.sku}: ${e.message}`);}show(`ثبت ${fa(done+failed.length)} از ${fa(selected.length)} · موفق ${fa(done)} · ناموفق ${fa(failed.length)}`);}
    busy=false;renderRows();show(`پایان ورود: ${fa(done)} موفق، ${fa(failed.length)} ناموفق. همه محصولات پیش‌نویس هستند.`+(failed.length?'\n'+failed.slice(0,8).join('\n'):''),failed.length>0);
  });
  renderSettings();renderRows();shell.append(h('label',{class:'field'},h('span',{class:'lbl'},'فایل کاتالوگ PDF'),file),settings,h('div',{class:'row-actions'},parse,back),status,preview,create);host.replaceChildren(shell);
}
