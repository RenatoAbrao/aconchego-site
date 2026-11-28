# Aconchego · Pijamas & Homewear — by Débora Abrão

Anotações do projeto, para retomar o trabalho sem precisar procurar nada.
Este repositório é PÚBLICO: **nunca salve senhas, chaves ou tokens aqui.**

## Links

| O quê | Onde |
|---|---|
| Loja (no ar) | https://renatoabrao.github.io/aconchego-site/ |
| Painel da gestora | https://renatoabrao.github.io/aconchego-site/admin/ |
| Repositório | https://github.com/RenatoAbrao/aconchego-site (conta GitHub: RenatoAbrao) |
| Configurações do GitHub Pages | https://github.com/RenatoAbrao/aconchego-site/settings/pages |
| Criar chave do painel | https://github.com/settings/personal-access-tokens/new |
| Gerenciar/apagar chaves | https://github.com/settings/personal-access-tokens |
| Pasta no computador | `C:\Users\rrren\OneDrive\Documents\dev\pijamas` |
| Site parecido (mesmo modelo de publicação) | https://renatoabrao.github.io/floricultura-site/ |

## Acesso ao painel

- O painel **não tem senha própria**. Ele pede uma **chave de acesso do GitHub** (fine-grained token).
- A chave precisa ter acesso só ao repositório `aconchego-site`, com **Contents: Read and write**. O passo a passo aparece na tela de entrada do painel.
- A chave fica salva só no navegador onde foi colada. **Perdeu ou esqueceu? Não precisa recuperar:** apague a antiga em "Gerenciar chaves" e crie outra.
- A senha `pijamas123` era da versão antiga, com servidor. **Não existe mais.**

## Como o site funciona

- Site estático no **GitHub Pages**, publicado do branch `main`, pasta raiz. Não tem servidor nem hospedagem paga.
- `dados/loja.json`: produtos, categorias, textos e configurações. É a fonte de tudo que aparece na loja.
- `fotos/`: fotos enviadas pelo painel.
- `js/app.js`: a loja. As rotas usam `#`, por exemplo `#/produto/<id>`, `#/colecao/<slug>`, `#/checkout`.
- `js/frete.js`: cálculo do frete (ViaCEP + tabela PAC/SEDEX por região + opção Uber para Goiânia e região) e montagem da mensagem do pedido para o WhatsApp.
- `admin/`: o painel. Ele salva gravando direto no repositório pela API do GitHub, e o site atualiza em cerca de 1 minuto.
- `server.js` / `iniciar.bat`: só servem para ver o site no computador (http://localhost:3000). Não são usados no site online.

## Regras para mexer no código

1. **Sempre rode `git pull` antes de alterar qualquer coisa.** O painel cria commits direto no GitHub, então a cópia do computador pode estar desatualizada.
2. O site precisa continuar estático, sem recursos que dependam de servidor.
3. Nunca coloque segredos no repositório, porque ele é público.
4. Depois de `git push`, o GitHub Pages publica em cerca de 1 minuto.

## Marca

- **Nome:** "Aconchego". Abaixo, em letras pequenas: "Pijamas & Homewear". Slogan: "O prazer de estar em casa". Assinatura: "by Débora Abrão".
- **Paleta:** #F5EFE9, #E8DDD1, #D9B9B1, #C6AE96, #72584D, #657568. **O verde (#657568) é a cor predominante.** Azul-bebê (#C9DCEB) só como brilho do céu (luas, estrelas, itálico do título).
- **Visual:** céu verde com toque de azul-bebê no topo, no manifesto e nos cabeçalhos de página, com luas balançando e estrelas cadentes. Sempre minimalista.
- **Início:** as coleções aparecem logo de cara, sobrepostas ao céu do topo.
- **Fontes:** Cormorant Garamond (nome e títulos), Great Vibes (só a assinatura), Jost (textos).
- **Tom:** minimalista e romântico, com empoderamento feminino.
- **Coleções no site:** Mãe & Filha, Românticos, Clássicos e Estampas de Bichinhos. Infantil e Pantufas estão **ocultas, não apagadas**: para voltarem, basta marcar "Mostrar no site" no painel.
- A seção de lançamentos/novidades foi removida a pedido.
- **Cupom:** ACONCHEGO27, 5% na primeira compra, editável em *Cupom, contato & anúncios*. Fica em `settings.coupon` no `dados/loja.json`. O site bloqueia o segundo uso só no mesmo aparelho (localStorage); o cupom vai escrito no pedido do WhatsApp para a Débora conferir.
- **Identidade visual:** PDF e imagens das redes em `identidade-visual/` (só no computador, fora do Git). Para gerar de novo: `node identidade-visual/fonte/gerar.mjs`.

## Pendências

- [ ] Trocar o WhatsApp provisório (5562999999999) e o Instagram provisório (@aconchegohomewear) em *Cupom, contato & anúncios*.
- [ ] Conferir a tabela de frete com os preços reais dos Correios saindo do CEP da loja.
- [ ] Cadastrar as fotos reais dos produtos e a foto do destaque principal.
- [ ] Configurar o Google Ads (ID AW-… e rótulo da conversão) em *Cupom, contato & anúncios*.
- [ ] (Opcional) Domínio próprio, por exemplo www.aconchego.com.br, ligado ao GitHub Pages.

## Histórico

- 27–28/11/2026: site criado. Primeiro com servidor Node, depois convertido para GitHub Pages, como a floricultura.
- O programa `cloudflared` (túnel da Cloudflare) foi instalado no computador durante um teste e não é usado. Pode ser desinstalado com `winget uninstall Cloudflare.cloudflared`.
