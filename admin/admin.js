(() => {
  'use strict';

  /*
   * Área interna da Aconchego. Funciona no GitHub Pages, sem servidor.
   * - Loja (público):  RenatoAbrao/aconchego-site   → dados/loja.json, fotos/
   * - Gestão (privado): RenatoAbrao/aconchego-gestao → gestao.json (vendas, despesas, investimentos, custos)
   * - Login: usuário e senha. A chave do GitHub fica guardada em dados/acesso.json,
   *   criptografada com a senha (PBKDF2 + AES-GCM). Sem a senha, o arquivo não serve para nada.
   */
  const GH = { owner: 'RenatoAbrao', repo: 'aconchego-site', branch: 'main', file: 'dados/loja.json', access: 'dados/acesso.json' };
  const GG = { repo: 'aconchego-gestao', branch: 'main', file: 'gestao.json' };
  const API = (localStorage.getItem('ghApiBase') || 'https://api.github.com').replace(/\/$/, ''); // ghApiBase: só para testes locais
  const ITER = 310000;

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const brl = n => Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const clone = o => JSON.parse(JSON.stringify(o));
  const num = v => { const n = Number(String(v == null ? '' : v).replace(/\./g, (m, i, s) => (s.indexOf(',') > -1 ? '' : m)).replace(',', '.')); return Number.isFinite(n) ? n : 0; };
  const round2 = n => Math.round(Number(n) * 100) / 100;
  const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
  const setPath = (o, p, v) => { const ks = p.split('.'); let a = o; ks.slice(0, -1).forEach(k => { a[k] = a[k] || {}; a = a[k]; }); a[ks[ks.length - 1]] = v; };
  const slugify = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'item';
  const uniqueSlug = (base, taken) => { let id = slugify(base), i = 2; const set = new Set(taken); while (set.has(id)) id = slugify(base) + '-' + i++; return id; };
  const mv = n => (n === '' || n == null || !Number(n) ? (n === 0 || n === '0' ? '0,00' : '') : Number(n).toFixed(2).replace('.', ','));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const today = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
  const fmtDate = s => { if (!s) return ''; const d = new Date(String(s).length === 10 ? s + 'T12:00:00' : s); return isNaN(d) ? '' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' }); };
  const fmtWhen = s => { const d = new Date(s); if (isNaN(d)) return ''; const h = (Date.now() - d) / 36e5; if (h < 1) return 'agora há pouco'; if (h < 24) return `há ${Math.floor(h)} h`; if (h < 48) return 'ontem'; return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }); };
  const root = $('#root');

  const store = () => (localStorage.getItem('ghToken') ? localStorage : sessionStorage);
  let token = localStorage.getItem('ghToken') || sessionStorage.getItem('ghToken') || '';
  // Modo de teste: debora / 123! abre o painel com dados de exemplo guardados só neste navegador.
  // Não usa chave do GitHub e nunca grava no site de verdade.
  const DEMO_USER = 'debora', DEMO_PASS = '123!';
  let DEMO = token === 'DEMO';
  let user = localStorage.getItem('adminUser') || sessionStorage.getItem('adminUser') || '';
  let D = null, sha = null;            // loja (público)
  let G = null, shaG = null, gErr = ''; // gestão (privado)
  let ACC = { v: 1, users: [] };       // acessos (público, criptografado)
  let tab = 'menu'; // sempre abre no menu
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

  async function gh(method, path, body, repo = GH.repo) {
    if (DEMO) return demoGh(method, path, body, repo);
    let r;
    try {
      r = await fetch(`${API}/repos/${GH.owner}/${repo}${path ? '/' + path : ''}`, {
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
      r.status === 401 ? 'A chave de acesso do GitHub expirou ou foi apagada. Entre de novo.' :
      r.status === 403 ? `A chave não tem permissão para salvar em ${repo}. Ela precisa de "Contents: Read and write".` :
      r.status === 404 ? `Não encontrei ${GH.owner}/${repo}. Confira se a chave tem acesso a esse repositório.` :
      r.status === 409 || r.status === 422 ? 'Os dados foram alterados em outro aparelho. Atualize a página (F5) e tente de novo.' :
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
  function saveG(message) {
    if (!G) return Promise.reject(new Error(gErr || 'A gestão não está conectada.'));
    return enqueue(async () => {
      const content = b64encode(JSON.stringify(G, null, 2) + '\n');
      const r = await gh('PUT', 'contents/' + GG.file, Object.assign({ message, content, branch: GG.branch }, shaG ? { sha: shaG } : {}), GG.repo);
      shaG = r.content.sha;
    });
  }
  // grava e, se der erro, volta os dados como estavam
  async function commit(kind, message, mutate) {
    const before = clone(kind === 'G' ? G : D);
    mutate();
    try { await (kind === 'G' ? saveG(message) : save(message)); }
    catch (e) { if (kind === 'G') G = before; else D = before; throw e; }
  }
  const savedToast = () => toast(DEMO ? 'Salvo no modo de teste ✦ (o site de verdade não muda)' : 'Salvo ✦ O site atualiza em cerca de 1 minuto.');
  const savedToastG = () => toast(DEMO ? 'Salvo no modo de teste ✦' : 'Salvo ✦');

  /* ---------------------------------------------------------- modo de teste */
  const DEMO_KEY = 'demoFiles';
  const demoFiles = () => { try { return JSON.parse(localStorage.getItem(DEMO_KEY) || '{}'); } catch (e) { return {}; } };
  async function demoGh(method, path, body, repo) {
    if (!path) return { name: repo };
    const key = repo + '/' + path.split('?')[0].replace(/^contents\//, '');
    const files = demoFiles();
    if (method === 'GET') {
      if (!(key in files)) { const e = new Error('Arquivo não encontrado.'); e.status = 404; throw e; }
      return { content: b64encode(files[key]), sha: 'teste' };
    }
    if (key.startsWith(GH.repo + '/fotos/')) return { content: { sha: 'teste' } }; // fotos: só a prévia desta sessão
    files[key] = b64decode(body.content);
    try { localStorage.setItem(DEMO_KEY, JSON.stringify(files)); } catch (e) { throw new Error('O navegador ficou sem espaço para o modo de teste. Use “Recomeçar teste”.'); }
    return { content: { sha: 'teste' } };
  }
  async function startDemo() {
    const files = demoFiles();
    const siteKey = GH.repo + '/' + GH.file, gKey = GG.repo + '/' + GG.file;
    if (!files[siteKey]) {
      const r = await fetch('../' + GH.file + '?t=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) throw new Error('Não consegui carregar a loja para o teste.');
      const loja = await r.json();
      const ps = loja.products || [];
      const p0 = ps[0], p1 = ps[1] || ps[0], p2 = ps[2] || ps[0];
      if (p0) { p0.trackStock = true; p0.stock = {}; ((p0.options || [])[0] || { values: ['_'] }).values.forEach((v, i) => { p0.stock[v] = [3, 4, 2, 0][i] || 0; }); }
      files[siteKey] = JSON.stringify(loja, null, 2);
      const now = Date.now(), iso = h => new Date(now - h * 36e5).toISOString(), dia = d => new Date(now - d * 864e5).toISOString().slice(0, 10);
      const item = (p, size, qtd) => ({ id: p.id, nome: p.name, sel: (p.options || []).length ? { [(p.options[0]).name]: size } : {}, qtd, preco: p.price });
      const g = { v: 1, pedidos: [], despesas: [], entradas: [], custos: {}, config: {} };
      if (p0) {
        g.pedidos = [
          { id: 'teste1', ref: 'W7K2Q', data: iso(2), origem: 'produto', itens: [item(p0, 'M', 1)], subtotal: p0.price, desconto: 0, frete: 0, total: p0.price, cliente: {}, status: 'aguardando' },
          { id: 'teste2', ref: '2711-1530', data: iso(26), origem: 'checkout', itens: [item(p1, 'G', 2)], subtotal: round2(p1.price * 2), desconto: 0, frete: 27.9, freteNome: 'PAC · Correios', total: round2(p1.price * 2 + 27.9), cliente: { nome: 'Mariana Costa', cidade: 'São Paulo', uf: 'SP' }, status: 'aguardando' },
          { id: 'teste3', ref: '2511-1012', data: iso(70), origem: 'checkout', itens: [item(p2, 'P', 1)], subtotal: p2.price, desconto: 0, frete: 19.9, freteNome: 'PAC · Correios', total: round2(p2.price + 19.9), cliente: { nome: 'Júlia Santos', cidade: 'Goiânia', uf: 'GO' }, status: 'fechada', fechadaEm: dia(2), valorRecebido: round2(p2.price + 19.9), pagamento: 'Pix', baixa: false },
          { id: 'teste5', ref: '2611-2040', data: iso(50), origem: 'checkout', itens: [item(p0, 'P', 2)], subtotal: round2(p0.price * 2), desconto: 0, frete: 0, freteNome: 'Retirada via Uber', total: round2(p0.price * 2), cliente: { nome: 'Carla Mendes', cidade: 'Goiânia', uf: 'GO' }, status: 'fechada', fechadaEm: dia(1), valorRecebido: round2(p0.price * 2), pagamento: 'Cartão de crédito', baixa: false },
          { id: 'teste4', ref: 'WQ81D', data: iso(96), origem: 'produto', itens: [item(p1, 'M', 1)], subtotal: p1.price, desconto: 0, frete: 0, total: p1.price, cliente: {}, status: 'perdida', motivo: 'Frete', fechadaEm: dia(3) }
        ];
        g.despesas = [
          { id: 'tdesp1', data: dia(1), descricao: 'Caixas e papel de seda (exemplo)', categoria: 'Embalagens', valor: 38.4 },
          { id: 'tdesp2', data: dia(4), descricao: 'Anúncio no Google (exemplo)', categoria: 'Anúncios', valor: 60 }
        ];
        const keys = Object.keys(p0.stock);
        const its = {}; keys.forEach(k => { if (p0.stock[k]) its[k] = p0.stock[k]; });
        const n = Object.values(its).reduce((t, q) => t + q, 0);
        g.entradas = [{ id: 'tent1', data: dia(5), produtoId: p0.id, produtoNome: p0.name, itens: its, qtd: n, custoUnit: 58, total: round2(58 * n), fornecedor: 'Malharia (exemplo)' }];
        g.custos = { [p0.id]: 58, [p1.id]: 72, [p2.id]: 64 };
      }
      files[gKey] = JSON.stringify(g, null, 2);
      localStorage.setItem(DEMO_KEY, JSON.stringify(files));
    }
  }
  function resetDemo() {
    if (!confirm('Apagar tudo o que foi feito no modo de teste e começar de novo com os dados de exemplo?')) return;
    localStorage.removeItem(DEMO_KEY);
    location.reload();
  }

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
  // janela de escolha: ask({ title, html, buttons: [{ label, value, cls }] }) → valor escolhido (ou null)
  function ask({ title, html, buttons }) {
    return new Promise(res => {
      const w = document.createElement('div');
      w.className = 'modal-wrap modal-wrap--center';
      w.innerHTML = `<div class="modal modal--sm" role="dialog" aria-modal="true">
        <div class="modal__head"><button type="button" class="modal__close" data-v="">← Voltar</button><h3>${title}</h3></div>
        <div class="modal__body">${html || ''}</div>
        <div class="modal__foot modal__foot--stack">${buttons.map((b, i) => `<button class="btn ${b.cls || 'btn--outline'}" data-v="${i}">${b.label}</button>`).join('')}</div></div>`;
      document.body.appendChild(w);
      const done = v => { w.remove(); res(v); };
      w.addEventListener('click', e => {
        const b = e.target.closest('[data-v]');
        if (b) done(b.dataset.v === '' ? null : buttons[+b.dataset.v].value);
        else if (e.target === w) done(null);
      });
    });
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

  /* ---------------------------------------------------------- senha → chave (criptografia no navegador) */
  const te = new TextEncoder();
  const toB64 = buf => { const a = new Uint8Array(buf); let s = ''; for (const x of a) s += String.fromCharCode(x); return btoa(s); };
  const fromB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  async function deriveKey(u, pw, salt, iter) {
    const base = await crypto.subtle.importKey('raw', te.encode(String(u).trim().toLowerCase() + '\n' + pw), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function lockToken(u, pw, tok) {
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(u, pw, salt, ITER);
    const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, te.encode(tok));
    return { user: String(u).trim(), salt: toB64(salt), iv: toB64(iv), data: toB64(data), iter: ITER, atualizadoEm: new Date().toISOString() };
  }
  async function unlockToken(entry, pw) {
    const key = await deriveKey(entry.user, pw, fromB64(entry.salt), entry.iter || ITER);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(entry.iv) }, key, fromB64(entry.data));
    return new TextDecoder().decode(pt);
  }
  const findUser = u => ACC.users.find(x => x.user.toLowerCase() === String(u).trim().toLowerCase());
  async function loadAccess() {
    try { // API pública: vê a versão mais nova na hora
      const r = await fetch(`${API}/repos/${GH.owner}/${GH.repo}/contents/${GH.access}?ref=${GH.branch}&t=${Date.now()}`, { cache: 'no-store', headers: { Accept: 'application/vnd.github+json' } });
      if (r.ok) { const j = await r.json(); ACC = JSON.parse(b64decode(j.content)); return; }
      if (r.status === 404) { ACC = { v: 1, users: [] }; return; }
    } catch (e) { /* tenta pelo site */ }
    try {
      const r = await fetch('../' + GH.access + '?t=' + Date.now(), { cache: 'no-store' });
      ACC = r.ok ? await r.json() : { v: 1, users: [] };
    } catch (e) { ACC = { v: 1, users: [] }; }
    ACC.users = ACC.users || [];
  }
  async function saveAccess(message) {
    if (DEMO) throw new Error('No modo de teste não dá para mudar usuários e senhas.');
    return enqueue(async () => {
      let cur = null;
      try { cur = await gh('GET', `contents/${GH.access}?ref=${GH.branch}&t=${Date.now()}`); } catch (e) { if (e.status !== 404) throw e; }
      const body = { message, content: b64encode(JSON.stringify(ACC, null, 2) + '\n'), branch: GH.branch };
      if (cur) body.sha = cur.sha;
      await gh('PUT', 'contents/' + GH.access, body);
    });
  }
  function checkPassword(pw, pw2, u) {
    if (String(pw).length < 10) return 'A senha precisa ter pelo menos 10 caracteres.';
    if (pw2 != null && pw !== pw2) return 'As duas senhas não são iguais.';
    if (u && String(pw).toLowerCase().includes(String(u).trim().toLowerCase())) return 'A senha não pode conter o nome de usuário.';
    if (/^(.)\1+$/.test(pw) || /^(0123456789|1234567890|aconchego\d*)$/i.test(pw)) return 'Escolha uma senha menos óbvia.';
    return '';
  }

  /* ---------------------------------------------------------- entrada */
  function logout() {
    token = ''; user = ''; DEMO = false;
    ['ghToken', 'adminUser'].forEach(k => { localStorage.removeItem(k); sessionStorage.removeItem(k); });
    D = G = null;
    renderLogin();
  }
  function remember(keep) {
    ['ghToken', 'adminUser'].forEach(k => { localStorage.removeItem(k); sessionStorage.removeItem(k); });
    const s = keep ? localStorage : sessionStorage;
    s.setItem('ghToken', token);
    s.setItem('adminUser', user);
  }
  const keyHelp = () => `
    <details class="acc" style="text-align:left;margin-top:16px">
      <summary>Como criar a chave do GitHub (só na primeira vez)</summary>
      <div style="white-space:normal">
        <ol style="padding-left:18px;margin:0;display:grid;gap:6px">
          <li>Entre no GitHub com a conta <b>${GH.owner}</b> e abra <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener" style="text-decoration:underline">este link</a>.</li>
          <li><b>Token name:</b> <i>Painel Aconchego</i>. <b>Expiration:</b> 1 ano.</li>
          <li><b>Repository access:</b> <i>Only select repositories</i> e marque <b>${GH.repo}</b> e <b>${GG.repo}</b>.</li>
          <li><b>Permissions › Repository permissions › Contents:</b> <b>Read and write</b>.</li>
          <li>Clique em <b>Generate token</b>, copie a chave e cole aqui.</li>
        </ol>
        <p style="margin-top:10px">A chave fica guardada trancada com a sua senha. Depois disso, em qualquer aparelho, basta usuário e senha.</p>
      </div>
    </details>`;

  async function renderLogin(msg, mode) {
    if (!mode) {
      root.innerHTML = '<div class="loading"><span class="spinner"></span></div>';
      await loadAccess();
      mode = location.hash === '#primeiro-acesso' ? 'setup' : 'login';
    }
    const isSetup = mode === 'setup';
    root.innerHTML = `
      <div class="login">
        <div class="login__sky" aria-hidden="true"><span class="moon"></span></div>
        <div class="login__card">
          <span class="logo__name">Aconchego</span>
          <span class="login__tag">Área interna</span>
          <h1>${isSetup ? 'Criar acesso' : 'Entrar'}</h1>
          ${isSetup ? `<p class="hint" style="margin:-12px 0 18px">${ACC.users.length ? 'Use isto para criar outro usuário ou trocar a chave do GitHub.' : 'Primeiro acesso: escolha um usuário e uma senha. A chave do GitHub é pedida só agora.'}</p>` : ''}
          <form id="loginForm" autocomplete="on">
            <div class="field"><label for="lu">Usuário</label><input type="text" id="lu" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="ex.: debora" value="${esc(isSetup ? '' : (localStorage.getItem('lastUser') || ''))}" required></div>
            <div class="field"><label for="lp">Senha</label><input type="password" id="lp" autocomplete="${isSetup ? 'new-password' : 'current-password'}" required></div>
            ${isSetup ? `
              <div class="field"><label for="lp2">Repita a senha</label><input type="password" id="lp2" autocomplete="new-password" required><small>Mínimo de 10 caracteres. Ex.: uma frase curta como <i>pijama-de-cetim-2026</i>.</small></div>
              <div class="field"><label for="tk">Chave do GitHub</label><input type="password" id="tk" autocomplete="off" placeholder="github_pat_…" required></div>` : ''}
            <label class="check" style="font-size:14px"><input type="checkbox" id="keep" checked> Manter conectada neste aparelho</label>
            ${msg ? `<div class="alert">${esc(msg)}</div>` : ''}
            <button class="btn btn--primary btn--block" type="submit">${isSetup ? 'Criar acesso e entrar' : 'Entrar'}</button>
          </form>
          ${isSetup ? keyHelp() : ''}
          <p class="hint" style="margin-top:16px;display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap">
            <a href="../" style="text-decoration:underline">← Voltar para a loja</a>
            ${isSetup ? '<a href="#" id="toLogin" style="text-decoration:underline">Voltar para a entrada</a>' : ''}
          </p>
        </div>
      </div>`;
    const sw = (id, m) => { const a = $(id); if (a) a.addEventListener('click', e => { e.preventDefault(); renderLogin('', m); }); };
    sw('#toLogin', 'login');
    if (!isSetup && location.hash === '#primeiro-acesso') history.replaceState(null, '', location.pathname);
    $(isSetup ? '#lu' : ($('#lu').value ? '#lp' : '#lu')).focus();
    $('#loginForm').addEventListener('submit', async e => {
      e.preventDefault();
      const u = $('#lu').value.trim(), pw = $('#lp').value, keep = $('#keep').checked;
      const btn = e.submitter || $('#loginForm button[type=submit]');
      await busy(btn, async () => {
        try {
          if (isSetup) {
            if (!/^[a-zA-Z0-9._-]{3,30}$/.test(u)) throw new Error('Usuário: de 3 a 30 letras ou números, sem espaços.');
            const bad = checkPassword(pw, $('#lp2').value, u);
            if (bad) throw new Error(bad);
            token = $('#tk').value.trim();
            if (!token) throw new Error('Cole a chave do GitHub.');
            await load(false);
            const entry = await lockToken(u, pw, token);
            ACC.users = ACC.users.filter(x => x.user.toLowerCase() !== u.toLowerCase()).concat(entry);
            await saveAccess('Acesso ao painel: ' + u);
          } else {
            const entry = findUser(u);
            let real = false;
            if (entry) { try { token = await unlockToken(entry, pw); real = true; } catch (err) { /* talvez seja o teste */ } }
            if (!real) {
              if (u.toLowerCase() !== DEMO_USER || pw !== DEMO_PASS) throw new Error('Usuário ou senha incorretos.');
              DEMO = true; token = 'DEMO';
              await startDemo();
            }
            await load(false);
          }
          user = (findUser(u) || { user: u }).user;
          localStorage.setItem('lastUser', user);
          remember(keep);
          if (location.hash) history.replaceState(null, '', location.pathname);
          renderApp();
          if (isSetup) toast('Acesso criado ✦ Agora é só entrar com usuário e senha em qualquer aparelho.');
          importLeads(true);
        } catch (err) {
          token = '';
          const m = err.status === 401 ? 'A chave do GitHub foi recusada. Confira se copiou inteira e se não expirou.' : err.message;
          renderLogin(m, mode);
        }
      });
    });
  }

  async function load(render = true) {
    const f = await gh('GET', `contents/${GH.file}?ref=${GH.branch}&t=${Date.now()}`);
    D = JSON.parse(b64decode(f.content));
    sha = f.sha;
    D.settings = D.settings || {};
    D.categories = D.categories || [];
    D.products = D.products || [];
    await loadG();
    if (render) renderApp();
  }
  const emptyG = () => ({ v: 1, pedidos: [], despesas: [], entradas: [], custos: {}, config: {} });
  async function loadG() {
    try {
      const f = await gh('GET', `contents/${GG.file}?ref=${GG.branch}&t=${Date.now()}`, null, GG.repo);
      G = Object.assign(emptyG(), JSON.parse(b64decode(f.content)));
      shaG = f.sha; gErr = '';
    } catch (e) {
      G = null; shaG = null;
      gErr = e.status === 404
        ? `Sua chave ainda não tem acesso ao repositório privado ${GG.repo}. No GitHub, edite a chave “Painel Aconchego”, inclua ${GG.repo} em Repository access e entre de novo.`
        : e.message;
    }
  }

  /* ---------------------------------------------------------- estrutura: menu com uma página para cada função */
  const IC = {
    resumo: '<path d="M4 19V10M10 19V5M16 19v-7M21 19H3"/>',
    pedidos: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9.5h8M8 12.5h5"/>',
    produtos: '<path d="M10 6.2a2 2 0 1 1 2.6 1.9c-.4.1-.6.5-.6.9V10l8.3 6.1c.8.6.4 1.9-.6 1.9H4.3c-1 0-1.4-1.3-.6-1.9L12 10"/>',
    estoque: '<path d="M3 8l9-5 9 5v8l-9 5-9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
    promocoes: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/>',
    despesas: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M15.5 14.5h2.5"/>',
    categorias: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
    textos: '<path d="M5 6h14M5 11h14M5 16h9"/>',
    frete: '<path d="M2.5 6.5h11v9h-11zM13.5 9.5h4l3 3v3h-7z"/><circle cx="6.5" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
    contato: '<path d="M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4z"/><path d="M10 9.5l4 5"/>',
    acesso: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'
  };
  const icon = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k] || ''}</svg>`;
  const MENU = [
    { titulo: 'Vendas', itens: [['pedidos', 'Pedidos', 'Quem chamou no WhatsApp. Marque se a venda fechou.'], ['resumo', 'Resumo', 'Vendas, lucro, despesas e estoque do mês.']] },
    { titulo: 'Produtos', itens: [['produtos', 'Produtos', 'Cadastrar e editar peças, fotos e preços.'], ['estoque', 'Estoque', 'Quantidades por tamanho e compras de peças.'], ['promocoes', 'Promoções', 'Descontos por peça ou por coleção.']] },
    { titulo: 'Dinheiro', itens: [['despesas', 'Despesas', 'Gastos da loja, mês a mês.']] },
    { titulo: 'Loja', itens: [['categorias', 'Categorias', 'As coleções que aparecem no site.'], ['textos', 'Textos e fotos', 'Frases e fotos da página inicial.'], ['frete', 'Frete', 'Valores dos Correios e retirada via Uber.'], ['contato', 'Cupom e contato', 'Cupom, WhatsApp, Instagram e anúncios.']] },
    { titulo: 'Conta', itens: [['acesso', 'Acesso', 'Usuários e senha.']] }
  ];
  const TABS = MENU.flatMap(g => g.itens.map(([k, t]) => [k, t]));
  const waiting = () => (G ? G.pedidos.filter(p => p.status === 'aguardando').length : 0);
  function renderApp() {
    if (tab !== 'menu' && !TABS.some(t => t[0] === tab)) tab = 'menu';
    root.innerHTML = `
      <header class="topbar">
        <div class="topbar__inner">
          <button type="button" class="topbar__back" data-menu ${tab === 'menu' ? 'hidden' : ''}>← Menu</button>
          <span class="topbar__brand">${esc(D.settings.storeName)} <small>área interna</small></span>
          <div class="topbar__actions">
            <button type="button" class="btn-plain theme-btn" data-theme-toggle aria-label="Modo escuro"></button>
            <a class="btn-plain" href="../" target="_blank" rel="noopener">Ver loja</a>
            <button type="button" class="btn-plain" data-logout>Sair</button>
          </div>
        </div>
      </header>
      ${DEMO ? '<div class="demo-bar"><span><b>Modo de teste</b> · dados de exemplo, guardados só neste navegador. Nada aqui muda o site de verdade.</span><button type="button" data-demo-reset>Recomeçar teste</button></div>' : ''}
      <main class="panel" id="panel"></main>`;
    $$('[data-logout]').forEach(b => b.addEventListener('click', askLogout));
    const rd = $('[data-demo-reset]'); if (rd) rd.addEventListener('click', resetDemo);
    $('[data-menu]').addEventListener('click', () => go('menu'));
    renderTab();
    if (window.temaAtualizar) window.temaAtualizar();
  }
  function askLogout() { if (!dirty || confirm('Você tem alterações não salvas. Sair mesmo assim?')) logout(); }
  function go(k) {
    if (dirty && !confirm('Você tem alterações não salvas. Sair mesmo assim?')) return;
    tab = k;
    const back = $('[data-menu]'); if (back) back.hidden = tab === 'menu';
    renderTab();
  }
  function updateCount() {
    const n = waiting();
    $$('[data-count]').forEach(el => { el.textContent = n || ''; el.hidden = !n; });
  }
  function tabMenu(el) {
    el.innerHTML = `
      <div class="menu-hello"><h2>Olá, ${esc(user || 'gestora')}</h2><p>O que você quer fazer agora?</p></div>
      ${MENU.map(g => `<section class="menu-group"><h3>${g.titulo}</h3><div class="tiles">${g.itens.map(([k, t, d]) => `
        <button type="button" class="tile" data-go="${k}">
          <span class="tile__ico">${icon(k)}</span>
          <span class="tile__txt"><b>${t}</b><small>${d}</small></span>
          ${k === 'pedidos' ? '<i class="tile__count" data-count></i>' : ''}
          <span class="tile__arrow" aria-hidden="true">›</span>
        </button>`).join('')}</div></section>`).join('')}`;
    el.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); });
  }
  function renderTab() {
    dirty = false;
    const fresh = $('#panel').cloneNode(false);
    $('#panel').replaceWith(fresh);
    const views = { menu: tabMenu, resumo: tabResumo, pedidos: tabPedidos, produtos: tabProducts, estoque: tabEstoque, promocoes: tabPromo, despesas: tabDespesas, categorias: tabCategories, textos: tabTexts, frete: tabShipping, contato: tabContact, acesso: tabAccess };
    (views[tab] || tabMenu)(fresh);
    updateCount();
    window.scrollTo(0, 0);
  }
  window.addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
  const needG = el => {
    if (G) return false;
    el.innerHTML = `<div class="card-a" style="max-width:640px"><h3>Conectar a gestão</h3><p class="hint">${esc(gErr)}</p>
      <div style="display:flex;gap:10px;flex-wrap:wrap"><a class="btn btn--outline" href="https://github.com/settings/personal-access-tokens" target="_blank" rel="noopener">Abrir minhas chaves no GitHub</a><button class="btn btn--primary" id="retryG">Tentar de novo</button></div></div>`;
    $('#retryG', el).addEventListener('click', e => busy(e.currentTarget, async () => { await loadG(); renderTab(); }));
    return true;
  };

  /* ---------------------------------------------------------- campos de configurações */
  function sField(path, label, o = {}) {
    const v = getPath(sDraft, path);
    const id = 's_' + path.replace(/\./g, '_');
    let input;
    if (o.type === 'textarea') input = `<textarea id="${id}" data-s="${path}" rows="${o.rows || 3}" placeholder="${esc(o.placeholder || '')}">${esc(v)}</textarea>`;
    else if (o.type === 'faq') input = `<textarea id="${id}" data-s="${path}" data-kind="faq" rows="${o.rows || 14}" placeholder="Pergunta?&#10;Resposta&#10;&#10;Outra pergunta?&#10;Resposta">${esc((v || []).map(f => f.q + '\n' + f.a).join('\n\n'))}</textarea>`;
    else if (o.type === 'lines') input = `<textarea id="${id}" data-s="${path}" data-kind="lines" rows="${o.rows || 6}">${esc((v || []).join('\n'))}</textarea>`;
    else if (o.type === 'checkbox') return `<label class="check ${o.full ? 'full' : ''}"><input type="checkbox" data-s="${path}" ${v ? 'checked' : ''}> ${label}</label>`;
    else input = `<input type="${o.type === 'number' ? 'text' : (o.type || 'text')}" ${o.type === 'number' ? 'inputmode="decimal" data-kind="number"' : ''} id="${id}" data-s="${path}" value="${esc(v)}" placeholder="${esc(o.placeholder || '')}" ${o.attrs || ''}>`;
    return `<div class="field ${o.full ? 'full' : ''}"><label for="${id}">${label}</label>${input}${o.hint ? `<small>${o.hint}</small>` : ''}</div>`;
  }
  function bindSettings(el) {
    const handler = e => {
      const t = e.target;
      if (!t.dataset || !t.dataset.s) return;
      let v = t.type === 'checkbox' ? t.checked : t.value;
      if (t.dataset.kind === 'number') v = num(v);
      if (t.dataset.kind === 'lines') v = v.split('\n').map(x => x.trim()).filter(Boolean);
      if (t.dataset.kind === 'faq') v = v.split(/\n\s*\n/).map(b => b.trim().split('\n')).filter(l => l[0] && l[0].trim()).map(l => ({ q: l[0].trim(), a: l.slice(1).join(' ').trim() }));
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

  /* ---------------------------------------------------------- estoque (helpers) */
  // estoque por valor da 1ª opção (ex.: tamanho). Sem opções, usa a chave "_".
  const stockKeys = p => { const o = (p.options || [])[0]; return o && o.values && o.values.length ? o.values : ['_']; };
  const stockTotal = p => (p.trackStock ? stockKeys(p).reduce((t, k) => t + (Number((p.stock || {})[k]) || 0), 0) : null);
  const sizeOf = (p, sel) => { const o = (p.options || [])[0]; return o ? (sel || {})[o.name] || '' : '_'; };
  const keyLabel = k => (k === '_' ? 'Unidades' : k);
  const costOf = id => (G && G.custos ? num(G.custos[id]) : 0);
  const prodById = id => D.products.find(p => p.id === id);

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
      const items = D.products.filter(p => (!q || (p.name + ' ' + (p.code || '')).toLowerCase().includes(q)) && (!filter.cat || p.category === filter.cat));
      list.innerHTML = items.length ? items.map(p => `
        <div class="prow ${p.active === false || catHidden(p.category) ? 'inactive' : ''}" data-id="${p.id}">
          <img src="${esc(imgSrc((p.images || [])[0]))}" alt="">
          <div>
            <div class="prow__name">${esc(p.name)}${p.code ? ` <small>· ${esc(p.code)}</small>` : ''}</div>
            <div class="prow__meta">
              <span>${esc(catName(p.category))}</span><span>·</span><b style="color:var(--ink2)">${p.price > 0 ? brl(p.price) : 'Sem preço'}</b>
              ${p.oldPrice > p.price ? `<s>${brl(p.oldPrice)}</s><span class="badge badge--promo">Promoção</span>` : ''}
              ${p.trackStock ? `<span class="badge ${stockTotal(p) ? '' : 'badge--out'}">Estoque: ${stockTotal(p)}</span>` : ''}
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
        delete copy.code;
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
      name: '', code: '', category: (D.categories.find(c => !c.hidden) || D.categories[0] || {}).slug || '', price: '', oldPrice: '', weight: 300,
      description: '', details: '', images: [],
      options: [{ name: 'Tamanho', values: ['P', 'M', 'G', 'GG'] }],
      featured: false, soldOut: false, active: true
    };
    d.options = (d.options || []).map(o => ({ name: o.name, values: Array.isArray(o.values) ? o.values.join(', ') : o.values }));
    d.stock = Object.assign({}, d.stock || {});
    d.cost = product ? mv(costOf(product.id)) : '';
    d.price = Number(d.price) > 0 ? mv(d.price) : ''; d.oldPrice = mv(d.oldPrice);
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
        <div class="modal__head"><button type="button" class="modal__close" data-x>← Voltar</button><h3>${isNew ? 'Novo produto' : 'Editar produto'}</h3></div>
        <div class="modal__body">
          <div>
            <div class="field"><label>Fotos</label></div>
            <div class="imgs" id="edImgs"></div>
            <small class="hint">A primeira foto é a capa. Você pode arrastar fotos do computador para cá. Prefira fotos verticais (formato 4:5).</small>
          </div>
          <div class="grid-a">
            ${f('name', 'Nome do produto', { full: true, placeholder: 'Ex.: Pijama Rendado Rosé' })}
            <div class="field"><label>Categoria</label><select data-f="category">${D.categories.map(c => `<option value="${c.slug}" ${d.category === c.slug ? 'selected' : ''}>${esc(c.name)}${c.hidden ? ' (fora do site)' : ''}</option>`).join('')}</select></div>
            ${f('code', 'Código', { placeholder: 'Ex.: PL08', hint: 'Aparece no site e na mensagem do WhatsApp.' })}
            ${f('price', 'Preço (R$)', { attrs: 'inputmode="decimal"', placeholder: '149,90', hint: 'Em branco, o site mostra “Consulte o valor”.' })}
            ${f('line', 'Linha (opcional)', { placeholder: 'Ex.: Linha Premium' })}
            ${f('note', 'Aviso de tamanho (opcional)', { full: true, textarea: true, rows: 2, hint: 'Aparece em destaque na página da peça.' })}
            ${f('oldPrice', 'Preço “de” (promoção)', { attrs: 'inputmode="decimal"', hint: 'Aparece riscado. Se você baixar o preço, o painel pergunta se é promoção e preenche sozinho.' })}
            ${G ? f('cost', 'Custo por peça (R$) · privado', { attrs: 'inputmode="decimal"', hint: 'Só você vê. Usado no lucro e no valor do estoque.' }) : ''}
            ${f('weight', 'Peso com embalagem (gramas)', { type: 'number', attrs: 'step="1" min="1"', hint: 'Usado para calcular o frete. Pijama ≈ 300g · Kit ≈ 550g' })}
            ${f('description', 'Descrição', { full: true, textarea: true, rows: 4, placeholder: 'Conte como é a peça, o tecido, o caimento…' })}
            ${f('details', 'Detalhes (composição, cuidados…)', { full: true, textarea: true, rows: 3, hint: 'Uma informação por linha.' })}
          </div>
          <div>
            <div class="field"><label>Tamanhos e variações</label><small>Nome da opção e os valores separados por vírgula. Ex.: Tamanho → P, M, G, GG. Para kits mãe e filha, crie duas opções.</small></div>
            <div class="opt-rows" id="edOpts" style="margin-top:10px"></div>
            <button type="button" class="mini" id="addOpt" style="margin-top:10px">+ Adicionar opção</button>
          </div>
          <div class="stockbox">
            <label class="check"><input type="checkbox" data-f="trackStock" ${d.trackStock ? 'checked' : ''}> Controlar estoque deste produto</label>
            <small class="hint">Quando um tamanho chega a zero, ele aparece como esgotado no site.</small>
            <div class="stock-inputs" id="edStock"></div>
          </div>
          <div class="checks">
            ${ck('active', 'Visível na loja')}
            ${ck('featured', 'Mostrar em “Mais amados”')}
            ${ck('soldOut', 'Esgotado')}
            ${ck('sobConsulta', 'Confirmar disponibilidade no WhatsApp (sem sacola)')}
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
    function drawStock() {
      const box = $('#edStock', wrap);
      if (!d.trackStock) { box.innerHTML = ''; return; }
      const first = d.options[0];
      const vals = first ? String(first.values).split(',').map(v => v.trim()).filter(Boolean) : [];
      const keys = vals.length ? vals : ['_'];
      box.innerHTML = keys.map(k => `<label class="stock-in"><span>${esc(keyLabel(k))}</span><input type="number" min="0" step="1" inputmode="numeric" data-stock="${esc(k)}" value="${Number(d.stock[k]) || 0}"></label>`).join('');
    }
    drawImgs();
    drawOpts();
    drawStock();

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
      if (t.dataset.f) { d[t.dataset.f] = t.type === 'checkbox' ? t.checked : t.value; changed = true; if (t.dataset.f === 'trackStock') drawStock(); }
      if (t.dataset.stock != null) { d.stock[t.dataset.stock] = Math.max(0, Math.round(num(t.value))); changed = true; }
      const row = t.closest('[data-o]');
      if (row) {
        const o = d.options[+row.dataset.o];
        if (t.hasAttribute('data-on')) o.name = t.value;
        if (t.hasAttribute('data-ov')) o.values = t.value;
        changed = true;
        if (+row.dataset.o === 0) drawStock();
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
      if (orm) { d.options.splice(+orm.closest('[data-o]').dataset.o, 1); changed = true; drawStock(); return drawOpts(); }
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
        const newPrice = round2(num(d.price));
        let oldPrice = round2(num(d.oldPrice));
        const prevPrice = product ? round2(num(product.price)) : 0;
        const prevOld = product ? round2(num(product.oldPrice)) : 0;
        // baixou o preço sem mexer no "preço de": pergunta se é promoção
        if (!isNew && newPrice < prevPrice && oldPrice === prevOld) {
          const de = prevOld > prevPrice ? prevOld : prevPrice;
          const ans = await ask({
            title: 'É uma promoção?',
            html: `<p>O preço de <b>${esc(d.name)}</b> mudou de <b>${brl(prevPrice)}</b> para <b>${brl(newPrice)}</b>.</p><div class="promo-preview"><s>${brl(de)}</s> <b>${brl(newPrice)}</b> <span>-${Math.round((1 - newPrice / de) * 100)}%</span></div><p class="hint">Na promoção, o site mostra “de ${brl(de)} por ${brl(newPrice)}”.</p>`,
            buttons: [{ label: 'Sim, é promoção', value: 'promo', cls: 'btn--primary' }, { label: 'Não, só mudar o preço', value: 'plain' }]
          });
          if (!ans) return;
          oldPrice = ans === 'promo' ? de : 0;
        }
        if (oldPrice <= newPrice) oldPrice = 0;
        const firstOpt = d.options.map(o => ({ name: String(o.name).trim(), values: String(o.values).split(',').map(v => v.trim()).filter(Boolean) })).filter(o => o.name && o.values.length)[0];
        const keys = firstOpt ? firstOpt.values : ['_'];
        const stock = {};
        keys.forEach(k => { stock[k] = Math.max(0, Math.round(num(d.stock[k]))); });
        const clean = {
          id: product ? product.id : uniqueSlug(d.name, D.products.map(x => x.id)),
          name: String(d.name).trim(),
          code: String(d.code || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, ''),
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
          line: String(d.line || '').trim(), note: String(d.note || '').trim(), sobConsulta: !!d.sobConsulta,
          weight: Math.max(1, Math.round(num(d.weight) || 300)),
          trackStock: !!d.trackStock,
          stock: d.trackStock ? stock : {}
        };
        clean.price = newPrice;
        clean.oldPrice = oldPrice;
        const newCost = round2(num(d.cost));
        const before = D.products;
        await busy(sv, async () => {
          D.products = isNew ? [clean, ...D.products] : D.products.map(p => (p.id === product.id ? Object.assign({}, p, clean) : p));
          try { await save((isNew ? 'Novo produto: ' : 'Produto editado: ') + clean.name); }
          catch (err) { D.products = before; throw err; }
          if (G && newCost !== costOf(clean.id)) {
            try { await commit('G', 'Custo: ' + clean.name, () => { G.custos[clean.id] = newCost; }); }
            catch (err) { toast('Produto salvo, mas o custo não: ' + err.message); }
          }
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
            <div class="field"><label>Nome no menu</label><input type="text" data-c="name" value="${esc(c.name)}"></div>
            <div class="field"><label>Título na página (opcional)</label><input type="text" data-c="title" value="${esc(c.title || '')}" placeholder="Se vazio, usa o nome do menu"></div>
            <div class="field"><label>Frase abaixo do título</label><textarea data-c="description" rows="2">${esc(c.description)}</textarea></div>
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
        out.push({ slug, name, title: String(c.title || '').trim(), description: String(c.description || ''), image: c.image || '', color: /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : '#E8DDD1', hidden: !!c.hidden });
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
          ${sField('logoTag', 'Texto abaixo do nome', { placeholder: 'Homewear' })}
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
      <div class="card-a"><h3>Dúvidas frequentes</h3><p class="hint">Aparecem no fim da página inicial. Escreva a pergunta numa linha e a resposta na linha de baixo. Deixe uma linha em branco entre uma dúvida e outra.</p>
        <div class="grid-a">${sField('faq', 'Perguntas e respostas', { full: true, type: 'faq' })}</div>
      </div>
      <div class="card-a"><h3>Manifesto</h3><p class="hint">Frase em itálico na seção “Nossa história” da página inicial. Deixe vazio para esconder.</p>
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
              <td><input type="text" inputmode="decimal" data-kind="number" data-s="shippingTable.${r}.${s}.base" value="${esc(D.settings.shippingTable[r][s].base)}"></td>
              <td><input type="text" inputmode="decimal" data-kind="number" data-s="shippingTable.${r}.${s}.kg" value="${esc(D.settings.shippingTable[r][s].kg)}"></td>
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
          ${sField('seller', 'Nome de quem atende (aparece em Contato)')}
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

  /* ========================================================== GESTÃO */
  function modal(title, body, foot, cls = '') {
    const w = document.createElement('div');
    w.className = 'modal-wrap';
    w.innerHTML = `<div class="modal ${cls}" role="dialog" aria-modal="true">
      <div class="modal__head"><button type="button" class="modal__close" data-close>← Voltar</button><h3>${title}</h3></div>
      <div class="modal__body">${body}</div>
      ${foot ? `<div class="modal__foot">${foot}</div>` : ''}</div>`;
    document.body.appendChild(w);
    document.body.style.overflow = 'hidden';
    const close = () => { w.remove(); document.body.style.overflow = ''; };
    w.addEventListener('click', e => { if (e.target === w || e.target.closest('[data-close]')) close(); });
    return { w, close };
  }
  const STATUS = { aguardando: 'Aguardando', fechada: 'Venda fechada', perdida: 'Não fechou' };
  const ORIGEM = { checkout: 'Site · sacola', produto: 'Site · produto', manual: 'Lançado aqui' };
  const PAGTO = ['Pix', 'Cartão de crédito', 'Cartão de débito', 'Dinheiro', 'Outro'];
  const MOTIVOS = ['Achou caro', 'Frete', 'Não tinha o tamanho', 'Desistiu', 'Parou de responder', 'Outro'];
  const DESP_CATS = ['Embalagens', 'Correios / frete', 'Anúncios', 'Tecidos / fornecedor', 'Taxas / maquininha', 'Fotos / conteúdo', 'Outros'];
  const selStr = sel => Object.entries(sel || {}).map(([k, v]) => `${k}: ${v}`).join(' · ');
  const orderDate = o => o.fechadaEm || o.data;
  const orderValue = o => (o.valorRecebido != null && o.valorRecebido !== '' ? num(o.valorRecebido) : num(o.total));
  const findProd = nome => {
    const n = String(nome || '').trim().toLowerCase();
    return D.products.find(p => p.name.toLowerCase() === n) || D.products.find(p => n && (p.name.toLowerCase().includes(n) || n.includes(p.name.toLowerCase())));
  };
  function inRange(k) {
    const now = new Date();
    let a = new Date(0), b = null;
    if (k === 'mes') a = new Date(now.getFullYear(), now.getMonth(), 1);
    if (k === 'passado') { a = new Date(now.getFullYear(), now.getMonth() - 1, 1); b = new Date(now.getFullYear(), now.getMonth(), 1); }
    if (k === '30') a = new Date(Date.now() - 30 * 864e5);
    return d => { const t = new Date(String(d).length === 10 ? d + 'T12:00:00' : d); return t >= a && (!b || t < b); };
  }
  // baixa (-1) ou devolve (+1) as peças de um pedido no estoque. Retorna o que mudou.
  function moveStock(itens, sign) {
    const changes = [];
    (itens || []).forEach(i => {
      const p = prodById(i.id) || findProd(i.nome);
      if (!p || !p.trackStock) return;
      const k = sizeOf(p, i.sel);
      if (!k || !(k in (p.stock || {}))) return;
      p.stock[k] = Math.max(0, (Number(p.stock[k]) || 0) + sign * (Number(i.qtd) || 1));
      changes.push(`${p.name} ${k === '_' ? '' : '(' + k + ')'}`.trim());
    });
    return changes;
  }
  const stockValue = () => D.products.reduce((t, p) => t + (p.trackStock ? stockTotal(p) * costOf(p.id) : 0), 0);
  const stockPieces = () => D.products.reduce((t, p) => t + (p.trackStock ? stockTotal(p) : 0), 0);
  const lowStock = () => D.products.filter(p => p.trackStock && p.active !== false && stockKeys(p).some(k => (Number((p.stock || {})[k]) || 0) <= 1));

  /* ---------------------------------------------------------- resumo */
  let periodo = 'mes';
  function tabResumo(el) {
    if (needG(el)) return;
    const ok = inRange(periodo);
    const fech = G.pedidos.filter(o => o.status === 'fechada' && ok(orderDate(o)));
    const perd = G.pedidos.filter(o => o.status === 'perdida' && ok(orderDate(o)));
    const fat = fech.reduce((t, o) => t + orderValue(o), 0);
    const frete = fech.reduce((t, o) => t + num(o.frete), 0);
    const custo = fech.reduce((t, o) => t + (o.itens || []).reduce((s, i) => s + num(i.qtd) * costOf(i.id || (findProd(i.nome) || {}).id), 0), 0);
    const semCusto = fech.some(o => (o.itens || []).some(i => !costOf(i.id || (findProd(i.nome) || {}).id)));
    const desp = G.despesas.filter(x => ok(x.data)).reduce((t, x) => t + num(x.valor), 0);
    const inv = G.entradas.filter(x => ok(x.data)).reduce((t, x) => t + num(x.total), 0);
    const lucro = fat - frete - custo - desp;
    const conv = fech.length + perd.length ? Math.round(fech.length / (fech.length + perd.length) * 100) : null;
    const aguard = G.pedidos.filter(o => o.status === 'aguardando');
    const vendidos = {};
    fech.forEach(o => (o.itens || []).forEach(i => { vendidos[i.nome] = (vendidos[i.nome] || 0) + num(i.qtd); }));
    const top = Object.entries(vendidos).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const low = lowStock();
    el.innerHTML = `
      <div class="panel__head">
        <div><h2>Resumo</h2><p>Como está a loja.</p></div>
        <select id="per" class="select-sm">${[['mes', 'Este mês'], ['passado', 'Mês passado'], ['30', 'Últimos 30 dias'], ['tudo', 'Desde o início']].map(([k, t]) => `<option value="${k}" ${k === periodo ? 'selected' : ''}>${t}</option>`).join('')}</select>
      </div>
      <div class="stats">
        <div class="stat stat--verde"><span>Vendas fechadas</span><b>${brl(fat)}</b><small>${fech.length} venda(s)${fech.length ? ' · ticket médio ' + brl(fat / fech.length) : ''}</small></div>
        <div class="stat"><span>Lucro estimado</span><b class="${lucro < 0 ? 'neg' : ''}">${brl(lucro)}</b><small>vendas − frete − custo das peças − despesas${semCusto ? ' · <a href="#" data-goto="produtos">falta custo de alguma peça</a>' : ''}</small></div>
        <div class="stat"><span>Despesas</span><b>${brl(desp)}</b><small><a href="#" data-goto="despesas">ver despesas</a></small></div>
        <div class="stat"><span>Conversão</span><b>${conv == null ? '—' : conv + '%'}</b><small>${fech.length} fechada(s) · ${perd.length} não fechou</small></div>
        <div class="stat"><span>Investido em estoque</span><b>${brl(inv)}</b><small>compras no período</small></div>
        <div class="stat"><span>Estoque hoje</span><b>${stockPieces()} peças</b><small>${brl(stockValue())} a preço de custo</small></div>
      </div>
      <div class="cols">
        <div class="card-a">
          <h3>Aguardando resposta ${aguard.length ? `<span class="count">${aguard.length}</span>` : ''}</h3>
          ${aguard.length ? `<div class="olist">${aguard.slice(0, 5).map(orderCard).join('')}</div>${aguard.length > 5 ? '<a href="#" class="link-arrow" data-goto="pedidos">Ver todos</a>' : ''}`
            : `<p class="hint">Nenhum pedido esperando. ${D.settings.leadsUrl ? '' : 'Ligue o <a href="#" data-goto="pedidos">recebimento automático</a> para os pedidos do site aparecerem aqui sozinhos.'}</p>`}
        </div>
        <div>
          <div class="card-a"><h3>Estoque baixo</h3>
            ${low.length ? `<ul class="mini-list">${low.slice(0, 8).map(p => `<li><span>${esc(p.name)}</span><small>${stockKeys(p).map(k => `${esc(keyLabel(k))}: <b class="${(Number(p.stock[k]) || 0) === 0 ? 'neg' : ''}">${Number(p.stock[k]) || 0}</b>`).join(' · ')}</small></li>`).join('')}</ul>`
              : `<p class="hint">${D.products.some(p => p.trackStock) ? 'Tudo certo com o estoque.' : 'Ative o controle de estoque nos produtos para ver alertas aqui.'}</p>`}
          </div>
          <div class="card-a"><h3>Mais vendidos</h3>
            ${top.length ? `<ul class="mini-list">${top.map(([n, q]) => `<li><span>${esc(n)}</span><b>${q}</b></li>`).join('')}</ul>` : '<p class="hint">As vendas fechadas aparecem aqui.</p>'}
          </div>
        </div>
      </div>`;
    $('#per', el).addEventListener('change', e => { periodo = e.target.value; renderTab(); });
    bindOrderActions(el);
    el.addEventListener('click', e => { const a = e.target.closest('[data-goto]'); if (a) { e.preventDefault(); go(a.dataset.goto); } });
  }

  /* ---------------------------------------------------------- pedidos */
  let pedFiltro = 'aguardando', pedBusca = '';
  function orderCard(o) {
    const cli = [o.cliente && o.cliente.nome, o.cliente && o.cliente.cidade ? o.cliente.cidade + (o.cliente.uf ? '/' + o.cliente.uf : '') : ''].filter(Boolean).join(' · ');
    return `<article class="ocard ocard--${o.status}" data-oid="${esc(o.id)}">
      <div class="ocard__top">
        <span class="ocard__ref">#${esc(o.ref || o.id)}</span>
        <span class="pill">${esc(ORIGEM[o.origem] || 'Pedido')}</span>
        <span class="ocard__when">${esc(fmtWhen(o.data))}</span>
      </div>
      <ul class="ocard__items">${(o.itens || []).map(i => `<li><span>${num(i.qtd)}× ${esc(i.nome)}${selStr(i.sel) ? ` <small>${esc(selStr(i.sel))}</small>` : ''}</span><b>${brl(num(i.preco) * num(i.qtd))}</b></li>`).join('') || '<li><span class="hint">Sem itens</span></li>'}</ul>
      <div class="ocard__sum">
        <span>${cli ? esc(cli) : '<span class="hint">Cliente não informada</span>'}${o.cupom ? ` · cupom ${esc(o.cupom)}` : ''}${num(o.frete) ? ` · frete ${brl(o.frete)}` : ''}</span>
        <b>${brl(o.status === 'fechada' ? orderValue(o) : o.total)}</b>
      </div>
      ${o.status === 'aguardando' ? `<div class="ocard__actions">
          <button class="btn btn--primary" data-oa="fechar">✓ Venda fechada</button>
          <button class="btn btn--outline" data-oa="perder">Não fechou</button>
          <button class="mini mini--icon" data-oa="editar" title="Editar" aria-label="Editar">✎</button>
        </div>`
        : `<div class="ocard__status"><span class="status status--${o.status}">${STATUS[o.status]}</span>
          <small>${o.status === 'fechada' ? [o.pagamento, fmtDate(o.fechadaEm), o.baixa ? 'baixado do estoque' : ''].filter(Boolean).map(esc).join(' · ') : esc(o.motivo || '')}</small>
          <span class="ocard__more"><button class="mini" data-oa="reabrir">Reabrir</button><button class="mini mini--icon" data-oa="editar" title="Editar" aria-label="Editar">✎</button></span></div>`}
      ${o.obs ? `<p class="ocard__obs">${esc(o.obs)}</p>` : ''}
    </article>`;
  }
  function bindOrderActions(el) {
    el.addEventListener('click', async e => {
      const b = e.target.closest('[data-oa]');
      if (!b) return;
      const o = G.pedidos.find(x => x.id === b.closest('[data-oid]').dataset.oid);
      if (!o) return;
      const a = b.dataset.oa;
      if (a === 'fechar') return closeSale(o);
      if (a === 'perder') return loseSale(o);
      if (a === 'editar') return orderForm(o);
      if (a === 'reabrir') {
        let devolver = false;
        if (o.status === 'fechada' && o.baixa) {
          const r = await ask({ title: 'Reabrir pedido', html: '<p>Esta venda deu baixa no estoque. Devolver as peças ao estoque?</p>', buttons: [{ label: 'Sim, devolver ao estoque', value: 'sim', cls: 'btn--primary' }, { label: 'Não, só reabrir', value: 'nao' }] });
          if (!r) return;
          devolver = r === 'sim';
        }
        await busy(b, async () => {
          if (devolver) await commit('D', 'Estoque devolvido: pedido #' + (o.ref || o.id), () => moveStock(o.itens, +1));
          await commit('G', 'Pedido reaberto #' + (o.ref || o.id), () => { const x = G.pedidos.find(y => y.id === o.id); x.status = 'aguardando'; x.fechadaEm = ''; x.motivo = ''; if (devolver) x.baixa = false; });
          savedToastG(); renderTab();
        });
      }
    });
  }
  function closeSale(o) {
    const tracked = (o.itens || []).some(i => { const p = prodById(i.id) || findProd(i.nome); return p && p.trackStock; });
    const { w, close } = modal('Venda fechada', `
      <p class="hint" style="margin:0">Pedido #${esc(o.ref || o.id)} · ${brl(o.total)}</p>
      <div class="grid-a">
        <div class="field"><label>Valor recebido (R$)</label><input type="text" inputmode="decimal" id="cvVal" value="${mv(o.total)}"></div>
        <div class="field"><label>Data</label><input type="date" id="cvData" value="${today()}"></div>
        <div class="field full"><label>Forma de pagamento</label><div class="seg seg--wrap" id="cvPag">${PAGTO.map((p, i) => `<button type="button" class="${i === 0 ? 'active' : ''}" data-v="${p}">${p}</button>`).join('')}</div></div>
        <div class="field full"><label>Observação (opcional)</label><input type="text" id="cvObs" value="${esc(o.obs || '')}" placeholder="Ex.: enviou pelo PAC dia 02/12"></div>
      </div>
      ${tracked ? `<label class="check"><input type="checkbox" id="cvBaixa" checked> Dar baixa das peças no estoque</label>` : ''}`,
      `<span></span><div style="display:flex;gap:10px"><button class="btn btn--outline" data-close>Cancelar</button><button class="btn btn--primary" id="cvOk">Confirmar venda</button></div>`, 'modal--sm');
    let pag = PAGTO[0];
    $('#cvPag', w).addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; pag = b.dataset.v; $$('#cvPag button', w).forEach(x => x.classList.toggle('active', x === b)); });
    $('#cvOk', w).addEventListener('click', e => busy(e.currentTarget, async () => {
      const baixa = !!($('#cvBaixa', w) && $('#cvBaixa', w).checked);
      let changes = [];
      if (baixa) await commit('D', 'Venda: baixa no estoque #' + (o.ref || o.id), () => { changes = moveStock(o.itens, -1); });
      await commit('G', 'Venda fechada #' + (o.ref || o.id), () => {
        const x = G.pedidos.find(y => y.id === o.id);
        Object.assign(x, { status: 'fechada', valorRecebido: round2(num($('#cvVal', w).value)), fechadaEm: $('#cvData', w).value || today(), pagamento: pag, obs: $('#cvObs', w).value.trim(), baixa: baixa && changes.length > 0, motivo: '' });
      });
      close(); renderTab();
      toast(changes.length ? 'Venda registrada ✦ Estoque atualizado.' : 'Venda registrada ✦');
    }));
  }
  function loseSale(o) {
    const { w, close } = modal('Não fechou', `
      <p class="hint" style="margin:0">Saber o motivo ajuda a melhorar preços, frete e estoque.</p>
      <div class="seg seg--wrap" id="lsMot">${MOTIVOS.map(m => `<button type="button" data-v="${m}">${m}</button>`).join('')}</div>
      <div class="field"><label>Observação (opcional)</label><input type="text" id="lsObs" value="${esc(o.obs || '')}"></div>`,
      `<span></span><div style="display:flex;gap:10px"><button class="btn btn--outline" data-close>Cancelar</button><button class="btn btn--primary" id="lsOk">Salvar</button></div>`, 'modal--sm');
    let mot = '';
    $('#lsMot', w).addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; mot = b.dataset.v; $$('#lsMot button', w).forEach(x => x.classList.toggle('active', x === b)); });
    $('#lsOk', w).addEventListener('click', e => busy(e.currentTarget, async () => {
      await commit('G', 'Pedido não fechou #' + (o.ref || o.id), () => {
        const x = G.pedidos.find(y => y.id === o.id);
        Object.assign(x, { status: 'perdida', motivo: mot, fechadaEm: today(), obs: $('#lsObs', w).value.trim() });
      });
      close(); renderTab(); savedToastG();
    }));
  }
  // lê a mensagem do pedido do WhatsApp (a mesma que o site monta)
  function parseWa(t) {
    const money = s => round2(Number(String(s).replace(/[^\d,]/g, '').replace(',', '.')) || 0);
    const o = { itens: [], cliente: {} };
    const ref = t.match(/#([A-Za-z0-9-]{4,})/); if (ref) o.ref = ref[1];
    const selOf = s => { const sel = {}; String(s || '').split('·').forEach(kv => { const i = kv.indexOf(':'); if (i > 0) sel[kv.slice(0, i).trim()] = kv.slice(i + 1).trim(); }); return sel; };
    for (const m of t.matchAll(/•\s*(\d+)\s*x\s+(.+?)\s+—\s+R\$\s*([\d.,]+)/g)) {
      let nome = m[2], sel = {};
      const ps = nome.match(/^(.*)\s+\((.+)\)$/);
      if (ps) { nome = ps[1]; sel = selOf(ps[2]); }
      const cod = nome.match(/\s*\[([\w-]+)\]/);
      if (cod) nome = nome.replace(cod[0], '');
      const p = (cod && D.products.find(x => x.code === cod[1])) || findProd(nome), qtd = +m[1] || 1;
      o.itens.push({ id: p ? p.id : '', nome: p ? p.name : nome.trim(), sel, qtd, preco: round2(money(m[3]) / qtd) });
    }
    if (!o.itens.length) {
      const m = t.match(/interesse no\s+\*?(.+?)\*?(?:\s*\[([\w-]+)\])?(?:\s*\(([^)]+)\))?(?:\s*—\s*(\d+)\s*unidades)?\s*—\s*(?:R\$\s*([\d.,]+)|valor a consultar)/i);
      if (m) { const p = (m[2] && D.products.find(x => x.code === m[2])) || findProd(m[1]); o.itens.push({ id: p ? p.id : '', nome: p ? p.name : m[1].trim(), sel: selOf(m[3]), qtd: +m[4] || 1, preco: money(m[5] || '') }); o.origem = 'produto'; }
    }
    const sub = t.match(/Subtotal:\s*R\$\s*([\d.,]+)/); if (sub) o.subtotal = money(sub[1]);
    const cup = t.match(/Cupom\s+(\S+)[^\n]*?R\$\s*([\d.,]+)/); if (cup) { o.cupom = cup[1]; o.desconto = money(cup[2]); }
    const ent = t.match(/Entrega:\s*(.+?)\s+—\s+(.+)$/m); if (ent) { o.freteNome = ent[1].replace(/\s*\(.*\)\s*$/, ''); o.frete = /R\$/.test(ent[2]) ? money(ent[2]) : 0; }
    const tot = t.match(/Total:\s*R\$\s*([\d.,]+)/); if (tot) o.total = money(tot[1]);
    const ep = t.split(/\*?Entrega para\*?/)[1];
    if (ep) {
      const lines = ep.trim().split('\n').map(s => s.trim()).filter(Boolean);
      const cl = lines.find(l => /\/[A-Z]{2}$/.test(l));
      if (cl) { const cm = cl.match(/(?:.*\s-\s)?(.+)\/([A-Z]{2})$/); if (cm) { o.cliente.cidade = cm[1].trim(); o.cliente.uf = cm[2]; } }
      if (lines[0] && !/\d/.test(lines[0])) o.cliente.nome = lines[0];
      const cep = ep.match(/CEP\s*([\d-]{8,9})/); if (cep) o.cliente.cep = cep[1];
    }
    if (o.origem !== 'produto') o.origem = o.itens.length ? 'checkout' : 'manual';
    return o;
  }
  function pasteOrder() {
    const { w, close } = modal('Colar pedido do WhatsApp', `
      <p class="hint" style="margin:0">No WhatsApp, toque e segure a mensagem do pedido, escolha <b>Copiar</b> e cole aqui. O painel preenche itens, valores e cliente.</p>
      <textarea id="paTxt" rows="9" placeholder="Olá! Quero finalizar meu pedido #2811-1530…"></textarea>`,
      `<span></span><div style="display:flex;gap:10px"><button class="btn btn--outline" data-close>Cancelar</button><button class="btn btn--primary" id="paOk">Ler pedido</button></div>`, 'modal--sm');
    $('#paTxt', w).focus();
    $('#paOk', w).addEventListener('click', () => {
      const t = $('#paTxt', w).value;
      if (!t.trim()) return toast('Cole a mensagem primeiro.');
      const o = parseWa(t);
      if (!o.itens.length) return toast('Não encontrei produtos na mensagem. Confira se copiou a mensagem inteira.');
      close();
      orderForm(null, o);
    });
  }
  function orderForm(order, prefill) {
    const isNew = !order;
    const o = clone(order || Object.assign({ id: 'M' + uid(), ref: '', data: new Date().toISOString(), origem: 'manual', itens: [], frete: 0, desconto: 0, cliente: {}, status: 'aguardando' }, prefill || {}));
    o.cliente = o.cliente || {};
    if (!o.itens.length) o.itens.push({ id: '', nome: '', sel: {}, qtd: 1, preco: 0 });
    const prodOpts = sel => `<option value="">Escolha a peça…</option>${D.products.map(p => `<option value="${esc(p.id)}" ${p.id === sel ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}`;
    const { w, close } = modal(isNew ? 'Novo pedido' : `Pedido <em>#${esc(o.ref || o.id)}</em>`, `
      <div class="grid-a">
        <div class="field"><label>Cliente</label><input type="text" id="ofNome" value="${esc(o.cliente.nome || '')}" placeholder="Nome"></div>
        <div class="field"><label>Cidade / UF</label><div style="display:flex;gap:8px"><input type="text" id="ofCid" value="${esc(o.cliente.cidade || '')}" placeholder="Goiânia"><input type="text" id="ofUf" value="${esc(o.cliente.uf || '')}" maxlength="2" placeholder="GO" style="width:70px"></div></div>
      </div>
      <div><div class="field"><label>Peças</label></div><div id="ofItens" class="oitems"></div><button type="button" class="mini" id="ofAdd" style="margin-top:10px">+ Adicionar peça</button></div>
      <div class="grid-a">
        <div class="field"><label>Frete (R$)</label><input type="text" inputmode="decimal" id="ofFrete" value="${mv(o.frete)}" placeholder="0,00"></div>
        <div class="field"><label>Desconto (R$)</label><input type="text" inputmode="decimal" id="ofDesc" value="${mv(o.desconto)}" placeholder="0,00"></div>
        ${isNew ? `<div class="field full"><label>Situação</label><div class="seg" id="ofSt"><button type="button" class="active" data-v="aguardando">Aguardando</button><button type="button" data-v="fechada">Venda fechada</button></div></div>` : ''}
        <div class="field full"><label>Observação</label><input type="text" id="ofObs" value="${esc(o.obs || '')}"></div>
      </div>
      <div class="ototal">Total <b id="ofTot"></b></div>`,
      `<div>${isNew ? '' : '<button class="btn btn--ghost" id="ofDel" style="color:#a3433e">Excluir pedido</button>'}</div><div style="display:flex;gap:10px"><button class="btn btn--outline" data-close>Cancelar</button><button class="btn btn--primary" id="ofOk">Salvar</button></div>`);
    let st = 'aguardando';
    const box = $('#ofItens', w);
    const sizes = id => { const p = prodById(id); const op = p && (p.options || [])[0]; return op ? op : null; };
    function drawItems() {
      box.innerHTML = o.itens.map((i, n) => {
        const op = sizes(i.id);
        return `<div class="oitem" data-n="${n}">
          <select data-k="id">${prodOpts(i.id)}${i.id || !i.nome ? '' : `<option value="" selected>${esc(i.nome)}</option>`}</select>
          ${op ? `<select data-k="size"><option value="">${esc(op.name)}</option>${op.values.map(v => `<option ${i.sel && i.sel[op.name] === v ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>` : '<span></span>'}
          <input type="number" min="1" step="1" data-k="qtd" value="${num(i.qtd) || 1}" aria-label="Quantidade">
          <input type="text" inputmode="decimal" data-k="preco" value="${mv(i.preco)}" aria-label="Preço unitário" placeholder="Preço">
          <button type="button" class="mini mini--icon mini--danger" data-rm aria-label="Remover">✕</button>
        </div>`;
      }).join('');
      total();
    }
    function total() {
      const sub = o.itens.reduce((t, i) => t + num(i.qtd) * num(i.preco), 0);
      o.subtotal = round2(sub);
      o.total = round2(sub - num($('#ofDesc', w).value) + num($('#ofFrete', w).value));
      $('#ofTot', w).textContent = brl(o.total);
    }
    drawItems();
    box.addEventListener('change', e => {
      const row = e.target.closest('[data-n]'); if (!row) return;
      const i = o.itens[+row.dataset.n], k = e.target.dataset.k;
      if (k === 'id') { const p = prodById(e.target.value); i.id = e.target.value; i.nome = p ? p.name : i.nome; i.preco = p ? p.price : i.preco; i.sel = {}; drawItems(); return; }
      if (k === 'size') { const op = sizes(i.id); i.sel = op && e.target.value ? { [op.name]: e.target.value } : {}; }
      if (k === 'qtd') i.qtd = Math.max(1, Math.round(num(e.target.value)));
      if (k === 'preco') i.preco = round2(num(e.target.value));
      total();
    });
    box.addEventListener('input', e => { if (e.target.dataset.k === 'qtd' || e.target.dataset.k === 'preco') { const i = o.itens[+e.target.closest('[data-n]').dataset.n]; i[e.target.dataset.k] = num(e.target.value); total(); } });
    box.addEventListener('click', e => { if (e.target.closest('[data-rm]')) { o.itens.splice(+e.target.closest('[data-n]').dataset.n, 1); drawItems(); } });
    $('#ofAdd', w).addEventListener('click', () => { o.itens.push({ id: '', nome: '', sel: {}, qtd: 1, preco: 0 }); drawItems(); });
    ['#ofFrete', '#ofDesc'].forEach(s => $(s, w).addEventListener('input', total));
    const stBox = $('#ofSt', w);
    if (stBox) stBox.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; st = b.dataset.v; $$('button', stBox).forEach(x => x.classList.toggle('active', x === b)); });
    const del = $('#ofDel', w);
    if (del) del.addEventListener('click', async () => {
      if (!confirm('Excluir este pedido? Isso não mexe no estoque.')) return;
      await busy(del, async () => { await commit('G', 'Pedido excluído #' + (o.ref || o.id), () => { G.pedidos = G.pedidos.filter(x => x.id !== o.id); }); close(); renderTab(); savedToastG(); });
    });
    $('#ofOk', w).addEventListener('click', e => busy(e.currentTarget, async () => {
      o.itens = o.itens.filter(i => i.id || i.nome).map(i => ({ id: i.id, nome: i.nome || (prodById(i.id) || {}).name || '', sel: i.sel || {}, qtd: Math.max(1, Math.round(num(i.qtd))), preco: round2(num(i.preco)) }));
      if (!o.itens.length) throw new Error('Escolha pelo menos uma peça.');
      o.cliente = { nome: $('#ofNome', w).value.trim(), cidade: $('#ofCid', w).value.trim(), uf: $('#ofUf', w).value.trim().toUpperCase(), cep: o.cliente.cep || '' };
      o.frete = round2(num($('#ofFrete', w).value)); o.desconto = round2(num($('#ofDesc', w).value)); o.obs = $('#ofObs', w).value.trim();
      total();
      if (!o.ref) o.ref = o.id;
      await commit('G', (isNew ? 'Novo pedido #' : 'Pedido editado #') + o.ref, () => {
        if (isNew) G.pedidos.unshift(o); else G.pedidos = G.pedidos.map(x => (x.id === o.id ? o : x));
      });
      close(); renderTab();
      if (isNew && st === 'fechada') closeSale(G.pedidos.find(x => x.id === o.id)); else savedToastG();
    }));
  }
  function tabPedidos(el) {
    if (needG(el)) return;
    const counts = { aguardando: 0, fechada: 0, perdida: 0 };
    G.pedidos.forEach(o => { counts[o.status] = (counts[o.status] || 0) + 1; });
    const connected = !!(D.settings.leadsUrl && G.config.leadsChave);
    el.innerHTML = `
      <div class="panel__head">
        <div><h2>Pedidos</h2><p>Quem chamou no WhatsApp pelo site. Marque se a venda fechou ou não.</p></div>
        <div class="head-actions">
          ${connected ? '<button class="btn btn--outline" id="pRefresh">↻ Atualizar</button>' : ''}
          <button class="btn btn--outline" id="pPaste">Colar do WhatsApp</button>
          <button class="btn btn--primary" id="pNew">+ Novo pedido</button>
        </div>
      </div>
      ${connected ? '' : `<div class="banner"><div><b>Receba os pedidos do site automaticamente</b><span>Ligue uma planilha gratuita do Google: cada vez que alguém chamar no WhatsApp pelo site, o pedido aparece aqui.</span></div><button class="btn btn--primary" id="pConnect">Ligar agora</button></div>`}
      <div class="chips-a">
        ${[['aguardando', 'Aguardando'], ['fechada', 'Fechadas'], ['perdida', 'Não fecharam'], ['todos', 'Todos']].map(([k, t]) => `<button data-f="${k}" class="${pedFiltro === k ? 'active' : ''}">${t}${k !== 'todos' && counts[k] ? ` <span>${counts[k]}</span>` : ''}</button>`).join('')}
        <input type="search" id="pBusca" placeholder="Buscar cliente, peça ou código" value="${esc(pedBusca)}">
      </div>
      <div class="olist" id="olist"></div>
      ${connected ? `<p class="hint" style="margin-top:20px">Recebimento automático ligado. <a href="#" id="pConnect" style="text-decoration:underline">Configurar</a></p>` : ''}`;
    const list = $('#olist', el);
    function draw() {
      const q = pedBusca.trim().toLowerCase();
      const items = G.pedidos.filter(o => (pedFiltro === 'todos' || o.status === pedFiltro) && (!q || JSON.stringify([o.ref, o.cliente, (o.itens || []).map(i => i.nome)]).toLowerCase().includes(q)));
      list.innerHTML = items.length ? items.map(orderCard).join('') : `<div class="empty"><h3>${pedFiltro === 'aguardando' ? 'Nenhum pedido esperando' : 'Nada por aqui'}</h3><p class="hint">${connected ? 'Os pedidos do site chegam sozinhos.' : 'Use “Colar do WhatsApp” ou “+ Novo pedido” para registrar uma venda.'}</p></div>`;
    }
    draw();
    $$('[data-f]', el).forEach(b => b.addEventListener('click', () => { pedFiltro = b.dataset.f; $$('[data-f]', el).forEach(x => x.classList.toggle('active', x === b)); draw(); }));
    $('#pBusca', el).addEventListener('input', e => { pedBusca = e.target.value; draw(); });
    $('#pNew', el).addEventListener('click', () => orderForm(null));
    $('#pPaste', el).addEventListener('click', pasteOrder);
    $$('#pConnect', el).forEach(b => b.addEventListener('click', e => { e.preventDefault(); connectLeads(); }));
    const rf = $('#pRefresh', el);
    if (rf) rf.addEventListener('click', () => busy(rf, () => importLeads(false)));
    bindOrderActions(el);
  }

  /* ---------------------------------------------------------- pedidos automáticos (planilha Google) */
  const leadToOrder = x => ({
    id: String(x.id).slice(0, 40), ref: String(x.ref || x.id).slice(0, 40),
    data: x.data || new Date(x.recebidoEm || Date.now()).toISOString(),
    origem: x.tipo === 'checkout' ? 'checkout' : 'produto',
    itens: (Array.isArray(x.itens) ? x.itens : []).slice(0, 30).map(i => ({ id: String(i.id || '').slice(0, 80), nome: String(i.nome || '').slice(0, 120), sel: i.sel && typeof i.sel === 'object' ? Object.fromEntries(Object.entries(i.sel).slice(0, 4).map(([k, v]) => [String(k).slice(0, 30), String(v).slice(0, 30)])) : {}, qtd: Math.max(1, Math.round(num(i.qtd)) || 1), preco: round2(num(i.preco)) })),
    subtotal: round2(num(x.subtotal)), desconto: round2(num(x.desconto)), cupom: String(x.cupom || '').slice(0, 30),
    frete: round2(num(x.frete)), freteNome: String(x.freteNome || '').slice(0, 60), total: round2(num(x.total)),
    cliente: { nome: String((x.cliente || {}).nome || '').slice(0, 80), cidade: String((x.cliente || {}).cidade || '').slice(0, 60), uf: String((x.cliente || {}).uf || '').slice(0, 2), cep: String((x.cliente || {}).cep || '').slice(0, 9) },
    status: 'aguardando'
  });
  const leadsUrlWith = (url, q) => url + (url.includes('?') ? '&' : '?') + q;
  async function fetchLeads(url, chave) {
    let r;
    try { r = await fetch(leadsUrlWith(url, 'chave=' + encodeURIComponent(chave) + '&t=' + Date.now()), { cache: 'no-store' }); }
    catch (e) { throw new Error('Não consegui falar com a planilha. Confira o endereço e se a implantação está como “Qualquer pessoa”.'); }
    const j = await r.json().catch(() => null);
    if (!j) throw new Error('A planilha não respondeu como esperado. Confira se colou o endereço do “App da Web”.');
    if (!j.ok) throw new Error(j.erro === 'chave' ? 'A chave da planilha não confere. Copie o código de novo e reimplante.' : 'A planilha respondeu com erro.');
    return j.pedidos || [];
  }
  let importing = false;
  async function importLeads(silent) {
    if (importing || !D || !G || !D.settings.leadsUrl || !G.config.leadsChave) return 0;
    importing = true;
    try {
      const rows = await fetchLeads(D.settings.leadsUrl, G.config.leadsChave);
      const have = new Set(G.pedidos.map(p => p.id));
      const novos = rows.filter(x => x && x.id && !have.has(String(x.id).slice(0, 40)) && x.tipo !== 'teste').map(leadToOrder);
      if (!novos.length) { if (!silent) toast('Nenhum pedido novo.'); return 0; }
      novos.sort((a, b) => new Date(b.data) - new Date(a.data));
      await commit('G', novos.length + ' pedido(s) novo(s) do site', () => { G.pedidos.unshift(...novos); });
      updateCount();
      if (!dirty && (tab === 'pedidos' || tab === 'resumo') && !$('.modal-wrap')) renderTab();
      toast(`✦ ${novos.length} pedido(s) novo(s) do site`);
      return novos.length;
    } catch (e) { if (!silent) toast(e.message); return 0; }
    finally { importing = false; }
  }
  setInterval(() => { if (document.visibilityState === 'visible') importLeads(true); }, 120000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') importLeads(true); });

  function scriptCode(chave) {
    return [
      '// Aconchego · recebe os pedidos do site e entrega ao painel',
      "const CHAVE = '" + chave + "';",
      '',
      'function doPost(e) {',
      '  const lock = LockService.getScriptLock();',
      '  lock.waitLock(10000);',
      '  try {',
      '    const d = JSON.parse(e.postData.contents);',
      "    if (!d || !d.id) return saida({ ok: false });",
      '    const aba = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];',
      "    if (aba.getLastRow() === 0) aba.appendRow(['Recebido em', 'Código', 'Tipo', 'Total', 'Dados']);",
      '    aba.appendRow([new Date(), String(d.ref || d.id).slice(0, 40), String(d.tipo || ""), Number(d.total) || 0, JSON.stringify(d).slice(0, 45000)]);',
      '    return saida({ ok: true });',
      '  } catch (err) {',
      '    return saida({ ok: false });',
      '  } finally {',
      '    lock.releaseLock();',
      '  }',
      '}',
      '',
      'function doGet(e) {',
      "  if (!e.parameter || e.parameter.chave !== CHAVE) return saida({ ok: false, erro: 'chave' });",
      '  const aba = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];',
      '  const linhas = aba.getDataRange().getValues().slice(1);',
      '  const pedidos = [];',
      '  linhas.slice(-500).forEach(function (l) {',
      '    try { const d = JSON.parse(l[4]); d.recebidoEm = new Date(l[0]).getTime(); pedidos.push(d); } catch (x) {}',
      '  });',
      '  return saida({ ok: true, pedidos: pedidos });',
      '}',
      '',
      'function saida(o) {',
      '  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);',
      '}'
    ].join('\n');
  }
  function connectLeads() {
    const chave = G.config.leadsChave || Array.from(crypto.getRandomValues(new Uint8Array(18)), b => b.toString(16).padStart(2, '0')).join('');
    const code = scriptCode(chave);
    const { w, close } = modal('Receber pedidos automaticamente', `
      <p class="hint" style="margin:0">Leva uns 5 minutos e é gratuito. Os pedidos ficam guardados numa planilha só sua no Google.</p>
      <ol class="steps">
        <li>Abra <a href="https://sheets.new" target="_blank" rel="noopener">sheets.new</a> (entre com o Google da loja) e dê o nome <b>Pedidos Aconchego</b>.</li>
        <li>No menu, vá em <b>Extensões › Apps Script</b>.</li>
        <li>Apague o que estiver lá, cole o código abaixo e clique em <b>Salvar</b> (ícone de disquete).
          <div class="codebox"><textarea readonly rows="6" id="lcCode">${esc(code)}</textarea><button type="button" class="mini" id="lcCopy">Copiar código</button></div></li>
        <li>Clique em <b>Implantar › Nova implantação</b>. Na engrenagem, escolha <b>App da Web</b>. Em <b>Executar como</b>: <i>Eu</i>. Em <b>Quem pode acessar</b>: <i>Qualquer pessoa</i>. Clique em <b>Implantar</b> e autorize com a sua conta.</li>
        <li>Copie o <b>URL do app da Web</b> e cole aqui:</li>
      </ol>
      <div class="field"><input type="url" id="lcUrl" placeholder="https://script.google.com/macros/s/…/exec" value="${esc(D.settings.leadsUrl || '')}"></div>`,
      `<div>${D.settings.leadsUrl ? '<button class="btn btn--ghost" id="lcOff" style="color:#a3433e">Desligar</button>' : ''}</div><div style="display:flex;gap:10px"><button class="btn btn--outline" data-close>Cancelar</button><button class="btn btn--primary" id="lcOk">Salvar e testar</button></div>`);
    $('#lcCopy', w).addEventListener('click', () => { const t = $('#lcCode', w); t.select(); (navigator.clipboard ? navigator.clipboard.writeText(code) : Promise.reject()).then(() => toast('Código copiado'), () => { document.execCommand('copy'); toast('Código copiado'); }); });
    $('#lcOk', w).addEventListener('click', e => busy(e.currentTarget, async () => {
      const url = $('#lcUrl', w).value.trim();
      if (!/^https:\/\/script\.google(usercontent)?\.com\/.+/.test(url) && !localStorage.getItem('ghApiBase')) throw new Error('O endereço deve começar com https://script.google.com/macros/s/');
      await fetchLeads(url, chave); // testa antes de salvar
      if (G.config.leadsChave !== chave) await commit('G', 'Recebimento automático de pedidos', () => { G.config.leadsChave = chave; });
      if (D.settings.leadsUrl !== url) await commit('D', 'Recebimento automático de pedidos', () => { D.settings.leadsUrl = url; });
      close(); renderTab();
      toast('Ligado ✦ Os pedidos do site vão aparecer aqui. O site atualiza em 1 minuto.');
      importLeads(true);
    }));
    const off = $('#lcOff', w);
    if (off) off.addEventListener('click', () => busy(off, async () => {
      if (!confirm('Desligar o recebimento automático? Os pedidos já recebidos continuam aqui.')) return;
      await commit('D', 'Recebimento automático desligado', () => { D.settings.leadsUrl = ''; });
      close(); renderTab(); savedToast();
    }));
  }

  /* ---------------------------------------------------------- estoque */
  function tabEstoque(el) {
    const draft = {};
    D.products.forEach(p => { draft[p.id] = { track: !!p.trackStock, stock: Object.assign({}, p.stock || {}) }; });
    const invTotal = G ? G.entradas.reduce((t, x) => t + num(x.total), 0) : 0;
    el.innerHTML = `
      <div class="panel__head">
        <div><h2>Estoque</h2><p>Quantas peças você tem de cada estampa e tamanho. Ao chegar a zero, o tamanho aparece esgotado no site.</p></div>
        ${G ? '<button class="btn btn--primary" id="eEntrada">+ Entrada de estoque</button>' : ''}
      </div>
      <div class="stats stats--3">
        <div class="stat stat--verde"><span>Peças em estoque</span><b>${stockPieces()}</b><small>${D.products.filter(p => p.trackStock).length} produto(s) controlado(s)</small></div>
        <div class="stat"><span>Valor em estoque</span><b>${G ? brl(stockValue()) : '—'}</b><small>a preço de custo</small></div>
        <div class="stat"><span>Investido em compras</span><b>${G ? brl(invTotal) : '—'}</b><small>todas as entradas</small></div>
      </div>
      <div class="slist" id="slist"></div>
      <div class="savebar"><button class="btn btn--primary" id="eSave">Salvar estoque</button></div>
      ${G ? `<div class="card-a" style="margin-top:28px"><h3>Compras de estoque (investimentos)</h3>
        ${G.entradas.length ? `<div class="tlist">${G.entradas.slice().sort((a, b) => String(b.data).localeCompare(a.data)).map(x => `
          <div class="trow" data-eid="${esc(x.id)}"><span class="trow__date">${fmtDate(x.data)}</span><span class="trow__main">${esc(x.produtoNome)}<small>${Object.entries(x.itens || {}).map(([k, q]) => `${esc(keyLabel(k))}: ${q}`).join(' · ')}${x.fornecedor ? ' · ' + esc(x.fornecedor) : ''} · ${brl(x.custoUnit)}/peça</small></span><b>${brl(x.total)}</b><button class="mini mini--icon mini--danger" data-edel aria-label="Excluir">✕</button></div>`).join('')}</div>`
          : '<p class="hint">Registre aqui cada compra de peças: o estoque aumenta e o valor investido entra no resumo.</p>'}
      </div>` : ''}`;
    const list = $('#slist', el);
    function draw() {
      list.innerHTML = D.products.map(p => {
        const dr = draft[p.id];
        if (!dr.track) return `<div class="srow srow--off" data-pid="${esc(p.id)}"><img src="${esc(imgSrc((p.images || [])[0]))}" alt=""><div class="srow__name">${esc(p.name)}<small>Estoque não controlado</small></div><button class="mini" data-track>Controlar estoque</button></div>`;
        const keys = stockKeys(p);
        const tot = keys.reduce((t, k) => t + (Number(dr.stock[k]) || 0), 0);
        return `<div class="srow ${tot === 0 ? 'srow--zero' : ''}" data-pid="${esc(p.id)}">
          <img src="${esc(imgSrc((p.images || [])[0]))}" alt="">
          <div class="srow__name">${esc(p.name)}<small>${tot} peça(s)${G && costOf(p.id) ? ' · custo ' + brl(costOf(p.id)) : ''}</small></div>
          <div class="srow__sizes">${keys.map(k => { const q = Number(dr.stock[k]) || 0; return `<div class="stepper ${q === 0 ? 'zero' : q <= 1 ? 'low' : ''}" data-k="${esc(k)}"><span>${esc(keyLabel(k))}</span><button type="button" data-d="-1" aria-label="Menos">−</button><b>${q}</b><button type="button" data-d="1" aria-label="Mais">+</button></div>`; }).join('')}</div>
        </div>`;
      }).join('') || '<div class="empty"><h3>Nenhum produto cadastrado</h3></div>';
    }
    draw();
    list.addEventListener('click', e => {
      const row = e.target.closest('[data-pid]'); if (!row) return;
      const dr = draft[row.dataset.pid];
      if (e.target.closest('[data-track]')) { dr.track = true; dirty = true; return draw(); }
      const b = e.target.closest('[data-d]'); if (!b) return;
      const k = b.closest('[data-k]').dataset.k;
      dr.stock[k] = Math.max(0, (Number(dr.stock[k]) || 0) + Number(b.dataset.d));
      dirty = true; draw();
    });
    $('#eSave', el).addEventListener('click', e => busy(e.currentTarget, async () => {
      await commit('D', 'Estoque atualizado', () => {
        D.products.forEach(p => {
          const dr = draft[p.id];
          p.trackStock = dr.track;
          if (dr.track) { const s = {}; stockKeys(p).forEach(k => { s[k] = Math.max(0, Number(dr.stock[k]) || 0); }); p.stock = s; }
        });
      });
      dirty = false; savedToast(); renderTab();
    }));
    const ent = $('#eEntrada', el);
    if (ent) ent.addEventListener('click', () => { if (dirty && !confirm('Salve o estoque antes. Continuar sem salvar?')) return; entradaForm(); });
    el.addEventListener('click', async e => {
      const b = e.target.closest('[data-edel]'); if (!b) return;
      const x = G.entradas.find(y => y.id === b.closest('[data-eid]').dataset.eid);
      const r = await ask({ title: 'Excluir compra', html: `<p>${esc(x.produtoNome)} · ${brl(x.total)}</p>`, buttons: [{ label: 'Excluir e tirar as peças do estoque', value: 'tirar', cls: 'btn--primary' }, { label: 'Só excluir o registro', value: 'so' }] });
      if (!r) return;
      await busy(b, async () => {
        if (r === 'tirar') await commit('D', 'Estoque: compra excluída', () => { const p = prodById(x.produtoId); if (p && p.trackStock) Object.entries(x.itens || {}).forEach(([k, q]) => { if (k in p.stock) p.stock[k] = Math.max(0, (Number(p.stock[k]) || 0) - q); }); });
        await commit('G', 'Compra de estoque excluída', () => { G.entradas = G.entradas.filter(y => y.id !== x.id); });
        renderTab(); savedToastG();
      });
    });
  }
  function entradaForm() {
    const { w, close } = modal('Entrada de estoque', `
      <p class="hint" style="margin:0">Registre uma compra de peças. O estoque aumenta e o valor entra como investimento.</p>
      <div class="grid-a">
        <div class="field full"><label>Produto</label><select id="enProd"><option value="">Escolha…</option>${D.products.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select></div>
        <div class="field full" id="enQtys"></div>
        <div class="field"><label>Custo por peça (R$)</label><input type="text" inputmode="decimal" id="enCusto" placeholder="0,00"></div>
        <div class="field"><label>Data</label><input type="date" id="enData" value="${today()}"></div>
        <div class="field full"><label>Fornecedor (opcional)</label><input type="text" id="enForn"></div>
      </div>
      <div class="ototal">Total investido <b id="enTot">${brl(0)}</b></div>`,
      `<span></span><div style="display:flex;gap:10px"><button class="btn btn--outline" data-close>Cancelar</button><button class="btn btn--primary" id="enOk">Registrar compra</button></div>`, 'modal--sm');
    const qtys = {};
    const tot = () => { const n = Object.values(qtys).reduce((t, q) => t + q, 0); $('#enTot', w).textContent = brl(n * num($('#enCusto', w).value)) + (n ? ` (${n} peças)` : ''); };
    $('#enProd', w).addEventListener('change', e => {
      const p = prodById(e.target.value);
      Object.keys(qtys).forEach(k => delete qtys[k]);
      $('#enQtys', w).innerHTML = p ? `<label>Quantidade${stockKeys(p)[0] === '_' ? '' : ' por tamanho'}</label><div class="stock-inputs">${stockKeys(p).map(k => `<label class="stock-in"><span>${esc(keyLabel(k))}</span><input type="number" min="0" step="1" inputmode="numeric" data-q="${esc(k)}" value="0"></label>`).join('')}</div>` : '';
      if (p && costOf(p.id)) $('#enCusto', w).value = mv(costOf(p.id));
      tot();
    });
    w.addEventListener('input', e => { if (e.target.dataset.q != null) { qtys[e.target.dataset.q] = Math.max(0, Math.round(num(e.target.value))); } tot(); });
    $('#enOk', w).addEventListener('click', e => busy(e.currentTarget, async () => {
      const p = prodById($('#enProd', w).value);
      if (!p) throw new Error('Escolha o produto.');
      const itens = Object.fromEntries(Object.entries(qtys).filter(([, q]) => q > 0));
      const n = Object.values(itens).reduce((t, q) => t + q, 0);
      if (!n) throw new Error('Informe a quantidade.');
      const custo = round2(num($('#enCusto', w).value));
      await commit('D', 'Entrada de estoque: ' + p.name, () => {
        const x = prodById(p.id);
        if (!x.trackStock) { x.trackStock = true; x.stock = {}; stockKeys(x).forEach(k => { x.stock[k] = 0; }); }
        Object.entries(itens).forEach(([k, q]) => { x.stock[k] = (Number(x.stock[k]) || 0) + q; });
      });
      await commit('G', 'Compra de estoque: ' + p.name, () => {
        G.entradas.push({ id: uid(), data: $('#enData', w).value || today(), produtoId: p.id, produtoNome: p.name, itens, qtd: n, custoUnit: custo, total: round2(custo * n), fornecedor: $('#enForn', w).value.trim() });
        if (custo) G.custos[p.id] = custo;
      });
      close(); renderTab(); toast('Compra registrada ✦ Estoque atualizado.');
    }));
  }

  /* ---------------------------------------------------------- promoções */
  function tabPromo(el) {
    const ativas = D.products.filter(p => p.oldPrice > p.price);
    el.innerHTML = `
      <div class="panel__head"><div><h2>Promoções</h2><p>O site mostra “de R$ X por R$ Y” e o selo de desconto. No desconto em %, o preço é arredondado para terminar em ,90.</p></div></div>
      <div class="card-a">
        <h3>Criar promoção</h3>
        <div class="promo-form">
          <div class="field"><label>Em quê</label><select id="prAlvo"><optgroup label="Produto">${D.products.map(p => `<option value="p:${esc(p.id)}">${esc(p.name)} · ${brl(p.oldPrice > p.price ? p.oldPrice : p.price)}</option>`).join('')}</optgroup><optgroup label="Coleção inteira">${D.categories.map(c => `<option value="c:${esc(c.slug)}">${esc(c.name)}</option>`).join('')}</optgroup></select></div>
          <div class="field"><label>Tipo</label><div class="seg" id="prTipo"><button type="button" class="active" data-v="pct">% de desconto</button><button type="button" data-v="valor">Preço final</button></div></div>
          <div class="field"><label id="prLbl">Desconto (%)</label><input type="text" id="prVal" inputmode="decimal" placeholder="10"></div>
          <button class="btn btn--primary" id="prOk">Aplicar</button>
        </div>
        <div id="prPrev" class="hint"></div>
      </div>
      <div class="card-a">
        <h3>Promoções ativas ${ativas.length ? `<span class="count">${ativas.length}</span>` : ''}</h3>
        ${ativas.length ? `<div class="tlist">${ativas.map(p => `<div class="trow" data-pid="${esc(p.id)}"><img src="${esc(imgSrc((p.images || [])[0]))}" alt=""><span class="trow__main">${esc(p.name)}<small><s>${brl(p.oldPrice)}</s> por <b>${brl(p.price)}</b></small></span><span class="pill pill--promo">-${Math.round((1 - p.price / p.oldPrice) * 100)}%</span><button class="mini" data-end>Encerrar</button></div>`).join('')}</div>
          ${ativas.length > 1 ? '<button class="btn btn--ghost" id="prEndAll" style="margin-top:12px">Encerrar todas</button>' : ''}`
          : '<p class="hint">Nenhuma promoção no momento.</p>'}
      </div>`;
    let tipo = 'pct';
    const targets = () => { const v = $('#prAlvo', el).value; return v.startsWith('c:') ? D.products.filter(p => p.category === v.slice(2)) : D.products.filter(p => p.id === v.slice(2)); };
    // no desconto em %, o preço termina em ,90 (ex.: 215,91 vira 215,90)
    const r90 = v => { const f = Math.floor(v) + 0.9; return round2(f <= v + 1e-9 ? f : f - 1); };
    const calc = p => { const base = p.oldPrice > p.price ? p.oldPrice : p.price; const v = num($('#prVal', el).value); return { base, novo: tipo === 'pct' ? r90(base * (1 - v / 100)) : round2(v) }; };
    const prev = () => {
      const v = num($('#prVal', el).value);
      if (!v) { $('#prPrev', el).innerHTML = ''; return; }
      const t = targets();
      $('#prPrev', el).innerHTML = t.slice(0, 4).map(p => { const c = calc(p); return c.novo > 0 && c.novo < c.base ? `${esc(p.name)}: <s>${brl(c.base)}</s> por <b>${brl(c.novo)}</b>` : `${esc(p.name)}: preço inválido`; }).join('<br>') + (t.length > 4 ? `<br>e mais ${t.length - 4} produto(s)` : '');
    };
    $('#prTipo', el).addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; tipo = b.dataset.v; $$('#prTipo button', el).forEach(x => x.classList.toggle('active', x === b)); $('#prLbl', el).textContent = tipo === 'pct' ? 'Desconto (%)' : 'Novo preço (R$)'; prev(); });
    ['#prVal', '#prAlvo'].forEach(s => $(s, el).addEventListener(s === '#prAlvo' ? 'change' : 'input', prev));
    $('#prOk', el).addEventListener('click', e => busy(e.currentTarget, async () => {
      const t = targets().filter(p => { const c = calc(p); return c.novo > 0 && c.novo < c.base; });
      if (!t.length) throw new Error(tipo === 'pct' ? 'Informe um desconto entre 1 e 99%.' : 'O preço final precisa ser menor que o preço atual.');
      await commit('D', 'Promoção: ' + t.map(p => p.name).join(', ').slice(0, 120), () => {
        t.forEach(p => { const c = calc(p); const x = prodById(p.id); x.oldPrice = c.base; x.price = c.novo; });
      });
      savedToast(); renderTab();
    }));
    const end = async ids => commit('D', 'Promoção encerrada', () => { ids.forEach(id => { const x = prodById(id); if (x && x.oldPrice > x.price) { x.price = x.oldPrice; x.oldPrice = 0; } }); });
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-end]');
      if (b) busy(b, async () => { await end([b.closest('[data-pid]').dataset.pid]); savedToast(); renderTab(); });
    });
    const all = $('#prEndAll', el);
    if (all) all.addEventListener('click', () => { if (confirm('Encerrar todas as promoções? Os preços voltam ao valor “de”.')) busy(all, async () => { await end(ativas.map(p => p.id)); savedToast(); renderTab(); }); });
  }

  /* ---------------------------------------------------------- despesas */
  let despMes = today().slice(0, 7);
  function tabDespesas(el) {
    if (needG(el)) return;
    const doMes = G.despesas.filter(x => String(x.data).slice(0, 7) === despMes).sort((a, b) => String(b.data).localeCompare(a.data));
    const total = doMes.reduce((t, x) => t + num(x.valor), 0);
    const porCat = {};
    doMes.forEach(x => { porCat[x.categoria] = (porCat[x.categoria] || 0) + num(x.valor); });
    const max = Math.max(1, ...Object.values(porCat));
    let editId = '';
    el.innerHTML = `
      <div class="panel__head"><div><h2>Despesas</h2><p>Gastos do dia a dia da loja. Compras de peças ficam em <a href="#" data-goto="estoque" style="text-decoration:underline">Estoque</a>, como investimento.</p></div></div>
      <div class="card-a">
        <h3 id="dTitle">Nova despesa</h3>
        <form class="desp-form" id="dForm">
          <div class="field"><label>Data</label><input type="date" id="dData" value="${today()}" required></div>
          <div class="field"><label>Descrição</label><input type="text" id="dDesc" placeholder="Ex.: Caixas e papel de seda" required></div>
          <div class="field"><label>Categoria</label><select id="dCat">${DESP_CATS.map(c => `<option>${c}</option>`).join('')}</select></div>
          <div class="field"><label>Valor (R$)</label><input type="text" id="dVal" inputmode="decimal" placeholder="0,00" required></div>
          <button class="btn btn--primary" type="submit" id="dOk">Adicionar</button>
        </form>
      </div>
      <div class="card-a">
        <div class="row-between"><h3>Gastos de <input type="month" id="dMes" value="${despMes}" class="select-sm"></h3><b class="big">${brl(total)}</b></div>
        ${Object.keys(porCat).length ? `<div class="bars">${Object.entries(porCat).sort((a, b) => b[1] - a[1]).map(([c, v]) => `<div class="bar"><span>${esc(c)}</span><i style="width:${Math.round(v / max * 100)}%"></i><b>${brl(v)}</b></div>`).join('')}</div>` : ''}
        ${doMes.length ? `<div class="tlist">${doMes.map(x => `<div class="trow" data-did="${esc(x.id)}"><span class="trow__date">${fmtDate(x.data)}</span><span class="trow__main">${esc(x.descricao)}<small>${esc(x.categoria)}</small></span><b>${brl(x.valor)}</b><button class="mini mini--icon" data-dedit aria-label="Editar">✎</button><button class="mini mini--icon mini--danger" data-ddel aria-label="Excluir">✕</button></div>`).join('')}</div>` : '<p class="hint">Nenhuma despesa neste mês.</p>'}
      </div>`;
    $('#dMes', el).addEventListener('change', e => { despMes = e.target.value || today().slice(0, 7); renderTab(); });
    el.addEventListener('click', e => { const a = e.target.closest('[data-goto]'); if (a) { e.preventDefault(); go(a.dataset.goto); } });
    $('#dForm', el).addEventListener('submit', e => {
      e.preventDefault();
      busy($('#dOk', el), async () => {
        const x = { id: editId || uid(), data: $('#dData', el).value || today(), descricao: $('#dDesc', el).value.trim(), categoria: $('#dCat', el).value, valor: round2(num($('#dVal', el).value)) };
        if (!x.descricao || !(x.valor > 0)) throw new Error('Preencha a descrição e o valor.');
        await commit('G', (editId ? 'Despesa editada: ' : 'Despesa: ') + x.descricao, () => { if (editId) G.despesas = G.despesas.map(y => (y.id === editId ? x : y)); else G.despesas.push(x); });
        despMes = x.data.slice(0, 7);
        renderTab(); savedToastG();
      });
    });
    el.addEventListener('click', async e => {
      const row = e.target.closest('[data-did]'); if (!row) return;
      const x = G.despesas.find(y => y.id === row.dataset.did);
      if (e.target.closest('[data-dedit]')) {
        editId = x.id;
        $('#dData', el).value = x.data; $('#dDesc', el).value = x.descricao; $('#dCat', el).value = x.categoria; $('#dVal', el).value = mv(x.valor);
        $('#dTitle', el).textContent = 'Editar despesa'; $('#dOk', el).textContent = 'Salvar';
        $('#dForm', el).scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      const del = e.target.closest('[data-ddel]');
      if (del && confirm(`Excluir “${x.descricao}”?`)) busy(del, async () => { await commit('G', 'Despesa excluída: ' + x.descricao, () => { G.despesas = G.despesas.filter(y => y.id !== x.id); }); renderTab(); savedToastG(); });
    });
  }

  /* ---------------------------------------------------------- acesso */
  function tabAccess(el) {
    el.innerHTML = `
      <div class="panel__head"><div><h2>Acesso</h2><p>Quem entra na área interna e com qual senha.</p></div></div>
      <div class="card-a" style="max-width:720px">
        <h3>Usuários</h3>
        <div class="tlist">${ACC.users.map(u => `<div class="trow" data-u="${esc(u.user)}"><span class="trow__main">${esc(u.user)}${u.user.toLowerCase() === String(user).toLowerCase() ? ' <span class="pill">você</span>' : ''}<small>senha atualizada em ${fmtDate(u.atualizadoEm)}</small></span>${u.user.toLowerCase() === String(user).toLowerCase() || ACC.users.length < 2 ? '' : '<button class="mini mini--danger" data-urm>Remover</button>'}</div>`).join('') || '<p class="hint">Nenhum usuário.</p>'}</div>
      </div>
      <div class="cols">
        <div class="card-a"><h3>Trocar minha senha</h3>
          <form class="form-stack" id="fPw">
            <div class="field"><label>Nova senha</label><input type="password" id="pw1" autocomplete="new-password" required></div>
            <div class="field"><label>Repita a nova senha</label><input type="password" id="pw2" autocomplete="new-password" required><small>Mínimo de 10 caracteres.</small></div>
            <button class="btn btn--primary" type="submit">Trocar senha</button>
          </form>
        </div>
        <div class="card-a"><h3>Adicionar usuário</h3>
          <form class="form-stack" id="fNew">
            <div class="field"><label>Usuário</label><input type="text" id="nu" autocapitalize="none" spellcheck="false" required></div>
            <div class="field"><label>Senha</label><input type="password" id="np1" autocomplete="new-password" required></div>
            <div class="field"><label>Repita a senha</label><input type="password" id="np2" autocomplete="new-password" required></div>
            <button class="btn btn--outline" type="submit">Adicionar</button>
          </form>
        </div>
      </div>
      <div class="card-a" style="max-width:720px"><h3>Chave do GitHub</h3>
        <p class="hint">É ela que deixa o painel salvar as alterações. Fica guardada trancada com a senha de cada usuário. Se ela vencer, crie outra no GitHub e abra o endereço da área interna com <b>#primeiro-acesso</b> no final.</p>
        <p class="hint">Loja: <b>${GH.owner}/${GH.repo}</b> · Gestão (privada): <b>${GH.owner}/${GG.repo}</b> ${G ? '✓' : '<span class="neg">sem acesso</span>'}</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap"><a class="btn btn--outline" href="https://github.com/settings/personal-access-tokens" target="_blank" rel="noopener">Minhas chaves no GitHub</a><button class="btn btn--primary" data-logout>Sair deste aparelho</button></div>
      </div>`;
    $$('[data-logout]', el).forEach(b => b.addEventListener('click', askLogout));
    const relock = async (u, pw) => { const entry = await lockToken(u, pw, token); ACC.users = ACC.users.filter(x => x.user.toLowerCase() !== u.toLowerCase()).concat(entry); };
    $('#fPw', el).addEventListener('submit', e => {
      e.preventDefault();
      busy(e.submitter || $('#fPw button', el), async () => {
        const bad = checkPassword($('#pw1', el).value, $('#pw2', el).value, user);
        if (bad) throw new Error(bad);
        const before = clone(ACC);
        await relock(user, $('#pw1', el).value);
        try { await saveAccess('Senha alterada: ' + user); } catch (err) { ACC = before; throw err; }
        toast('Senha trocada ✦ Vale em todos os aparelhos em cerca de 1 minuto.');
        renderTab();
      });
    });
    $('#fNew', el).addEventListener('submit', e => {
      e.preventDefault();
      busy(e.submitter || $('#fNew button', el), async () => {
        const u = $('#nu', el).value.trim();
        if (!/^[a-zA-Z0-9._-]{3,30}$/.test(u)) throw new Error('Usuário: de 3 a 30 letras ou números, sem espaços.');
        if (findUser(u)) throw new Error('Esse usuário já existe.');
        const bad = checkPassword($('#np1', el).value, $('#np2', el).value, u);
        if (bad) throw new Error(bad);
        const before = clone(ACC);
        await relock(u, $('#np1', el).value);
        try { await saveAccess('Novo usuário do painel: ' + u); } catch (err) { ACC = before; throw err; }
        toast('Usuário criado ✦'); renderTab();
      });
    });
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-urm]'); if (!b) return;
      const u = b.closest('[data-u]').dataset.u;
      if (!confirm(`Remover o acesso de ${u}?`)) return;
      busy(b, async () => {
        const before = clone(ACC);
        ACC.users = ACC.users.filter(x => x.user !== u);
        try { await saveAccess('Usuário removido: ' + u); } catch (err) { ACC = before; throw err; }
        toast('Acesso removido.'); renderTab();
      });
    });
  }

  /* ---------------------------------------------------------- início */
  if (token) {
    root.innerHTML = '<div class="loading"><span class="spinner"></span></div>';
    load().then(() => importLeads(true)).catch(e => { if (e.status !== 401) renderLogin(e.message); });
  } else renderLogin();
})();
