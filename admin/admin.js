(() => {
  'use strict';

  /*
   * Painel da gestora — funciona no GitHub Pages.
   * Os dados da loja ficam em dados/loja.json no repositório e as fotos em fotos/.
   * Ao salvar, o painel grava direto no GitHub e o site se atualiza em ~1 minuto.
   */
  const GH = { owner: 'RenatoAbrao', repo: 'aconchego-site', branch: 'main', file: 'dados/loja.json' };

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const brl = n => Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const clone = o => JSON.parse(JSON.stringify(o));
  const num = v => { const n = Number(String(v).replace(',', '.')); return Number.isFinite(n) ? n : 0; };
  const round2 = n => Math.round(Number(n) * 100) / 100;
  const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
  const setPath = (o, p, v) => { const ks = p.split('.'); let a = o; ks.slice(0, -1).forEach(k => { a[k] = a[k] || {}; a = a[k]; }); a[ks[ks.length - 1]] = v; };
  const slugify = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'item';
  const uniqueSlug = (base, taken) => { let id = slugify(base), i = 2; const set = new Set(taken); while (set.has(id)) id = slugify(base) + '-' + i++; return id; };
  const root = $('#root');

  let token = localStorage.getItem('ghToken') || '';
  let D = null;
  let sha = null;
  let tab = localStorage.getItem('adminTab') || 'produtos';
  if (tab === 'pedidos' || tab === 'senha') tab = 'produtos';
  let dirty = false;
  let sDraft = null;
  const preview = {}; // fotos recém-enviadas (o site leva ~1 min para publicá-las)

  /* ---------------------------------------------------------- GitHub */
  const b64encode = str => {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  };
  const b64decode = b64 => new TextDecoder().decode(Uint8Array.from(atob(String(b64).replace(/\s/g, '')), c => c.charCodeAt(0)));

  async function gh(method, path, body) {
    let r;
    try {
      r = await fetch(`https://api.github.com/repos/${GH.owner}/${GH.repo}/${path}`, {
        method,
        cache: 'no-store',
        headers: Object.assign({ Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, body ? { 'Content-Type': 'application/json' } : {}),
        body: body ? JSON.stringify(body) : undefined
      });
    } catch (e) {
      throw new Error('Sem conexão com o GitHub. Verifique a internet e tente de novo.');
    }
    const j = await r.json().catch(() => ({}));
    if (r.ok) return j;
    const err = new Error(
      r.status === 401 ? 'Chave de acesso inválida ou expirada. Entre novamente.' :
      r.status === 403 ? 'A chave não tem permissão para salvar. Ela precisa de "Contents: Read and write" no repositório ' + GH.repo + '.' :
      r.status === 404 ? 'Não encontrei o repositório ' + GH.owner + '/' + GH.repo + '. Confira se a chave tem acesso a ele.' :
      r.status === 409 || r.status === 422 ? 'Os dados foram alterados em outro lugar. Atualize a página (F5) e tente de novo.' :
      (j.message || 'Erro ao falar com o GitHub (' + r.status + ').'));
    err.status = r.status;
    if (r.status === 401) logout();
    throw err;
  }

  // Uma gravação por vez (o GitHub recusa gravações simultâneas no mesmo ramo).
  let queue = Promise.resolve();
  function enqueue(fn) {
    const p = queue.then(fn);
    queue = p.catch(() => {});
    return p;
  }
  function save(message) {
    return enqueue(async () => {
      const content = b64encode(JSON.stringify(D, null, 2) + '\n');
      const r = await gh('PUT', 'contents/' + GH.file, { message, content, sha, branch: GH.branch });
      sha = r.content.sha;
    });
  }
  const savedToast = () => toast('Salvo ✦ O site atualiza em cerca de 1 minuto.');

  /* ---------------------------------------------------------- avisos */
  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 3200);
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
      return c.toDataURL('image/jpeg', 0.85);
    } finally { URL.revokeObjectURL(url); }
  }
  async function uploadFiles(files) {
    const paths = [];
    for (const f of files) {
      if (!f.type.startsWith('image/')) continue;
      const dataUrl = await fileToDataUrl(f);
      const name = `fotos/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}.jpg`;
      await enqueue(() => gh('PUT', 'contents/' + name, { message: 'Foto: ' + f.name, content: dataUrl.split(',')[1], branch: GH.branch }));
      preview[name] = dataUrl;
      paths.push(name);
    }
    return paths;
  }
  const imgSrc = p => !p ? noImg : preview[p] || (/^(https?:|data:)/.test(p) ? p : '../' + p);
  const noImg = "data:image/svg+xml;charset=utf-8," + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 50'><rect width='40' height='50' fill='#E8DDD1'/><path d='M20 18c.5 3.4 1.4 4.6 5.7 5.7-4.3 1.1-5.2 2.3-5.7 5.7-.5-3.4-1.4-4.6-5.7-5.7 4.3-1.1 5.2-2.3 5.7-5.7z' fill='#D9B9B1'/></svg>");

  /* ---------------------------------------------------------- entrada */
  function logout() {
    token = '';
    localStorage.removeItem('ghToken');
    renderLogin();
  }
  function renderLogin(msg) {
    root.innerHTML = `
      <div class="login">
        <div class="login__card" style="width:min(520px,100%)">
          <span class="logo__name">Aconchego</span>
          <h1>Área da <em>gestora</em></h1>
          <form id="loginForm">
            <div class="field"><label for="tk">Chave de acesso do GitHub</label><input type="password" id="tk" autocomplete="off" placeholder="github_pat_…" required></div>
            ${msg ? `<div class="alert">${esc(msg)}</div>` : ''}
            <button class="btn btn--primary btn--block" type="submit">Entrar</button>
          </form>
          <details class="acc" style="text-align:left;margin-top:18px">
            <summary>Como criar a chave (só uma vez por aparelho)</summary>
            <div style="white-space:normal">
              <ol style="padding-left:18px;margin:0;display:grid;gap:6px">
                <li>Entre no GitHub com a conta <b>${GH.owner}</b> e abra <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener" style="text-decoration:underline">este link</a>.</li>
                <li>Em <b>Token name</b> escreva <i>Painel Aconchego</i> e escolha a validade (pode ser 1 ano).</li>
                <li>Em <b>Repository access</b> marque <i>Only select repositories</i> e escolha <b>${GH.repo}</b>.</li>
                <li>Em <b>Permissions › Repository permissions › Contents</b> escolha <b>Read and write</b>.</li>
                <li>Clique em <b>Generate token</b>, copie a chave e cole aqui.</li>
              </ol>
              <p style="margin-top:10px">A chave fica salva só neste navegador. Não compartilhe com ninguém.</p>
            </div>
          </details>
          <p class="hint" style="margin-top:14px"><a href="../" style="text-decoration:underline">← Voltar para a loja</a></p>
        </div>
      </div>`;
    $('#loginForm').addEventListener('submit', async e => {
      e.preventDefault();
      token = $('#tk').value.trim();
      const btn = e.submitter || $('#loginForm button');
      await busy(btn, async () => {
        try {
          await load();
          localStorage.setItem('ghToken', token);
        } catch (err) {
          token = '';
          renderLogin(err.message);
        }
      });
    });
  }

  async function load() {
    const f = await gh('GET', `contents/${GH.file}?ref=${GH.branch}&t=${Date.now()}`);
    D = JSON.parse(b64decode(f.content));
    sha = f.sha;
    D.settings = D.settings || {};
    D.categories = D.categories || [];
    D.products = D.products || [];
    renderApp();
  }

  /* ---------------------------------------------------------- estrutura */
  const TABS = [
    ['produtos', 'Produtos'], ['categorias', 'Categorias'], ['textos', 'Textos & fotos'],
    ['frete', 'Frete & entrega'], ['contato', 'Cupom, contato & anúncios'], ['acesso', 'Acesso']
  ];
  function renderApp() {
    root.innerHTML = `
      <header class="topbar">
        <div class="topbar__inner">
          <a class="logo" href="../" target="_blank" rel="noopener"><span class="logo__name">${esc(D.settings.storeName)}</span><span class="logo__tag">Painel da gestora</span></a>
          <div class="topbar__actions">
            <a class="btn btn--outline" href="../" target="_blank" rel="noopener">Ver loja</a>
            <button class="btn btn--ghost" id="logoutBtn">Sair</button>
          </div>
        </div>
        <nav class="tabs">${TABS.map(([k, t]) => `<button data-tab="${k}" class="${k === tab ? 'active' : ''}">${t}</button>`).join('')}</nav>
      </header>
      <main class="panel" id="panel"></main>`;
    $('#logoutBtn').addEventListener('click', () => { if (!dirty || confirm('Você tem alterações não salvas. Sair mesmo assim?')) logout(); });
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
    const views = { produtos: tabProducts, categorias: tabCategories, textos: tabTexts, frete: tabShipping, contato: tabContact, acesso: tabAccess };
    (views[tab] || tabProducts)(fresh);
    window.scrollTo(0, 0);
  }
  window.addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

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
      if (t.dataset.kind === 'number') v = num(v);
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
          const [p] = await uploadFiles(files);
          setPath(sDraft, b.dataset.uploadS, p);
          $(`[data-img-s="${b.dataset.uploadS}"]`).src = imgSrc(p);
          dirty = true;
          toast('Foto enviada. Clique em “Salvar alterações”.');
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
      <div class="single-img"><img data-img-s="${path}" src="${esc(imgSrc(v))}" alt="">
      <div style="display:grid;gap:8px"><button type="button" class="mini" data-upload-s="${path}">Enviar foto</button><button type="button" class="mini mini--danger" data-remove-s="${path}">Remover</button>${hint ? `<small class="hint" style="max-width:40ch">${hint}</small>` : ''}</div></div></div>`;
  }
  const saveBar = () => `<div class="savebar"><button class="btn btn--primary" data-save-settings>Salvar alterações</button></div>`;
  function normalizeSettings(s) {
    s.whatsapp = String(s.whatsapp || '').replace(/\D/g, '');
    s.instagram = String(s.instagram || '').trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/\/.*$/, '');
    s.freeShippingOver = num(s.freeShippingOver);
    if (s.coupon) { s.coupon.code = String(s.coupon.code || '').trim().toUpperCase().replace(/\s+/g, ''); s.coupon.percent = num(s.coupon.percent); }
    return s;
  }
  function settingsTab(el, html, message) {
    sDraft = clone(D.settings);
    el.innerHTML = html();
    bindSettings(el);
    el.addEventListener('click', async e => {
      const b = e.target.closest('[data-save-settings]');
      if (!b) return;
      await busy(b, async () => {
        const before = D.settings;
        D.settings = normalizeSettings(clone(sDraft));
        try { await save(message); }
        catch (err) { D.settings = before; throw err; }
        sDraft = clone(D.settings);
        dirty = false;
        savedToast();
        const logo = $('.topbar .logo__name');
        if (logo) logo.textContent = D.settings.storeName;
      });
    });
  }

  /* ---------------------------------------------------------- produtos */
  const filter = { q: '', cat: '' };
  const catName = slug => (D.categories.find(c => c.slug === slug) || {}).name || '— sem categoria —';
  const catHidden = slug => !!(D.categories.find(c => c.slug === slug) || {}).hidden;

  function tabProducts(el) {
    el.innerHTML = `
      <div class="panel__head">
        <div><h2>Produtos</h2><p>Cadastre e edite as peças: fotos, nomes, preços, descrições e tamanhos.</p></div>
        <button class="btn btn--primary" id="newProd">+ Novo produto</button>
      </div>
      <div class="toolbar">
        <input type="text" id="fQ" placeholder="Buscar pelo nome…" value="${esc(filter.q)}">
        <select id="fCat"><option value="">Todas as categorias</option>${D.categories.map(c => `<option value="${c.slug}" ${filter.cat === c.slug ? 'selected' : ''}>${esc(c.name)}${c.hidden ? ' (fora do site)' : ''}</option>`).join('')}</select>
      </div>
      <div class="plist" id="plist"></div>`;
    const list = $('#plist', el);
    function draw() {
      const q = filter.q.toLowerCase();
      const filtered = !!(q || filter.cat);
      const items = D.products.filter(p => (!q || p.name.toLowerCase().includes(q)) && (!filter.cat || p.category === filter.cat));
      list.innerHTML = items.length ? items.map(p => `
        <div class="prow ${p.active === false || catHidden(p.category) ? 'inactive' : ''}" data-id="${p.id}">
          <img src="${esc(imgSrc((p.images || [])[0]))}" alt="">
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
            <a class="mini" href="../#/produto/${p.id}" target="_blank" rel="noopener">Ver</a>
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
      if (act === 'edit') return openEditor(p);
      const before = clone(D.products);
      let msg;
      if (act === 'dup') {
        const copy = clone(p);
        copy.name = p.name + ' (cópia)';
        copy.id = uniqueSlug(copy.name, D.products.map(x => x.id));
        copy.active = false;
        D.products.splice(idx + 1, 0, copy);
        msg = 'Produto duplicado: ' + p.name;
      } else if (act === 'del') {
        if (!confirm(`Excluir "${p.name}"? Isso não pode ser desfeito.`)) return;
        D.products.splice(idx, 1);
        msg = 'Produto excluído: ' + p.name;
      } else if (act === 'up' || act === 'down') {
        const j = act === 'up' ? idx - 1 : idx + 1;
        if (j < 0 || j >= D.products.length) return;
        [D.products[idx], D.products[j]] = [D.products[j], D.products[idx]];
        msg = 'Ordem dos produtos';
      } else return;
      draw();
      await busy(b, async () => {
        try { await save(msg); }
        catch (err) { D.products = before; draw(); throw err; }
        savedToast();
        if (act === 'dup') toast('Cópia criada (oculta). Edite e deixe visível.');
      });
    });
  }

  function openEditor(product) {
    const isNew = !product;
    const d = product ? clone(product) : {
      name: '', category: (D.categories.find(c => !c.hidden) || D.categories[0] || {}).slug || '', price: '', oldPrice: '', weight: 300,
      description: '', details: '', images: [],
      options: [{ name: 'Tamanho', values: ['P', 'M', 'G', 'GG'] }],
      featured: false, soldOut: false, active: true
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
            ${f('weight', 'Peso com embalagem (gramas)', { type: 'number', attrs: 'step="1" min="1"', hint: 'Usado para calcular o frete. Pijama ≈ 300g · Kit ≈ 550g' })}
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
          <img src="${esc(imgSrc(u))}" alt="">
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
        </div>`).join('') || '<small class="hint">Sem opções: a cliente compra sem escolher tamanho.</small>';
    }
    drawImgs();
    drawOpts();

    async function addFiles(files) {
      if (!files.length) return;
      const btn = $('#addImg', wrap);
      btn.innerHTML = '<span class="spinner"></span>Enviando…';
      btn.disabled = true;
      try {
        const paths = await uploadFiles(files);
        d.images.push(...paths);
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
      const del = e.target.closest('[data-del]');
      if (del) {
        if (!confirm(`Excluir "${product.name}"? Isso não pode ser desfeito.`)) return;
        const before = D.products;
        await busy(del, async () => {
          D.products = D.products.filter(p => p.id !== product.id);
          try { await save('Produto excluído: ' + product.name); }
          catch (err) { D.products = before; throw err; }
          close(true); renderTab(); savedToast();
        });
        return;
      }
      const sv = e.target.closest('[data-save]');
      if (sv) {
        if (!String(d.name).trim()) { toast('Dê um nome ao produto.'); $('[data-f="name"]', wrap).focus(); return; }
        if (!(num(d.price) > 0)) { toast('Informe o preço.'); $('[data-f="price"]', wrap).focus(); return; }
        const clean = {
          id: product ? product.id : uniqueSlug(d.name, D.products.map(x => x.id)),
          name: String(d.name).trim(),
          category: d.category,
          price: round2(num(d.price)),
          oldPrice: round2(num(d.oldPrice)),
          description: String(d.description || ''),
          details: String(d.details || ''),
          images: d.images.slice(0, 12),
          options: d.options
            .map(o => ({ name: String(o.name).trim(), values: String(o.values).split(',').map(v => v.trim()).filter(Boolean) }))
            .filter(o => o.name && o.values.length),
          featured: !!d.featured, soldOut: !!d.soldOut, active: d.active !== false,
          weight: Math.max(1, Math.round(num(d.weight) || 300))
        };
        const before = D.products;
        await busy(sv, async () => {
          D.products = isNew ? [clean, ...D.products] : D.products.map(p => (p.id === product.id ? Object.assign({}, p, clean) : p));
          try { await save((isNew ? 'Novo produto: ' : 'Produto editado: ') + clean.name); }
          catch (err) { D.products = before; throw err; }
          close(true);
          renderTab();
          savedToast();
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
          <img src="${esc(imgSrc(c.image))}" alt="">
          <div class="fields">
            <div class="field"><label>Nome</label><input type="text" data-c="name" value="${esc(c.name)}"></div>
            <div class="field"><label>Descrição</label><textarea data-c="description" rows="2">${esc(c.description)}</textarea></div>
            <div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap">
              <label class="check"><input type="checkbox" data-c="visible" ${c.hidden ? '' : 'checked'}> Mostrar no site</label>
              <label class="check">Cor de fundo <input type="color" data-c="color" value="${esc(c.color || '#E8DDD1')}"></label>
              <small class="hint">${c.slug ? `${n} produto(s)` : 'Nova — salve para criar'}</small>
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
        if (!confirm(n ? `A categoria "${c.name}" tem ${n} produto(s). Eles deixarão de aparecer até você trocar a categoria deles. Excluir? (Para só esconder, desmarque “Mostrar no site”.)` : `Excluir a categoria "${c.name}"?`)) return;
        cats.splice(i, 1); dirty = true; draw();
      }
    });
    $('#addCat', el).addEventListener('click', () => {
      cats.push({ slug: '', name: 'Nova categoria', description: '', image: '', color: '#E8DDD1', hidden: false });
      dirty = true; draw();
      $$('[data-c="name"]', list).pop().select();
    });
    $('#saveCats', el).addEventListener('click', e => busy(e.currentTarget, async () => {
      const out = [];
      for (const c of cats) {
        const name = String(c.name || '').trim();
        if (!name) continue;
        const slug = c.slug || uniqueSlug(name, out.map(x => x.slug).concat(cats.map(x => x.slug).filter(Boolean)));
        out.push({ slug, name, description: String(c.description || ''), image: c.image || '', color: /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : '#E8DDD1', hidden: !!c.hidden });
      }
      const before = D.categories;
      D.categories = out;
      try { await save('Categorias atualizadas'); }
      catch (err) { D.categories = before; throw err; }
      dirty = false;
      savedToast();
      renderTab();
    }));
  }

  /* ---------------------------------------------------------- textos */
  function tabTexts(el) {
    settingsTab(el, () => `
      <div class="panel__head"><div><h2>Textos & fotos</h2><p>Tudo o que aparece escrito na loja. Dica: nos títulos, coloque palavras entre *asteriscos* para elas aparecerem em itálico.</p></div></div>
      <div class="card-a"><h3>Marca</h3><p class="hint">Nome e frases que aparecem no topo e no rodapé.</p>
        <div class="grid-a">
          ${sField('storeName', 'Nome da loja')}
          ${sField('logoTag', 'Texto abaixo do nome', { placeholder: 'Pijamas & Homewear' })}
          ${sField('tagline', 'Slogan', { full: true })}
          ${sField('signature', 'Assinatura (aparece como “by …”)', { placeholder: 'Débora Abrão', hint: 'Deixe vazio para esconder a assinatura.' })}
          ${sField('announcement', 'Faixa de aviso (topo do site)', { hint: 'Deixe vazio para esconder a faixa.' })}
        </div>
      </div>
      <div class="card-a"><h3>Destaque principal (início)</h3><p class="hint">A primeira coisa que a cliente vê ao chegar pelo anúncio.</p>
        <div class="grid-a">
          ${sField('heroEyebrow', 'Chamada pequena', { placeholder: 'Aconchego by Débora Abrão' })}
          ${sField('heroTitle', 'Título', { hint: 'Ex.: O prazer de *estar em casa*' })}
          ${sField('heroText', 'Texto', { full: true, type: 'textarea' })}
          ${sImage('heroImage', 'Foto da seção “Nossa história”', 'Aparece na seção “Nossa história” da página inicial.')}
        </div>
      </div>
      <div class="card-a"><h3>Manifesto</h3><p class="hint">Frase de destaque na faixa verde (céu) da página inicial. Deixe vazio para esconder.</p>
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
      ${saveBar()}`, 'Textos atualizados');
  }

  /* ---------------------------------------------------------- frete */
  function tabShipping(el) {
    const regions = Object.keys(D.settings.shippingTable || {});
    settingsTab(el, () => `
      <div class="panel__head"><div><h2>Frete & entrega</h2><p>Como o frete é calculado no carrinho, a partir do CEP da cliente.</p></div></div>
      <div class="card-a"><h3>Frete grátis</h3>
        <div class="grid-a">
          ${sField('freeShippingOver', 'Frete grátis no PAC acima de (R$)', { type: 'number', hint: 'Coloque 0 para desativar.' })}
          ${sField('package.embalagemGramas', 'Peso da caixa/embalagem (g)', { type: 'number' })}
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
        <p class="hint">Valores para o 1º kg (preço base) e para cada kg adicional, por região de destino. Confira os preços atuais no site dos Correios saindo do seu CEP e ajuste aqui.</p>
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
      <div class="card-a"><h3>Testar cálculo</h3><p class="hint">Simula o frete de 1 produto para um CEP, com os valores desta tela (mesmo antes de salvar).</p>
        <form class="inline-form" id="testForm" style="max-width:420px"><input type="text" id="testCep" placeholder="CEP" inputmode="numeric" maxlength="9"><button class="btn btn--outline" type="submit">Testar</button></form>
        <div id="testOut"></div>
      </div>
      ${saveBar()}`, 'Frete atualizado');
    $('#testForm', el).addEventListener('submit', async e => {
      e.preventDefault();
      const out = $('#testOut', el);
      const sample = D.products.find(x => x.active !== false && !x.soldOut && !catHidden(x.category)) || D.products[0];
      if (!sample) { out.innerHTML = '<div class="alert">Cadastre um produto para testar.</div>'; return; }
      await busy(e.submitter || $('#testForm button', el), async () => {
        try {
          const r = await window.Frete.calcular($('#testCep', el).value, [{ product: sample, qty: 1 }], sDraft);
          out.innerHTML = `<p class="note">${esc([r.address.city, r.address.uf].filter(Boolean).join('/'))} · ${r.grams} g (${esc(sample.name)})</p><ul class="ship-list">${r.options.map(o => `<li><span>${esc(o.name)}<small>${esc(o.prazo)}</small></span><b>${o.price ? brl(o.price) : 'R$ 0,00'}</b></li>`).join('')}</ul>`;
        } catch (err) { out.innerHTML = `<div class="alert">${esc(err.message)}</div>`; }
      });
    });
  }

  /* ---------------------------------------------------------- contato */
  function tabContact(el) {
    settingsTab(el, () => `
      <div class="panel__head"><div><h2>Cupom, contato & anúncios</h2><p>Cupom de desconto, WhatsApp de vendas, Instagram e rastreamento do Google Ads.</p></div></div>
      <div class="card-a"><h3>Cupom de primeira compra</h3><p class="hint">O cupom aparece no topo do site, na sacola e no produto. A cliente aplica no checkout e o desconto vai escrito no pedido do WhatsApp. O site bloqueia o segundo uso no mesmo aparelho; confira no WhatsApp se é mesmo a primeira compra.</p>
        <div class="grid-a">
          ${sField('coupon.active', 'Cupom ativo', { type: 'checkbox', full: true })}
          ${sField('coupon.code', 'Código do cupom', { placeholder: 'ACONCHEGO27' })}
          ${sField('coupon.percent', 'Desconto (%)', { type: 'number', hint: 'Aplicado sobre os produtos, sem contar o frete.' })}
        </div>
      </div>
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
      ${saveBar()}`, 'Contato atualizado');
  }

  /* ---------------------------------------------------------- acesso */
  function tabAccess(el) {
    el.innerHTML = `
      <div class="panel__head"><div><h2>Acesso</h2><p>Como o painel se conecta ao site.</p></div></div>
      <div class="card-a" style="max-width:640px">
        <h3>Conectado ao GitHub</h3>
        <p class="hint">As alterações são gravadas no repositório <b>${GH.owner}/${GH.repo}</b> e o site se atualiza em cerca de 1 minuto.</p>
        <p class="hint">A sua chave de acesso fica salva só neste navegador. Para usar o painel em outro aparelho (por exemplo, no celular), crie outra chave seguindo o passo a passo da tela de entrada.</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:8px">
          <a class="btn btn--outline" href="https://github.com/settings/personal-access-tokens" target="_blank" rel="noopener">Gerenciar chaves no GitHub</a>
          <button class="btn btn--primary" id="logout2">Sair deste aparelho</button>
        </div>
      </div>
      <div class="card-a" style="max-width:640px">
        <h3>Pedidos</h3>
        <p class="hint">Os pedidos chegam direto no seu WhatsApp, já com itens, tamanhos, frete, total e endereço.</p>
      </div>`;
    $('#logout2', el).addEventListener('click', logout);
  }

  /* ---------------------------------------------------------- início */
  if (token) {
    root.innerHTML = '<div class="loading"><span class="spinner"></span></div>';
    load().catch(e => renderLogin(e.message));
  } else renderLogin();
})();
