(function ($) {
  'use strict';
  const one = (selector, root=document) => root.querySelector(selector);
  const mobile = matchMedia('(max-width:860px)');
  const fa = n => Number(n).toLocaleString('fa-IR');
  const tools = one('.sp-tools');
  if (tools) {
    const menu = one('details',tools), search = one('#sp-search',tools), toggle = one('button.sp-later',tools);
    const close = () => {menu.open=false; search.hidden=true; toggle.setAttribute('aria-expanded','false');};
    const scroll = () => {
      const down = scrollY > 240;
      if (tools.classList.contains('sp-down') !== down) close();
      tools.classList.toggle('sp-down', down);
    };
    scroll();
    window.addEventListener('scroll',scroll,{passive:true});
    document.addEventListener('click',e=>{ if (!tools.contains(e.target) || e.target.closest('[data-open],[data-share]')) close(); });
    document.addEventListener('keydown',e=>{if(e.key==='Escape')close();});
    toggle.onclick=()=>{
      search.hidden=!search.hidden;
      toggle.setAttribute('aria-expanded',String(!search.hidden));
      if(!search.hidden) one('input',search).focus();
    };
    one('.sp-back',tools).onclick=e=>{
      if(document.referrer && new URL(document.referrer).origin===location.origin && history.length>1){
        e.preventDefault(); history.back();
      }
    };
  }
  const bar=one('.sp-buy'), form=one('#bz-main div.product .summary form.cart');
  const submit=form && one('.single_add_to_cart_button',form);
  if(bar && submit){
    const qty=one('input.qty',form), counter=one('.sp-qty',bar), add=one('.sp-add',bar);
    const value=one('.sp-value',bar), badge=one('.sp-off',bar);
    const initial={price:value.innerHTML,off:badge.textContent,label:add.textContent};
    const variable=form.classList.contains('variations_form');
    const id=one('input.variation_id',form);
    const steps=Array.from(counter.querySelectorAll('button'));
    let current=null;
    function sync(){
      const ready=!variable || !!(current && id && Number(id.value)>0 && Number(id.value)===Number(current.variation_id));
      const blocked=submit.disabled || submit.classList.contains('disabled') ||
        (variable && ready && (!current.is_in_stock || !current.is_purchasable || current.variation_is_active===false));
      add.textContent=!ready?'انتخاب گزینه‌ها':blocked?'غیرقابل خرید':initial.label;
      add.disabled=!!(ready && blocked);
      counter.hidden=!qty || !ready || blocked || qty.type!=='number' || qty.step==='any' || qty.disabled || qty.readOnly ||
        (qty.max!=='' && +qty.max<=Number(qty.min||1)) || current?.is_sold_individually===true;
      if(!counter.hidden){
        one('output',counter).textContent=fa(qty.value);
        steps[0].disabled=qty.max!=='' && +qty.value>=+qty.max;
        steps[1].disabled=+qty.value<=Number(qty.min||1);
      }
    }
    function reset(){
      current=null;value.innerHTML=initial.price;badge.textContent=initial.off;sync();
    }
    if(qty){
      $(qty).on('input change',sync);
      steps.forEach(btn=>btn.onclick=()=>{
        if(counter.hidden || btn.disabled)return;
        if(qty.type!=='number' || qty.step==='any')return;
        if(btn.dataset.step==='1')qty.stepUp();else qty.stepDown();
        $(qty).trigger('input').trigger('change');sync();
      });
    }
    if(variable){
      $(form).on('reset_data hide_variation',reset).on('show_variation',(_,v)=>{
        if(!v)return reset();
        current=v;
        const regular=Number(v.display_regular_price),price=Number(v.display_price);
        const live=one('.woocommerce-variation-price .price',form);
        value.innerHTML=live?.innerHTML || v.price_html || initial.price;
        badge.textContent=regular>price && regular>0 ? fa(Math.round(100*(regular-price)/regular))+'٪' : '';
        sync();
      });
      $(form).on('woocommerce_variation_select_change',reset);
    }
    add.onclick=()=>{
      sync();
      if(add.disabled)return;
      if(variable && (!current || !id || !Number(id.value) || Number(id.value)!==Number(current.variation_id))){
        const fields=Array.from(form.querySelectorAll('.variations select'));
        const target=fields.find(el=>!el.value)||fields[0]||form;
        target.scrollIntoView({block:'center'});target.focus({preventScroll:true});return;
      }
      if(form.reportValidity())submit.click();
    };
    const obs=new MutationObserver(sync);
    obs.observe(submit,{attributes:true,attributeFilter:['disabled','class']});
    if(qty)obs.observe(qty,{attributes:true,attributeFilter:['min','max','disabled','readonly','type']});
    sync();bar.hidden=false;document.body.classList.add('sp-buy-ready');
  }
  // Keep the original WooCommerce tab contents, including reviews and plugin panels.
  $(function(){
    const tabs=one('#bz-main .woocommerce-tabs');
    if(!tabs)return;
    const desc=one('#tab-description',tabs), spec=one('#tab-additional_information',tabs);
    [desc,spec].filter(Boolean).forEach(panel=>{
      const isDesc=panel===desc;
      const title=document.createElement('h2');
      title.className='sp-title';title.textContent=isDesc?'نقد و بررسی':'مشخصات';
      const text=document.createElement('div');text.className='sp-text';
      const first=panel.firstElementChild;
      if(first?.tagName==='H2')first.classList.add('sp-native-title');
      while(panel.firstChild)text.append(panel.firstChild);
      const more=document.createElement('button');more.type='button';more.className='sp-more';
      more.setAttribute('aria-expanded','false');more.hidden=true;
      const label=isDesc?'خواندن بیشتر':'نمایش همه';
      more.textContent=label;panel.append(title,text,more);
      const measure=()=>{
        const long=mobile.matches && text.scrollHeight>(isDesc?178:145);
        more.hidden=!long;text.classList.toggle('sp-clamp',long&&!panel.classList.contains('sp-expanded'));
      };
      more.onclick=()=>{
        const expanded=panel.classList.toggle('sp-expanded');
        more.setAttribute('aria-expanded',String(expanded));more.textContent=expanded?'نمایش کمتر':label;
        measure();if(!expanded)panel.scrollIntoView({block:'nearest'});
      };
      text.addEventListener('focusin',()=>{if(text.classList.contains('sp-clamp'))more.click();});
      window.addEventListener('load',measure);window.addEventListener('resize',measure);
      requestAnimationFrame(measure);
    });
    if(desc || spec)tabs.classList.add('sp-panels');
  });
})(jQuery);
