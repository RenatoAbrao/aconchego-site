'use strict';
/*
 * Servidor da loja (Node.js puro, sem dependências).
 *   Loja:   http://localhost:3000
 *   Painel: http://localhost:3000/admin
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { seed, defaultSettings } = require('./seed');

const PORT = Number(process.env.PORT) || 3000;
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');
const DATA_DIR = path.join(ROOT, 'data');
const UPLOADS_DIR = path.join(ROOT, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const DEFAULT_PASSWORD = 'pijamas123';

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8'
};

/* ------------------------------------------------------------------ banco */

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

let db;

function isObj(v) { return v && typeof v === 'object' && !Array.isArray(v); }
function fillDefaults(target, defaults) {
  for (const k of Object.keys(defaults)) {
    if (target[k] === undefined) target[k] = defaults[k];
    else if (isObj(defaults[k]) && isObj(target[k])) fillDefaults(target[k], defaults[k]);
  }
  return target;
}

function loadDb() {
  if (fs.existsSync(DB_FILE)) {
    db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8').replace(/^﻿/, ''));
  } else {
    db = seed();
  }
  db.settings = fillDefaults(db.settings || {}, defaultSettings());
  db.categories = db.categories || [];
  db.products = db.products || [];
  db.orders = db.orders || [];
  db.nextOrder = db.nextOrder || 1001;
  if (!db.auth) db.auth = { password: hashPassword(DEFAULT_PASSWORD), secret: crypto.randomBytes(32).toString('hex') };
  saveDb();
}

function saveDb() {
  const tmp = DB_FILE + '.tmp';
  const json = JSON.stringify(db, null, 2);
  try {
    fs.writeFileSync(tmp, json);
    fs.renameSync(tmp, DB_FILE);
  } catch (e) {
    // OneDrive às vezes bloqueia o rename; grava direto.
    fs.writeFileSync(DB_FILE, json);
  }
}

/* ------------------------------------------------------------ autenticação */

function hashPassword(pw, salt = crypto.randomBytes(16).toString('hex')) {
  return salt + ':' + crypto.scryptSync(String(pw), salt, 64).toString('hex');
}
function checkPassword(pw, stored) {
  const [salt, hash] = String(stored).split(':');
  if (!salt || !hash) return false;
  const a = crypto.scryptSync(String(pw), salt, 64);
  const b = Buffer.from(hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function makeToken() {
  const exp = Date.now() + 7 * 24 * 3600 * 1000;
  const sig = crypto.createHmac('sha256', db.auth.secret).update(String(exp)).digest('hex');
  return exp + '.' + sig;
}
function validToken(token) {
  const [exp, sig] = String(token || '').split('.');
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  const good = crypto.createHmac('sha256', db.auth.secret).update(exp).digest('hex');
  return good.length === sig.length && crypto.timingSafeEqual(Buffer.from(good), Buffer.from(sig));
}
const loginAttempts = new Map();
function tooManyAttempts(ip) {
  const now = Date.now();
  const rec = loginAttempts.get(ip) || { n: 0, t: now };
  if (now - rec.t > 15 * 60 * 1000) { rec.n = 0; rec.t = now; }
  rec.n++;
  loginAttempts.set(ip, rec);
  return rec.n > 10;
}

/* --------------------------------------------------------------- helpers */

function send(res, status, body, headers = {}) {
  res.writeHead(status, Object.assign({ 'Cache-Control': 'no-store' }, headers));
  res.end(body);
}
function sendJson(res, status, data) {
  send(res, status, JSON.stringify(data), { 'Content-Type': 'application/json; charset=utf-8' });
}
class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

function readBody(req, limit = 20 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', c => {
      size += c.length;
      if (size > limit) { reject(new HttpError(413, 'Arquivo muito grande')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch (e) { reject(new HttpError(400, 'JSON inválido')); }
    });
    req.on('error', reject);
  });
}

const brl = n => Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const onlyDigits = s => String(s || '').replace(/\D/g, '');
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const round2 = n => Math.round(Number(n) * 100) / 100;
const str = (v, max = 5000) => String(v == null ? '' : v).slice(0, max);
const num = v => { const n = Number(String(v).replace(',', '.')); return Number.isFinite(n) ? n : 0; };

function slugify(s) {
  return norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'produto';
}
function uniqueId(base, list) {
  let id = slugify(base), i = 2;
  const ids = new Set(list.map(x => x.id || x.slug));
  while (ids.has(id)) id = slugify(base) + '-' + i++;
  return id;
}

function publicSettings() {
  const s = JSON.parse(JSON.stringify(db.settings));
  delete s.correios;
  delete s.shippingTable;
  delete s.package;
  delete s.originCep;
  return s;
}

/* ----------------------------------------------------------------- frete */

const UF_REGION = {
  GO: 'GO', DF: 'CO', MT: 'CO', MS: 'CO',
  SP: 'SE', RJ: 'SE', MG: 'SE', ES: 'SE',
  PR: 'S', SC: 'S', RS: 'S',
  BA: 'NE', SE: 'NE', AL: 'NE', PE: 'NE', PB: 'NE', RN: 'NE', CE: 'NE', PI: 'NE', MA: 'NE',
  PA: 'N', AM: 'N', AP: 'N', RR: 'N', RO: 'N', AC: 'N', TO: 'N'
};
// Faixas de CEP por estado (usadas se o ViaCEP estiver fora do ar).
const CEP_RANGES = [
  [1000, 19999, 'SP'], [20000, 28999, 'RJ'], [29000, 29999, 'ES'], [30000, 39999, 'MG'],
  [40000, 48999, 'BA'], [49000, 49999, 'SE'], [50000, 56999, 'PE'], [57000, 57999, 'AL'],
  [58000, 58999, 'PB'], [59000, 59999, 'RN'], [60000, 63999, 'CE'], [64000, 64999, 'PI'],
  [65000, 65999, 'MA'], [66000, 68899, 'PA'], [68900, 68999, 'AP'], [69000, 69299, 'AM'],
  [69300, 69399, 'RR'], [69400, 69899, 'AM'], [69900, 69999, 'AC'], [70000, 72799, 'DF'],
  [72800, 72999, 'GO'], [73000, 73699, 'DF'], [73700, 76799, 'GO'], [76800, 76999, 'RO'],
  [77000, 77999, 'TO'], [78000, 78899, 'MT'], [79000, 79999, 'MS'], [80000, 87999, 'PR'],
  [88000, 89999, 'SC'], [90000, 99999, 'RS']
];
function ufFromCep(cep) {
  const n = Number(cep.slice(0, 5));
  const r = CEP_RANGES.find(([a, b]) => n >= a && n <= b);
  return r ? r[2] : '';
}

const cepCache = new Map();
async function lookupCep(cep) {
  if (cepCache.has(cep)) return cepCache.get(cep);
  try {
    const r = await fetch(`https://viacep.com.br/ws/${cep}/json/`, { signal: AbortSignal.timeout(6000) });
    const j = await r.json();
    if (j.erro) throw new HttpError(404, 'CEP não encontrado. Confira os números.');
    const addr = { cep, street: j.logradouro || '', neighborhood: j.bairro || '', city: j.localidade || '', uf: j.uf || '' };
    cepCache.set(cep, addr);
    return addr;
  } catch (e) {
    if (e instanceof HttpError) throw e;
    const uf = ufFromCep(cep);
    if (!uf) throw new HttpError(404, 'CEP inválido.');
    return { cep, street: '', neighborhood: '', city: '', uf, offline: true };
  }
}

let correiosAuth = null;
async function correiosToken(c) {
  if (correiosAuth && correiosAuth.exp > Date.now() + 60000) return correiosAuth.token;
  const basic = Buffer.from(`${c.usuario}:${c.codigoAcesso}`).toString('base64');
  const r = await fetch('https://api.correios.com.br/token/v1/autentica/cartaopostagem', {
    method: 'POST',
    headers: { Authorization: 'Basic ' + basic, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ numero: c.cartaoPostagem }),
    signal: AbortSignal.timeout(8000)
  });
  if (!r.ok) throw new Error('Correios token ' + r.status);
  const j = await r.json();
  correiosAuth = { token: j.token, exp: j.expiraEm ? Date.parse(j.expiraEm) : Date.now() + 3600000 };
  return correiosAuth.token;
}
async function correiosQuote(code, cepDestino, grams) {
  const c = db.settings.correios, pk = db.settings.package;
  const token = await correiosToken(c);
  const headers = { Authorization: 'Bearer ' + token, Accept: 'application/json' };
  const q = new URLSearchParams({
    cepOrigem: onlyDigits(db.settings.originCep), cepDestino, psObjeto: String(Math.round(grams)),
    tpObjeto: '2', comprimento: String(pk.comprimento), largura: String(pk.largura), altura: String(pk.altura)
  });
  if (c.contrato) q.set('nuContrato', c.contrato);
  if (c.dr) q.set('nuDR', c.dr);
  const [pr, pz] = await Promise.all([
    fetch(`https://api.correios.com.br/preco/v1/nacional/${code}?${q}`, { headers, signal: AbortSignal.timeout(8000) }),
    fetch(`https://api.correios.com.br/prazo/v1/nacional/${code}?cepOrigem=${q.get('cepOrigem')}&cepDestino=${cepDestino}`, { headers, signal: AbortSignal.timeout(8000) })
  ]);
  if (!pr.ok) throw new Error('Correios preço ' + pr.status);
  const pj = await pr.json();
  const zj = pz.ok ? await pz.json() : {};
  const price = num(String(pj.pcFinal || pj.pcBase || '').replace(/\./g, '').replace(',', '.'));
  if (!price) throw new Error('Correios sem preço');
  return { price, prazo: zj.prazoEntrega ? String(zj.prazoEntrega) : '' };
}

function tablePrice(row, grams) {
  const kgs = Math.max(1, Math.ceil(grams / 1000));
  return round2(num(row.base) + (kgs - 1) * num(row.kg));
}

function isVisibleCategory(slug) {
  const c = db.categories.find(x => x.slug === slug);
  return !c || !c.hidden;
}

function resolveItems(items) {
  if (!Array.isArray(items) || !items.length) throw new HttpError(400, 'Sua sacola está vazia.');
  return items.slice(0, 50).map(it => {
    const product = db.products.find(p => p.id === it.id && p.active !== false && isVisibleCategory(p.category));
    if (!product) throw new HttpError(400, 'Um dos produtos da sacola não está mais disponível. Atualize a página.');
    if (product.soldOut) throw new HttpError(400, `"${product.name}" está esgotado no momento.`);
    const qty = Math.min(20, Math.max(1, parseInt(it.qty, 10) || 1));
    const sel = {};
    for (const opt of product.options || []) {
      const v = it.sel && it.sel[opt.name];
      if (v && opt.values.includes(v)) sel[opt.name] = v;
    }
    return { product, qty, sel };
  });
}

async function calcShipping(cepRaw, items) {
  const cep = onlyDigits(cepRaw);
  if (cep.length !== 8) throw new HttpError(400, 'Digite um CEP com 8 números.');
  const s = db.settings;
  const address = await lookupCep(cep);
  const grams = items.reduce((t, i) => t + num(i.product.weight || 300) * i.qty, 0) + num(s.package.embalagemGramas);
  const subtotal = items.reduce((t, i) => t + i.product.price * i.qty, 0);
  const options = [];

  const cities = (s.uber.cities || []).map(norm);
  const metroByCep = Number(cep.slice(0, 5)) >= 74000 && Number(cep.slice(0, 5)) <= 74999;
  const isMetro = address.uf === 'GO' && (address.city ? cities.includes(norm(address.city)) : metroByCep);
  if (s.uber.enabled && isMetro) {
    options.push({ id: 'uber', name: s.uber.label || 'Retirada via Uber', price: 0, prazo: 'Combinamos o horário pelo WhatsApp', note: s.uber.note, free: true });
  }

  const region = UF_REGION[address.uf] || 'SE';
  const row = s.shippingTable[region] || s.shippingTable.SE;
  let pac = { price: tablePrice(row.pac, grams), prazo: row.pac.prazo };
  let sedex = { price: tablePrice(row.sedex, grams), prazo: row.sedex.prazo };
  const c = s.correios;
  if (c.enabled && c.usuario && c.codigoAcesso && c.cartaoPostagem) {
    try {
      const [a, b] = await Promise.all([correiosQuote(c.pacCode, cep, grams), correiosQuote(c.sedexCode, cep, grams)]);
      pac = a; sedex = b;
    } catch (e) {
      console.warn('[frete] API dos Correios falhou, usando tabela:', e.message);
    }
  }
  const freePac = num(s.freeShippingOver) > 0 && subtotal >= num(s.freeShippingOver);
  const dias = p => p ? `${p} dias úteis` : '';
  options.push({ id: 'pac', name: 'PAC · Correios', price: freePac ? 0 : pac.price, prazo: dias(pac.prazo), free: freePac });
  options.push({ id: 'sedex', name: 'SEDEX · Correios', price: sedex.price, prazo: dias(sedex.prazo) });

  return { address, options, grams, subtotal: round2(subtotal) };
}

/* ---------------------------------------------------------------- pedidos */

function selText(sel) {
  const parts = Object.entries(sel || {}).map(([k, v]) => `${k}: ${v}`);
  return parts.length ? ` (${parts.join(' · ')})` : '';
}

function whatsappText(order) {
  const L = [];
  L.push(`Olá! Quero finalizar meu pedido *#${order.number}* feito no site ✨`);
  L.push('');
  L.push('*Itens*');
  for (const i of order.items) L.push(`• ${i.qty}x ${i.name}${selText(i.sel)} — ${brl(i.price * i.qty)}`);
  L.push('');
  L.push(`Subtotal: ${brl(order.subtotal)}`);
  L.push(`Entrega: ${order.shipping.name}${order.shipping.prazo ? ' (' + order.shipping.prazo + ')' : ''} — ${order.shipping.price ? brl(order.shipping.price) : (order.shipping.id === 'uber' ? 'Uber por minha conta' : 'Grátis')}`);
  L.push(`*Total: ${brl(order.total)}*`);
  L.push('');
  const c = order.customer;
  L.push('*Entrega para*');
  if (c.name) L.push(c.name);
  L.push(`${c.street}, ${c.number}${c.complement ? ' - ' + c.complement : ''}`);
  L.push(`${c.neighborhood ? c.neighborhood + ' - ' : ''}${c.city}/${c.uf}`);
  L.push(`CEP ${c.cep.replace(/(\d{5})(\d{3})/, '$1-$2')}`);
  if (c.note) { L.push(''); L.push(`Obs.: ${c.note}`); }
  return L.join('\n');
}

async function createOrder(body) {
  const items = resolveItems(body.items);
  const c = body.customer || {};
  const customer = {
    name: str(c.name, 120).trim(), cep: onlyDigits(c.cep).slice(0, 8),
    street: str(c.street, 200).trim(), number: str(c.number, 20).trim(), complement: str(c.complement, 120).trim(),
    neighborhood: str(c.neighborhood, 120).trim(), city: str(c.city, 120).trim(), uf: str(c.uf, 2).toUpperCase().trim(),
    note: str(c.note, 500).trim()
  };
  if (customer.cep.length !== 8) throw new HttpError(400, 'Informe o CEP.');
  if (!customer.street || !customer.number || !customer.city || !customer.uf) throw new HttpError(400, 'Preencha o endereço completo (rua, número, cidade e estado).');

  const ship = await calcShipping(customer.cep, items);
  const option = ship.options.find(o => o.id === body.shippingId);
  if (!option) throw new HttpError(400, 'Escolha uma forma de entrega.');

  const order = {
    id: crypto.randomBytes(6).toString('hex'),
    number: db.nextOrder++,
    createdAt: new Date().toISOString(),
    status: 'novo',
    customer,
    items: items.map(i => ({ id: i.product.id, name: i.product.name, price: i.product.price, qty: i.qty, sel: i.sel, image: (i.product.images || [])[0] || '' })),
    subtotal: ship.subtotal,
    shipping: { id: option.id, name: option.name, price: option.price, prazo: option.prazo },
    total: round2(ship.subtotal + option.price)
  };
  db.orders.unshift(order);
  saveDb();
  const phone = onlyDigits(db.settings.whatsapp);
  return { order, whatsappUrl: `https://wa.me/${phone}?text=${encodeURIComponent(whatsappText(order))}` };
}

/* ---------------------------------------------------------------- produtos */

function cleanProduct(b, existing) {
  const options = (Array.isArray(b.options) ? b.options : [])
    .map(o => ({ name: str(o.name, 60).trim(), values: (Array.isArray(o.values) ? o.values : String(o.values || '').split(','))
      .map(v => str(v, 40).trim()).filter(Boolean).slice(0, 40) }))
    .filter(o => o.name && o.values.length).slice(0, 5);
  return Object.assign({}, existing || {}, {
    name: str(b.name, 160).trim() || 'Novo produto',
    category: str(b.category, 60),
    price: round2(num(b.price)),
    oldPrice: round2(num(b.oldPrice)),
    description: str(b.description, 5000),
    details: str(b.details, 5000),
    images: (Array.isArray(b.images) ? b.images : []).map(u => str(u, 500)).filter(u => /^\/uploads\/|^https?:\/\//.test(u)).slice(0, 12),
    options,
    isNew: !!b.isNew, featured: !!b.featured, soldOut: !!b.soldOut, active: b.active !== false,
    weight: Math.max(1, Math.round(num(b.weight) || 300))
  });
}

function saveUpload(dataUrl) {
  const m = /^data:image\/(png|jpe?g|webp|gif);base64,(.+)$/s.exec(String(dataUrl || ''));
  if (!m) throw new HttpError(400, 'Formato de imagem não suportado (use JPG, PNG ou WEBP).');
  const ext = m[1] === 'jpeg' ? 'jpg' : m[1];
  const name = Date.now().toString(36) + '-' + crypto.randomBytes(4).toString('hex') + '.' + ext;
  fs.writeFileSync(path.join(UPLOADS_DIR, name), Buffer.from(m[2], 'base64'));
  return '/uploads/' + name;
}

/* --------------------------------------------------------------------- API */

async function handleApi(req, res, url) {
  const p = url.pathname;
  const m = req.method;

  // ---- público
  if (m === 'GET' && p === '/api/store') {
    const cats = db.categories.filter(c => !c.hidden);
    return sendJson(res, 200, {
      settings: publicSettings(),
      categories: cats,
      products: db.products.filter(x => x.active !== false && isVisibleCategory(x.category))
    });
  }
  if (m === 'POST' && p === '/api/shipping') {
    const b = await readBody(req, 100000);
    const r = await calcShipping(b.cep, resolveItems(b.items));
    return sendJson(res, 200, r);
  }
  if (m === 'POST' && p === '/api/orders') {
    const b = await readBody(req, 200000);
    return sendJson(res, 201, await createOrder(b));
  }
  if (m === 'POST' && p === '/api/admin/login') {
    const ip = req.socket.remoteAddress;
    if (tooManyAttempts(ip)) throw new HttpError(429, 'Muitas tentativas. Aguarde 15 minutos.');
    const b = await readBody(req, 10000);
    if (!checkPassword(b.password || '', db.auth.password)) throw new HttpError(401, 'Senha incorreta.');
    loginAttempts.delete(ip);
    return sendJson(res, 200, { token: makeToken(), defaultPassword: checkPassword(DEFAULT_PASSWORD, db.auth.password) });
  }

  // ---- painel (precisa de login)
  if (p.startsWith('/api/admin/')) {
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!validToken(token)) throw new HttpError(401, 'Sessão expirada. Entre novamente.');

    if (m === 'GET' && p === '/api/admin/data') {
      return sendJson(res, 200, {
        settings: db.settings, categories: db.categories, products: db.products, orders: db.orders,
        defaultPassword: checkPassword(DEFAULT_PASSWORD, db.auth.password)
      });
    }
    if (m === 'PUT' && p === '/api/admin/settings') {
      const b = await readBody(req, 500000);
      const allowed = defaultSettings();
      for (const k of Object.keys(allowed)) if (b[k] !== undefined) db.settings[k] = b[k];
      fillDefaults(db.settings, allowed);
      db.settings.whatsapp = onlyDigits(db.settings.whatsapp);
      db.settings.instagram = String(db.settings.instagram || '').replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/\/.*$/, '');
      db.settings.originCep = onlyDigits(db.settings.originCep);
      correiosAuth = null;
      saveDb();
      return sendJson(res, 200, { settings: db.settings });
    }
    if (m === 'PUT' && p === '/api/admin/categories') {
      const b = await readBody(req, 500000);
      if (!Array.isArray(b.categories)) throw new HttpError(400, 'Dados inválidos');
      const out = [];
      for (const c of b.categories) {
        const name = str(c.name, 80).trim();
        if (!name) continue;
        const slug = c.slug && /^[a-z0-9-]+$/.test(c.slug) ? c.slug : uniqueId(name, out);
        out.push({ slug, name, description: str(c.description, 1000), image: str(c.image, 500), color: /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : '#E8DDD1', hidden: !!c.hidden });
      }
      db.categories = out;
      saveDb();
      return sendJson(res, 200, { categories: db.categories });
    }
    if (m === 'POST' && p === '/api/admin/products') {
      const b = await readBody(req, 500000);
      const prod = cleanProduct(b);
      prod.id = uniqueId(prod.name, db.products);
      db.products.unshift(prod);
      saveDb();
      return sendJson(res, 201, { product: prod });
    }
    if (m === 'PUT' && p === '/api/admin/products/order') {
      const b = await readBody(req, 200000);
      const ids = Array.isArray(b.ids) ? b.ids : [];
      db.products.sort((a, c) => (ids.indexOf(a.id) + 1 || 1e9) - (ids.indexOf(c.id) + 1 || 1e9));
      saveDb();
      return sendJson(res, 200, { ok: true });
    }
    let mm = /^\/api\/admin\/products\/([\w-]+)$/.exec(p);
    if (mm) {
      const idx = db.products.findIndex(x => x.id === mm[1]);
      if (idx < 0) throw new HttpError(404, 'Produto não encontrado');
      if (m === 'PUT') {
        const b = await readBody(req, 500000);
        db.products[idx] = cleanProduct(b, db.products[idx]);
        saveDb();
        return sendJson(res, 200, { product: db.products[idx] });
      }
      if (m === 'DELETE') {
        db.products.splice(idx, 1);
        saveDb();
        return sendJson(res, 200, { ok: true });
      }
    }
    mm = /^\/api\/admin\/orders\/(\w+)$/.exec(p);
    if (mm) {
      const order = db.orders.find(o => o.id === mm[1]);
      if (!order) throw new HttpError(404, 'Pedido não encontrado');
      if (m === 'PUT') {
        const b = await readBody(req, 10000);
        if (b.status) order.status = str(b.status, 30);
        if (b.adminNote !== undefined) order.adminNote = str(b.adminNote, 2000);
        saveDb();
        return sendJson(res, 200, { order });
      }
      if (m === 'DELETE') {
        db.orders = db.orders.filter(o => o !== order);
        saveDb();
        return sendJson(res, 200, { ok: true });
      }
    }
    if (m === 'POST' && p === '/api/admin/upload') {
      const b = await readBody(req);
      return sendJson(res, 201, { url: saveUpload(b.dataUrl) });
    }
    if (m === 'POST' && p === '/api/admin/password') {
      const b = await readBody(req, 10000);
      if (!checkPassword(b.current || '', db.auth.password)) throw new HttpError(400, 'Senha atual incorreta.');
      if (String(b.next || '').length < 6) throw new HttpError(400, 'A nova senha precisa ter pelo menos 6 caracteres.');
      db.auth.password = hashPassword(b.next);
      db.auth.secret = crypto.randomBytes(32).toString('hex');
      saveDb();
      return sendJson(res, 200, { token: makeToken() });
    }
    if (m === 'POST' && p === '/api/admin/test-shipping') {
      const b = await readBody(req, 10000);
      const sample = db.products.find(x => x.active !== false && !x.soldOut && isVisibleCategory(x.category));
      if (!sample) throw new HttpError(400, 'Cadastre um produto para testar.');
      return sendJson(res, 200, await calcShipping(b.cep, [{ product: sample, qty: 1, sel: {} }]));
    }
  }
  throw new HttpError(404, 'Não encontrado');
}

/* ------------------------------------------------------------- arquivos */

function serveFile(res, file, cache) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, 'Não encontrado', { 'Content-Type': 'text/plain; charset=utf-8' });
    const ext = path.extname(file).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': cache || 'no-cache' });
    fs.createReadStream(file).pipe(res);
  });
}

function serveStatic(req, res, pathname) {
  let rel;
  try { rel = decodeURIComponent(pathname); } catch { rel = pathname; }
  if (rel.startsWith('/uploads/')) {
    const file = path.join(UPLOADS_DIR, path.basename(rel));
    return serveFile(res, file, 'public, max-age=31536000, immutable');
  }
  if (rel === '/admin' || rel === '/admin/') return serveFile(res, path.join(PUBLIC_DIR, 'admin', 'index.html'));
  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!file.startsWith(PUBLIC_DIR)) return send(res, 403, 'Proibido');
  if (path.extname(file) && fs.existsSync(file)) return serveFile(res, file);
  if (path.extname(file)) return send(res, 404, 'Não encontrado', { 'Content-Type': 'text/plain; charset=utf-8' });
  // Rotas da loja (/colecao/..., /produto/..., etc.) carregam a página principal.
  return serveFile(res, path.join(PUBLIC_DIR, 'index.html'));
}

/* --------------------------------------------------------------- servidor */

loadDb();

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Método não permitido');
    return serveStatic(req, res, url.pathname);
  } catch (e) {
    if (e instanceof HttpError) return sendJson(res, e.status, { error: e.message });
    console.error(e);
    return sendJson(res, 500, { error: 'Erro interno. Tente novamente.' });
  }
});

server.listen(PORT, () => {
  console.log('');
  console.log('  ✦ Loja no ar!');
  console.log(`    Loja:   http://localhost:${PORT}`);
  console.log(`    Painel: http://localhost:${PORT}/admin`);
  if (checkPassword(DEFAULT_PASSWORD, db.auth.password)) console.log(`    Senha inicial do painel: ${DEFAULT_PASSWORD}  (troque em Painel > Senha)`);
  console.log('');
});
