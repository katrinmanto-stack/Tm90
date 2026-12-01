// ورود کاتالوگ PDF: استخراج متن، OCR جایگزین، قیمت‌گذاری، سئو، تصویر و بازبینی پیش از ثبت.
import { h } from './dom.js';
import { autoSeo } from './seo.js';

let pdfjsPromise, tesseractPromise;
async function pdfjs() {
  if (!pdfjsPromise) pdfjsPromise = import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs').then(m => {
    m.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs'; return m;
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
function pageLines(items) {
  const rows=new Map();
  for(const it of items){const t=norm(it.str);if(!t)continue;const y=Math.round(it.transform?.[5]||0);if(!rows.has(y))rows.set(y,[]);rows.get(y).push({x:it.transform?.[4]||0,t});}
  return [...rows.entries()].sort((a,b)=>b[0]-a[0]).map(([,p])=>p.sort((a,b)=>a.x-b.x).map(x=>x.t).join(' ').replace(/\s+/g,' ').trim()).filter(Boolean);
}
// PDFهای جدولی تأمین‌کننده باید بر اساس مختصات ستون‌ها خوانده شوند؛
// استخراج «آخرین عددِ متن» باعث می‌شد ظرفیت باتری/توان/شماره مشخصات به‌جای قیمت ثبت شود.
export function candidatesFromItems(items,page){
  const skuRe=/^(?=.*[A-Z])(?=.*\d)[A-Z0-9][A-Z0-9._/-]{2,24}$/i;
  const words=(items||[]).filter(it=>norm(it.str)).map(it=>({
    t:norm(it.str), x:Number(it.transform?.[4]||0), y:Number(it.transform?.[5]||0)
  }));
  const skuWords=words.filter(w=>w.x>=390&&w.x<=470&&skuRe.test(w.t));
  const skuRows=[];
  for(const w of skuWords){
    if(!skuRows.some(r=>r.sku.toLowerCase()===w.t.toLowerCase()&&Math.abs(r.y-w.y)<2.5))skuRows.push({sku:w.t,y:w.y});
  }
  if(!skuRows.length)return null;
  // کدهای رنگی/چند SKU ممکن است در یک ردیف مشترک باشند؛ آن‌ها را در یک بازه‌ی عمودی گروه می‌کنیم.
  const clusters=[];
  for(const r of skuRows.sort((a,b)=>a.y-b.y)){
    let c=clusters[clusters.length-1];
    if(!c||r.y-c.maxY>18){c={rows:[],minY:r.y,maxY:r.y};clusters.push(c);}
    c.rows.push(r);c.minY=Math.min(c.minY,r.y);c.maxY=Math.max(c.maxY,r.y);
  }
  const output=[];
  for(let ci=0;ci<clusters.length;ci++){
    const c=clusters[ci],cy=(c.minY+c.maxY)/2;
    const prev=clusters[ci-1],next=clusters[ci+1];
    const top=prev?(prev.maxY+cy)/2:cy-42;
    const bottom=next?(cy+next.minY)/2:cy+42;
    const inRow=(w)=>w.y>=top&&w.y<=bottom;
    const nameWords=words.filter(w=>w.x>=465&&inRow(w));
    const detailWords=words.filter(w=>w.x>=225&&w.x<=335&&inRow(w));
    const priceWords=words.filter(w=>w.x>=25&&w.x<=100&&Math.abs(w.y-cy)<=12);
    const groupLines=(arr)=>{
      const lines=[];
      for(const w of arr){let line=lines.find(l=>Math.abs(l.y-w.y)<2.8);if(!line){line={y:w.y,parts:[]};lines.push(line);}line.parts.push(w);}
      return lines.sort((a,b)=>b.y-a.y).map(l=>{const fa=l.parts.filter(w=>/[\u0600-\u06FF]/.test(w.t)).sort((a,b)=>b.x-a.x);const en=l.parts.filter(w=>!/[\u0600-\u06FF]/.test(w.t)).sort((a,b)=>a.x-b.x);return [...fa,...en].map(w=>w.t).join(' ').trim();}).filter(Boolean);
    };
    const name=groupLines(nameWords).join(' ').replace(/&amp;/gi,'&').replace(/\s+/g,' ').trim().replace(new RegExp(c.rows.map(r=>r.sku.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|'),'gi'),'').replace(/\s+/g,' ').trim();
    const description=groupLines(detailWords).join('\n').trim();
    const priceText=priceWords.sort((a,b)=>Math.abs(a.y-cy)-Math.abs(b.y-cy))[0]?.t||'';
    const price=money(priceText);
    const raw=[name,...groupLines(detailWords),...c.rows.map(r=>r.sku),priceText].filter(Boolean).join('\n');
    for(const skuRow of c.rows){
      const warnings=[];
      if(!name)warnings.push('عنوان محصول از ستون نام به‌طور مطمئن استخراج نشد.');
      if(price===null)warnings.push(/call|\*{2,}/i.test(priceText)?'قیمت در کاتالوگ نامشخص است و باید دستی وارد شود.':'قیمت از ستون قیمت تأمین‌کننده تشخیص داده نشد.');
      output.push({name,sku:skuRow.sku,wholesale:price??'',description,page,skuY:skuRow.y,images:[],raw,warning:warnings.join(' '),priceSource:priceText});
    }
  }
  return output;
}
function candidates(lines,page,items=[]){
  // PDF متنی: فقط ستون واقعی SKU/قیمت/نام/مشخصات بررسی می‌شود.
  const positioned=candidatesFromItems(items,page);
  if(positioned?.length)return positioned;
  // OCR یا PDF فاقد لایه‌ی متنی: استخراج محافظه‌کارانه؛ قیمت مبهم عمداً خالی می‌ماند.
  const skuRe=/(?:[A-Z]{1,8}[-_])?[A-Z0-9]{3,}(?:[-_/][A-Z0-9]+){0,4}/g;
  const starts=[];
  lines.forEach((line,i)=>{const m=[...line.matchAll(skuRe)].find(x=>/[A-Z]/.test(x[0])&&/\d/.test(x[0]));if(m)starts.push({i,sku:m[0]});});
  if(!starts.length)return [{name:'',sku:'',wholesale:'',description:'',page,raw:lines.join('\n'),warning:'SKU تشخیص داده نشد؛ اطلاعات این صفحه را دستی بررسی کنید.'}];
  return starts.map((s,k)=>{
    const from=Math.max(0,s.i-3),to=starts[k+1]?.i??lines.length,block=lines.slice(from,to);
    const name=lines.slice(from,s.i).filter(x=>x.length>2).slice(-3).join(' ').replace(skuRe,'').trim();
    return {name,sku:s.sku,wholesale:'',description:block.filter(x=>x!==s.sku).join('\n'),page,images:[],raw:block.join('\n'),warning:'این PDF فاقد مختصات متنی قابل اتکا است؛ قیمت خرید را از روی ستون PDF دستی وارد و تأیید کنید.'};
  });
}
// مرزهای ردیف جدول را از خطوط افقی صفحه پیدا می‌کند و دو ستون تصویر را جداگانه برش می‌زند.
async function extractProductImages(page, candidates, pageNumber) {
  const scale = 2;
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
  await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const x0 = Math.round(78 * scale), x1 = Math.round(244 * scale);
  const pixels = ctx.getImageData(x0, 0, x1 - x0, canvas.height).data;
  const lineYs = [];
  for (let y = 0; y < canvas.height; y++) {
    let dark = 0;
    for (let x = 0; x < x1 - x0; x++) {
      const k = (y * (x1 - x0) + x) * 4;
      if ((pixels[k] + pixels[k + 1] + pixels[k + 2]) / 3 < 95) dark++;
    }
    if (dark > (x1 - x0) * 0.62) lineYs.push(y / scale);
  }
  const boundaries = [];
  for (const y of lineYs) {
    if (!boundaries.length || y - boundaries[boundaries.length - 1] > 1.5) boundaries.push(y);
    else boundaries[boundaries.length - 1] = (boundaries[boundaries.length - 1] + y) / 2;
  }
  const cols = [[89, 153], [170, 233]];
  const out = [];
  for (const row of candidates) {
    if (row.skuY == null) { row.images = []; continue; }
    const y = Number(page.view[3]) - row.skuY;
    let top = [...boundaries].reverse().find(v => v < y - 2);
    let bottom = boundaries.find(v => v > y + 2);
    if (top == null) top = Math.max(0, y - 36.5);
    if (bottom == null) bottom = Math.min(viewport.height / scale, y + 36.5);
    // برخی جدول‌ها ردیف‌های ادغام‌شده دارند؛ نزدیک‌ترین مرزهای معتبر را نگه می‌داریم.
    if (bottom - top < 18 || bottom - top > 180) { top = Math.max(0, y - 36.5); bottom = Math.min(viewport.height / scale, y + 36.5); }
    row.images = [];
    for (let ci = 0; ci < cols.length; ci++) {
      const [lx, rx] = cols[ci];
      const sx = Math.round(lx * scale), sy = Math.round((top + 2) * scale);
      const sw = Math.round((rx - lx) * scale), sh = Math.max(1, Math.round((bottom - top - 4) * scale));
      const crop = document.createElement('canvas'); crop.width = sw; crop.height = sh;
      const cc = crop.getContext('2d', { willReadFrequently: true });
      cc.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
      const data = cc.getImageData(0, 0, sw, sh).data;
      let nonWhite = 0, samples = 0;
      for (let py = 2; py < sh - 2; py += 3) for (let px = 2; px < sw - 2; px += 3) {
        const k = (py * sw + px) * 4; samples++;
        if (Math.min(data[k], data[k + 1], data[k + 2]) < 222) nonWhite++;
      }
      if (samples && nonWhite / samples > 0.012) {
        const blob = await new Promise(resolve => crop.toBlob(resolve, 'image/jpeg', 0.9));
        if (blob) {
          const file = new File([blob], `catalog-p${pageNumber}-image${ci + 1}.jpg`, { type: 'image/jpeg' });
          row.images.push({ file, url: URL.createObjectURL(blob), alt: row.name || row.sku });
        }
      }
    }
    out.push(...row.images);
  }
  return out.length;
}
function inp(value,label,onInput,type='text') { const el=h('input',{class:'in',type,value:String(value??''),'aria-label':label});el.addEventListener('input',()=>onInput(el.value));return el; }
function area(value,label,onInput){const el=h('textarea',{class:'in','aria-label':label,rows:3});el.value=value||'';el.addEventListener('input',()=>onInput(el.value));return el;}
export function mountPdfImporter(host,ctx,onBack){
  const savedPricing=(()=>{try{return JSON.parse(localStorage.getItem('sungold_pdf_pricing')||'{}');}catch{return {};}})();
  let rows=[],busy=false,threshold=Number(savedPricing.threshold)||10000000,low=Number.isFinite(Number(savedPricing.low))?Number(savedPricing.low):22,high=Number.isFinite(Number(savedPricing.high))?Number(savedPricing.high):8,ocrOn=true;
  const savePricing=()=>{try{localStorage.setItem('sungold_pdf_pricing',JSON.stringify({threshold,low,high}));}catch{}};
  const shell=h('section',{class:'card'},h('h2',{},'ورود هوشمند محصولات از PDF'),h('p',{class:'help'},'استخراج اطلاعات و تمام تصاویر هر محصول از PDF، محاسبه قیمت و ساخت سئو؛ هیچ محصولی بدون تأیید شما ثبت یا منتشر نمی‌شود.'));
  const file=h('input',{class:'in',type:'file',accept:'application/pdf,.pdf','aria-label':'فایل PDF'}),settings=h('div',{class:'import-settings'}),preview=h('div',{class:'import-preview'}),status=h('div',{class:'msg',hidden:true});
  const parse=h('button',{class:'btn primary',type:'button'},'استخراج محصولات'),back=h('button',{class:'btn ghost',type:'button',onclick:onBack},'بازگشت'),create=h('button',{class:'btn primary',type:'button',disabled:true},'ثبت انتخاب‌شده‌ها به‌صورت پیش‌نویس');
  const show=(s,bad=false)=>{status.hidden=!s;status.className='msg '+(bad?'bad':'');status.textContent=s;};
  const priceFor=n=>n===''||n===null||!Number.isFinite(Number(n))||Number(n)<=0?'':Math.round(Number(n)*(Number(n)<=threshold?1+low/100:1+high/100));
  function updateSeo(r){const seo=autoSeo({name:r.name,kw:r.seoKw||r.name,short_description:r.shortDescription||r.description,description:r.description},{siteName:ctx.siteName});if(!r.seoTitle)r.seoTitle=seo.title;if(!r.seoDesc)r.seoDesc=seo.desc;if(!r.slug)r.slug=seo.slug;if(!r.seoKw)r.seoKw=seo.kw;if(!r.alt)r.alt=seo.alts.main;}
  function renderSettings(){settings.replaceChildren(
    h('label',{class:'field'},h('span',{class:'lbl'},'آستانه قیمت (تومان)'),inp(threshold,'آستانه',v=>{threshold=money(v)||0;savePricing();renderRows();})),
    h('label',{class:'field'},h('span',{class:'lbl'},'درصد افزایش تا آستانه'),inp(low,'درصد پایین',v=>{low=Math.max(0,Number(v)||0);savePricing();renderRows();},'number')),
    h('label',{class:'field'},h('span',{class:'lbl'},'درصد افزایش بالای آستانه'),inp(high,'درصد بالا',v=>{high=Math.max(0,Number(v)||0);savePricing();renderRows();},'number')),
    h('label',{class:'field'},h('span',{class:'lbl'},h('input',{type:'checkbox',checked:ocrOn,onchange:e=>ocrOn=e.target.checked}),' فعال‌سازی OCR برای PDF اسکن‌شده'))
  );}
  function renderRows(){
    preview.replaceChildren();if(!rows.length){preview.append(h('p',{class:'help'},'هنوز محصولی استخراج نشده است.'));create.disabled=true;return;}
    const cards=rows.map((r,i)=>{
      updateSeo(r);const check=h('input',{type:'checkbox',checked:r.selected!==false&&!r.duplicate,'aria-label':'انتخاب محصول'});check.addEventListener('change',()=>r.selected=check.checked);
      const field=(key,label,type='text')=>h('label',{class:'field'},h('span',{class:'lbl'},label),inp(r[key],label,v=>{r[key]=type==='number'?(v===''?'':Number(v)):v;if(['name','description','shortDescription'].includes(key)){r.seoTitle='';r.seoDesc='';r.seoKw='';r.slug='';updateSeo(r);}},type));
      const calc=h('b',{},priceFor(r.wholesale)===''?'—':Number(priceFor(r.wholesale)).toLocaleString('fa-IR'));
      const imgStatus=h('span',{class:'help'},r.images?.length?`${r.images.length} تصویر خودکار از PDF استخراج شد`:'برای این محصول تصویری در ستون عکس پیدا نشد');
      const imagePreview=h('div',{class:'row-actions'},...(r.images||[]).map((im,j)=>h('figure',{class:'import-image'},h('img',{src:im.url,alt:im.alt,style:'max-width:110px;max-height:110px;object-fit:contain'}),h('figcaption',{class:'help'},`تصویر ${j+1}`))));
      return h('article',{class:'card import-row'},h('div',{class:'prow'},check,h('b',{},`محصول ${i+1} · صفحه ${r.page}`),r.duplicate?h('span',{class:'tag warn'},'SKU تکراری؛ انتخاب نکنید'):null),
        field('name','نام محصول'),field('sku','SKU'),field('wholesale','قیمت عمده (تومان)','number'),h('div',{class:'pprice'},'قیمت فروش: ',calc,' تومان'),
        field('description','توضیحات و مشخصات استخراج‌شده'),field('shortDescription','توضیحات کوتاه'),
        h('details',{},h('summary',{},'تنظیمات سئو (قابل ویرایش)'),field('seoTitle','عنوان سئو'),field('seoDesc','توضیحات متا'),field('seoKw','کلمه کلیدی اصلی'),field('slug','نامک انگلیسی'),field('alt','متن جایگزین تصویر (ALT)')),
        h('div',{class:'field'},h('span',{class:'lbl'},'تصاویر استخراج‌شده از PDF'),imgStatus,imagePreview),r.warning?h('p',{class:'help'},r.warning):null,
        h('details',{},h('summary',{},'متن خام PDF'),h('pre',{class:'help'},r.raw||'')));
    });
    preview.replaceChildren(h('p',{class:'help'},`${rows.length} رکورد شناسایی شد. قیمت‌ها و محتوای سئو را بازبینی کنید.`),...cards);
    create.disabled=busy||!rows.some(r=>r.selected!==false&&!r.duplicate&&r.name.trim()&&r.sku.trim()&&r.wholesale!==''&&Number.isFinite(Number(r.wholesale))&&Number(r.wholesale)>0);
  }
  parse.addEventListener('click',async()=>{
    const f=file.files?.[0];if(!f)return show('ابتدا فایل PDF را انتخاب کنید.',true);if(f.size>50*1024*1024)return show('حجم PDF نباید بیشتر از ۵۰ مگابایت باشد.',true);
    parse.disabled=true;show('در حال خواندن PDF…');
    try{
      const pdf=await(await pdfjs()).getDocument({data:await f.arrayBuffer()}).promise;rows=[];
      for(let p=1;p<=pdf.numPages;p++){
        show(`در حال پردازش صفحه ${p} از ${pdf.numPages}…`);const page=await pdf.getPage(p),tc=await page.getTextContent();let lines=pageLines(tc.items);
        if(lines.join('').replace(/\s/g,'').length<12&&ocrOn){const vp=page.getViewport({scale:1.8}),canvas=document.createElement('canvas');canvas.width=Math.ceil(vp.width);canvas.height=Math.ceil(vp.height);await page.render({canvasContext:canvas.getContext('2d'),viewport:vp}).promise;const T=await tesseract();const result=await T.recognize(canvas,'fas+eng');lines=String(result.data.text||'').split(/\r?\n/).map(norm).filter(Boolean);}
        const pageRows=candidates(lines,p,tc.items);
        await extractProductImages(page,pageRows,p);
        rows.push(...pageRows);
      }
      const seen=new Map();for(const r of rows){const key=r.sku.toLowerCase();if(key&&seen.has(key)){r.duplicate=true;r.selected=false;const old=seen.get(key);const conflict=String(old.wholesale)!==String(r.wholesale);if(conflict){old.duplicate=true;old.selected=false;old.warning=(old.warning?' · ':'')+'SKU تکراری با قیمت‌های متفاوت؛ بررسی دستی الزامی است.';}r.warning=(r.warning?' · ':'')+(conflict?'SKU تکراری با قیمت‌های متفاوت؛ بررسی دستی الزامی است.':'SKU در همین PDF تکرار شده است.');}else if(key)seen.set(key,r);}
      for(const r of rows){if(!r.sku)continue;try{const q=await ctx.call('/bazar/v1/products/sku/'+encodeURIComponent(r.sku));if(q.exists){r.duplicate=true;r.selected=false;r.warning=(r.warning?' · ':'')+'این SKU از قبل در فروشگاه وجود دارد.';}}catch{r.warning=(r.warning?' · ':'')+'بررسی SKU در فروشگاه ناموفق بود؛ قبل از ثبت بررسی کنید.';}}
      renderRows();const imageCount=rows.reduce((n,r)=>n+(r.images?.length||0),0);show(`پردازش «${f.name}» تمام شد؛ ${pdf.numPages} صفحه و ${imageCount} تصویر محصول استخراج شد.`);
    }catch(e){show('پردازش PDF ناموفق بود: '+(e.message||'خطای نامشخص'),true);}finally{parse.disabled=false;}
  });
  create.addEventListener('click',async()=>{
    const selected=rows.filter(r=>r.selected!==false&&!r.duplicate&&r.name.trim()&&r.sku.trim()&&r.wholesale!==''&&Number.isFinite(Number(r.wholesale))&&Number(r.wholesale)>0);
    if(!selected.length)return show('هیچ ردیف معتبر و انتخاب‌شده‌ای وجود ندارد.',true);
    if(!confirm(`${selected.length} محصول با قیمت‌های محاسبه‌شده به‌صورت پیش‌نویس ساخته شود؟`))return;
    busy=true;create.disabled=true;let done=0,failed=[];
    for(const r of selected){try{
      updateSeo(r);const payload={name:r.name,sku:r.sku,regular_price:String(priceFor(r.wholesale)),status:'draft',description:r.description,short_description:r.shortDescription||r.description,slug:r.slug,seo:{title:r.seoTitle,desc:r.seoDesc,kw:r.seoKw}};
      if(r.images?.length){const uploaded=[];for(const im of r.images){const up=await ctx.upload(im.file);if(up?.id)uploaded.push({id:up.id,alt:r.alt||im.alt||r.name});}if(uploaded.length){payload.image={id:uploaded[0].id};payload.gallery=uploaded.slice(1).map(x=>({id:x.id}));payload.alts=Object.fromEntries(uploaded.map(x=>[x.id,x.alt]));}}
      await ctx.call('/bazar/v1/products',{method:'POST',body:payload});done++;
    }catch(e){failed.push(`${r.sku}: ${e.message}`);}show(`ثبت ${done+failed.length} از ${selected.length} · موفق ${done} · ناموفق ${failed.length}`);}
    busy=false;renderRows();show(`پایان ورود: ${done} موفق، ${failed.length} ناموفق. همه محصولات پیش‌نویس هستند.`+(failed.length?'\n'+failed.slice(0,8).join('\n'):''),failed.length>0);
  });
  renderSettings();renderRows();shell.append(h('label',{class:'field'},h('span',{class:'lbl'},'فایل کاتالوگ PDF'),file),settings,h('div',{class:'row-actions'},parse,back),status,preview,create);host.replaceChildren(shell);
      }
