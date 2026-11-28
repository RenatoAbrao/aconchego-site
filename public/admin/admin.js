(() => {
  'use strict';

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const brl = n => Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const clone = o => JSON.parse(JSON.stringify(o));
  const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
  const setPath = (o, p, v) => { const ks = p.split('.'); let a = o; ks.slice(0, -1).forEach(k => { a[k] = a[k] || {}; a = a[k]; }); a[ks[ks.length - 1]] = v; };
  const root = $('#root');

  let token = localStorage.getItem('adminToken') || '';
  let D = null;
  let tab = localStorage.getItem('adminTab') || 'produtos';
  let dirty = false;
  let sDraft = null;

  /* ---------------------------------------------------------- api */
  async function req(method, url, body) {
    const r = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: body ? JSON.stringify(body) : undefined
    });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401 && url !== '/api/admin/login') { logout(); throw new Error(j.error || 'Sessão expirada'); }
    if (!r.ok) throw new Error(j.error || 'Algo deu errado.');
    return j;
  }

  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
  }
  async function busy(btn, fn) {
    const old = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span>';
    try { return await fn(); }
    catch (e) { toast(e.message); }
    finally { btn.disabled = false; btn.innerHTML = old; }
  }

  /* ---------------------------------------------------------- imagens */
  function pickFiles(multiple) {
    return new Promise(res => {
      const i = document.createElement('input');
      i.type = 'file'; i.accept = 'image/*'; i.multiple = !!multiple;
      i.onchange = () => res(Array.from(i.files || []));
      i.click();
    });
  }
  async function fileToDataUrl(file, max = 1600) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((ok, err) => {
        const im = new Image();
        im.onload = () => ok(im);
        im.onerror = () => err(new Error(`Não consegui abrir "${file.name}". Use JPG ou PNG.`));
        im.src = url;
      });
      const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.round(img.naturalWidth * s), h = Math.round(img.naturalHeight * s);
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      return c.toDataURL('image/jpeg', 0.86);
    } finally { URL.revokeObjectURL(url); }
  }
  async function uploadFiles(files) {
    const urls = [];
    for (const f of files) {
      if (!f.type.startsWith('image/')) continue;
      const dataUrl = await fileToDataUrl(f);
      const r = await req('POST', '/api/admin/upload', { dataUrl });
      urls.push(r.url);
    }
    return urls;
  }
  const noImg = "data:image/svg+xml;charset=utf-8," + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 50'><rect width='40' height='50' fill='#F6EDE4'/><path d='M20 18c.5 3.4 1.4 4.6 5.7 5.7-4.3 1.1-5.2 2.3-5.7 5.7-.5-3.4-1.4-4.6-5.7-5.7 4.3-1.1 5.2-2.3 5.7-5.7z' fill='#E3AEB7'/></svg>");

  /* ---------------------------------------------------------- login */
  function logout() {
    token = '';
    localStorage.removeItem('adminToken');
    renderLogin();
  }
  function renderLogin(msg) {
    root.innerHTML = `
      <div class="login">
        <div class="login__card">
          <span class="spark" style="top:18px;right:26px"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 1.5c.9 6.2 2.6 8.4 10.5 10.5-7.9 2.1-9.6 4.3-10.5 10.5-.9-6.2-2.6-8.4-10.5-10.5C9.4 9.9 11.1 7.7 12 1.5z"/></svg></span>
          <span class="logo__name script">Painel</span>
          <h1>Área da <em>gestora</em></h1>
          <form id="loginForm">
            <div class="field"><label for="pw">Senha</label><input type="password" id="pw" autocomplete="current-password" autofocus required></div>
            ${msg ? `<div class="alert">${esc(msg)}</div>` : ''}
            <button class="btn btn--primary btn--block" type="submit">Entrar</button>
          </form>
          <p class="hint" style="margin-top:18px"><a href="/" style="text-decoration:underline">← Voltar para a loja</a></p>
        </div>
      </div>`;
    $('#loginForm').addEventListener('submit', async e => {
      e.preventDefault();
      const btn = e.submitter || $('#loginForm button');
      await busy(btn, async () => {
        const r = await fetch('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: $('#pw').value }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) { renderLogin(j.error || 'Não foi possível entrar.'); return; }
        token = j.token;
        localStorage.setItem('adminToken', token);
        await load();
      });
    });
  }

  async function load() {
    try {
      D = await req('GET', '/api/admin/data');
      renderApp();
    } catch (e) {
      if (token) renderLogin(e.message);
    }
  }

  /* ---------------------------------------------------------- estrutura */
  const TABS = [
    ['produtos', 'Produtos'], ['categorias', 'Categorias'], ['pedidos', 'Pedidos'],
    ['textos', 'Textos & fotos'], ['frete', 'Frete & entrega'], ['contato', 'Contato & anúncios'], ['senha', 'Senha']
  ];
  function renderApp() {
    const novos = D.orders.filter(o => o.status === 'novo').length;
    root.innerHTML = `
      <header class="topbar">
        <div class="topbar__inner">
          <a class="logo" href="/" target="_blank" rel="noopener"><span class="logo__name">${esc(D.settings.storeName)}</span><span class="logo__tag">Painel da gestora</span></a>
          <div class="topbar__actions">
            <a class="btn btn--outline" href="/" target="_blank" rel="noopener">Ver loja</a>
            <button class="btn btn--ghost" id="logoutBtn">Sair</button>
          </div>
        </div>
        <nav class="tabs">${TABS.map(([k, t]) => `<button data-tab="${k}" class="${k === tab ? 'active' : ''}">${t}${k === 'pedidos' && novos ? `<span class="count">${novos}</span>` : ''}</button>`).join('')}</nav>
      </header>
      <main class="panel" id="panel"></main>`;
    $('#logoutBtn').addEventListener('click', logout);
    $$('[data-tab]').forEach(b => b.addEventListener('click', () => {
      if (dirty && !confirm('Você tem alterações não salvas. Sair mesmo assim?')) return;
      tab = b.dataset.tab;
      localStorage.setItem('adminTab', tab);
      $$('[data-tab]').forEach(x => x.classList.toggle('active', x === b));
      renderTab();
    }));
    renderTab();
  }
  function renderTab() {
    dirty = false;
    const fresh = $('#panel').cloneNode(false);
    $('#panel').replaceWith(fresh);
    const views = { produtos: tabProducts, categorias: tabCategories, pedidos: tabOrders, textos: tabTexts, frete: tabShipping, contato: tabContact, senha: tabPassword };
    (views[tab] || tabProducts)(fresh);
    window.scrollTo(0, 0);
  }
  window.addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
  const pwWarning = () => D.defaultPassword ? `<div class="default-pw"><span>⚠ Você ainda está usando a senha inicial do painel. Troque por uma senha só sua.</span><button class="mini" data-goto="senha">Trocar senha</button></div>` : '';
  document.addEventListener('click', e => {
    const g = e.target.closest('[data-goto]');
    if (g) $(`[data-tab="${g.dataset.goto}"]`).click();
  });

  /* ---------------------------------------------------------- campos de configurações */
  function sField(path, label, o = {}) {
    const v = getPath(sDraft, path);
    const id = 's_' + path.replace(/\./g, '_');
    let input;
    if (o.type === 'textarea') input = `<textarea id="${id}" data-s="${path}" rows="${o.rows || 3}" placeholder="${esc(o.placeholder || '')}">${esc(v)}</textarea>`;
    else if (o.type === 'lines') input = `<textarea id="${id}" data-s="${path}" data-kind="lines" rows="${o.rows || 6}">${esc((v || []).join('\n'))}</textarea>`;
    else if (o.type === 'checkbox') return `<label class="check ${o.full ? 'full' : ''}"><input type="checkbox" data-s="${path}" ${v ? 'checked' : ''}> ${label}</label>`;
    else input = `<input type="${o.type === 'number' ? 'number' : (o.type || 'text')}" ${o.type === 'number' ? 'step="0.01" data-kind="number"' : ''} id="${id}" data-s="${path}" value="${esc(v)}" placeholder="${esc(o.placeholder || '')}" ${o.attrs || ''}>`;
    return `<div class="field ${o.full ? 'full' : ''}"><label for="${id}">${label}</label>${input}${o.hint ? `<small>${o.hint}</small>` : ''}</div>`;
  }
  function bindSettings(el) {
    const handler = e => {
      const t = e.target;
      if (!t.dataset || !t.dataset.s) return;
      let v = t.type === 'checkbox' ? t.checked : t.value;
      if (t.dataset.kind === 'number') v = Number(String(v).replace(',', '.')) || 0;
      if (t.dataset.kind === 'lines') v = v.split('\n').map(x => x.trim()).filter(Boolean);
      setPath(sDraft, t.dataset.s, v);
      dirty = true;
    };
    el.addEventListener('input', handler);
    el.addEventListener('change', handler);
    el.addEventListener('click', async e => {
      const b = e.target.closest('[data-upload-s]');
      if (b) {
        const files = await pickFiles(false);
        if (!files.length) return;
        await busy(b, async () => {
          const [url] = await uploadFiles(files);
          setPath(sDraft, b.dataset.uploadS, url);
          $(`[data-img-s="${b.dataset.uploadS}"]`).src = url;
          dirty = true;
        });
      }
      const rm = e.target.closest('[data-remove-s]');
      if (rm) {
        setPath(sDraft, rm.dataset.removeS, '');
        $(`[data-img-s="${rm.dataset.removeS}"]`).src = noImg;
        dirty = true;
      }
    });
  }
  function sImage(path, label, hint) {
    const v = getPath(sDraft, path);
    return `<div class="field full"><label>${label}</label>
      <div class="single-img"><img data-img-s="${path}" src="${esc(v || noImg)}" alt="">
      <div style="display:grid;gap:8px"><button type="button" class="mini" data-upload-s="${path}">Enviar foto</button><button type="button" class="mini mini--danger" data-remove-s="${path}">Remover</button>${hint ? `<small class="hint" style="max-width:40ch">${hint}</small>` : ''}</div></div></div>`;
  }
  function saveBar() {
    return `<div class="savebar"><button class="btn btn--primary" data-save-settings>Salvar alterações</button></div>`;
  }
  function bindSave(el) {
    el.addEventListener('click', async e => {
      const b = e.target.closest('[data-save-settings]');
      if (!b) return;
      await busy(b, async () => {
        const r = await req('PUT', '/api/admin/settings', sDraft);
        D.settings = r.settings;
        sDraft = clone(D.settings);
        dirty = false;
        toast('Alterações salvas ✦');
        const logo = $('.topbar .logo__name');
        if (logo) logo.textContent = D.settings.storeName;
      });
    });
  }
  function settingsTab(el, html) {
    sDraft = clone(D.settings);
    el.innerHTML = html();
    bindSettings(el);
    bindSave(el);
  }

  /* ---------------------------------------------------------- produtos */
  const filter = { q: '', cat: '' };
  const catName = slug => (D.categories.find(c => c.slug === slug) || {}).name || '— sem categoria —';
  const catHidden = slug => !!(D.categories.find(c => c.slug === slug) || {}).hidden;

  function tabProducts(el) {
    el.innerHTML = `
      ${pwWarning()}
      <div class="panel__head">
        <div><h2>Produtos</h2><p>Cadastre e edite pijamas e pantufas: fotos, nomes, preços, descrições e tamanhos.</p></div>
        <button class="btn btn--primary" id="newProd">+ Novo produto</button>
      </div>
      <div class="toolbar">
        <input type="text" id="fQ" placeholder="Buscar pelo nome…" value="${esc(filter.q)}">
        <select id="fCat"><option value="">Todas as categorias</option>${D.categories.map(c => `<option value="${c.slug}" ${filter.cat === c.slug ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
      </div>
      <div class="plist" id="plist"></div>`;
    const list = $('#plist', el);
    function draw() {
      const q = filter.q.toLowerCase();
      const filtered = !!(q || filter.cat);
      const items = D.products.filter(p =>
        (!q || p.name.toLowerCase().includes(q)) &&
        (!filter.cat || p.category === filter.cat));
      list.innerHTML = items.length ? items.map(p => `
        <div class="prow ${p.active === false ? 'inactive' : ''}" data-id="${p.id}">
          <img src="${esc((p.images || [])[0] || noImg)}" alt="">
          <div>
            <div class="prow__name">${esc(p.name)}</div>
            <div class="prow__meta">
              <span>${esc(catName(p.category))}</span><span>·</span><b style="color:var(--marrom)">${brl(p.price)}</b>
              ${p.oldPrice > p.price ? `<s>${brl(p.oldPrice)}</s>` : ''}
              ${catHidden(p.category) ? '<span class="badge">Coleção fora do site</span>' : ''}
              ${p.featured ? '<span class="badge">Mais amado</span>' : ''}
              ${p.soldOut ? '<span class="badge badge--out">Esgotado</span>' : ''}
              ${p.active === false ? '<span class="badge">Oculto</span>' : ''}
              ${!(p.images || []).length ? '<span class="badge badge--off">Sem foto</span>' : ''}
            </div>
          </div>
          <div class="prow__actions">
            ${filtered ? '' : `<button class="mini mini--icon" data-act="up" title="Subir">↑</button><button class="mini mini--icon" data-act="down" title="Descer">↓</button>`}
            <button class="mini" data-act="edit">Editar</button>
            <button class="mini" data-act="dup">Duplicar</button>
            <a class="mini" href="/produto/${p.id}" target="_blank" rel="noopener">Ver</a>
            <button class="mini mini--danger" data-act="del">Excluir</button>
          </div>
        </div>`).join('') : `<div class="empty"><h3>Nenhum produto encontrado</h3></div>`;
    }
    draw();
    $('#fQ', el).addEventListener('input', e => { filter.q = e.target.value; draw(); });
    $('#fCat', el).addEventListener('change', e => { filter.cat = e.target.value; draw(); });
    $('#newProd', el).addEventListener('click', () => openEditor(null));
    list.addEventListener('click', async e => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const id = b.closest('.prow').dataset.id;
      const idx = D.products.findIndex(p => p.id === id);
      const p = D.products[idx];
      const act = b.dataset.act;
      if (act === 'edit') openEditor(p);
      if (act === 'dup') {
        const copy = clone(p);
        copy.name = p.name + ' (cópia)';
        copy.active = false;
        await busy(b, async () => {
          const r = await req('POST', '/api/admin/products', copy);
          D.products.unshift(r.product);
          draw();
          toast('Cópia criada (oculta). Edite e deixe visível.');
        });
      }
      if (act === 'del') {
        if (!confirm(`Excluir "${p.name}"? Isso não pode ser desfeito.`)) return;
        await busy(b, async () => {
          await req('DELETE', '/api/admin/products/' + id);
          D.products.splice(idx, 1);
          draw();
          toast('Produto excluído');
        });
      }
      if (act === 'up' || act === 'down') {
        const j = act === 'up' ? idx - 1 : idx + 1;
        if (j < 0 || j >= D.products.length) return;
        [D.products[idx], D.products[j]] = [D.products[j], D.products[idx]];
        draw();
        try { await req('PUT', '/api/admin/products/order', { ids: D.products.map(x => x.id) }); }
        catch (err) { toast(err.message); }
      }
    });
  }

  function openEditor(product) {
    const isNew = !product;
    const d = product ? clone(product) : {
      name: '', category: (D.categories[0] || {}).slug || '', price: '', oldPrice: '', weight: 300,
      description: '', details: '', images: [],
      options: [{ name: 'Tamanho', values: ['P', 'M', 'G', 'GG'] }],
      isNew: false, featured: false, soldOut: false, active: true
    };
    d.options = (d.options || []).map(o => ({ name: o.name, values: Array.isArray(o.values) ? o.values.join(', ') : o.values }));
    let changed = false;

    const wrap = document.createElement('div');
    wrap.className = 'modal-wrap';
    const f = (k, label, o = {}) => {
      const v = d[k] == null ? '' : d[k];
      const input = o.textarea
        ? `<textarea data-f="${k}" rows="${o.rows || 4}" placeholder="${esc(o.placeholder || '')}">${esc(v)}</textarea>`
        : `<input type="${o.type || 'text'}" data-f="${k}" value="${esc(v)}" placeholder="${esc(o.placeholder || '')}" ${o.attrs || ''}>`;
      return `<div class="field ${o.full ? 'full' : ''}"><label>${label}</label>${input}${o.hint ? `<small>${o.hint}</small>` : ''}</div>`;
    };
    const ck = (k, label) => `<label class="check"><input type="checkbox" data-f="${k}" ${d[k] ? 'checked' : ''}> ${label}</label>`;

    wrap.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true" aria-label="${isNew ? 'Novo produto' : 'Editar produto'}">
        <div class="modal__head"><h3>${isNew ? 'Novo <em>produto</em>' : 'Editar <em>produto</em>'}</h3><button class="icon-btn" data-x aria-label="Fechar">✕</button></div>
        <div class="modal__body">
          <div>
            <div class="field"><label>Fotos</label></div>
            <div class="imgs" id="edImgs"></div>
            <small class="hint">A primeira foto é a capa. Você pode arrastar fotos do computador para cá. Prefira fotos verticais (formato 4:5).</small>
          </div>
          <div class="grid-a">
            ${f('name', 'Nome do produto', { full: true, placeholder: 'Ex.: Pijama Rendado Rosé' })}
            <div class="field"><label>Categoria</label><select data-f="category">${D.categories.map(c => `<option value="${c.slug}" ${d.category === c.slug ? 'selected' : ''}>${esc(c.name)}${c.hidden ? ' (fora do site)' : ''}</option>`).join('')}</select></div>
            ${f('price', 'Preço (R$)', { type: 'number', attrs: 'step="0.01" min="0"', placeholder: '149,90' })}
            ${f('oldPrice', 'Preço antigo (R$) — opcional', { type: 'number', attrs: 'step="0.01" min="0"', hint: 'Aparece riscado, para mostrar promoção.' })}
            ${f('weight', 'Peso com embalagem (gramas)', { type: 'number', attrs: 'step="1" min="1"', hint: 'Usado para calcular o frete. Pijama ≈ 300g · Kit ≈ 550g · Pantufa ≈ 400g' })}
            ${f('description', 'Descrição', { full: true, textarea: true, rows: 4, placeholder: 'Conte como é a peça, o tecido, o caimento…' })}
            ${f('details', 'Detalhes (composição, cuidados…)', { full: true, textarea: true, rows: 3, hint: 'Uma informação por linha.' })}
          </div>
          <div>
            <div class="field"><label>Tamanhos e variações</label><small>Nome da opção e os valores separados por vírgula. Ex.: Tamanho → P, M, G, GG. Para kits mãe e filha, crie duas opções.</small></div>
            <div class="opt-rows" id="edOpts" style="margin-top:10px"></div>
            <button type="button" class="mini" id="addOpt" style="margin-top:10px">+ Adicionar opção</button>
          </div>
          <div class="checks">
            ${ck('active', 'Visível na loja')}
            ${ck('featured', 'Mostrar em “Mais amados”')}
            ${ck('soldOut', 'Esgotado')}
          </div>
        </div>
        <div class="modal__foot">
          <div>${isNew ? '' : '<button class="btn btn--ghost" data-del style="color:#a3433e">Excluir produto</button>'}</div>
          <div style="display:flex;gap:10px"><button class="btn btn--outline" data-x>Cancelar</button><button class="btn btn--primary" data-save>Salvar produto</button></div>
        </div>
      </div>`;
    document.body.appendChild(wrap);
    document.body.style.overflow = 'hidden';
    $('[data-f="name"]', wrap).focus();

    function close(force) {
      if (!force && changed && !confirm('Descartar as alterações deste produto?')) return;
      wrap.remove();
      document.body.style.overflow = '';
      document.removeEventListener('keydown', onKey);
    }
    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);

    function drawImgs() {
      $('#edImgs', wrap).innerHTML = d.images.map((u, i) => `
        <div class="imgs__item" data-i="${i}">
          <img src="${esc(u)}" alt="">
          ${i === 0 ? '<span class="badge badge--new cover">Capa</span>' : ''}
          <div class="imgs__tools">
            ${i > 0 ? '<button type="button" data-im="left" title="Mover para a esquerda">←</button>' : ''}
            ${i > 0 ? '<button type="button" data-im="cover" title="Usar como capa">★</button>' : ''}
            ${i < d.images.length - 1 ? '<button type="button" data-im="right" title="Mover para a direita">→</button>' : ''}
            <button type="button" data-im="rm" title="Remover">✕</button>
          </div>
        </div>`).join('') + `<button type="button" class="imgs__add" id="addImg"><b>+</b>Adicionar fotos</button>`;
    }
    function drawOpts() {
      $('#edOpts', wrap).innerHTML = d.options.map((o, i) => `
        <div class="opt-row" data-o="${i}">
          <input type="text" data-on value="${esc(o.name)}" placeholder="Ex.: Tamanho">
          <input type="text" data-ov value="${esc(o.values)}" placeholder="P, M, G, GG">
          <button type="button" class="mini mini--icon mini--danger" data-orm title="Remover opção">✕</button>
        </div>`).join('') || '<small class="hint">Sem opções: o cliente compra sem escolher tamanho.</small>';
    }
    drawImgs();
    drawOpts();

    async function addFiles(files) {
      if (!files.length) return;
      const btn = $('#addImg', wrap);
      btn.innerHTML = '<span class="spinner"></span>Enviando…';
      btn.disabled = true;
      try {
        const urls = await uploadFiles(files);
        d.images.push(...urls);
        changed = true;
      } catch (e) { toast(e.message); }
      drawImgs();
    }

    wrap.addEventListener('input', e => {
      const t = e.target;
      if (t.dataset.f) { d[t.dataset.f] = t.type === 'checkbox' ? t.checked : t.value; changed = true; }
      const row = t.closest('[data-o]');
      if (row) {
        const o = d.options[+row.dataset.o];
        if (t.hasAttribute('data-on')) o.name = t.value;
        if (t.hasAttribute('data-ov')) o.values = t.value;
        changed = true;
      }
    });
    wrap.addEventListener('change', e => {
      const t = e.target;
      if (t.dataset.f) { d[t.dataset.f] = t.type === 'checkbox' ? t.checked : t.value; changed = true; }
    });
    wrap.addEventListener('click', async e => {
      if (e.target.closest('[data-x]')) return close();
      if (e.target.closest('#addImg')) return addFiles(await pickFiles(true));
      const im = e.target.closest('[data-im]');
      if (im) {
        const i = +im.closest('[data-i]').dataset.i;
        const a = d.images;
        if (im.dataset.im === 'left') [a[i - 1], a[i]] = [a[i], a[i - 1]];
        if (im.dataset.im === 'right') [a[i + 1], a[i]] = [a[i], a[i + 1]];
        if (im.dataset.im === 'cover') a.unshift(a.splice(i, 1)[0]);
        if (im.dataset.im === 'rm') a.splice(i, 1);
        changed = true;
        return drawImgs();
      }
      if (e.target.closest('#addOpt')) { d.options.push({ name: '', values: '' }); drawOpts(); $$('[data-on]', wrap).pop().focus(); return; }
      const orm = e.target.closest('[data-orm]');
      if (orm) { d.options.splice(+orm.closest('[data-o]').dataset.o, 1); changed = true; return drawOpts(); }
      if (e.target.closest('[data-del]')) {
        if (!confirm(`Excluir "${product.name}"? Isso não pode ser desfeito.`)) return;
        try {
          await req('DELETE', '/api/admin/products/' + product.id);
          D.products = D.products.filter(p => p.id !== product.id);
          close(true); renderTab(); toast('Produto excluído');
        } catch (err) { toast(err.message); }
        return;
      }
      const sv = e.target.closest('[data-save]');
      if (sv) {
        if (!String(d.name).trim()) { toast('Dê um nome ao produto.'); $('[data-f="name"]', wrap).focus(); return; }
        if (!(Number(d.price) > 0)) { toast('Informe o preço.'); $('[data-f="price"]', wrap).focus(); return; }
        const body = Object.assign({}, d, { options: d.options.map(o => ({ name: o.name, values: String(o.values).split(',') })) });
        await busy(sv, async () => {
          if (isNew) {
            const r = await req('POST', '/api/admin/products', body);
            D.products.unshift(r.product);
          } else {
            const r = await req('PUT', '/api/admin/products/' + product.id, body);
            D.products = D.products.map(p => (p.id === product.id ? r.product : p));
          }
          close(true);
          renderTab();
          toast('Produto salvo ✦');
        });
      }
    });
    const zone = $('#edImgs', wrap);
    zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('drag'); });
    zone.addEventListener('dragleave', () => zone.classList.remove('drag'));
    zone.addEventListener('drop', e => { e.preventDefault(); zone.classList.remove('drag'); addFiles(Array.from(e.dataTransfer.files || [])); });
  }

  /* ---------------------------------------------------------- categorias */
  function tabCategories(el) {
    const cats = clone(D.categories);
    el.innerHTML = `
      <div class="panel__head">
        <div><h2>Categorias</h2><p>São as coleções do menu da loja. Edite nome, texto, foto de capa e a cor de fundo usada quando ainda não há foto. Desmarque “Mostrar no site” para guardar uma coleção sem apagar os produtos.</p></div>
        <button class="btn btn--outline" id="addCat">+ Nova categoria</button>
      </div>
      <div id="clist"></div>
      <div class="savebar"><button class="btn btn--primary" id="saveCats">Salvar categorias</button></div>`;
    const list = $('#clist', el);
    function draw() {
      list.innerHTML = cats.map((c, i) => {
        const n = D.products.filter(p => p.category === c.slug).length;
        return `
        <div class="cat-row" data-i="${i}" style="${c.hidden ? 'opacity:.6' : ''}">
          <img src="${esc(c.image || noImg)}" alt="">
          <div class="fields">
            <div class="field"><label>Nome</label><input type="text" data-c="name" value="${esc(c.name)}"></div>
            <div class="field"><label>Descrição</label><textarea data-c="description" rows="2">${esc(c.description)}</textarea></div>
            <div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap">
              <label class="check"><input type="checkbox" data-c="visible" ${c.hidden ? '' : 'checked'}> Mostrar no site</label>
              <label class="check">Cor de fundo <input type="color" data-c="color" value="${esc(c.color || '#E8DDD1')}"></label>
              <small class="hint">${c.slug ? `Endereço: /colecao/${esc(c.slug)} · ${n} produto(s)` : 'Nova — salve para criar'}</small>
            </div>
          </div>
          <div class="side">
            <button type="button" class="mini" data-ca="img">${c.image ? 'Trocar foto' : 'Enviar foto'}</button>
            ${c.image ? '<button type="button" class="mini" data-ca="noimg">Remover foto</button>' : ''}
            <button type="button" class="mini" data-ca="up" ${i === 0 ? 'disabled' : ''}>↑ Subir</button>
            <button type="button" class="mini" data-ca="down" ${i === cats.length - 1 ? 'disabled' : ''}>↓ Descer</button>
            <button type="button" class="mini mini--danger" data-ca="del">Excluir</button>
          </div>
        </div>`;
      }).join('');
    }
    draw();
    list.addEventListener('input', e => {
      const k = e.target.dataset.c;
      if (!k) return;
      const cat = cats[+e.target.closest('[data-i]').dataset.i];
      if (k === 'visible') { cat.hidden = !e.target.checked; e.target.closest('.cat-row').style.opacity = cat.hidden ? '.6' : ''; }
      else cat[k] = e.target.value;
      dirty = true;
    });
    list.addEventListener('click', async e => {
      const b = e.target.closest('[data-ca]');
      if (!b) return;
      const i = +b.closest('[data-i]').dataset.i;
      const c = cats[i];
      const a = b.dataset.ca;
      if (a === 'img') {
        const files = await pickFiles(false);
        if (!files.length) return;
        await busy(b, async () => { c.image = (await uploadFiles(files))[0]; dirty = true; });
        draw();
      }
      if (a === 'noimg') { c.image = ''; dirty = true; draw(); }
      if (a === 'up' && i > 0) { [cats[i - 1], cats[i]] = [cats[i], cats[i - 1]]; dirty = true; draw(); }
      if (a === 'down' && i < cats.length - 1) { [cats[i + 1], cats[i]] = [cats[i], cats[i + 1]]; dirty = true; draw(); }
      if (a === 'del') {
        const n = D.products.filter(p => p.category === c.slug).length;
        if (!confirm(n ? `A categoria "${c.name}" tem ${n} produto(s). Eles deixarão de aparecer nas coleções até você trocar a categoria deles. Excluir?` : `Excluir a categoria "${c.name}"?`)) return;
        cats.splice(i, 1); dirty = true; draw();
      }
    });
    $('#addCat', el).addEventListener('click', () => {
      cats.push({ slug: '', name: 'Nova categoria', description: '', image: '', color: '#E8DDD1', hidden: false });
      dirty = true; draw();
      $$('[data-c="name"]', list).pop().select();
    });
    $('#saveCats', el).addEventListener('click', e => busy(e.currentTarget, async () => {
      const r = await req('PUT', '/api/admin/categories', { categories: cats });
      D.categories = r.categories;
      dirty = false;
      toast('Categorias salvas ✦');
      renderTab();
    }));
  }

  /* ---------------------------------------------------------- pedidos */
  const STATUS = [['novo', 'Novo'], ['confirmado', 'Pago / confirmado'], ['enviado', 'Enviado'], ['entregue', 'Entregue'], ['cancelado', 'Cancelado']];
  function tabOrders(el) {
    const fmtDate = s => new Date(s).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
    el.innerHTML = `
      <div class="panel__head"><div><h2>Pedidos</h2><p>Pedidos feitos pelo site. A cliente é direcionada ao seu WhatsApp com o pedido pronto; aqui você acompanha e atualiza o status.</p></div></div>
      <div class="orders">${D.orders.length ? D.orders.map(o => `
        <details class="order" data-id="${o.id}">
          <summary>
            <span class="order__num">#${o.number}</span>
            <span class="order__who">${esc(o.customer.name || 'Sem nome')}<small>${fmtDate(o.createdAt)} · ${esc(o.customer.city)}/${esc(o.customer.uf)} · ${esc(o.shipping.name)}</small></span>
            <span class="order__total">${brl(o.total)}</span>
            <span class="status status--${o.status}">${esc((STATUS.find(s => s[0] === o.status) || [, o.status])[1])}</span>
          </summary>
          <div class="order__body">
            <div>
              <h4>Itens</h4>
              <ul>${o.items.map(i => `<li>${i.qty}× ${esc(i.name)}${Object.keys(i.sel || {}).length ? ' — ' + esc(Object.entries(i.sel).map(([k, v]) => k + ': ' + v).join(' · ')) : ''} · ${brl(i.price * i.qty)}</li>`).join('')}</ul>
              <p style="margin-top:12px">Subtotal: ${brl(o.subtotal)} · Entrega: ${o.shipping.price ? brl(o.shipping.price) : (o.shipping.id === 'uber' ? 'Uber (cliente paga no app)' : 'Grátis')} · <b>Total: ${brl(o.total)}</b></p>
            </div>
            <div>
              <h4>Entrega</h4>
              <p>${esc(o.customer.street)}, ${esc(o.customer.number)}${o.customer.complement ? ' - ' + esc(o.customer.complement) : ''}<br>${esc(o.customer.neighborhood)}${o.customer.neighborhood ? ' - ' : ''}${esc(o.customer.city)}/${esc(o.customer.uf)} · CEP ${esc(o.customer.cep.replace(/(\d{5})(\d{3})/, '$1-$2'))}</p>
              ${o.customer.note ? `<p><i>Obs.: ${esc(o.customer.note)}</i></p>` : ''}
              <div class="field" style="margin-top:12px"><label>Status</label><select data-status>${STATUS.map(([k, t]) => `<option value="${k}" ${o.status === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
              <div class="field" style="margin-top:10px"><label>Anotação interna</label><input type="text" data-note value="${esc(o.adminNote || '')}" placeholder="Ex.: código de rastreio, forma de pagamento…"></div>
              <button class="mini mini--danger" data-delorder style="margin-top:12px">Excluir pedido</button>
            </div>
          </div>
        </details>`).join('') : '<div class="empty"><h3>Nenhum pedido ainda</h3><p>Quando alguém finalizar uma compra pelo site, ela aparece aqui.</p></div>'}</div>`;
    const find = t => D.orders.find(o => o.id === t.closest('[data-id]').dataset.id);
    el.addEventListener('change', async e => {
      const o = find(e.target);
      try {
        if (e.target.matches('[data-status]')) {
          await req('PUT', '/api/admin/orders/' + o.id, { status: e.target.value });
          o.status = e.target.value;
          const badge = $('.status', e.target.closest('.order'));
          badge.className = 'status status--' + o.status;
          badge.textContent = STATUS.find(s => s[0] === o.status)[1];
          const n = D.orders.filter(x => x.status === 'novo').length;
          const c = $('[data-tab="pedidos"]');
          c.innerHTML = 'Pedidos' + (n ? `<span class="count">${n}</span>` : '');
          toast('Status atualizado');
        }
        if (e.target.matches('[data-note]')) {
          await req('PUT', '/api/admin/orders/' + o.id, { adminNote: e.target.value });
          o.adminNote = e.target.value;
          toast('Anotação salva');
        }
      } catch (err) { toast(err.message); }
    });
    el.addEventListener('click', async e => {
      if (!e.target.matches('[data-delorder]')) return;
      const o = find(e.target);
      if (!confirm(`Excluir o pedido #${o.number}?`)) return;
      try {
        await req('DELETE', '/api/admin/orders/' + o.id);
        D.orders = D.orders.filter(x => x !== o);
        renderApp();
      } catch (err) { toast(err.message); }
    });
  }

  /* ---------------------------------------------------------- textos */
  function tabTexts(el) {
    settingsTab(el, () => `
      ${pwWarning()}
      <div class="panel__head"><div><h2>Textos & fotos</h2><p>Tudo o que aparece escrito na loja. Dica: nos títulos, coloque palavras entre *asteriscos* para elas aparecerem em itálico.</p></div></div>
      <div class="card-a"><h3>Marca</h3><p class="hint">Nome e frases que aparecem no topo e no rodapé.</p>
        <div class="grid-a">
          ${sField('storeName', 'Nome da loja')}
          ${sField('logoTag', 'Texto abaixo do nome', { placeholder: 'Pijamas & Pantufas' })}
          ${sField('tagline', 'Slogan', { full: true })}
          ${sField('signature', 'Assinatura (aparece como “by …”)', { placeholder: 'Débora Abrão', hint: 'Deixe vazio para esconder a assinatura.' })}
          ${sField('announcement', 'Faixa de aviso (topo do site)', { full: true, hint: 'Deixe vazio para esconder a faixa.' })}
        </div>
      </div>
      <div class="card-a"><h3>Destaque principal (início)</h3><p class="hint">A primeira coisa que a cliente vê ao chegar pelo anúncio.</p>
        <div class="grid-a">
          ${sField('heroEyebrow', 'Chamada pequena', { placeholder: 'Aconchego by Débora Abrão' })}
          ${sField('heroTitle', 'Título', { hint: 'Ex.: O prazer de *estar em casa*' })}
          ${sField('heroText', 'Texto', { full: true, type: 'textarea' })}
          ${sImage('heroImage', 'Foto do destaque', 'Foto vertical fica mais bonita (o recorte é em arco).')}
        </div>
      </div>
      <div class="card-a"><h3>Manifesto</h3><p class="hint">Frase de destaque na faixa marrom da página inicial. Deixe vazio para esconder.</p>
        <div class="grid-a">${sField('manifesto', 'Frase', { full: true, type: 'textarea', rows: 2 })}</div>
      </div>
      <div class="card-a"><h3>Sobre a loja</h3>
        <div class="grid-a">
          ${sField('aboutTitle', 'Título', { full: true })}
          ${sField('aboutText', 'Texto', { full: true, type: 'textarea', rows: 4 })}
        </div>
      </div>
      <div class="card-a"><h3>Bloco do Instagram</h3>
        <div class="grid-a">
          ${sField('instagramTitle', 'Título')}
          ${sField('instagramText', 'Texto')}
        </div>
      </div>
      ${saveBar()}`);
  }

  /* ---------------------------------------------------------- frete */
  function tabShipping(el) {
    const regions = Object.keys(D.settings.shippingTable);
    settingsTab(el, () => `
      <div class="panel__head"><div><h2>Frete & entrega</h2><p>Como o frete é calculado no carrinho, a partir do CEP da cliente.</p></div></div>
      <div class="card-a"><h3>Origem dos envios</h3>
        <div class="grid-a">
          ${sField('originCep', 'CEP de onde você envia', { hint: 'Usado no cálculo dos Correios.' })}
          ${sField('freeShippingOver', 'Frete grátis no PAC acima de (R$)', { type: 'number', hint: 'Coloque 0 para desativar.' })}
        </div>
      </div>
      <div class="card-a"><h3>Retirada via Uber — Goiânia e região</h3><p class="hint">Aparece como opção só para CEPs das cidades abaixo. A cliente pede o Uber Flash/Moto e paga a corrida no app.</p>
        <div class="grid-a">
          ${sField('uber.enabled', 'Oferecer retirada via Uber', { type: 'checkbox', full: true })}
          ${sField('uber.label', 'Nome da opção')}
          ${sField('pickupAddress', 'Endereço / bairro de retirada', { hint: 'Aparece na página de contato.' })}
          ${sField('uber.note', 'Explicação para a cliente', { full: true, type: 'textarea', rows: 2 })}
          ${sField('uber.cities', 'Cidades atendidas (uma por linha)', { full: true, type: 'lines', rows: 7 })}
        </div>
      </div>
      <div class="card-a"><h3>Tabela de preços dos Correios</h3>
        <p class="hint">Valores para o 1º kg (preço base) e para cada kg adicional, por região de destino. Confira os preços atuais no site dos Correios saindo do seu CEP e ajuste aqui. Se você ativar a integração com contrato (abaixo), o preço oficial é buscado automaticamente e esta tabela vira reserva.</p>
        <div class="table-wrap"><table class="table-ship">
          <thead><tr><th rowspan="2">Destino</th><th colspan="3" class="grp">PAC</th><th colspan="3" class="grp">SEDEX</th></tr>
          <tr><th>Base R$</th><th>+ kg R$</th><th>Prazo (dias)</th><th>Base R$</th><th>+ kg R$</th><th>Prazo (dias)</th></tr></thead>
          <tbody>${regions.map(r => `<tr><td>${esc(D.settings.shippingTable[r].label)}</td>
            ${['pac', 'sedex'].map(s => `
              <td><input type="number" step="0.01" data-kind="number" data-s="shippingTable.${r}.${s}.base" value="${esc(D.settings.shippingTable[r][s].base)}"></td>
              <td><input type="number" step="0.01" data-kind="number" data-s="shippingTable.${r}.${s}.kg" value="${esc(D.settings.shippingTable[r][s].kg)}"></td>
              <td><input type="text" data-s="shippingTable.${r}.${s}.prazo" value="${esc(D.settings.shippingTable[r][s].prazo)}"></td>`).join('')}
          </tr>`).join('')}</tbody>
        </table></div>
      </div>
      <div class="card-a"><h3>Embalagem padrão</h3>
        <div class="grid-a" style="grid-template-columns:repeat(4,1fr)">
          ${sField('package.comprimento', 'Comprimento (cm)', { type: 'number' })}
          ${sField('package.largura', 'Largura (cm)', { type: 'number' })}
          ${sField('package.altura', 'Altura (cm)', { type: 'number' })}
          ${sField('package.embalagemGramas', 'Peso da caixa (g)', { type: 'number' })}
        </div>
      </div>
      <div class="card-a"><h3>Integração oficial dos Correios (contrato)</h3>
        <p class="hint">Para o preço exato e automático, os Correios exigem um contrato (pode ser o gratuito para pequenos negócios, feito em correios.com.br › “Correios Empresas”). Com ele você recebe usuário, código de acesso da API e cartão de postagem. Preencha abaixo e ative. Se a API falhar, a tabela acima é usada.</p>
        <div class="grid-a">
          ${sField('correios.enabled', 'Usar a API oficial dos Correios', { type: 'checkbox', full: true })}
          ${sField('correios.usuario', 'Usuário (Meu Correios)')}
          ${sField('correios.codigoAcesso', 'Código de acesso à API', { type: 'password', attrs: 'autocomplete="off"' })}
          ${sField('correios.cartaoPostagem', 'Nº do cartão de postagem')}
          ${sField('correios.contrato', 'Nº do contrato (opcional)')}
          ${sField('correios.dr', 'DR (opcional)')}
          ${sField('correios.pacCode', 'Código do serviço PAC', { hint: 'Padrão contrato: 03298' })}
          ${sField('correios.sedexCode', 'Código do serviço SEDEX', { hint: 'Padrão contrato: 03220' })}
        </div>
      </div>
      <div class="card-a"><h3>Testar cálculo</h3><p class="hint">Salve antes de testar. Simula o frete de 1 produto para um CEP.</p>
        <form class="inline-form" id="testForm" style="max-width:420px"><input type="text" id="testCep" placeholder="CEP" inputmode="numeric" maxlength="9"><button class="btn btn--outline" type="submit">Testar</button></form>
        <div id="testOut"></div>
      </div>
      ${saveBar()}`);
    $('#testForm', el).addEventListener('submit', async e => {
      e.preventDefault();
      const out = $('#testOut', el);
      await busy(e.submitter || $('#testForm button', el), async () => {
        try {
          const r = await req('POST', '/api/admin/test-shipping', { cep: $('#testCep', el).value });
          out.innerHTML = `<p class="note">${esc([r.address.city, r.address.uf].filter(Boolean).join('/'))} · ${r.grams} g</p><ul class="ship-list">${r.options.map(o => `<li><span>${esc(o.name)}<small>${esc(o.prazo)}</small></span><b>${o.price ? brl(o.price) : 'R$ 0,00'}</b></li>`).join('')}</ul>`;
        } catch (err) { out.innerHTML = `<div class="alert">${esc(err.message)}</div>`; }
      });
    });
  }

  /* ---------------------------------------------------------- contato */
  function tabContact(el) {
    settingsTab(el, () => `
      <div class="panel__head"><div><h2>Contato & anúncios</h2><p>WhatsApp de vendas, Instagram e rastreamento do Google Ads.</p></div></div>
      <div class="card-a"><h3>WhatsApp de vendas</h3><p class="hint">Todos os botões “Comprar” e o pedido final vão para este número.</p>
        <div class="grid-a">
          ${sField('whatsapp', 'Número com DDI e DDD', { placeholder: '5562999999999', hint: 'Só números: 55 + DDD + número. Ex.: 5562988887777' })}
          ${sField('instagram', 'Instagram (sem @)', { placeholder: 'suamarca' })}
          ${sField('whatsappMessage', 'Mensagem automática do botão de WhatsApp', { full: true })}
        </div>
      </div>
      <div class="card-a"><h3>Google Ads</h3><p class="hint">No Google Ads, vá em Metas › Conversões › Nova ação de conversão › Site e copie a “tag do Google”. O ID começa com AW-. O rótulo aparece no snippet do evento (depois da barra em send_to: 'AW-XXXX/<b>rótulo</b>'). A conversão é contada quando a cliente finaliza o pedido pelo WhatsApp.</p>
        <div class="grid-a">
          ${sField('googleAdsId', 'ID da tag (AW-…)', { placeholder: 'AW-123456789' })}
          ${sField('googleAdsConversionLabel', 'Rótulo da conversão', { placeholder: 'AbCdEfGhIjK' })}
        </div>
      </div>
      ${saveBar()}`);
  }

  /* ---------------------------------------------------------- senha */
  function tabPassword(el) {
    el.innerHTML = `
      <div class="panel__head"><div><h2>Senha do painel</h2><p>Use uma senha que só você saiba.</p></div></div>
      <div class="card-a" style="max-width:480px">
        <form id="pwForm" style="display:grid;gap:14px">
          <div class="field"><label>Senha atual</label><input type="password" id="pwCur" autocomplete="current-password" required></div>
          <div class="field"><label>Nova senha</label><input type="password" id="pwNew" autocomplete="new-password" minlength="6" required></div>
          <div class="field"><label>Repita a nova senha</label><input type="password" id="pwNew2" autocomplete="new-password" required></div>
          <button class="btn btn--primary" type="submit">Trocar senha</button>
        </form>
      </div>`;
    $('#pwForm', el).addEventListener('submit', async e => {
      e.preventDefault();
      if ($('#pwNew', el).value !== $('#pwNew2', el).value) { toast('As senhas novas não são iguais.'); return; }
      await busy(e.submitter, async () => {
        const r = await req('POST', '/api/admin/password', { current: $('#pwCur', el).value, next: $('#pwNew', el).value });
        token = r.token;
        localStorage.setItem('adminToken', token);
        D.defaultPassword = false;
        e.target.reset();
        toast('Senha trocada ✦');
      });
    });
  }

  /* ---------------------------------------------------------- início */
  if (token) load(); else renderLogin();
})();
