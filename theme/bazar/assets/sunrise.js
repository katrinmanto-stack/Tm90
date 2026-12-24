(() => {
  const search = document.querySelector('[data-sun-search]');
  search?.addEventListener('click', () => {
    const field = document.querySelector('header.hd form.search input[type="search"]');
    if (!field) return;
    field.focus({preventScroll:true});
    field.scrollIntoView({block:'center'});
  });
  document.querySelectorAll('#drawer-menu .primary-nav li a').forEach(link => {
    link.dataset.initial = Array.from(link.textContent.trim())[0] || '•';
  });
  const button = document.querySelector('[data-sun-next]');
  const track = document.querySelector('.sun-best .sun-track');
  if (!button || !track) return;
  const refresh = () => { button.hidden = track.scrollWidth <= track.clientWidth + 1; };
  refresh();
  window.addEventListener('resize', refresh);
  button.addEventListener('click', () => {
    const card = track.querySelector('li.product');
    if (!card) return;
    const step = card.getBoundingClientRect().width + parseFloat(getComputedStyle(card.parentNode).columnGap || 0);
    const end = track.scrollWidth - track.clientWidth;
    const dir = getComputedStyle(track).direction === 'rtl' ? -1 : 1;
    track.scrollTo({left:Math.abs(track.scrollLeft) >= end-2 ? 0 : track.scrollLeft + dir * step,
      behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
  });
})();
