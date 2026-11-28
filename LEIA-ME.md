# Aconchego · Pijamas & Homewear — by Débora Abrão

## Endereços

- **Loja:** https://renatoabrao.github.io/aconchego-site/
- **Painel da gestora:** https://renatoabrao.github.io/aconchego-site/admin/

O site fica no GitHub Pages, de graça, e não depende do seu computador estar ligado.

Todos os links, como o site funciona e as pendências estão anotados no arquivo **`CLAUDE.md`**.
**Este repositório é público: nunca coloque senhas ou chaves nos arquivos.**

## Primeiro acesso ao painel (uma vez por aparelho)

O painel grava as alterações direto no GitHub. Para isso ele precisa de uma **chave de acesso**:

1. Entre no GitHub com a conta **RenatoAbrao** e abra https://github.com/settings/personal-access-tokens/new
2. **Token name:** `Painel Aconchego`. Escolha a validade (por exemplo, 1 ano).
3. **Repository access:** marque *Only select repositories* e escolha **aconchego-site**.
4. **Permissions › Repository permissions › Contents:** escolha **Read and write**.
5. Clique em **Generate token**, copie a chave e cole na tela de entrada do painel.

A chave fica salva só naquele navegador. Não envie a chave para ninguém.

## O que dá para editar no painel

| Aba | O que você controla |
|---|---|
| Produtos | Fotos (várias, com capa), nome, categoria, preço, preço promocional, descrição, detalhes, tamanhos, peso, e as marcações mais amado, esgotado e visível |
| Categorias | Nome, texto, foto de capa, cor, ordem e "Mostrar no site" (guarda a coleção sem apagar os produtos) |
| Textos & fotos | Nome, slogan, assinatura, faixa de aviso, destaque principal, manifesto, "sobre" e bloco do Instagram |
| Frete & entrega | Tabela PAC/SEDEX, frete grátis e cidades atendidas pelo Uber |
| Cupom, contato & anúncios | Cupom de primeira compra (ACONCHEGO27, 5%), WhatsApp, Instagram e tag do Google Ads |

Depois de salvar, **o site atualiza em cerca de 1 minuto**.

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
