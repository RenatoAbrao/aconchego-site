# Aconchego · Homewear — by Débora Abrão

Anotações do projeto, para retomar o trabalho sem precisar procurar nada.
Este repositório é PÚBLICO: **nunca salve senhas, chaves ou tokens aqui.**

## Links

| O quê | Onde |
|---|---|
| Loja (no ar) | https://renatoabrao.github.io/aconchego-site/ |
| Área interna (engrenagem ⚙ no topo do site) | https://renatoabrao.github.io/aconchego-site/admin/ |
| Gestão privada (vendas, despesas, investimentos) | https://github.com/RenatoAbrao/aconchego-gestao (repositório **privado**) |
| Repositório | https://github.com/RenatoAbrao/aconchego-site (conta GitHub: RenatoAbrao) |
| Configurações do GitHub Pages | https://github.com/RenatoAbrao/aconchego-site/settings/pages |
| Criar chave do painel | https://github.com/settings/personal-access-tokens/new |
| Gerenciar/apagar chaves | https://github.com/settings/personal-access-tokens |
| Pasta no computador | `C:\Users\rrren\OneDrive\Documents\dev\pijamas` |
| Site parecido (mesmo modelo de publicação) | https://renatoabrao.github.io/floricultura-site/ |

## Acesso à área interna (login)

- Entra-se com **usuário e senha** pela engrenagem ⚙ do topo do site (ou em /admin/).
- **Primeiro acesso** (uma vez só): a tela de entrada mostra só usuário e senha (a pedido, 28/11/2026). Para criar o acesso de verdade, abrir **https://renatoabrao.github.io/aconchego-site/admin/#primeiro-acesso** (endereço escondido), escolher usuário e senha (mínimo de 10 caracteres) e colar uma **chave do GitHub** (fine-grained token) com acesso a **aconchego-site** e **aconchego-gestao**, com **Contents: Read and write**. O passo a passo está na própria tela.
- A chave fica guardada em `dados/acesso.json` **criptografada com a senha** (PBKDF2 + AES-GCM, no navegador). Sem a senha, o arquivo não serve para nada. As senhas **não** ficam anotadas em lugar nenhum.
- **Esqueceu a senha?** Crie uma chave nova no GitHub e use o endereço `admin/#primeiro-acesso` com o mesmo usuário: a senha é trocada.
- Outros usuários e troca de senha: aba **Acesso** do painel.
- **Modo de teste:** usuário `debora`, senha `123!`. Abre o painel com dados de exemplo guardados só no navegador (localStorage `demoFiles`). **Nunca grava no GitHub**, por isso a senha fraca não é risco. Pedido do usuário em 28/11/2026. O acesso de verdade é criado em `admin/#primeiro-acesso` com senha forte (não usar 123! no acesso real: a chave ficaria fácil de descobrir).
- A senha `pijamas123` era da versão antiga, com servidor. **Não existe mais.**

## Área interna (o que tem)

- **Resumo:** vendas fechadas, lucro estimado (vendas − frete − custo das peças − despesas), despesas, conversão, investido em estoque e estoque atual.
- **Pedidos:** cada clique em "Comprar pelo WhatsApp" (produto ou sacola) vira um pedido "Aguardando"; a gestora marca **Venda fechada** (com forma de pagamento e baixa no estoque) ou **Não fechou** (com motivo). Também dá para lançar à mão ou **colar a mensagem do WhatsApp**.
  - O envio automático usa uma **planilha do Google** (Apps Script, grátis) ligada em Pedidos › "Ligar agora". O site manda o pedido para `settings.leadsUrl`; o painel lê com a chave guardada no repositório privado (`config.leadsChave`). Sem a planilha ligada, os pedidos só entram colando a mensagem ou à mão.
- **Produtos:** tudo do produto, mais **custo por peça** (privado) e **estoque por tamanho**. Ao baixar o preço, o painel pergunta se é **promoção** e mostra "de X por Y".
- **Estoque:** quantidade por estampa e tamanho (público, no `loja.json`; tamanho zerado aparece esgotado no site) e **entradas de estoque** (compras = investimento, no privado).
- **Promoções:** por produto ou coleção inteira, em % (preço termina em ,90) ou preço final; encerrar volta o preço.
- **Despesas:** por mês e por categoria (no privado).
- Dados privados ficam em `RenatoAbrao/aconchego-gestao` › `gestao.json`. Nunca colocar esses dados no repositório público.

## Como o site funciona

- Site estático no **GitHub Pages**, publicado do branch `main`, pasta raiz. Não tem servidor nem hospedagem paga.
- `dados/loja.json`: produtos, categorias, textos e configurações. É a fonte de tudo que aparece na loja.
- `fotos/`: fotos enviadas pelo painel.
- `js/app.js`: a loja. As rotas usam `#`, por exemplo `#/produto/<id>`, `#/colecao/<slug>`, `#/checkout`.
- `js/frete.js`: cálculo do frete (ViaCEP + tabela PAC/SEDEX por região + opção Uber para Goiânia e região) e montagem da mensagem do pedido para o WhatsApp.
- `admin/`: a área interna. Grava pela API do GitHub: loja no repositório público (o site atualiza em cerca de 1 minuto) e gestão no repositório privado.
- Para testar o painel sem mexer nos repositórios reais: `localStorage.ghApiBase = 'http://localhost:3100'` aponta o painel para um GitHub simulado.
- `server.js` / `iniciar.bat`: só servem para ver o site no computador (http://localhost:3000). Não são usados no site online.

## Regras para mexer no código

1. **Sempre rode `git pull` antes de alterar qualquer coisa.** O painel cria commits direto no GitHub, então a cópia do computador pode estar desatualizada.
2. O site precisa continuar estático, sem recursos que dependam de servidor.
3. Nunca coloque segredos no repositório, porque ele é público.
4. Depois de `git push`, o GitHub Pages publica em cerca de 1 minuto.
5. Ao mudar CSS ou JS, troque o número `?v=` nos links de `index.html` e `admin/index.html` (ex.: `?v=20261203a` → `?v=20261204a`). Sem isso, o navegador de quem já visitou pode mostrar a versão antiga por um tempo.
6. **Modo escuro:** `js/tema.js` (carregado no `<head>` da loja e da área interna) põe `data-theme="dark"` no `<html>`. Sem escolha salva segue o celular; o botão de lua/sol guarda a escolha em `localStorage.tema`. As cores de texto usam `--ink`, `--ink2`, `--vink`, `--on` e `--on2`; a paleta escura fica no fim de `css/style.css` e `admin/admin.css`. Ao criar estilo novo, use essas variáveis em vez de cor fixa.

## Marca

- **Nome:** "Aconchego". Abaixo, em letras pequenas: "Homewear". Slogan: "O prazer de estar em casa". Assinatura: "by Débora Abrão".
- **Paleta:** #F5EFE9, #E8DDD1, #D9B9B1, #C6AE96, #72584D, #657568. **O verde (#657568) é a cor predominante.** Azul-bebê (#C9DCEB) só como brilho do céu (luas, estrelas, itálico do título).
- **Visual:** céu verde com toque de azul-bebê no topo, no manifesto e nos cabeçalhos de página, com luas balançando e estrelas cadentes. Sempre minimalista.
- **Início (29/11/2026):** topo verde compacto com botão "Ver os pijamas"; um menu só: o menu do topo marca sozinho a coleção na tela ao rolar, com o aviso "Agora você está vendo…" (a segunda barra de coleções foi retirada por poluição visual); faixa de avisos do topo corre devagar (80s); vitrine por coleção, cartões separados, no máximo 4 por fileira, animados ao rolar. Links de coleção (#/colecao/slug) abrem a vitrine já na coleção.
- **Persuasão honesta:** de/por com "Você economiza", "Últimas N peças" só com estoque real ≤ 3, selo "Mais amado" (produto em destaque), botão "Escolher tamanho", selos de confiança na página do produto. **Não usar** contador falso de visitantes nem cronômetro falso (engana a cliente e pode ferir o CDC).
- **Área interna:** fonte padrão do sistema, sem letras estilizadas; abre numa página de menu com um botão por função; no celular os formulários viram página inteira com "← Voltar".
- **Fontes:** Cormorant Garamond (nome e títulos), Great Vibes (só a assinatura), Jost (textos).
- **Tom:** minimalista e romântico, com empoderamento feminino.
- **Coleções no site (13/12/2026, divididas por tipo de peça):** Mãe & Filha ("Laços que combinam"), Pausas Leves (conjuntos curtos e estampados), Noites Aconchegantes (conjuntos longos), Infantil (título "Pequenos Aconchegos") e Pantufas (título "Conforto aos Pés"). Românticos, Clássicos e Bichinhos estão **ocultas, não apagadas**. Coleção sem produto mostra "Em breve".
- **Preços (13/12/2026):** conjunto curto R$ 99,90; manga longa R$ 109,90; infantil R$ 84,90; mãe & filha R$ 189,90. Usar nas peças novas.
- **Pantufas (14/12/2026):** PT01–PT07 "Linha Premium" R$ 99,90; PT08–PT09 "Linha Essencial" R$ 89,90. Todas com `sobConsulta` (mostra o preço, mas confirma a disponibilidade no WhatsApp, sem sacola). As fechadas e fofas (PT01–PT06) têm o aviso `note`: pedir dois números acima (quem calça 36 pede 38).
- **Produtos:** cada um tem nome próprio e código (`code`): PL01… (Pausas Leves), NA01… (Noites Aconchegantes). Preço 0 = o site mostra "Consulte o valor" e só oferece o WhatsApp. O estampado de letras (PL06, "Doce Luxo") **não** deve ser descrito com nome de outra marca.
- **Foco:** só pijamas femininos, de mãe e filha, infantis e pantufas. Não falar de casa/decoração nos textos (o slogan "O prazer de estar em casa" fica).
- A seção de lançamentos/novidades foi removida a pedido.
- **Cupom:** ACONCHEGO27, 5% na primeira compra, editável em *Cupom & contato*. **Não é divulgado no site** (a pedido); vale no checkout para quem tiver o código. Fica em `settings.coupon` no `dados/loja.json`. O site bloqueia o segundo uso só no mesmo aparelho (localStorage); o cupom vai escrito no pedido do WhatsApp para a Débora conferir.
- **Identidade visual:** PDF e imagens das redes em `identidade-visual/` (só no computador, fora do Git). Para gerar de novo: `node identidade-visual/fonte/gerar.mjs`.

## Pendências

- [x] WhatsApp real no site (14/12/2026): 62 99963-9020, vendedora Débora.
- [x] Instagram real no site (14/12/2026): @aconchegohomwear_ (escrito assim, sem o "e" de home). O material em `identidade-visual/` ainda usa @aconchegohomewear.
- [ ] Conferir a tabela de frete com os preços reais dos Correios saindo do CEP da loja.
- [ ] Cadastrar as fotos reais dos produtos e a foto do destaque principal.
- [ ] Configurar o Google Ads (ID AW-… e rótulo da conversão) em *Cupom & contato*.
- [ ] (Opcional) Domínio próprio, por exemplo www.aconchego.com.br, ligado ao GitHub Pages.

## Histórico

- 27–28/11/2026: site criado. Primeiro com servidor Node, depois convertido para GitHub Pages, como a floricultura.
- O programa `cloudflared` (túnel da Cloudflare) foi instalado no computador durante um teste e não é usado. Pode ser desinstalado com `winget uninstall Cloudflare.cloudflared`.

## Visual limpo da vitrine (03/12/2026)
- Inspirado em prints que a dona mandou: cartões brancos (foto, nome + ♥, preço, botão cheio "Eu quero!"), títulos em duas partes (itálico pequeno + palavra grande cinza-clara: "mais amados", "pijamas românticos", "dúvidas frequentes").
- Início: céu verde compacto → "mais amados" (produtos marcados como Mais amado) → coleções com 4 peças e botão "Carregar mais" → dúvidas frequentes → vantagens → nossa história (com o manifesto em citação) → Instagram.
- Favoritos (♥) ficam no aparelho da cliente (`localStorage.favoritos`), página `#/favoritos`.
- Dúvidas frequentes: `settings.faq` [{q, a}], editáveis em Textos e fotos (pergunta numa linha, resposta na outra, linha em branco entre elas).
- Celular sem a barra de atalhos de baixo; botão redondo do WhatsApp com "Precisa de ajuda?". Rodapé claro com ícones das redes.
