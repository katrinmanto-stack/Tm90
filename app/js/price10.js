import {h} from './dom.js'
export const digits=s=>String(s??'').replace(/[۰-۹]/g,c=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(c)).replace(/[٠-٩]/g,c=>'٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/٫/g,'.')
export function clean(s){
 let v=digits(s).trim()
 if(/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(v))v=v.replace(/,/g,'')
 return v.replace(/٬/g,'').replace(/[,،]/g,'.')
}
export const valid=s=>/^\d{1,11}(?:\.\d{1,2})?$/.test(String(s))
export function format(s){
 let v=clean(s);if(!/^\d*(\.\d*)?$/.test(v))return String(s)
 let [i,f]=v.split('.')
 return (i.replace(/\B(?=(\d{3})+(?!\d))/g,'٬')+(f===undefined?'':'٫'+f)).replace(/\d/g,n=>'۰۱۲۳۴۵۶۷۸۹'[n])
}
export const cents=x=>Math.round(Number(x)*100)
export function calc(v,dp=2){
 let {cost='',wanted='',rate='',regular_price:base='',sale_price:sale=''}=v
 let locked=wanted!=='',factor=10**dp,units=x=>Math.round(Number(x)*factor)
 if([cost,wanted,rate].some(x=>x!==''&&!valid(x))||Number(rate)>=100)throw Error('مبلغ تا دو رقم اعشار و درصد کمتر از ۱۰۰ وارد کنید.')
 if(locked){
  if(cost==='')throw Error('قیمت خرید را وارد کنید.')
  let target=cents(cost)+cents(wanted),den=10000-cents(rate)
  if(!target||target%(100/factor))throw Error('جمع خرید و سود باید با تعداد اعشار فروشگاه سازگار باشد.')
  let q=BigInt(den),t=BigInt(target/(100/factor))
  base=String(Number((t*10000n+q/2n)/q)/factor)
 }
 if(v.auto||locked){
  if(base&&!valid(base))throw Error('قیمت اصلی را بررسی کنید.')
  sale=Number(rate)&&base?String(Number((BigInt(units(base))*BigInt(10000-cents(rate))+5000n)/10000n)/factor):''
 }
 if([base,sale].some(x=>x!==''&&(!valid(x)||units(x)/factor!==Number(x))))throw Error('حداکثر اعشار مجاز فروشگاه '+format(dp)+' است.')
 if(sale!==''&&(!Number(sale)||Number(sale)>=Number(base)))throw Error('قیمت ویژه باید مثبت و کمتر از قیمت اصلی باشد.')
 if(locked&&cents(sale||base)!==cents(cost)+cents(wanted))throw Error('سود دلخواه قابل دستیابی نیست.')
 return {regular_price:base,sale_price:sale}
}
export const btn=(title,fn)=>h('button',{type:'button',class:'btn ghost sm',onclick:fn},title)
export function priceBox(v,meta,touch){
 const box=h('div',{class:'sgprice'}),msg=h('div',{class:'p10result','aria-live':'polite'}),inputs={},choices=[]
 const dp=Math.min(2,meta?.precision??2),unit=meta?.currency||'واحد فروشگاه'
 function field(k,title){
  const el=inputs[k]=h('input',{class:'in',dir:'ltr',inputmode:'decimal',autocomplete:'off',value:format(v[k]??'')})
  el.oninput=()=>{
   let tail=clean(el.value.slice(el.selectionStart)).length
   v[k]=clean(el.value);el.value=format(v[k]);let pos=el.value.length
   while(pos>0&&tail){if(el.value[--pos]!=='٬')tail--}
   el.setSelectionRange(pos,pos)
   if(k==='sale_price'){v.auto=false;v.rate=''}
   if(k==='rate')v.auto=true
   update(k)
  }
  return h('label',{},title,el)
 }
 function update(key){
  let lock=!!v.wanted
  inputs.regular_price.readOnly=lock||!!meta?.order10;inputs.sale_price.readOnly=lock
  try{
   if(key){v.priceTouched=true;Object.assign(v,calc(v,dp))}
   for(let k of ['regular_price','sale_price'])if(k!==key)inputs[k].value=format(v[k]||'')
   if(key&&!v.auto&&!lock)v.rate=v.sale_price&&+v.regular_price?String(Math.round((1-v.sale_price/v.regular_price)*10000)/100):''
   if(key!=='rate')inputs.rate.value=format(v.rate||(!v.auto&&v.sale_price&&+v.regular_price?Math.round((1-v.sale_price/v.regular_price)*10000)/100:''))
   let price=v.sale_price||v.regular_price
   msg.textContent=price?'پرداختی '+format(price)+' '+unit+(v.cost!==''&&v.cost!=null?' • سود ناخالص '+format((cents(price)-cents(v.cost))/100):''):'هر مبلغ به '+unit
   if(key)delete v.priceError;else if(v.priceError)msg.textContent=v.priceError
  }catch(e){v.priceError=e.message;msg.textContent=e.message}
  for(let [b,k,n] of choices)b.classList.toggle('on10',String(v[k])===String(n))
  if(key)touch()
 }
 function rates(k,nums,names){return h('div',{class:'keys10'},nums.map((n,i)=>{
  let b=btn(names?.[i]??(n?format(n)+'٪':'لغو'),()=>{v[k]=String(n||'');inputs[k].value=format(v[k]);if(k==='rate'||n)v.auto=true;update(k)})
  choices.push([b,k,n]);return b
 }))}
 if(meta?.profit10)box.append(field('cost','بهای خرید هر عدد • '+unit),field('wanted','سود ثابت هر عدد • '+unit),rates('wanted',[700000,1000000,2000000,0].map(n=>meta.currencyCode==='IRR'?n*10:n),meta.currencyCode==='IRR'?['۷ میلیون','۱۰ میلیون','۲۰ میلیون','دستی']:['۷۰۰ هزار','۱ میلیون','۲ میلیون','دستی']),h('small',{},'با تعیین سود، قیمت اصلی از روی بهای خرید و درصد تخفیف محاسبه می‌شود.'))
 box.append(field('regular_price','قیمت اصلی • '+unit),rates('rate',[3,5,10,15,20,0]),field('rate','درصد تخفیف'),field('sale_price','قیمت پس از تخفیف'),msg)
 update();return box
}
