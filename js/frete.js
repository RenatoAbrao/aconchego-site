/*
 * Frete e pedido — roda no navegador (o site não precisa de servidor).
 * Usado pela loja e pelo painel (teste de frete).
 */
(function () {
  'use strict';

  const UF_REGION = {
    GO: 'GO', DF: 'CO', MT: 'CO', MS: 'CO',
    SP: 'SE', RJ: 'SE', MG: 'SE', ES: 'SE',
    PR: 'S', SC: 'S', RS: 'S',
    BA: 'NE', SE: 'NE', AL: 'NE', PE: 'NE', PB: 'NE', RN: 'NE', CE: 'NE', PI: 'NE', MA: 'NE',
    PA: 'N', AM: 'N', AP: 'N', RR: 'N', RO: 'N', AC: 'N', TO: 'N'
  };
  // Faixas de CEP por estado (usadas se a busca de CEP estiver fora do ar).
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

  const digits = s => String(s || '').replace(/\D/g, '');
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const num = v => { const n = Number(String(v).replace(',', '.')); return Number.isFinite(n) ? n : 0; };
  const round2 = n => Math.round(Number(n) * 100) / 100;
  const brl = n => Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  function ufFromCep(cep) {
    const n = Number(cep.slice(0, 5));
    const r = CEP_RANGES.find(([a, b]) => n >= a && n <= b);
    return r ? r[2] : '';
  }

  const cepCache = {};
  async function buscarCep(cep) {
    if (cepCache[cep]) return cepCache[cep];
    let j;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 7000);
      const r = await fetch(`https://viacep.com.br/ws/${cep}/json/`, { signal: ctrl.signal });
      clearTimeout(timer);
      j = await r.json();
    } catch (e) {
      const uf = ufFromCep(cep);
      if (!uf) throw new Error('CEP inválido.');
      return { cep, street: '', neighborhood: '', city: '', uf, offline: true };
    }
    if (j.erro) throw new Error('CEP não encontrado. Confira os números.');
    return (cepCache[cep] = { cep, street: j.logradouro || '', neighborhood: j.bairro || '', city: j.localidade || '', uf: j.uf || '' });
  }

  function precoTabela(row, grams) {
    const kgs = Math.max(1, Math.ceil(grams / 1000));
    return round2(num(row.base) + (kgs - 1) * num(row.kg));
  }

  /** items: [{ product, qty }] */
  async function calcular(cepRaw, items, s) {
    const cep = digits(cepRaw);
    if (cep.length !== 8) throw new Error('Digite um CEP com 8 números.');
    if (!items.length) throw new Error('Sua sacola está vazia.');
    const address = await buscarCep(cep);
    const pkg = s.package || {};
    const grams = items.reduce((t, i) => t + num(i.product.weight || 300) * i.qty, 0) + num(pkg.embalagemGramas || 100);
    const subtotal = round2(items.reduce((t, i) => t + num(i.product.price) * i.qty, 0));
    const options = [];

    const uber = s.uber || {};
    const cities = (uber.cities || []).map(norm);
    const p5 = Number(cep.slice(0, 5));
    const isMetro = address.uf === 'GO' && (address.city ? cities.includes(norm(address.city)) : (p5 >= 74000 && p5 <= 74999));
    if (uber.enabled && isMetro) {
      options.push({ id: 'uber', name: uber.label || 'Retirada via Uber', price: 0, prazo: 'Combinamos o horário pelo WhatsApp', note: uber.note || '' });
    }

    const table = s.shippingTable || {};
    const row = table[UF_REGION[address.uf] || 'SE'] || table.SE;
    if (row) {
      const free = num(s.freeShippingOver) > 0 && subtotal >= num(s.freeShippingOver);
      const dias = p => (p ? `${p} dias úteis` : '');
      options.push({ id: 'pac', name: 'PAC · Correios', price: free ? 0 : precoTabela(row.pac, grams), prazo: dias(row.pac.prazo), free });
      options.push({ id: 'sedex', name: 'SEDEX · Correios', price: precoTabela(row.sedex, grams), prazo: dias(row.sedex.prazo) });
    }
    return { address, options, grams, subtotal };
  }

  const selText = sel => Object.entries(sel || {}).map(([k, v]) => `${k}: ${v}`).join(' · ');

  function numeroPedido(d = new Date()) {
    const p = n => String(n).padStart(2, '0');
    return `${p(d.getDate())}${p(d.getMonth() + 1)}-${p(d.getHours())}${p(d.getMinutes())}`;
  }

  /** Monta o pedido e o link do WhatsApp. items: [{ product, qty, sel }] */
  function pedido({ items, customer: c, option, settings: s, discount }) {
    const number = numeroPedido();
    const subtotal = round2(items.reduce((t, i) => t + num(i.product.price) * i.qty, 0));
    const off = discount && num(discount.value) > 0 ? round2(num(discount.value)) : 0;
    const total = round2(subtotal - off + num(option.price));
    const L = [];
    L.push(`Olá! Quero finalizar meu pedido *#${number}* feito no site ✨`);
    L.push('');
    L.push('*Itens*');
    for (const i of items) {
      const st = selText(i.sel);
      L.push(`• ${i.qty}x ${i.product.name}${i.product.code ? ' [' + i.product.code + ']' : ''}${st ? ' (' + st + ')' : ''} — ${brl(i.product.price * i.qty)}`);
    }
    L.push('');
    L.push(`Subtotal: ${brl(subtotal)}`);
    if (off) L.push(`Cupom ${discount.code} (${discount.percent}% na primeira compra): −${brl(off)}`);
    const shipPrice = option.price ? brl(option.price) : (option.id === 'uber' ? 'Uber por minha conta' : 'Grátis');
    L.push(`Entrega: ${option.name}${option.prazo ? ' (' + option.prazo + ')' : ''} — ${shipPrice}`);
    L.push(`*Total: ${brl(total)}*`);
    L.push('');
    L.push('*Entrega para*');
    if (c.name) L.push(c.name);
    L.push(`${c.street}, ${c.number}${c.complement ? ' - ' + c.complement : ''}`);
    L.push(`${c.neighborhood ? c.neighborhood + ' - ' : ''}${c.city}/${c.uf}`);
    L.push(`CEP ${digits(c.cep).replace(/(\d{5})(\d{3})/, '$1-$2')}`);
    if (c.note) { L.push(''); L.push(`Obs.: ${c.note}`); }
    const text = L.join('\n');
    return { number, subtotal, discount: off, total, text, whatsappUrl: `https://wa.me/${digits(s.whatsapp)}?text=${encodeURIComponent(text)}` };
  }

  window.Frete = { calcular, pedido, buscarCep };
})();
