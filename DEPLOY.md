# Como colocar a loja no ar

## 1. Antes de publicar
1. Suba o projeto para um repositório no GitHub (sem `node_modules` e sem `.env`; o `.gitignore` já cuida disso).
2. Tenha em mãos: seu WhatsApp com DDD (ex.: `5583999999999`), e-mail de contato e, para pagamento real, o **Access Token** do Mercado Pago (Seu negócio > Credenciais). Comece com o token de **teste**.

## 2. Publicar no Render (mais simples)
1. Crie conta em render.com > **New > Blueprint** > escolha o repositório. O arquivo `render.yaml` configura tudo.
2. Preencha as variáveis pedidas: `BASE_URL` (o endereço https que o Render mostrar, ex.: `https://cordao-de-oracao.onrender.com`), `WHATSAPP`, `EMAIL_CONTATO`, `RAZAO_SOCIAL`, `CNPJ_CPF` e `MP_ACCESS_TOKEN`.
3. **Disco persistente:** é ele que guarda seus produtos, pedidos, usuários e fotos. Exige o plano pago (Starter). No plano gratuito os dados são apagados a cada novo deploy, então use-o só para demonstração.
4. Quando o deploy terminar, abra o **Shell** do serviço e crie seu acesso de administrador:
   `npm run admin -- "Yan Willames Ferreira de Morais" yanwillames02@gmail.com SuaSenhaForte`
5. Entre em `https://SEU-ENDERECO/admin.html` e cadastre seus produtos.

Também funciona em Railway, Fly.io ou qualquer VPS: use `npm start` (ou o `Dockerfile`), `NODE_ENV=production`, e aponte `DATA_DIR` para um volume persistente.

## 3. Mercado Pago
- Variável `MP_ACCESS_TOKEN` com o token. O site usa `BASE_URL` para o retorno do cliente e para o webhook (`/webhooks/mercadopago`).
- Teste uma compra com o token de teste e os cartões de teste do Mercado Pago. Só então troque pelo token de produção.

## 4. Domínio próprio (opcional)
No Render: Settings > Custom Domains. Depois atualize `BASE_URL` com o novo endereço.

## 5. Rotina do dono da loja (painel `/admin.html`)
- **Produtos:** cadastrar, foto, estoque, prazo de preparo, ocultar/excluir.
- **Pedidos:** ver pedidos pagos, informar o código de rastreio e marcar como enviado/entregue.
- **Encomendas:** enviar orçamento das peças personalizadas e acompanhar a produção.
- **Frete e cupons:** valores e prazos por região, cupons de desconto.
- **Resumo:** faturamento, pedidos a enviar e estoque baixo.

## 6. Cuidados
- **Backup:** em Render, faça snapshots do disco (Disks > Snapshots) ou copie a pasta `DATA_DIR` periodicamente.
- Nunca publique `SESSION_SECRET`, `MP_ACCESS_TOKEN` ou o `.env`.
- Revise a Política de Privacidade e os Termos com um profissional jurídico antes de operar de verdade.
