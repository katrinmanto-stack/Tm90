import {h} from './dom.js';
import {bgSupported,bgState,enableBg,disableBg,localTest91} from './bgcheck.js';

const key='sungold.check.seconds.92';
const supported=()=>bgSupported()&&window.Capacitor.getPlatform?.()==='android';
let plugin;
const native=()=>plugin=plugin||window.Capacitor.registerPlugin('ShopWatch');
export function period92(){
 try{const s=Number(localStorage.getItem(key));if([30,60,120].includes(s))return s}catch{}
 return 60;
}
export function timer92(ctx,refresh){
 let timer;
 const run=()=>{clearTimeout(timer);if(!document.hidden&&ctx.conn)refresh(ctx,true);timer=setTimeout(run,period92()*1000)};
 const online=()=>{if(!document.hidden)run()};
 timer=setTimeout(run,period92()*1000);
 window.addEventListener('online',online);document.addEventListener('visibilitychange',online);
 window.addEventListener('sg92',run);
 return ()=>{clearTimeout(timer);window.removeEventListener('online',online);document.removeEventListener('visibilitychange',online);window.removeEventListener('sg92',run)};
}
export async function active92(){
 if(!supported())return {running:false,health:'web'};
 try{return await native().status()}catch{return {running:false,health:'blocked'}}
}
export async function stop92(){
 if(supported())await native().stop();
}
const label={online:'ارتباط برقرار است',starting:'در حال شروع',off:'متوقف',expired:'دوره پایان یافت',permission:'مجوز اعلان یا دسترسی حساب را بررسی کنید',blocked:'سرویس در دسترس نیست',retry:'تلاش دوباره برای ارتباط',web:'فقط هنگام باز بودن پنل'};
export async function start92(ctx,seconds,minutes){
 if(!supported())throw Error('این گزینه مخصوص اپ اندروید ۹٫۲ است.');
 if(![30,60,120].includes(seconds)||![30,60,120].includes(minutes))throw Error('بازه معتبر نیست.');
 const {site,user,pass,restStyle}=ctx.conn;
 if(!site.startsWith('https://'))throw Error('برای پایش سریع نشانی HTTPS لازم است.');
 const runner=window.Capacitor.registerPlugin('BackgroundRunner');
 const perm=await runner.requestPermissions({apis:['notifications']});
 if(perm.notifications!=='granted')throw Error('اجازه اعلان در گوشی لازم است.');
 const seed=await ctx.call('/bazar/v1/feed',{query:{limit:40}});
 if(!Array.isArray(seed.items)||seed.protocol!==92)throw Error('قالب ۹٫۲ و ارتباط فهرست اعلان‌ها را بررسی کنید.');
 const previous=await bgState();
 if(previous.enabled){const r=await disableBg();if(!r.ok)throw Error(r.message)}
 try{
  await native().begin({site,user,pass,restStyle,seconds,minutes,seed:seed.items.map(r=>r.id)});
 }catch(e){if(previous.enabled)await enableBg(ctx.conn);throw e}
}
const fa=v=>v.toLocaleString('fa-IR');
export function modes92(ctx,box,say){
 const status=h('div',{class:'status92',role:'status'}),actions=h('div',{class:'modes92'});
 const choice=(items,current)=>h('select',{class:'in'},items.map(v=>h('option',{value:v,selected:v===current},fa(v))));
 const seconds=choice([30,60,120],period92()),minutes=choice([30,60,120],30);
 let busy=false;
 async function draw(){
  const [fast,bg]=await Promise.all([active92(),bgState()]);
  if(!box.isConnected)return;
  const text=fast.running?'فروشگاه فعال':bg.enabled?'اقتصادی':'عادی';
  const date=t=>new Date(t).toLocaleTimeString('fa-IR');
  status.replaceChildren(h('b',{},'حالت فعلی · '+text),h('small',{},(label[fast.health]||'')+(fast.running?' · تا '+date(fast.until):'')+(fast.last?' · آخرین دریافت سریع '+date(fast.last):'')));
  const action=(title,desc,fn,disabled=false)=>h('button',{class:'mode92',type:'button',disabled,onclick:async()=>{
    if(busy)return;busy=true;actions.querySelectorAll('button').forEach(b=>b.disabled=true);
    try{await fn();say('درخواست انجام شد. وضعیت را بررسی کنید.','ok')}catch(e){say(e.message||'عملیات انجام نشد.','bad')}
    finally{busy=false;await draw()}
  }},h('b',{},title),h('small',{},desc));
  const setTime=()=>{localStorage.setItem(key,seconds.value);window.dispatchEvent(new Event('sg92'))};
  actions.replaceChildren(
   action('عادی · ذخیره و توقف پس‌زمینه','فقط در پنل باز، با فاصلهٔ انتخابی',async()=>{
    if(fast.running)await stop92();
    if(bg.enabled){const r=await disableBg();if(!r.ok)throw Error(r.message)}
    setTime();
   }),
   action('اقتصادی','اندروید · حدود ۱۵ دقیقه یا بیشتر در پس‌زمینه',async()=>{
    if(fast.running)await stop92();
    const r=await enableBg(ctx.conn);if(!r.ok)throw Error(r.message);
    setTime();
   },!supported()||!bg.available),
   fast.running?action('توقف فروشگاه فعال','بازگشت به حالت عادی',stop92):
    action('شروع فروشگاه فعال','اندروید · اعلان دائمی، مصرف بیشتر و بازگشت به عادی در پایان دوره',async()=>{
      await start92(ctx,+seconds.value,+minutes.value);setTime()
    },!supported()||fast.health==='blocked'),
   action('آزمایش اعلان گوشی','آزمایش محلی بدون ارسال به سایت',async()=>{await localTest91()},!supported()||bg.permission!=='granted'),
   action('تازه‌سازی وضعیت','بررسی اجرای سرویس و مجوزها',async()=>{await ctx.call('/bazar/v1/feed',{query:{limit:1}})}));
 }
 box.replaceChildren(h('div',{class:'alert91'},h('h3',{},'دریافت مستقیم از فروشگاه'),status,
  h('label',{},'فاصله بررسی · ثانیه',seconds),h('label',{},'مدت حالت فعال · دقیقه',minutes),
  h('p',{class:'help'},'حالت موردنظر را بزنید تا تنظیمات اعمال شود. برای تغییر دورهٔ فعال ابتدا آن را متوقف کنید.'),actions));
 draw();
 const tick=setInterval(()=>{if(!box.isConnected)clearInterval(tick);else if(!busy&&!document.hidden)draw()},15000);
}
