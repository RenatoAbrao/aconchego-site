# Aconchego · Pijamas & Homewear — by Débora Abrão

## Endereços

- **Loja:** https://renatoabrao.github.io/aconchego-site/
- **Painel da gestora:** https://renatoabrao.github.io/aconchego-site/admin/

O site fica no GitHub Pages, de graça, e não depende do seu computador estar ligado.

Todos os links, como o site funciona e as pendências estão anotados no arquivo **`CLAUDE.md`**.
**Este repositório é público: nunca coloque senhas ou chaves nos arquivos.**

## Área interna (engrenagem ⚙ no topo do site)

**Primeiro acesso (uma vez só):**
1. Entre no GitHub com a conta **RenatoAbrao** e abra https://github.com/settings/personal-access-tokens/new
2. **Token name:** `Painel Aconchego` · **Expiration:** 1 ano.
3. **Repository access:** *Only select repositories* › marque **aconchego-site** e **aconchego-gestao**.
4. **Permissions › Repository permissions › Contents:** **Read and write**.
5. **Generate token**, copie a chave.
6. Abra https://renatoabrao.github.io/aconchego-site/admin/#primeiro-acesso, escolha um **usuário** e uma **senha** (mínimo de 10 caracteres) e cole a chave.

Depois disso, em qualquer celular ou computador, basta **usuário e senha**. Esqueceu a senha? Crie uma chave nova e repita o passo 6 com o mesmo usuário.

**Modo de teste:** usuário `debora`, senha `123!` (dados de exemplo, não muda o site).

| Aba | O que faz |
|---|---|
| Resumo | Vendas, lucro estimado, despesas, conversão, estoque e investimento |
| Pedidos | Quem chamou no WhatsApp pelo site: marcar venda fechada (dá baixa no estoque) ou não fechou |
| Produtos | Fotos, textos, preço, custo (privado), estoque por tamanho; ao baixar o preço, pergunta se é promoção |
| Estoque | Quantidades por tamanho e compras de peças (investimento) |
| Promoções | Desconto por produto ou coleção inteira |
| Despesas | Gastos do mês por categoria |
| Categorias, Textos & fotos, Frete, Cupom & contato, Acesso | Configurações da loja e dos usuários |

**Pedidos automáticos:** em *Pedidos › Ligar agora*, siga o passo a passo para criar a planilha gratuita do Google. A partir daí, cada clique em "Comprar pelo WhatsApp" no site aparece sozinho no painel.

## Como funciona a compra

1. A cliente adiciona os produtos à sacola.
2. No checkout ela digita o **CEP**. O endereço é preenchido sozinho e aparecem as opções de entrega: **PAC**, **SEDEX** e, só para Goiânia e região, **Retirada via Uber**.
3. Ao clicar em **Finalizar pelo WhatsApp**, o WhatsApp abre com o pedido inteiro escrito: itens, tamanhos, frete, total e endereço.

Os pedidos chegam só pelo WhatsApp. Não existe lista de pedidos no painel.

## Frete

O frete vem da **tabela de preços por região**, que você ajusta no painel. Confira os valores no site dos Correios saindo do seu CEP.

## Onde ficam as coisas (no repositório)

- `dados/loja.json`: produtos, textos e configurações.
- `fotos/`: fotos enviadas pelo painel.
- `index.html`, `css/`, `js/`, `admin/`, `img/`: o site.

O histórico do GitHub guarda todas as versões, então qualquer alteração pode ser desfeita.

## Ver o site no computador, sem internet (opcional)

Dê dois cliques em `iniciar.bat` e acesse http://localhost:3000.
