# Aconchego · Homewear e Lifestyle — by Débora Abrão

## Como abrir

**Duplo clique em `iniciar.bat`.** O navegador abre sozinho.
Deixe a janela preta aberta enquanto usa a loja; fechar a janela desliga o site.

- Loja: http://localhost:3000
- Painel da gestora: http://localhost:3000/admin
- Senha inicial do painel: `pijamas123`. Troque logo no primeiro acesso, na aba **Senha**.

(Pelo terminal também funciona: `npm start`.)

## O que dá para editar no painel

| Aba | O que você controla |
|---|---|
| Produtos | Fotos (várias, com capa), nome, categoria, preço, preço promocional, descrição, detalhes, tamanhos, peso, e as marcações lançamento, mais amado, esgotado e visível |
| Categorias | Nome, texto, foto de capa, cor e ordem das coleções do menu |
| Pedidos | Pedidos feitos pelo site, status (novo, pago, enviado…) e anotações |
| Textos & fotos | Nome da loja, faixa de aviso, título e foto principal, "sobre", bloco do Instagram |
| Frete & entrega | CEP de origem, tabela PAC/SEDEX, frete grátis, cidades do Uber, integração com os Correios |
| Contato & anúncios | Número do WhatsApp, Instagram e tag do Google Ads |

## Como funciona a compra

1. A cliente adiciona os produtos à sacola.
2. No checkout ela digita o **CEP**. O endereço é preenchido sozinho e aparecem as opções de entrega:
   - **PAC** e **SEDEX** dos Correios;
   - **Retirada via Uber**, somente para Goiânia e região.
3. Ela completa o número e o complemento e clica em **Finalizar pelo WhatsApp**.
   O WhatsApp abre com o pedido inteiro escrito: itens, tamanhos, frete, total e endereço.
4. O pedido também fica salvo na aba **Pedidos** do painel.

## Frete dos Correios

- **Hoje:** o frete vem de uma **tabela de preços por região**, que você ajusta no painel. Os valores iniciais são uma estimativa: confira no site dos Correios saindo do seu CEP.
- **Preço oficial automático:** os Correios só liberam a API de preços para quem tem **contrato**. O contrato pode ser o gratuito para pequenos negócios, feito em Correios Empresas. Com usuário, código de acesso e cartão de postagem em mãos, preencha em *Frete & entrega › Integração oficial* e ative.

## Onde ficam os dados

- `data/db.json`: produtos, textos, configurações e pedidos.
- `uploads/`: fotos enviadas pelo painel.

Faça cópia dessas duas pastas de vez em quando. Como estão no OneDrive, já existe uma cópia na nuvem.

## Para colocar na internet (Google Ads)

Hoje o site roda só no seu computador. Para anunciar, ele precisa ser publicado em uma hospedagem que rode Node.js (Render, Railway, uma VPS, etc.), com um domínio próprio, por exemplo `www.suamarca.com.br`. As pastas `data/` e `uploads/` precisam ficar em um disco que não se apague.
