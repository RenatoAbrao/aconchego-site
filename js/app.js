(() => {
  'use strict';

  /* ================================================== utilidades */
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const brl = n => Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const digits = s => String(s || '').replace(/\D/g, '');
  const cepMask = s => { const d = digits(s).slice(0, 8); return d.length > 5 ? d.slice(0, 5) + '-' + d.slice(5) : d; };
  const fmtPhone = s => { const d = digits(s).replace(/^55/, ''); return d.length >= 10 ? `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}` : s; };

  async function loadStore() {
    const r = await fetch('dados/loja.json?v=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error('Não foi possível carregar a loja. Tente atualizar a página.');
    const d = await r.json();
    const cats = (d.categories || []).filter(c => !c.hidden);
    const visible = new Set(cats.map(c => c.slug));
    const products = (d.products || []).filter(p => p.active !== false && visible.has(p.category));
    products.forEach(p => {
      if (!p.trackStock || !p.stock) return;
      const o = (p.options || [])[0];
      const keys = o && o.values && o.values.length ? o.values : ['_'];
      p._out = keys.filter(k => !(Number(p.stock[k]) > 0));
      if (p._out.length === keys.length) p.soldOut = true;
    });
    return { settings: d.settings || {}, categories: cats, products };
  }
  const lineItems = items => items.map(i => ({ product: getProduct(i.id), qty: i.qty, sel: i.sel })).filter(i => i.product);
  const calcShipping = (cep, items) => window.Frete.calcular(cep, lineItems(items), S());

  /* ================================================== ícones */
  const ICON = {
    spark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 1.5c.9 6.2 2.6 8.4 10.5 10.5-7.9 2.1-9.6 4.3-10.5 10.5-.9-6.2-2.6-8.4-10.5-10.5C9.4 9.9 11.1 7.7 12 1.5z"/></svg>',
    bag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 8h14l-1 12.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 20.5L5 8z"/><path d="M9 10V6a3 3 0 0 1 6 0v4"/></svg>',
    menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h10"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    ig: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg>',
    wa: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" d="M12 2.8a9.2 9.2 0 0 0-7.9 13.9L3 21l4.4-1.1A9.2 9.2 0 1 0 12 2.8z"/><path fill="currentColor" d="M8.6 7.6c.2-.4.4-.5.7-.5h.6c.2 0 .4 0 .6.4l.8 1.9c.1.2.1.4 0 .6l-.5.7c-.1.2-.2.4 0 .6.5.9 1.2 1.6 2.1 2.1.2.2.4.1.6 0l.6-.7c.2-.2.4-.2.6-.1l1.8.9c.2.1.4.2.4.4 0 .5-.2 1.1-.5 1.4-.5.5-1.3.8-2 .7-1.4-.2-2.8-.9-3.9-1.9-1.2-1.1-2.1-2.4-2.4-3.9-.2-.8 0-1.6.5-2.6z"/></svg>',
    truck: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 6.5h11v9h-11zM13.5 9.5h4l3 3v3h-7z"/><circle cx="6.5" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/></svg>',
    pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
    chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/><path d="M8 9.5h8M8 12.5h5"/></svg>',
    heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.2 2h-.4a2 2 0 0 0-2 2v.2a2 2 0 0 1-1 1.7l-.4.3a2 2 0 0 1-2 0l-.2-.1a2 2 0 0 0-2.7.7l-.2.4a2 2 0 0 0 .7 2.7l.2.1a2 2 0 0 1 1 1.7v.5a2 2 0 0 1-1 1.8l-.2.1a2 2 0 0 0-.7 2.7l.2.4a2 2 0 0 0 2.7.7l.2-.1a2 2 0 0 1 2 0l.4.3a2 2 0 0 1 1 1.7v.2a2 2 0 0 0 2 2h.4a2 2 0 0 0 2-2v-.2a2 2 0 0 1 1-1.7l.4-.3a2 2 0 0 1 2 0l.2.1a2 2 0 0 0 2.7-.7l.2-.4a2 2 0 0 0-.7-2.7l-.2-.1a2 2 0 0 1-1-1.8v-.5a2 2 0 0 1 1-1.7l.2-.1a2 2 0 0 0 .7-2.7l-.2-.4a2 2 0 0 0-2.7-.7l-.2.1a2 2 0 0 1-2 0l-.4-.3a2 2 0 0 1-1-1.7V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>',
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10.8 12 4.5l8 6.3V20h-5.2v-5.5H9.2V20H4z"/></svg>',
    hanger: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 6.2a2 2 0 1 1 2.6 1.9c-.4.1-.6.5-.6.9V10l8.3 6.1c.8.6.4 1.9-.6 1.9H4.3c-1 0-1.4-1.3-.6-1.9L12 10"/></svg>',
    moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/></svg>'
  };

  /* estrelinhas decorativas: [top, left, tamanho, cor, atraso] */
  const sparks = list => list.map(([t, l, s = 14, c = '', d = 0]) =>
    `<span class="spark ${c ? 'spark--' + c : ''}" style="top:${t};left:${l};width:${s}px;height:${s}px;animation-delay:${d}s" aria-hidden="true">${ICON.spark}</span>`).join('');

  /* estrelinhas que sobem devagar pelo fundo */
  const floaters = (n, cls = '') => `<div class="floaters ${cls}" aria-hidden="true">${Array.from({ length: n }, (_, i) => {
    const s = 6 + Math.random() * 9;
    return `<span style="left:${((i + .5) * 100 / n + Math.random() * 8 - 4).toFixed(1)}%;width:${s.toFixed(0)}px;height:${s.toFixed(0)}px;animation-duration:${(11 + Math.random() * 9).toFixed(1)}s;animation-delay:${(-Math.random() * 18).toFixed(1)}s">${ICON.spark}</span>`;
  }).join('')}</div>`;

  /* céu: luas balançando, estrelas cadentes e estrelinhas piscando */
  const MOON = '<svg viewBox="0 0 64 64" aria-hidden="true"><path fill="currentColor" d="M41 5a27 27 0 1 0 18 42A23 23 0 0 1 41 5z"/></svg>';
  const sky = (moons = 3, shoots = 4) => `<div class="sky" aria-hidden="true">
    ${Array.from({ length: moons }, (_, i) => `<span class="moon moon--${i + 1}">${MOON}</span>`).join('')}
    ${Array.from({ length: shoots }, (_, i) => `<span class="shoot shoot--${i + 1}"></span>`).join('')}
    ${sparks([['18%', '8%', 12, 'ceu', 0], ['64%', '4%', 8, 'creme', 1.1], ['12%', '38%', 9, 'creme', 2.3], ['72%', '30%', 7, 'ceu', .7], ['26%', '62%', 8, 'creme', 1.8], ['78%', '70%', 11, 'ceu', 2.9], ['40%', '94%', 9, 'creme', .4], ['86%', '90%', 7, 'creme', 3.4]])}
  </div>`;

  /* faixa de texto correndo (duas cópias para emendar sem pulo) */
  const marquee = (items, cls = '') => {
    const group = items.concat(items).map(t => `<span>${t}</span><i aria-hidden="true">✦</i>`).join('');
    return `<div class="marquee ${cls}"><div class="marquee__track"><div class="marquee__group">${group}</div><div class="marquee__group" aria-hidden="true">${group}</div></div></div>`;
  };

  /* ================================================== imagens provisórias */
  const svgUri = svg => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  const STAR_PATH = s => `<path fill='#fff' fill-opacity='.85' transform='${s}' d='M12 1.5c.9 6.2 2.6 8.4 10.5 10.5-7.9 2.1-9.6 4.3-10.5 10.5-.9-6.2-2.6-8.4-10.5-10.5C9.4 9.9 11.1 7.7 12 1.5z'/>`;
  const phCache = {};
  function placeholder(catSlug) {
    if (phCache[catSlug]) return phCache[catSlug];
    const cat = store.categories.find(c => c.slug === catSlug) || {};
    const bg = cat.color || '#E8DDD1';
    const stroke = `fill='none' stroke='#72584D' stroke-opacity='.42' stroke-width='3' stroke-linejoin='round' stroke-linecap='round'`;
    const shape = catSlug === 'pantufas'
      ? `<g ${stroke}><path d='M150 130c40 0 52 60 51 130s-14 130-51 130-50-60-51-130 11-130 51-130z'/><path d='M101 225c30 26 68 26 98 0'/><path d='M250 150c40 0 52 60 51 130s-14 130-51 130-50-60-51-130 11-130 51-130z'/><path d='M201 245c30 26 68 26 98 0'/></g>`
      : `<g ${stroke}><path d='M150 110l32-16q18 18 36 0l32 16 50 40-20 40-18-10v100H138V180l-18 10-20-40z'/><path d='M200 112v178'/><path d='M146 300h108l8 120h-48l-14-90-14 90h-48z'/></g><g fill='#72584D' fill-opacity='.42'><circle cx='200' cy='160' r='4'/><circle cx='200' cy='200' r='4'/><circle cx='200' cy='240' r='4'/></g>`;
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 500'><rect width='400' height='500' fill='${bg}'/>${shape}${STAR_PATH('translate(318 58) scale(1.3)')}${STAR_PATH('translate(56 92) scale(.8)')}${STAR_PATH('translate(330 420) scale(.7)')}</svg>`;
    return (phCache[catSlug] = svgUri(svg));
  }
  const heroPlaceholder = () => svgUri(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 500'><rect width='400' height='500' fill='#D9B9B1'/><circle cx='200' cy='250' r='120' fill='#E8DDD1'/><path d='M236 170a92 92 0 1 0 50 140 76 76 0 1 1-50-140z' fill='none' stroke='#72584D' stroke-opacity='.5' stroke-width='3'/>${STAR_PATH('translate(250 160) scale(1.5)')}${STAR_PATH('translate(90 110) scale(.9)')}${STAR_PATH('translate(300 380) scale(1.1)')}${STAR_PATH('translate(70 360) scale(.7)')}</svg>`);
  const prodImg = (p, i = 0) => (p.images && p.images[i]) || placeholder(p.category);
  const catImg = c => c.image || (store.products.find(p => p.category === c.slug && p.images && p.images.length) || {}).images?.[0] || placeholder(c.slug);

  /* ================================================== estado */
  let store = { settings: {}, categories: [], products: [] };
  const S = () => store.settings;
  const getProduct = id => store.products.find(p => p.id === id);
  const catName = slug => (store.categories.find(c => c.slug === slug) || {}).name || '';

  const waUrl = text => `https://wa.me/${digits(S().whatsapp)}${text ? '?text=' + encodeURIComponent(text) : ''}`;
  const igUrl = () => `https://instagram.com/${encodeURIComponent(S().instagram || '')}`;

  /* ---------- sacola ---------- */
  let cart = [];
  try { cart = JSON.parse(localStorage.getItem('cart') || '[]'); } catch { cart = []; }
  const cartKey = (id, sel) => id + '|' + JSON.stringify(sel || {});
  const cartCount = () => cart.reduce((t, i) => t + i.qty, 0);
  const cartSubtotal = () => cart.reduce((t, i) => t + ((getProduct(i.id) || {}).price || 0) * i.qty, 0);
  let onCartChange = null;
  function saveCart() {
    localStorage.setItem('cart', JSON.stringify(cart));
    updateCartBadge();
    renderDrawer();
    if (onCartChange) onCartChange();
  }
  function addToCart(id, sel, qty) {
    const key = cartKey(id, sel);
    const found = cart.find(i => i.key === key);
    if (found) found.qty = Math.min(20, found.qty + qty);
    else cart.push({ key, id, sel, qty });
    saveCart();
    ['#cartBtn', '#tabCart'].forEach(s => { const b = $(s); if (!b) return; b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); });
  }
  function updateCartBadge() {
    const n = cartCount();
    ['#cartCount', '#tabCount'].forEach(s => { const el = $(s); if (el) { el.textContent = n; el.hidden = n === 0; } });
  }
  const selText = sel => Object.entries(sel || {}).map(([k, v]) => `${k}: ${v}`).join(' · ');

  /* ---------- aviso de pedido para a área interna (planilha configurada no painel) ---------- */
  const shortRef = () => 'W' + Math.random().toString(36).slice(2, 6).toUpperCase();
  function sendLead(lead) {
    const url = S().leadsUrl;
    if (!url) return;
    try {
      fetch(url, { method: 'POST', mode: 'no-cors', keepalive: true, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ data: new Date().toISOString() }, lead)) }).catch(() => {});
    } catch (e) { /* nunca atrapalha a compra */ }
  }

  /* ---------- cupom de primeira compra (configurado no painel) ---------- */
  function coupon() {
    const c = S().coupon;
    if (!c || c.active === false || !c.code || !(Number(c.percent) > 0)) return null;
    return { code: String(c.code).trim().toUpperCase(), percent: Number(c.percent), first: c.firstPurchaseOnly !== false };
  }
  const couponUsed = () => { const c = coupon(); return !!(c && c.first && localStorage.getItem('cupomUsado') === c.code); };
  function checkCoupon(code) {
    const c = coupon();
    code = String(code || '').trim().toUpperCase();
    if (!code) return { ok: false, msg: '' };
    if (!c || code !== c.code) return { ok: false, msg: 'Cupom não encontrado. Confira se digitou certinho.' };
    if (couponUsed()) return { ok: false, msg: 'Este cupom é válido somente na primeira compra.' };
    return { ok: true, code: c.code, percent: c.percent };
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-copy-coupon]');
    const c = coupon();
    if (!b || !c) return;
    localStorage.setItem('cupom', c.code);
    if (navigator.clipboard) navigator.clipboard.writeText(c.code).catch(() => {});
    toast(`${ICON.check.replace('<svg', '<svg width="18" height="18"')} Cupom ${esc(c.code)} guardado: o desconto entra no checkout`);
  });
  const couponLine = () => { const c = coupon(); return c && !couponUsed() ? `<button type="button" class="coupon-line" data-copy-coupon>✦ ${c.percent}% OFF na primeira compra com o cupom <b>${esc(c.code)}</b></button>` : ''; };

  /* ---------- google ads ---------- */
  function setupAds() {
    const id = S().googleAdsId;
    if (!id) return;
    const sc = document.createElement('script');
    sc.async = true;
    sc.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id);
    document.head.appendChild(sc);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', id);
  }
  function track(event, params) {
    if (!window.gtag) return;
    window.gtag('event', event, params || {});
  }
  function trackConversion(value, orderId) {
    const s = S();
    if (!window.gtag || !s.googleAdsId || !s.googleAdsConversionLabel) return;
    window.gtag('event', 'conversion', { send_to: `${s.googleAdsId}/${s.googleAdsConversionLabel}`, value, currency: 'BRL', transaction_id: String(orderId || '') });
  }
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="https://wa.me"]');
    if (a) track('whatsapp_click', { page_path: location.pathname });
  });

  /* ================================================== toast */
  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.innerHTML = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2800);
  }

  /* ================================================== layout fixo */
  const shortName = n => String(n || '').replace(/^Pijamas?\s+(de\s+)?/i, '');
  function navLinks() {
    return [
      ['#/', 'Início'],
      ...store.categories.map(c => ['#/colecao/' + c.slug, shortName(c.name)]),
      ['#/contato', 'Contato']
    ];
  }
  function renderChrome() {
    const s = S();
    const ann = String(s.announcement || '').split(/\s*✦\s*/).map(t => t.trim()).filter(Boolean);
    $('#announce').innerHTML = ann.length ? marquee(ann.map(esc)) : '';
    $('#menuBtn').innerHTML = ICON.menu;
    $('#logo').innerHTML = `<span class="logo__name">${esc(s.storeName)}</span><span class="logo__tag">${esc(s.logoTag || '')}</span>${sparks([['2px', '100%', 11, '', 0], ['58%', '-6px', 8, 'verde', 1.6]])}`;
    $('#gearTop').innerHTML = ICON.gear;
    const ig = $('#igTop');
    ig.href = igUrl(); ig.innerHTML = ICON.ig; ig.hidden = !s.instagram;
    $('#cartBtn').insertAdjacentHTML('afterbegin', ICON.bag);
    const links = navLinks();
    $('#nav').innerHTML = links.map(([h, t, c]) => `<a href="${h}" class="${c || ''}">${esc(t)}</a>`).join('');
    $('#mobileMenu').innerHTML = `
      <div class="drawer__head"><span class="logo__name" style="font-size:32px;padding:0">${esc(s.storeName)}</span><button class="icon-btn" data-close aria-label="Fechar">${ICON.close}</button></div>
      <nav>${links.map(([h, t, c]) => `<a href="${h}" class="${c || ''}">${esc(t)}</a>`).join('')}<a href="#/favoritos">Favoritos ♥</a></nav>
      <div class="mm-foot">
        <a class="btn btn--wa" href="${waUrl(s.whatsappMessage)}" target="_blank" rel="noopener">${ICON.wa} WhatsApp</a>
        <button type="button" class="btn btn--outline mm-theme" data-theme-toggle data-theme-label></button>
        ${s.instagram ? `<a class="btn btn--outline" href="${igUrl()}" target="_blank" rel="noopener">${ICON.ig} @${esc(s.instagram)}</a>` : ''}
      </div>`;
    if (window.temaAtualizar) window.temaAtualizar();
    const wa = $('#waFloat');
    wa.href = waUrl(s.whatsappMessage);
    wa.innerHTML = `<span class="wa-float__tip">Precisa de ajuda?</span><i class="wa-float__btn">${ICON.wa}</i>`;

    $('#tabbar').innerHTML = `
      <a href="#/" data-tab="home"><span class="ico">${ICON.home}</span><span>Início</span></a>
      <a href="#/colecoes" data-tab="colecoes"><span class="ico">${ICON.hanger}</span><span>Coleções</span></a>
      <button type="button" id="tabCart"><span class="ico">${ICON.bag}<i class="tabbar__count" id="tabCount" hidden>0</i></span><span>Sacola</span></button>
      <a href="${waUrl(s.whatsappMessage)}" class="tabbar__wa" target="_blank" rel="noopener"><span class="ico">${ICON.wa}</span><span>WhatsApp</span></a>`;
    $('#tabCart').addEventListener('click', () => { renderDrawer(); openPanel($('#cartDrawer')); });

    const year = new Date().getFullYear();
    $('#footer').innerHTML = `
      <div class="wrap footer__social">
        ${s.instagram ? `<a href="${igUrl()}" target="_blank" rel="noopener" aria-label="Instagram">${ICON.ig}</a>` : ''}
        <a href="${waUrl(s.whatsappMessage)}" target="_blank" rel="noopener" aria-label="WhatsApp">${ICON.wa}</a>
        <a href="#/favoritos" aria-label="Favoritos">${ICON.heart}</a>
      </div>
      <div class="wrap footer__grid">
        <div>
          <a href="#/" class="logo"><span class="logo__name">${esc(s.storeName)}</span><span class="logo__tag">${esc(s.logoTag || '')}</span></a>
          <p>${esc(s.tagline)}</p>
          ${signature()}
        </div>
        <div>
          <h4>Coleções</h4>
          <ul>${store.categories.map(c => `<li><a href="#/colecao/${c.slug}">${esc(c.name)}</a></li>`).join('')}</ul>
        </div>
        <div>
          <h4>Atendimento</h4>
          <ul>
            <li>${ICON.wa}<a href="${waUrl(s.whatsappMessage)}" target="_blank" rel="noopener">${esc(fmtPhone(s.whatsapp))}</a></li>
            ${s.instagram ? `<li>${ICON.ig}<a href="${igUrl()}" target="_blank" rel="noopener">@${esc(s.instagram)}</a></li>` : ''}
            <li>${ICON.chat}<a href="#/contato">Fale com a gente</a></li>
            <li>${ICON.heart}<a href="#/favoritos">Meus favoritos</a></li>
          </ul>
        </div>
        <div>
          <h4>Entrega</h4>
          <ul>
            <li>${ICON.truck}PAC e SEDEX · Correios</li>
            ${s.uber && s.uber.enabled ? `<li>${ICON.pin}Goiânia e região: Uber</li>` : ''}
          </ul>
        </div>
      </div>
      <div class="wrap footer__bottom"><span>© ${year} ${esc(s.storeName)} · ${esc(s.logoTag || '')}${s.signature ? ' · by ' + esc(s.signature) : ''}</span><span><a href="admin/" style="opacity:.6">Área da gestora</a></span></div>`;
  }

  /* ---------- drawers ---------- */
  function openPanel(el) {
    closePanels();
    el.classList.add('open');
    el.setAttribute('aria-hidden', 'false');
    $('#backdrop').hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function closePanels() {
    $$('.drawer.open, .mobile-menu.open').forEach(el => { el.classList.remove('open'); el.setAttribute('aria-hidden', 'true'); });
    $('#backdrop').hidden = true;
    document.body.style.overflow = '';
  }
  $('#cartBtn').addEventListener('click', () => { renderDrawer(); openPanel($('#cartDrawer')); });
  $('#menuBtn').addEventListener('click', () => openPanel($('#mobileMenu')));
  $('#backdrop').addEventListener('click', closePanels);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closePanels(); });
  document.addEventListener('click', e => { if (e.target.closest('[data-close]')) closePanels(); });

  function renderDrawer() {
    const d = $('#cartDrawer');
    const items = cart.map(i => ({ ...i, p: getProduct(i.id) })).filter(i => i.p);
    const sub = cartSubtotal();
    const free = Number(S().freeShippingOver) || 0;
    d.innerHTML = `
      <div class="drawer__head"><h3>Sua <em>sacola</em></h3><button class="icon-btn" data-close aria-label="Fechar sacola">${ICON.close}</button></div>
      <div class="drawer__body">
        ${items.length ? items.map(i => `
          <div class="cart-item" data-key="${esc(i.key)}">
            <a href="#/produto/${i.p.id}"><img src="${esc(prodImg(i.p))}" alt=""></a>
            <div>
              <a href="#/produto/${i.p.id}" class="cart-item__name">${esc(i.p.name)}</a>
              <div class="cart-item__sel">${esc([i.p.code && 'Cód. ' + i.p.code, selText(i.sel)].filter(Boolean).join(' · '))}</div>
              <div class="cart-item__row">
                <div class="qty qty--sm"><button type="button" data-dec aria-label="Diminuir">−</button><input type="number" value="${i.qty}" min="1" max="20" aria-label="Quantidade" data-qty><button type="button" data-inc aria-label="Aumentar">+</button></div>
                <b class="price__now">${brl(i.p.price * i.qty)}</b>
              </div>
              <button class="cart-item__rm" data-rm>Remover</button>
            </div>
          </div>`).join('') : `<div class="cart-empty"><span class="insta__handle">Ainda vazia</span><p>Que tal conhecer nossas coleções?</p><a class="btn btn--outline" href="#/colecoes">Ver coleções</a></div>`}
      </div>
      ${items.length ? `<div class="drawer__foot">
        <div class="row"><span>Subtotal</span><b>${brl(sub)}</b></div>
        <small>${free > 0 ? (sub >= free ? '✦ Você ganhou frete grátis no PAC!' : `Faltam ${brl(free - sub)} para frete grátis no PAC`) : 'Frete calculado na próxima etapa pelo CEP'}</small>
        <a class="btn btn--primary btn--block" href="#/checkout">Finalizar compra</a>
        <button class="btn btn--ghost btn--block" data-close>Continuar comprando</button>
      </div>` : ''}`;
  }
  $('#cartDrawer').addEventListener('click', e => {
    const row = e.target.closest('.cart-item');
    if (!row) return;
    const item = cart.find(i => i.key === row.dataset.key);
    if (!item) return;
    if (e.target.closest('[data-inc]')) item.qty = Math.min(20, item.qty + 1);
    else if (e.target.closest('[data-dec]')) item.qty = Math.max(1, item.qty - 1);
    else if (e.target.closest('[data-rm]')) cart = cart.filter(i => i !== item);
    else return;
    saveCart();
  });
  $('#cartDrawer').addEventListener('change', e => {
    if (!e.target.matches('[data-qty]')) return;
    const item = cart.find(i => i.key === e.target.closest('.cart-item').dataset.key);
    if (item) { item.qty = Math.min(20, Math.max(1, parseInt(e.target.value, 10) || 1)); saveCart(); }
  });

  /* ================================================== componentes */
  let favs = (() => { try { return JSON.parse(localStorage.getItem('favoritos') || '[]').filter(x => typeof x === 'string'); } catch { return []; } })();
  const isFav = id => favs.includes(id);
  const heartBtn = p => `<button type="button" class="fav ${isFav(p.id) ? 'on' : ''}" data-fav="${esc(p.id)}" aria-pressed="${isFav(p.id)}" aria-label="${isFav(p.id) ? 'Tirar dos favoritos' : 'Salvar nos favoritos'}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-9.3-9.4C1.4 7.6 3.6 4 7.2 4c2 0 3.6 1.1 4.8 2.8C13.2 5.1 14.8 4 16.8 4c3.6 0 5.8 3.6 4.5 7.1-1.8 4.8-9.3 9.4-9.3 9.4z"/></svg></button>`;
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-fav]');
    if (!b) return;
    e.preventDefault();
    const id = b.dataset.fav, on = !isFav(id);
    favs = on ? [...favs, id] : favs.filter(x => x !== id);
    try { localStorage.setItem('favoritos', JSON.stringify(favs)); } catch { /* sem localStorage */ }
    $$(`[data-fav="${CSS.escape(id)}"]`).forEach(x => { x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); x.setAttribute('aria-label', on ? 'Tirar dos favoritos' : 'Salvar nos favoritos'); });
    toast(on ? '♥ Salvo nos favoritos <a href="#/favoritos" style="text-decoration:underline">Ver</a>' : 'Tirado dos favoritos');
    if (currentPath() === '/favoritos' && !on) render();
  });
  const stockLeft = p => (p.trackStock && p.stock ? Object.values(p.stock).reduce((t, n) => t + (Number(n) || 0), 0) : null);
  function card(p) {
    const imgs = p.images && p.images.length ? p.images.slice(0, 2) : [placeholder(p.category)];
    const off = p.oldPrice > p.price ? Math.round((1 - p.price / p.oldPrice) * 100) : 0;
    const left = stockLeft(p);
    const last = !p.soldOut && left != null && left > 0 && left <= 3;
    return `
      <article class="card ${p.soldOut ? 'card--out' : ''}">
        <a href="#/produto/${p.id}" class="card__img" aria-label="${esc(p.name)}">
          ${imgs.map(u => `<img src="${esc(u)}" alt="${esc(p.name)}" loading="lazy">`).join('')}
          <span class="card__badges">
            ${p.soldOut ? '<span class="badge badge--out">Esgotado</span>' : ''}
            ${off ? `<span class="badge badge--off">-${off}%</span>` : ''}
          </span>
          ${last ? `<span class="card__last">${left === 1 ? 'Última peça' : `Últimas ${left} peças`}</span>` : ''}
        </a>
        <div class="card__body">
          <div class="card__cat">${esc(catName(p.category))}</div>
          <div class="card__top"><a href="#/produto/${p.id}" class="card__name">${esc(p.name)}</a>${heartBtn(p)}</div>
          ${codeLine(p, 'Cód. ') ? `<div class="card__code">${esc(codeLine(p, 'Cód. '))}</div>` : ''}
          ${priceHtml(p)}
          ${p.sobConsulta ? '<div class="card__avail">Consultar disponibilidade</div>' : ''}
          <a href="#/produto/${p.id}" class="card__cta">${p.soldOut ? 'Avise-me' : 'Eu quero!'}</a>
        </div>
      </article>`;
  }
  const hasPrice = p => Number(p && p.price) > 0;
  const canBuy = p => hasPrice(p) && !p.sobConsulta; // sob consulta: confirma no WhatsApp, sem sacola
  const codeTag = p => (p.code ? ` [${p.code}]` : '');
  const codeLine = (p, pre) => [p.code && pre + p.code, p.line].filter(Boolean).join(' · ');
  const priceHtml = p => !hasPrice(p)
    ? '<div class="price"><span class="price__ask">Consulte o valor</span></div>'
    : `<div class="price"><span class="price__now">${brl(p.price)}</span>${p.oldPrice > p.price ? `<span class="price__old">${brl(p.oldPrice)}</span>` : ''}</div>`;
  const gridHtml = list => list.length ? `<div class="grid">${list.map(card).join('')}</div>`
    : `<div class="empty"><h3>Em breve, <em>mais aconchego</em> por aqui</h3><p>Enquanto isso, fale com a gente no WhatsApp.</p><a class="btn btn--wa" href="${waUrl(S().whatsappMessage)}" target="_blank" rel="noopener">${ICON.wa} Chamar no WhatsApp</a></div>`;
  // "Pijamas Românticos" → itálico "pijamas" + "românticos" grande; "Pantufas" → "nossas" + "pantufas"
  const duo = (small, big) => `<h2 class="duo"><em>${esc(small)}</em><span>${esc(big)}</span></h2>`;
  const catHead = c => `<h2 class="duo duo--col"><span>${esc(String(c.title || c.name).toLowerCase())}</span>${c.description ? `<em>${esc(c.description)}</em>` : ''}</h2>`;
  const FAQ_PADRAO = [
    { q: 'O site é seguro?', a: 'Sim. Aqui você não digita dados de cartão nem cria senha: escolhe as peças, calcula o frete e finaliza a conversa com a gente pelo WhatsApp. O pagamento é combinado direto com a Aconchego.' },
    { q: 'Como faço o meu pedido?', a: 'Escolha o tamanho, coloque na sacola e digite o seu CEP. O pedido chega pronto no nosso WhatsApp para confirmarmos com você.' },
    { q: 'Posso trocar ou devolver os produtos?', a: 'Pode. Compras feitas pela internet podem ser devolvidas em até 7 dias depois do recebimento. Para trocar de tamanho, chame a gente no WhatsApp com o código do pedido.' },
    { q: 'Como funciona o frete?', a: 'Enviamos para todo o Brasil por PAC e SEDEX. O valor aparece assim que você digita o CEP, na página do produto ou na sacola. Em Goiânia e região, também dá para pedir a retirada via Uber.' },
    { q: 'Qual é o prazo de entrega?', a: 'Depende do CEP e da forma de envio. O prazo aparece junto com o valor do frete, antes de você finalizar o pedido.' }
  ];
  const faqHtml = () => {
    const list = (Array.isArray(S().faq) && S().faq.length ? S().faq : FAQ_PADRAO).filter(f => f && f.q);
    return list.length ? `<section class="faq"><div class="wrap">${duo('dúvidas', 'frequentes')}
      <div class="faq__list">${list.map(f => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a || '')}</p></details>`).join('')}</div></div></section>` : '';
  };
  const richTitle = t => esc(t).replace(/\*(.+?)\*/g, '<em>$1</em>');
  const signature = () => S().signature ? `<span class="signature"><small>by</small>${esc(S().signature)}</span>` : '';

  /* ================================================== páginas */
  let catLock = 0; // evita o aviso de coleção enquanto a página rola sozinha
  function viewHome() {
    const s = S();
    const feat = store.products.filter(p => p.featured).slice(0, 4);
    const mf = store.categories.find(c => c.slug === 'mae-e-filha');
    const withPhoto = store.products.find(p => p.images && p.images.length);
    const aboutImg = s.heroImage || (feat[1] && feat[1].images && feat[1].images[0]) || (withPhoto && withPhoto.images[0]) || (mf && catImg(mf)) || heroPlaceholder();
    const rank = p => (p.soldOut ? 2 : 0) - (p.featured ? 1 : 0);
    const cats = store.categories
      .map(c => ({ c, list: store.products.filter(p => p.category === c.slug).sort((a, b) => rank(a) - rank(b)) }));
    const PAGE = 4;
    const loved = store.products.filter(p => p.featured && !p.soldOut).slice(0, 4);
    let onScroll = null, focusIo = null;
    function mount() {
      $('#app').addEventListener('click', e => {
        const b = e.target.closest('[data-more]');
        if (!b) return;
        const sec = b.closest('.feed__sec');
        const rest = $$('.card[hidden]', sec);
        rest.slice(0, PAGE).forEach(c => { c.hidden = false; c.classList.add('in'); if (focusIo) focusIo.observe(c); });
        if (rest.length <= PAGE) b.parentElement.remove();
      });
      const notice = $('#catNotice');
      if (!notice) return;
      let current = '', first = true, timer;
      const setActive = slug => {
        if (slug === current) return;
        const announce = !first && slug && Date.now() > catLock;
        current = slug; first = false;
        // um menu só: o de cima marca a coleção que está na tela
        const want = slug ? '#/colecao/' + slug : '#/';
        $$('#nav a, #mobileMenu nav a').forEach(a => a.classList.toggle('active', a.getAttribute('href') === want));
        if (announce) {
          notice.innerHTML = `Agora você está vendo <b>${esc(catName(slug))}</b>`;
          notice.classList.remove('show'); void notice.offsetWidth; notice.classList.add('show');
          clearTimeout(timer); timer = setTimeout(() => notice.classList.remove('show'), 2200);
        }
      };
      let ticking = false;
      onScroll = () => {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(() => {
          ticking = false;
          document.documentElement.style.setProperty('--hdr', $('#header').offsetHeight + 'px');
          const line = $('#header').getBoundingClientRect().bottom + 60;
          let slug = '';
          $$('.feed__sec').forEach(sec => { if (sec.getBoundingClientRect().top <= line) slug = sec.dataset.cat; });
          setActive(slug);
        });
      };
      window.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('resize', onScroll);
      onScroll();
      // no celular, o produto no meio da tela ganha destaque
      if (!calm && 'IntersectionObserver' in window && window.matchMedia('(hover: none)').matches) {
        focusIo = new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle('is-focus', e.isIntersecting)), { rootMargin: '-40% 0px -40% 0px' });
        $$('.feed .card').forEach(c => focusIo.observe(c));
      }
    }
    function unmount() {
      if (onScroll) { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); }
      if (focusIo) focusIo.disconnect();
    }
    return {
      title: s.tagline,
      mount, unmount,
      html: `
      <section class="hero hero--sky hero--compact">
        ${sky(2, 3)}
        <div class="wrap hero__inner">
          <span class="eyebrow">${esc(s.heroEyebrow)}</span>
          <h1>${richTitle(s.heroTitle)}</h1>
          <p class="lead">${esc(s.heroText)}</p>
          <a href="#/colecoes" class="btn hero__cta">Ver os pijamas <span aria-hidden="true">↓</span></a>
        </div>
      </section>

      <div class="cat-notice" id="catNotice" aria-live="polite"></div>

      <div class="feed" id="colecoes">
        ${loved.length ? `
          <section class="feed__sec feed__sec--top">
            <div class="wrap">
              <div class="feed__head">${duo('mais', 'amados')}</div>
              <div class="grid grid--feed">${loved.map(card).join('')}</div>
            </div>
          </section>` : ''}
        ${cats.length ? cats.map(({ c, list }) => `
          <section class="feed__sec" id="cat-${c.slug}" data-cat="${c.slug}">
            <div class="wrap">
              <div class="feed__head">${catHead(c)}</div>
              ${list.length ? '' : `<p class="feed__soon">Em breve por aqui ✦ <a href="${waUrl(`Olá! Quero saber sobre ${c.title || c.name}.`)}" target="_blank" rel="noopener">pergunte no WhatsApp</a></p>`}
              <div class="grid grid--feed">${list.map((p, i) => card(p).replace('<article class="card', `<article ${i >= PAGE ? 'hidden ' : ''}class="card`)).join('')}</div>
              ${list.length > PAGE ? `<div class="more"><button type="button" class="more__btn" data-more>Carregar mais</button></div>` : ''}
            </div>
          </section>`).join('') : `<section class="section"><div class="wrap">${gridHtml([])}</div></section>`}
      </div>

      ${faqHtml()}

      <section class="perks">
        <div class="wrap perks__grid" style="padding-left:24px;padding-right:24px">
          <div class="perk"><span class="perk__icon">${ICON.truck}</span><div><b>Enviamos para todo o Brasil</b><span>PAC e SEDEX pelos Correios</span></div></div>
          ${s.uber && s.uber.enabled ? `<div class="perk"><span class="perk__icon">${ICON.pin}</span><div><b>Goiânia e região</b><span>Retirada rápida via Uber</span></div></div>` : ''}
          <div class="perk"><span class="perk__icon">${ICON.wa}</span><div><b>Compra pelo WhatsApp</b><span>Atendimento próximo e cuidadoso</span></div></div>
          <div class="perk"><span class="perk__icon">${ICON.heart}</span><div><b>Para mulheres reais</b><span>Conforto que respeita o seu ritmo</span></div></div>
        </div>
      </section>

      <section class="section">
        <div class="wrap about">
          <div class="about__img"><img src="${esc(aboutImg)}" alt="" loading="lazy"></div>
          <div>
            <span class="eyebrow">Nossa história</span>
            <h2>${richTitle(s.aboutTitle)}</h2>
            <p>${esc(s.aboutText)}</p>
            ${s.manifesto ? `<blockquote class="about__quote">${esc(s.manifesto)}</blockquote>` : ''}
            ${signature()}
            <a href="#/contato" class="link-arrow" style="margin-top:18px">Fale com a gente</a>
          </div>
        </div>
      </section>

      ${s.instagram ? `
      <section class="section" style="padding-top:0">
        <div class="wrap">
          <div class="insta">
            ${floaters(7)}
            ${sparks([['18%', '8%', 14, '', 0], ['70%', '14%', 9, 'nude', 1], ['24%', '88%', 11, 'nude', 2], ['76%', '82%', 13, '', 2.8]])}
            <span class="insta__handle">@${esc(s.instagram)}</span>
            <h2>${esc(s.instagramTitle)}</h2>
            <p>${esc(s.instagramText)}</p>
            <div class="insta__actions">
              <a class="btn btn--primary" href="${igUrl()}" target="_blank" rel="noopener">${ICON.ig} Seguir no Instagram</a>
              <a class="btn btn--wa" href="${waUrl(s.whatsappMessage)}" target="_blank" rel="noopener">${ICON.wa} WhatsApp</a>
            </div>
          </div>
        </div>
      </section>` : ''}`
    };
  }

  function pageHead(eyebrow, title, text, extra = '') {
    return `<section class="page-head">
      ${sky(1, 2)}
      <div class="wrap"><span class="eyebrow">${esc(eyebrow)}</span><h1>${title}</h1>${text ? `<p>${esc(text)}</p>` : ''}${extra}</div>
    </section>`;
  }

  function catChips(active) {
    return `<div class="chips">${store.categories.map(c => `<a class="chip ${c.slug === active ? 'active' : ''}" href="#/colecao/${c.slug}">${esc(c.name)}</a>`).join('')}</div>`;
  }

  function viewCategory(slug) {
    const c = store.categories.find(x => x.slug === slug);
    if (!c) return viewNotFound();
    const list = store.products.filter(p => p.category === slug);
    return {
      title: c.name,
      html: pageHead('Coleção', esc(c.name), c.description, catChips(slug)) + `<section class="section" style="padding-top:8px"><div class="wrap">${gridHtml(list)}</div></section>`
    };
  }

  function viewProduct(id) {
    const p = getProduct(id);
    if (!p) return viewNotFound();
    const imgs = p.images && p.images.length ? p.images : [placeholder(p.category)];
    const opts = p.options || [];
    const related = store.products.filter(x => x.category === p.category && x.id !== p.id).slice(0, 4);
    const sel = {};
    const isOut = (oi, v) => oi === 0 && Array.isArray(p._out) && p._out.includes(v);
    const stockOf = v => (p.trackStock && p.stock ? Number(p.stock[v == null ? '_' : v]) || 0 : Infinity);
    opts.forEach((o, oi) => { const free = o.values.filter(v => !isOut(oi, v)); if (free.length === 1 && o.values.length === 1) sel[o.name] = free[0]; });
    let qty = 1;
    const savedCep = localStorage.getItem('cep') || '';

    const html = `
      <div class="wrap pdp">
        <div class="gallery ${imgs.length < 2 ? 'gallery--single' : ''}">
          ${imgs.length > 1 ? `<div class="gallery__thumbs">${imgs.map((u, i) => `<button type="button" class="${i ? '' : 'active'}" data-img="${i}" aria-label="Foto ${i + 1}"><img src="${esc(u)}" alt=""></button>`).join('')}</div>` : ''}
          <div class="gallery__main"><img id="mainImg" src="${esc(imgs[0])}" alt="${esc(p.name)}"><span class="card__badges">${p.soldOut ? '<span class="badge badge--out">Esgotado</span>' : ''}</span></div>
        </div>
        <div class="pdp__info">
          <div class="crumbs"><a href="#/">Início</a> / <a href="#/colecao/${p.category}">${esc(catName(p.category))}</a></div>
          <h1>${esc(p.name)}</h1>
          ${codeLine(p, 'Código ') ? `<div class="pdp__code">${esc(codeLine(p, 'Código '))}</div>` : ''}
          ${priceHtml(p)}
          ${p.sobConsulta ? '<p class="pdp__avail">Disponibilidade confirmada pelo WhatsApp</p>' : ''}
          ${p.note ? `<div class="alert alert--size">${esc(p.note)}</div>` : ''}
          ${p.oldPrice > p.price ? `<p class="save save--lg">Você economiza ${brl(p.oldPrice - p.price)} (${Math.round((1 - p.price / p.oldPrice) * 100)}% OFF)</p>` : ''}
          <p class="scarce" id="scarce" hidden></p>
            ${p.description ? `<p class="pdp__desc">${esc(p.description)}</p>` : ''}
          ${opts.map((o, i) => `
            <div class="opt" data-opt="${i}">
              <div class="opt__label">${esc(o.name)} <span data-optsel>${esc(sel[o.name] || '')}</span></div>
              <div class="opt__values">${o.values.map(v => `<button type="button" data-v="${esc(v)}" class="${sel[o.name] === v ? 'active' : ''} ${isOut(i, v) ? 'out' : ''}" ${isOut(i, v) ? 'disabled title="Esgotado"' : ''}>${esc(v)}</button>`).join('')}</div>
            </div>`).join('')}
          ${p.soldOut ? `<div class="alert">Este produto está esgotado no momento. Chame no WhatsApp para saber quando volta!</div>` : ''}
          <div class="buy-row">
            ${p.soldOut || !canBuy(p) ? '' : `<div class="qty"><button type="button" data-dec aria-label="Diminuir">−</button><input type="number" id="pQty" value="1" min="1" max="20" aria-label="Quantidade"><button type="button" data-inc aria-label="Aumentar">+</button></div>
            <button class="btn btn--primary" id="addBtn">${ICON.bag} Adicionar à sacola</button>`}
            <a class="btn btn--wa" id="waBtn" target="_blank" rel="noopener" href="#">${ICON.wa} ${canBuy(p) ? 'Comprar pelo WhatsApp' : p.sobConsulta ? 'Consultar disponibilidade' : 'Consultar no WhatsApp'}</a>
          </div>
          <ul class="trust">
            <li>${ICON.truck}<span>Enviamos para todo o Brasil</span></li>
            <li>${ICON.wa}<span>Atendimento de pessoa para pessoa no WhatsApp</span></li>
            <li>${ICON.check}<span>Sem cadastro: só CEP e endereço</span></li>
          </ul>
          <div class="box">
            <h4>${ICON.truck} Calcular frete</h4>
            <form class="inline-form" id="shipForm"><input type="text" id="shipCep" inputmode="numeric" placeholder="Digite seu CEP" maxlength="9" value="${esc(cepMask(savedCep))}" aria-label="CEP"><button class="btn btn--outline" type="submit">Calcular</button></form>
            <div id="shipOut"></div>
          </div>
          <div style="margin-top:26px">
            ${p.details ? `<details class="acc" open><summary>Detalhes do produto</summary><div>${esc(p.details)}</div></details>` : ''}
            <details class="acc"><summary>Como comprar</summary><div>${p.sobConsulta ? 'Toque em Consultar disponibilidade e conte o número que você calça. A gente confirma se tem, informa o frete e combina o pagamento.' : hasPrice(p) ? 'Escolha o tamanho, adicione à sacola e finalize informando seu CEP e endereço. Você será direcionada ao nosso WhatsApp com o pedido pronto para combinarmos o pagamento.' : 'Escolha o tamanho e toque em Consultar no WhatsApp. A gente informa o valor, o frete e combina o pagamento.'}${S().uber && S().uber.enabled ? '\n\nGoiânia e região: você pode pedir um Uber para retirar o pedido.' : ''}</div></details>
          </div>
        </div>
      </div>
      ${related.length ? `<section class="section" style="padding-top:0"><div class="wrap"><div class="section-head"><span class="eyebrow">Você também vai amar</span><h2>Da mesma <em>coleção</em></h2></div>${gridHtml(related)}</div></section>` : ''}`;

    function mount() {
      const root = $('#app');
      // escassez real: só aparece quando o estoque cadastrado está mesmo no fim
      const scarce = $('#scarce');
      const updateScarce = () => {
        if (!scarce || !p.trackStock || p.soldOut) return;
        const o = opts[0];
        const k = o ? sel[o.name] : '_';
        const n = k ? stockOf(k) : 0;
        const tot = Object.values(p.stock || {}).reduce((t, x) => t + (Number(x) || 0), 0);
        let msg = '';
        if (k && n > 0 && n <= 3) msg = n === 1 ? 'Só resta 1 peça' + (k === '_' ? '' : ' no tamanho ' + k) : 'Restam só ' + n + ' peças' + (k === '_' ? '' : ' no tamanho ' + k);
        else if (!k && tot > 0 && tot <= 3) msg = 'Últimas peças desta estampa';
        scarce.textContent = msg;
        scarce.hidden = !msg;
      };
      updateScarce();
      let ref = shortRef();
      const updateWa = () => {
        const s = selText(sel);
        const url = waUrl(`Olá! Tenho interesse no *${p.name}*${codeTag(p)}${s ? ' (' + s + ')' : ''}${qty > 1 ? ' — ' + qty + ' unidades' : ''} — ${hasPrice(p) ? brl(p.price) : 'valor a consultar'}\n${p.sobConsulta ? 'Pode confirmar a disponibilidade?' + (p.category === 'pantufas' ? ' Calço número: ' : '') + '\n' : ''}${location.href.split('#')[0]}#/produto/${p.id}\nPedido: #${ref}`);
        $$('#waBtn, #buybarWa').forEach(a => { a.href = url; });
      };

      // celular: barra fixa com preço e botão de compra
      const bar = $('#buybar');
      bar.innerHTML = `<div class="buybar__info"><small>${esc(p.name)}</small>${priceHtml(p)}</div>
        ${p.soldOut || !canBuy(p) ? '' : `<button type="button" class="btn btn--primary" id="buybarAdd">${ICON.bag} Adicionar</button>`}
        <a class="btn btn--wa ${canBuy(p) ? 'buybar__wa' : ''}" id="buybarWa" target="_blank" rel="noopener" href="#" aria-label="${canBuy(p) ? 'Comprar' : 'Consultar'} pelo WhatsApp">${ICON.wa}${canBuy(p) ? '' : ' Consultar'}</a>`;
      bar.hidden = false;
      $$('#waBtn, #buybarWa').forEach(a => a.addEventListener('click', () => {
        sendLead({ id: ref, ref, tipo: 'produto', itens: [{ id: p.id, nome: p.name, sel: { ...sel }, qtd: qty, preco: p.price }], subtotal: p.price * qty, total: p.price * qty });
        setTimeout(() => { ref = shortRef(); updateWa(); }, 400);
      }));
      document.body.classList.add('has-buybar');
      const barAdd = $('#buybarAdd');
      if (barAdd) barAdd.addEventListener('click', () => $('#addBtn').click());
      updateWa();

      // fotos: toque nas miniaturas ou deslize o dedo na foto principal
      let cur = 0;
      const showImg = i => {
        cur = (i + imgs.length) % imgs.length;
        const main = $('#mainImg');
        main.src = imgs[cur];
        main.classList.remove('swap'); void main.offsetWidth; main.classList.add('swap');
        $$('[data-img]').forEach(b => b.classList.toggle('active', +b.dataset.img === cur));
      };
      if (imgs.length > 1) {
        let x0 = null;
        const gm = $('.gallery__main');
        gm.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
        gm.addEventListener('touchend', e => {
          if (x0 === null) return;
          const dx = e.changedTouches[0].clientX - x0;
          x0 = null;
          if (Math.abs(dx) > 40) showImg(cur + (dx < 0 ? 1 : -1));
        });
      }
      root.addEventListener('click', e => {
        const t = e.target.closest('[data-img]');
        if (t) { showImg(+t.dataset.img); return; }
        const v = e.target.closest('.opt [data-v]');
        if (v) {
          const box = v.closest('.opt');
          const o = opts[+box.dataset.opt];
          sel[o.name] = v.dataset.v;
          $$('[data-v]', box).forEach(b => b.classList.toggle('active', b === v));
          $('[data-optsel]', box).textContent = v.dataset.v;
          box.classList.remove('error');
          updateScarce();
          updateWa();
          return;
        }
        if (e.target.closest('.pdp [data-inc]')) { qty = Math.min(20, qty + 1); $('#pQty').value = qty; updateWa(); }
        if (e.target.closest('.pdp [data-dec]')) { qty = Math.max(1, qty - 1); $('#pQty').value = qty; updateWa(); }
      });
      const qi = $('#pQty');
      if (qi) qi.addEventListener('change', () => { qty = Math.min(20, Math.max(1, parseInt(qi.value, 10) || 1)); qi.value = qty; updateWa(); });
      const add = $('#addBtn');
      if (add) add.addEventListener('click', () => {
        const missing = opts.filter(o => !sel[o.name]);
        if (missing.length) {
          opts.forEach((o, i) => { if (!sel[o.name]) $(`.opt[data-opt="${i}"]`).classList.add('error'); });
          toast(`Escolha: ${missing.map(o => o.name.toLowerCase()).join(' e ')}`);
          $('.opt.error').scrollIntoView({ behavior: 'smooth', block: 'center' });
          return;
        }
        const firstOpt = opts[0];
        const avail = stockOf(firstOpt ? sel[firstOpt.name] : null);
        const inCart = cart.filter(i => i.id === p.id && (!firstOpt || (i.sel || {})[firstOpt.name] === sel[firstOpt.name])).reduce((t, i) => t + i.qty, 0);
        if (qty + inCart > avail) {
          toast(avail - inCart > 0 ? `Temos só ${avail} peça(s) ${firstOpt ? 'no tamanho ' + esc(sel[firstOpt.name]) : 'deste produto'}.` : 'Este tamanho já está todo na sua sacola.');
          return;
        }
        addToCart(p.id, { ...sel }, qty);
        toast(`${ICON.check.replace('<svg', '<svg width="18" height="18"')} Adicionado à sacola`);
        renderDrawer();
        openPanel($('#cartDrawer'));
      });
      const cepIn = $('#shipCep');
      cepIn.addEventListener('input', () => { cepIn.value = cepMask(cepIn.value); });
      $('#shipForm').addEventListener('submit', async e => {
        e.preventDefault();
        const out = $('#shipOut');
        const cep = digits(cepIn.value);
        if (cep.length !== 8) { cepIn.classList.add('invalid'); return; }
        cepIn.classList.remove('invalid');
        out.innerHTML = '<p class="note"><span class="spinner"></span> Calculando…</p>';
        try {
          const r = await calcShipping(cep, [{ id: p.id, qty }]);
          localStorage.setItem('cep', cep);
          out.innerHTML = `${r.address.city ? `<p class="addr-found">${ICON.pin.replace('<svg', '<svg width="16" height="16"')} ${esc(r.address.city)}/${esc(r.address.uf)}</p>` : ''}
            <ul class="ship-list">${r.options.map(o => `<li><span>${esc(o.name)}<small>${esc(o.prazo)}</small></span><b>${o.price ? brl(o.price) : (o.id === 'uber' ? 'Pelo app' : 'Grátis')}</b></li>`).join('')}</ul>`;
        } catch (err) {
          out.innerHTML = `<div class="alert">${esc(err.message)}</div>`;
        }
      });
    }
    return { title: p.name, html, mount };
  }

  function viewCheckout() {
    const items = cart.filter(i => getProduct(i.id));
    if (!items.length) {
      return {
        title: 'Finalizar compra',
        html: pageHead('Sacola', 'Sua sacola está <em>vazia</em>', 'Escolha suas peças favoritas e volte aqui para finalizar.', `<div class="chips"><a class="btn btn--primary" href="#/colecoes">Ver coleções</a></div>`)
      };
    }
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem('customer') || '{}'); } catch { saved = {}; }
    const cep0 = saved.cep || localStorage.getItem('cep') || '';
    const f = (id, label, cls, attrs = '') => `<div class="field ${cls}"><label for="${id}">${label}</label><input type="text" id="${id}" ${attrs}></div>`;

    const html = pageHead('Quase lá', 'Finalizar <em>compra</em>', 'Só precisamos do seu CEP e endereço. O pagamento é combinado direto com a gente pelo WhatsApp.') + `
      <div class="wrap checkout">
        <div>
          <section class="step">
            <h3><span class="step__n">1</span>Seu CEP</h3>
            <form class="inline-form" id="coCepForm"><input type="text" id="coCep" inputmode="numeric" autocomplete="postal-code" placeholder="00000-000" maxlength="9" aria-label="CEP"><button class="btn btn--primary" type="submit" id="coCepBtn">Buscar</button></form>
            <div id="coCepMsg"></div>
            <a class="note" href="https://buscacepinter.correios.com.br/app/endereco/index.php" target="_blank" rel="noopener" style="text-decoration:underline">Não sei meu CEP</a>
          </section>
          <section class="step disabled" id="stepAddr">
            <h3><span class="step__n">2</span>Endereço de entrega</h3>
            <div class="form-grid">
              ${f('coName', 'Nome', 'col-6', 'autocomplete="name" placeholder="Seu nome"')}
              ${f('coStreet', 'Rua / Avenida', 'col-4', 'autocomplete="address-line1" required')}
              ${f('coNumber', 'Número', 'col-2', 'inputmode="numeric" required')}
              ${f('coComplement', 'Complemento', 'col-3', 'placeholder="Apto, bloco, quadra, lote…"')}
              ${f('coNeighborhood', 'Bairro', 'col-3')}
              ${f('coCity', 'Cidade', 'col-4', 'required')}
              ${f('coUf', 'UF', 'col-2', 'maxlength="2" required')}
              <div class="field col-6"><label for="coNote">Observação <small>(opcional)</small></label><input type="text" id="coNote" placeholder="Ex.: é presente, ponto de referência…"></div>
            </div>
          </section>
          <section class="step disabled" id="stepShip">
            <h3><span class="step__n">3</span>Forma de entrega</h3>
            <div class="ship-opts" id="shipOpts"><p class="note">Informe o CEP para ver as opções.</p></div>
          </section>
        </div>
        <aside class="summary" id="summary"></aside>
      </div>`;

    function mount() {
      let ship = null, shipId = '';
      // cupom: guardado ao tocar no cupom do site, ou digitado aqui
      let cupom = checkCoupon(localStorage.getItem('cupom') || '');
      let cupomMsg = '';
      const discountValue = sub => cupom.ok ? Math.round(sub * cupom.percent) / 100 : 0;
      const cepIn = $('#coCep');
      const fields = ['Name', 'Street', 'Number', 'Complement', 'Neighborhood', 'City', 'Uf', 'Note'];
      const keyOf = k => k.charAt(0).toLowerCase() + k.slice(1);
      cepIn.value = cepMask(cep0);
      if (saved.cep && saved.cep === digits(cep0)) fields.forEach(k => { $('#co' + k).value = saved[keyOf(k)] || ''; });
      else if (saved.name) $('#coName').value = saved.name;

      function renderSummary() {
        const list = cart.map(i => ({ ...i, p: getProduct(i.id) })).filter(i => i.p);
        const sub = cartSubtotal();
        const opt = ship && ship.options.find(o => o.id === shipId);
        const off = discountValue(sub);
        const total = sub - off + (opt ? opt.price : 0);
        const hasCoupon = !!coupon();
        $('#summary').innerHTML = `
          <h3>Resumo do <em>pedido</em></h3>
          ${list.map(i => `<div class="sum-item"><img src="${esc(prodImg(i.p))}" alt=""><div>${i.qty}× ${esc(i.p.name)}<small>${esc(selText(i.sel))}</small></div><b>${brl(i.p.price * i.qty)}</b></div>`).join('')}
          ${hasCoupon ? (cupom.ok
            ? `<div class="coupon-ok">✦ Cupom <b>${esc(cupom.code)}</b> aplicado: ${cupom.percent}% OFF <button type="button" id="couponRm">remover</button></div>`
            : `<form class="inline-form coupon-form" id="couponForm"><input type="text" id="couponIn" placeholder="Cupom de desconto" autocapitalize="characters" aria-label="Cupom de desconto"><button class="btn btn--outline" type="submit">Aplicar</button></form>
               ${cupomMsg ? `<p class="coupon-msg">${esc(cupomMsg)}</p>` : ''}`) : ''}
          <div class="sum-rows">
            <div><span>Subtotal</span><span>${brl(sub)}</span></div>
            ${off ? `<div class="sum-off"><span>Desconto (${esc(cupom.code)})</span><span>−${brl(off)}</span></div>` : ''}
            <div><span>Entrega</span><span>${opt ? (opt.price ? brl(opt.price) : (opt.id === 'uber' ? 'Uber (pago no app)' : 'Grátis')) : '—'}</span></div>
            <div class="sum-total"><span>Total</span><span>${brl(total)}</span></div>
          </div>
          <div id="coError"></div>
          <button class="btn btn--wa btn--block" id="finishBtn" style="margin-top:18px" ${opt ? '' : 'disabled'}>${ICON.wa} Finalizar pelo WhatsApp</button>
          <p class="note">✦ Você será direcionada ao nosso WhatsApp com o pedido pronto. Lá combinamos o pagamento (Pix ou cartão) e o envio.</p>
          <button class="btn btn--ghost btn--block" type="button" id="editCart" style="margin-top:4px">Editar sacola</button>`;
        $('#finishBtn').addEventListener('click', finish);
        const cf = $('#couponForm');
        if (cf) cf.addEventListener('submit', e => {
          e.preventDefault();
          const r = checkCoupon($('#couponIn').value);
          if (r.ok) { cupom = r; cupomMsg = ''; localStorage.setItem('cupom', r.code); toast(`${ICON.check.replace('<svg', '<svg width="18" height="18"')} Desconto aplicado`); }
          else cupomMsg = r.msg || 'Digite o cupom.';
          renderSummary();
        });
        const crm = $('#couponRm');
        if (crm) crm.addEventListener('click', () => { cupom = { ok: false }; localStorage.removeItem('cupom'); renderSummary(); });
        $('#editCart').addEventListener('click', () => { renderDrawer(); openPanel($('#cartDrawer')); });
      }

      function renderShip() {
        const box = $('#shipOpts');
        if (!ship) return;
        box.innerHTML = ship.options.map(o => `
          <label class="ship-opt ${o.id === shipId ? 'checked' : ''}">
            <input type="radio" name="ship" value="${o.id}" ${o.id === shipId ? 'checked' : ''}>
            <span class="ship-opt__txt"><b>${esc(o.name)}</b><small>${esc(o.prazo)}</small>${o.note ? `<small>${esc(o.note)}</small>` : ''}</span>
            <span class="ship-opt__price ${o.price ? '' : 'free'}">${o.price ? brl(o.price) : (o.id === 'uber' ? 'Pelo app' : 'Grátis')}</span>
          </label>`).join('');
      }
      $('#shipOpts').addEventListener('change', e => {
        if (e.target.name !== 'ship') return;
        shipId = e.target.value;
        renderShip();
        renderSummary();
      });

      async function lookup() {
        const cep = digits(cepIn.value);
        const msg = $('#coCepMsg');
        if (cep.length !== 8) { cepIn.classList.add('invalid'); msg.innerHTML = '<div class="alert">Digite os 8 números do CEP.</div>'; return; }
        cepIn.classList.remove('invalid');
        const btn = $('#coCepBtn');
        btn.disabled = true; btn.innerHTML = '<span class="spinner"></span>';
        msg.innerHTML = '';
        try {
          const r = await calcShipping(cep, cart);
          const changedCep = !ship || ship.address.cep !== r.address.cep;
          ship = r;
          localStorage.setItem('cep', cep);
          if (!ship.options.some(o => o.id === shipId)) shipId = '';
          if (changedCep && r.address.city) {
            $('#coStreet').value = r.address.street || $('#coStreet').value;
            $('#coNeighborhood').value = r.address.neighborhood || $('#coNeighborhood').value;
            $('#coCity').value = r.address.city;
            $('#coUf').value = r.address.uf;
          } else if (changedCep && r.address.uf) {
            $('#coUf').value = r.address.uf;
          }
          msg.innerHTML = r.address.city
            ? `<p class="addr-found">${ICON.check.replace('<svg', '<svg width="16" height="16"')} ${esc([r.address.street, r.address.neighborhood, r.address.city + '/' + r.address.uf].filter(Boolean).join(', '))}</p>`
            : '<p class="note">Não conseguimos buscar o endereço automaticamente. Preencha abaixo, por favor.</p>';
          $('#stepAddr').classList.remove('disabled');
          $('#stepShip').classList.remove('disabled');
          renderShip();
          renderSummary();
          if (changedCep) ($('#coStreet').value ? $('#coNumber') : $('#coStreet')).focus();
        } catch (err) {
          msg.innerHTML = `<div class="alert">${esc(err.message)}</div>`;
        } finally {
          btn.disabled = false; btn.textContent = 'Buscar';
        }
      }
      cepIn.addEventListener('input', () => {
        cepIn.value = cepMask(cepIn.value);
        if (digits(cepIn.value).length === 8 && (!ship || ship.address.cep !== digits(cepIn.value))) lookup();
      });
      $('#coCepForm').addEventListener('submit', e => { e.preventDefault(); lookup(); });

      async function finish() {
        const err = $('#coError');
        err.innerHTML = '';
        const c = {};
        fields.forEach(k => { c[keyOf(k)] = $('#co' + k).value.trim(); });
        c.cep = digits(cepIn.value);
        const required = ['Street', 'Number', 'City', 'Uf'];
        const bad = required.filter(k => !c[keyOf(k)]);
        $$('#stepAddr input').forEach(i => i.classList.remove('invalid'));
        bad.forEach(k => $('#co' + k).classList.add('invalid'));
        if (bad.length) { err.innerHTML = '<div class="alert">Preencha rua, número, cidade e UF.</div>'; $('#co' + bad[0]).focus(); return; }
        if (!shipId) { err.innerHTML = '<div class="alert">Escolha uma forma de entrega.</div>'; return; }

        const option = ship.options.find(o => o.id === shipId);
        const discount = cupom.ok ? { code: cupom.code, percent: cupom.percent, value: discountValue(cartSubtotal()) } : null;
        const r = window.Frete.pedido({ items: lineItems(cart), customer: c, option, settings: S(), discount });
        localStorage.setItem('customer', JSON.stringify(c));
        if (discount) { localStorage.setItem('cupomUsado', discount.code); localStorage.removeItem('cupom'); }
        sessionStorage.setItem('lastOrder', JSON.stringify({ number: r.number, total: r.total, url: r.whatsappUrl }));
        trackConversion(r.total, r.number);
        sendLead({
          id: r.number + '-' + Math.random().toString(36).slice(2, 5), ref: r.number, tipo: 'checkout',
          itens: lineItems(cart).map(i => ({ id: i.product.id, nome: i.product.name, sel: i.sel || {}, qtd: i.qty, preco: i.product.price })),
          subtotal: r.subtotal, desconto: r.discount || 0, cupom: discount ? discount.code : '', frete: option.price || 0, freteNome: option.name, total: r.total,
          cliente: { nome: c.name, cidade: c.city, uf: c.uf, cep: c.cep }
        });
        window.open(r.whatsappUrl, '_blank');
        onCartChange = null;
        cart = []; saveCart();
        navigate('/pedido/' + r.number);
      }

      onCartChange = () => {
        if (!cart.length) { render(); return; }
        if (ship) lookup(); else renderSummary();
      };
      renderSummary();
      if (digits(cep0).length === 8) lookup();
    }
    return { title: 'Finalizar compra', html, mount };
  }

  function viewSuccess(num) {
    let o = {};
    try { o = JSON.parse(sessionStorage.getItem('lastOrder') || '{}'); } catch { o = {}; }
    const url = String(o.number) === num && o.url ? o.url : waUrl(`Olá! Fiz o pedido #${num} pelo site.`);
    return {
      title: 'Pedido enviado',
      html: `<section class="success">
        ${sparks([['10%', '8%', 16, '', 0], ['30%', '90%', 12, 'verde', 1], ['70%', '4%', 10, 'nude', 2], ['80%', '86%', 14, '', 3]])}
        <div class="success__icon">${ICON.check}</div>
        <span class="eyebrow">Pedido #${esc(num)}</span>
        <h1>Obrigada pelo <em>carinho!</em></h1>
        <p>Seu pedido foi registrado${o.total ? ` no valor de <b>${brl(o.total)}</b>` : ''}. Agora é só enviar a mensagem no WhatsApp para combinarmos o pagamento e a entrega.</p>
        <a class="btn btn--wa" href="${esc(url)}" target="_blank" rel="noopener">${ICON.wa} Enviar pedido no WhatsApp</a>
        <p style="margin-top:22px"><a href="#/" class="link-arrow">Voltar para a loja</a></p>
      </section>`
    };
  }

  function viewFavs() {
    const list = favs.map(getProduct).filter(Boolean);
    return {
      title: 'Favoritos',
      html: `<section class="section favs"><div class="wrap">
        <div class="feed__head">${duo('meus', 'favoritos')}<p>${list.length ? 'As peças que você marcou com ♥ ficam guardadas aqui, neste aparelho.' : 'Toque no ♥ de uma peça para guardar aqui.'}</p></div>
        ${list.length ? `<div class="grid grid--feed">${list.map(card).join('')}</div>` : `<div class="more"><a class="more__btn" href="#/colecoes">Ver as coleções</a></div>`}
      </div></section>${faqHtml()}`
    };
  }
  function viewContact() {
    const s = S();
    return {
      title: 'Contato',
      html: pageHead('Fale com a gente', 'Vamos <em>conversar?</em>', 'Tire dúvidas sobre tamanhos, encomendas e entregas. Será um prazer te atender.') + `
        <section class="section" style="padding-top:8px"><div class="wrap">
          <div class="contact-cards">
            <a class="contact-card" href="${waUrl(s.whatsappMessage)}" target="_blank" rel="noopener">
              <div class="contact-card__icon">${ICON.wa}</div><h3>WhatsApp</h3><p>${esc(fmtPhone(s.whatsapp))}<br>${s.seller ? 'Vendedora: ' + esc(s.seller) : 'Pedidos e atendimento'}</p><span class="btn btn--wa">Chamar agora</span>
            </a>
            ${s.instagram ? `<a class="contact-card" href="${igUrl()}" target="_blank" rel="noopener">
              <div class="contact-card__icon">${ICON.ig}</div><h3>Instagram</h3><p>@${esc(s.instagram)}<br>Inspirações todos os dias</p><span class="btn btn--outline">Seguir</span>
            </a>` : ''}
          </div>
          ${s.uber && s.uber.enabled ? `<div class="box" style="max-width:820px;margin:28px auto 0;text-align:center"><h4 style="justify-content:center">${ICON.pin} Goiânia e região</h4><p class="note" style="justify-content:center;margin:0">${esc(s.uber.note)} ${s.pickupAddress ? '· ' + esc(s.pickupAddress) : ''}</p></div>` : ''}
        </div></section>`
    };
  }

  function viewNotFound() {
    return { title: 'Página não encontrada', html: pageHead('Ops', 'Página não <em>encontrada</em>', 'Talvez esse produto tenha saído da coleção.', `<div class="chips"><a class="btn btn--primary" href="#/">Voltar ao início</a></div>`) };
  }

  /* ================================================== rotas */
  const currentPath = () => (location.hash.replace(/^#/, '') || '/').replace(/\/+$/, '') || '/';
  function navigate(url, replace) {
    const h = '#' + url;
    if (replace) { history.replaceState(null, '', h); render(); }
    else if (location.hash === h) render();
    else location.hash = h;
  }
  let unmount = null;
  function render() {
    const path = currentPath();
    if (unmount) { unmount(); unmount = null; }
    onCartChange = null;
    closePanels();
    $('#buybar').hidden = true;
    document.body.classList.remove('has-buybar');
    let m, v;
    if (path === '/' || path === '/colecoes') v = viewHome();
    else if (path === '/lancamentos') { navigate('/', true); return; }
    else if ((m = path.match(/^\/colecao\/([\w-]+)$/))) v = store.categories.some(c => c.slug === m[1]) ? viewHome() : viewNotFound();
    else if ((m = path.match(/^\/produto\/([\w-]+)$/))) v = viewProduct(m[1]);
    else if (path === '/checkout') v = viewCheckout();
    else if ((m = path.match(/^\/pedido\/([\w-]+)$/))) v = viewSuccess(m[1]);
    else if (path === '/contato') v = viewContact();
    else if (path === '/favoritos') v = viewFavs();
    else v = viewNotFound();

    const app = $('#app');
    const fresh = app.cloneNode(false); // remove ouvintes antigos
    app.replaceWith(fresh);
    fresh.innerHTML = v.html;
    fresh.classList.add('page-in');
    if (v.mount) v.mount();
    unmount = v.unmount || null;
    reveal(fresh);
    document.title = `${v.title} | ${S().storeName}`;
    markNav(path);
    catLock = Date.now() + 1500;
    scrollForPath(path, false);
    track('page_view', { page_path: '/' + path.replace(/^\//, '') });
  }
  function markNav(path) {
    $$('#nav a, #mobileMenu nav a').forEach(a => {
      const h = a.getAttribute('href').replace(/^#/, '');
      a.classList.toggle('active', h === '/' ? path === '/' : path.startsWith(h));
    });
    const tab = path === '/' ? 'home' : (path === '/colecoes' || path.startsWith('/colecao/')) ? 'colecoes' : '';
    $$('#tabbar [data-tab]').forEach(a => a.classList.toggle('active', a.dataset.tab === tab));
  }
  function scrollForPath(path, smooth) {
    const cm = path.match(/^\/colecao\/([\w-]+)$/);
    const target = cm ? document.getElementById('cat-' + cm[1]) : (path === '/colecoes' && document.getElementById('colecoes'));
    if (!target) return window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });
    setTimeout(() => {
      const hdr = $('#header');
      const off = (hdr ? hdr.offsetHeight : 0) - (hdr && !hdr.classList.contains('scrolled') ? 20 : 0) + 8;
      window.scrollTo({ top: Math.max(0, target.getBoundingClientRect().top + window.scrollY - off), behavior: smooth ? 'smooth' : 'auto' });
    }, 0);
  }
  // coleções no início: rola até a coleção sem recarregar a página
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#/colecao/"], a[href="#/colecoes"]');
    if (!a) return;
    const h = a.getAttribute('href');
    const slug = h.split('/')[2];
    if (!document.getElementById(slug ? 'cat-' + slug : 'colecoes')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    closePanels();
    history.replaceState(null, '', h);
    catLock = Date.now() + 1200;
    markNav(currentPath());
    scrollForPath(currentPath(), true);
  }, true);
  // clicar no link da página em que já está: fecha menus e rola
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#/"]');
    if (!a || a.getAttribute('href') !== location.hash) return;
    e.preventDefault();
    closePanels();
    scrollForPath(currentPath(), true);
  });
  window.addEventListener('hashchange', render);

  /* ================================================== animações */
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const io = !calm && 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -6% 0px', threshold: 0.12 }) : null;
  if (io) document.documentElement.classList.add('js-anim');
  const REVEAL = '.section-head, .feed__head, .cat-card, .card, .perk, .about > *, .insta, .manifesto blockquote, .manifesto .signature, .contact-card, .empty, .page-head .wrap > *';
  function reveal(root) {
    if (!io) return;
    $$(REVEAL, root).forEach(el => {
      const i = Array.prototype.indexOf.call(el.parentElement.children, el) % 4;
      el.style.setProperty('--d', (i * 0.09).toFixed(2) + 's');
      el.classList.add('rv');
      io.observe(el);
    });
  }
  // cabeçalho mais compacto ao rolar a página
  let scrolled = false;
  window.addEventListener('scroll', () => {
    const y = window.scrollY;
    if (!scrolled && y > 90) { scrolled = true; $('#header').classList.add('scrolled'); }
    else if (scrolled && y < 30) { scrolled = false; $('#header').classList.remove('scrolled'); }
  }, { passive: true });

  /* ================================================== início */
  (async function boot() {
    try {
      store = await loadStore();
    } catch (e) {
      $('#app').innerHTML = `<div class="empty"><h3>Não foi possível carregar a loja</h3><p>${esc(e.message)}</p></div>`;
      return;
    }
    cart = cart.filter(i => getProduct(i.id) && canBuy(getProduct(i.id)));
    renderChrome();
    setupAds();
    updateCartBadge();
    renderDrawer();
    render();
  })();
})();
