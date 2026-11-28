'use strict';
// Dados iniciais da loja. Usados apenas na primeira vez que o site é iniciado
// (depois disso tudo fica salvo em data/db.json e é editado pelo painel /admin).

const UBER_CITIES = [
  'Goiânia', 'Aparecida de Goiânia', 'Senador Canedo', 'Trindade', 'Goianira',
  'Nerópolis', 'Hidrolândia', 'Bela Vista de Goiás', 'Abadia de Goiás', 'Guapó',
  'Bonfinópolis', 'Caldazinha', 'Aragoiânia', 'Santo Antônio de Goiás',
  'Brazabrantes', 'Nova Veneza', 'Goianápolis', 'Terezópolis de Goiás', 'Inhumas'
];

function defaultSettings() {
  return {
    storeName: 'Aconchego',
    logoTag: 'Homewear e Lifestyle',
    tagline: 'O prazer de estar em casa',
    signature: 'Débora Abrão',
    announcement: 'Enviamos para todo o Brasil  ✦  Goiânia e região: retirada via Uber',
    heroEyebrow: 'Aconchego by Débora Abrão',
    heroTitle: 'O prazer de *estar em casa*',
    heroText: 'Homewear para a mulher que se escolhe todos os dias: tecidos macios, toques românticos e o conforto de ser quem você é, no seu tempo e do seu jeito.',
    heroImage: '',
    manifesto: 'Para a mulher que faz da própria casa um refúgio, e do descanso, um ato de amor-próprio.',
    aboutTitle: 'Um refúgio feito *para você*',
    aboutText: 'A Aconchego nasceu do desejo de transformar a casa em refúgio. Cada peça é escolhida com olhar delicado e um propósito: vestir mulheres que cuidam de tudo e que merecem, também, ser cuidadas. E porque o amor também se veste junto, criamos peças para mães e filhas dividirem esses momentos.',
    instagramTitle: 'Vem fazer parte do nosso aconchego',
    instagramText: 'Inspirações de casa, autocuidado e looks de mãe e filha todos os dias.',
    whatsapp: '5562999999999',
    whatsappMessage: 'Olá! Vim pelo site da Aconchego e gostaria de mais informações ✨',
    instagram: 'aconchegohomewear',
    originCep: '74000000',
    pickupAddress: 'Goiânia - GO (endereço enviado pelo WhatsApp)',
    uber: {
      enabled: true,
      label: 'Retirada via Uber (Goiânia e região)',
      note: 'Você pede o Uber Flash/Moto para buscar no nosso endereço. A corrida é paga direto no app.',
      cities: UBER_CITIES.slice()
    },
    freeShippingOver: 0,
    package: { comprimento: 25, largura: 20, altura: 8, embalagemGramas: 100 },
    shippingTable: {
      GO: { label: 'Goiás', pac: { base: 19.9, kg: 3, prazo: '3 a 5' }, sedex: { base: 24.9, kg: 5, prazo: '1 a 2' } },
      CO: { label: 'DF, MT e MS', pac: { base: 24.9, kg: 4, prazo: '4 a 7' }, sedex: { base: 36.9, kg: 8, prazo: '2 a 3' } },
      SE: { label: 'Sudeste', pac: { base: 27.9, kg: 5, prazo: '5 a 8' }, sedex: { base: 48.9, kg: 10, prazo: '2 a 4' } },
      S: { label: 'Sul', pac: { base: 31.9, kg: 6, prazo: '6 a 9' }, sedex: { base: 58.9, kg: 12, prazo: '3 a 5' } },
      NE: { label: 'Nordeste', pac: { base: 34.9, kg: 7, prazo: '7 a 11' }, sedex: { base: 68.9, kg: 14, prazo: '3 a 6' } },
      N: { label: 'Norte', pac: { base: 39.9, kg: 8, prazo: '8 a 14' }, sedex: { base: 79.9, kg: 16, prazo: '4 a 7' } }
    },
    correios: {
      enabled: false,
      usuario: '',
      codigoAcesso: '',
      cartaoPostagem: '',
      contrato: '',
      dr: '',
      pacCode: '03298',
      sedexCode: '03220'
    },
    googleAdsId: '',
    googleAdsConversionLabel: ''
  };
}

// "hidden: true" = categoria guardada, fora do site (pode ser reativada no painel).
const CATEGORIES = [
  { slug: 'mae-e-filha', name: 'Mãe & Filha', description: 'Laços que se vestem juntos: peças combinando para criar memórias.', image: '', color: '#D9B9B1', hidden: false },
  { slug: 'romanticos', name: 'Pijamas Românticos', description: 'Rendas, laços e tons suaves para noites delicadas e cheias de charme.', image: '', color: '#E8DDD1', hidden: false },
  { slug: 'classicos', name: 'Pijamas Clássicos', description: 'Modelagens atemporais, botões e listras: elegância que não pede licença.', image: '', color: '#C6AE96', hidden: false },
  { slug: 'bichinhos', name: 'Estampas de Bichinhos', description: 'Estampas leves e divertidas para quem leva a vida com bom humor.', image: '', color: '#E8DDD1', hidden: false },
  { slug: 'infantil', name: 'Infantil', description: 'Conforto e fofura para os pequenos sonharem tranquilos.', image: '', color: '#E8DDD1', hidden: true },
  { slug: 'pantufas', name: 'Pantufas', description: 'Pezinhos quentinhos e macios do sofá até a cama.', image: '', color: '#E8DDD1', hidden: true }
];

const ADULT = ['P', 'M', 'G', 'GG'];
const KIDS = ['2', '4', '6', '8', '10', '12'];
const SLIPPERS = ['33/34', '35/36', '37/38', '39/40'];

function p(id, name, category, price, extra) {
  return Object.assign({
    id, name, category, price, oldPrice: 0,
    description: '', details: '',
    images: [],
    options: [{ name: 'Tamanho', values: ADULT.slice() }],
    isNew: false, featured: false, soldOut: false, active: true,
    weight: 300
  }, extra);
}

const PRODUCTS = [
  p('pijama-rendado-rose', 'Pijama Rendado Rosé', 'romanticos', 149.9, {
    isNew: true, featured: true,
    description: 'Short doll em malha canelada com acabamento em renda delicada e lacinho no decote. Leve, fresquinho e muito feminino.',
    details: 'Composição: 95% algodão, 5% elastano\nLavar à mão ou em ciclo delicado\nNão usar secadora'
  }),
  p('camisola-laco-nude', 'Camisola Laço Nude', 'romanticos', 129.9, {
    oldPrice: 149.9,
    description: 'Camisola midi com alcinhas reguláveis, laço frontal e caimento soltinho. Ideal para os dias quentes.',
    details: 'Composição: 100% viscose\nLavar em ciclo delicado'
  }),
  p('pijama-longo-cetim-perola', 'Pijama Longo Cetim Pérola', 'romanticos', 189.9, {
    featured: true,
    description: 'Conjunto de camisa e calça em cetim acetinado com vivos em contraste. Um toque de sofisticação para a sua noite.',
    details: 'Composição: 100% poliéster acetinado\nLavar à mão\nPassar em temperatura baixa'
  }),
  p('pijama-ursinhos-sonolentos', 'Pijama Ursinhos Sonolentos', 'bichinhos', 139.9, {
    isNew: true,
    description: 'Camiseta e short em algodão macio com estampa de ursinhos dormindo nas nuvens. Fofura garantida.',
    details: 'Composição: 100% algodão\nLavar do avesso'
  }),
  p('pijama-coelhinhos-jardim', 'Pijama Coelhinhos no Jardim', 'bichinhos', 134.9, {
    description: 'Conjunto de manga curta e calça com coelhinhos e florzinhas em tons de rosa e verde.',
    details: 'Composição: 100% algodão\nLavar do avesso'
  }),
  p('pijama-americano-listrado-salvia', 'Pijama Americano Listrado Sálvia', 'classicos', 169.9, {
    isNew: true, featured: true,
    description: 'O clássico pijama americano com botões, gola e bolsinho, em listras finas verde sálvia.',
    details: 'Composição: 100% algodão tricoline\nLavar em ciclo normal\nPassar em temperatura média'
  }),
  p('pijama-classico-caramelo', 'Pijama Clássico Caramelo', 'classicos', 179.9, {
    description: 'Camisa de botões com calça de cós elástico em tom caramelo e vivos em off-white.',
    details: 'Composição: 100% algodão\nLavar em ciclo normal'
  }),
  p('pijama-infantil-estrelinhas', 'Pijama Infantil Estrelinhas', 'infantil', 89.9, {
    isNew: true, weight: 200,
    options: [{ name: 'Tamanho', values: KIDS.slice() }],
    description: 'Pijama infantil em malha 100% algodão com estrelinhas bordadas. Macio e confortável para a criançada.',
    details: 'Composição: 100% algodão\nLavar do avesso'
  }),
  p('pijama-infantil-ovelhinha', 'Pijama Infantil Ovelhinha', 'infantil', 84.9, {
    weight: 200,
    options: [{ name: 'Tamanho', values: KIDS.slice() }],
    description: 'Conjunto de manga longa com estampa de ovelhinhas contando estrelas.',
    details: 'Composição: 100% algodão\nLavar do avesso'
  }),
  p('kit-mae-filha-ceu-estrelado', 'Kit Mãe & Filha Céu Estrelado', 'mae-e-filha', 239.9, {
    isNew: true, featured: true, weight: 550,
    options: [
      { name: 'Tamanho mãe', values: ADULT.slice() },
      { name: 'Tamanho filha', values: KIDS.slice() }
    ],
    description: 'Dois pijamas combinando com estampa de céu estrelado: um para a mamãe e um para a filha. Perfeito para presentear.',
    details: 'O kit contém 2 pijamas (mãe + filha)\nComposição: 100% algodão\nLavar do avesso'
  }),
  p('kit-mae-filha-florzinha', 'Kit Mãe & Filha Florzinha Rosa', 'mae-e-filha', 219.9, {
    weight: 550,
    options: [
      { name: 'Tamanho mãe', values: ADULT.slice() },
      { name: 'Tamanho filha', values: KIDS.slice() }
    ],
    description: 'Short dolls combinando com florzinhas miúdas em rosa bebê. Leveza para as duas.',
    details: 'O kit contém 2 pijamas (mãe + filha)\nComposição: 100% algodão'
  }),
  p('pantufa-nuvem-rosa', 'Pantufa Nuvem Rosa Bebê', 'pantufas', 69.9, {
    isNew: true, weight: 400,
    options: [{ name: 'Tamanho', values: SLIPPERS.slice() }],
    description: 'Pantufa fofinha de pelúcia com solado antiderrapante. Quentinha e super macia.',
    details: 'Material: pelúcia e solado de borracha antiderrapante'
  }),
  p('pantufa-ursinho-marrom', 'Pantufa Ursinho Marrom', 'pantufas', 74.9, {
    weight: 400,
    options: [{ name: 'Tamanho', values: SLIPPERS.slice() }],
    description: 'Pantufa de ursinho com orelhinhas 3D, interior forrado e solado antiderrapante.',
    details: 'Material: pelúcia e solado de borracha antiderrapante'
  })
];

function seed() {
  return {
    settings: defaultSettings(),
    categories: JSON.parse(JSON.stringify(CATEGORIES)),
    products: JSON.parse(JSON.stringify(PRODUCTS)),
    orders: [],
    nextOrder: 1001
  };
}

module.exports = { seed, defaultSettings, CATEGORIES };
