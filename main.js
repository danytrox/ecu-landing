// Motion is opt-in: only when the visitor has not asked for reduced motion
const allowMotion = !window.matchMedia('(prefers-reduced-motion: reduce)').matches && 'IntersectionObserver' in window;
if (allowMotion) document.documentElement.classList.add('motion');

// Sticky header border
const header = document.querySelector('.site-header');
const onScroll = () => header.classList.toggle('scrolled', window.scrollY > 8);
window.addEventListener('scroll', onScroll, { passive: true });
onScroll();

// Mobile menu
const toggle = document.querySelector('.menu-toggle');
const mobileNav = document.getElementById('mobile-nav');
toggle.addEventListener('click', () => {
  const open = toggle.getAttribute('aria-expanded') === 'true';
  toggle.setAttribute('aria-expanded', String(!open));
  toggle.setAttribute('aria-label', open ? 'Abrir menú' : 'Cerrar menú');
  mobileNav.hidden = open;
});
mobileNav.addEventListener('click', (e) => {
  if (e.target.tagName === 'A') {
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', 'Abrir menú');
    mobileNav.hidden = true;
  }
});

// Carousels: arrows scroll one card; disabled at the ends
document.querySelectorAll('[data-carousel]').forEach((root) => {
  const track = root.querySelector('.track');
  const prev = root.querySelector('.prev');
  const next = root.querySelector('.next');
  const step = () => {
    const item = track.children[0];
    const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
    return item.getBoundingClientRect().width + gap;
  };
  const update = () => {
    prev.disabled = track.scrollLeft <= 2;
    next.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 2;
    root.classList.toggle('no-scroll', track.scrollWidth <= track.clientWidth + 2);
  };
  prev.addEventListener('click', () => track.scrollBy({ left: -step(), behavior: 'smooth' }));
  next.addEventListener('click', () => track.scrollBy({ left: step(), behavior: 'smooth' }));
  track.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  update();
});

// Highlight the nav link of the section in view
const links = [...document.querySelectorAll('.nav a')];
const sections = links.map((a) => document.querySelector(a.getAttribute('href')));
const spy = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (!entry.isIntersecting) return;
    links.forEach((a) => a.classList.toggle('is-active', a.getAttribute('href') === '#' + entry.target.id));
  });
}, { rootMargin: '-45% 0px -50% 0px' });
sections.forEach((s) => s && spy.observe(s));

// Scroll reveals: groups of elements get a direction and a stagger index
if (allowMotion) {
  const groups = [
    ['.about .wrap > *', 'up'],
    ['.head > *', 'up'],
    ['.why-grid li', 'up'],
    ['.spec', 'up'],
    ['.gallery .g-main', 'wipe'],
    ['.gallery figure:not(.g-main)', 'wipe'],
    ['.story-photo', 'left'],
    ['.story-copy > *', 'right'],
    ['.team-copy > *', 'left'],
    ['.member', 'up'],
    ['.score', 'zoom'],
    ['.review', 'up'],
    ['.reviews .panel > p.center', 'up'],
    ['.info li', 'left'],
    ['.map', 'zoom'],
    ['.cta-band', 'zoom'],
    ['.footer-inner > *', 'up'],
  ];
  groups.forEach(([sel, kind]) => {
    document.querySelectorAll(sel).forEach((el, i) => {
      el.dataset.reveal = kind;
      el.style.setProperty('--i', String(Math.min(i, 6)));
    });
  });

  // Items inside a horizontal track or the clipped gallery are revealed by their container,
  // since off-screen carousel cards and clipped figures never intersect on their own
  const triggerOf = (el) => el.closest('.track, .gallery') || el;
  const byTrigger = new Map();
  document.querySelectorAll('[data-reveal]').forEach((el) => {
    const t = triggerOf(el);
    if (!byTrigger.has(t)) byTrigger.set(t, []);
    byTrigger.get(t).push(el);
  });
  const reveal = (el) => {
    el.classList.add('is-in');
    // Drop the reveal hooks once settled so hover transitions run at their own speed
    setTimeout(() => el.removeAttribute('data-reveal'), 2400);
  };
  const revealer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      byTrigger.get(entry.target).forEach(reveal);
      revealer.unobserve(entry.target);
    });
  }, { rootMargin: '0px 0px -40px 0px', threshold: 0 });
  byTrigger.forEach((_, t) => revealer.observe(t));

  // Count up numbers (hero facts and Google score)
  const counters = document.querySelectorAll('.hero-facts strong, .score-num');
  const countUp = (el) => {
    const m = el.textContent.match(/^(\d+)(?:,(\d))?(.*)$/);
    if (!m) return;
    const target = parseFloat(m[1] + '.' + (m[2] || '0'));
    const decimals = m[2] ? 1 : 0;
    const rest = m[3];
    const start = performance.now();
    const dur = 1800;
    const tick = (now) => {
      const t = Math.min((now - start) / dur, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      el.textContent = (target * eased).toFixed(decimals).replace('.', ',') + rest;
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  const counterObs = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      setTimeout(() => countUp(entry.target), 500);
      counterObs.unobserve(entry.target);
    });
  }, { threshold: 0.6 });
  counters.forEach((el) => counterObs.observe(el));
}
