# Cordão de Oração — Arte Sacra Católica

Loja virtual para católicos romanos e fiéis das Igrejas sui iuris (Igreja Latina e Igrejas Orientais Católicas): ícones, terços, komboskini, novenas, livros e o que mais você cadastrar.

Atividade Final de Desenvolvimento WEB — UEPB, Campus V (Prof. Dr. Gabriel de Sá).

**Projeto:** Cordão de Oração

**Integrantes:**
- Yan Willames Ferreira de Morais
- Miguel Lucas Luna de Souza Silva
- Rayanne Maria Sales dos Santos
- Davi Brito Barros
- Yasmin Henrique dos Santos
- Girlane da Silva Gomes

## Dois modos de execução

| Comando | Para quê | Comportamento |
|---|---|---|
| `npm run atividade` | Testes, prints e apresentação | Rotas de produtos abertas (sem login), aceite de privacidade opcional, sem limite de tentativas, regras de cadastro mínimas (senha livre, categoria/material com padrão) |
| `npm start` | Loja real | Cadastrar/editar/excluir produtos exige login de administrador; sessão por cookie; CSRF; pagamento |

**Nunca publique a loja com `npm run atividade`.**

## Como rodar (local)

```bash
npm install
cp .env.example .env        # preencha NOME_GRUPO (não ative NODE_ENV=production localmente)
npm run atividade           # ou: npm start
npm run testar              # (outro terminal) confere todos os quesitos: 200/201/400/401/404/409
```

Acesse `http://localhost:3000`. O log de cada requisição mostra o nome do grupo no terminal.

## Recursos da loja

- **Visitante** navega, busca, filtra (categoria, tradição, preço), ordena e monta o carrinho sem conta; a conta só é exigida para finalizar a compra e para encomendas (o formulário é preenchido antes e restaurado após o login).
- **Página do produto** (`/produto.html?id=N`): foto, descrição, estoque, prazo, peças relacionadas.
- **Ajuda e Trocas** (`/ajuda.html`): FAQ, entregas, direito de arrependimento (CDC art. 49), contato.
- **Painel do administrador** (`/admin.html`): Resumo (faturamento, pedidos a enviar, estoque baixo), Produtos (foto, estoque, prazo), Pedidos (rastreio, enviado/entregue), Encomendas (orçamentos), Categorias, **Frete e cupons**.
- **SEO e operação:** `/sitemap.xml`, `/robots.txt`, `/saude`, dados da loja por variáveis (`WHATSAPP`, `EMAIL_CONTATO`...).
- **Publicar na web:** veja [DEPLOY.md](DEPLOY.md) (`render.yaml` e `Dockerfile` prontos).

## Estoque, prazo e data de entrega

- Cada produto tem **quantidade em estoque** e **prazo de preparo** em dias úteis (`prazoPreparoDias`; 0 = pronta entrega). Edite no painel (`/admin.html`).
- Na vitrine aparece "N em estoque · pronta entrega" ou "feito sob demanda: preparo de X dias úteis".
- No carrinho, ao informar o CEP, o servidor calcula a **entrega prevista**: maior prazo de preparo dos itens + dias úteis de transporte (tabela editável `data/frete.json`, campos `prazoPadraoDias` e `prazoPorPrimeiroDigitoCep`) a partir de hoje, sem contar fins de semana. É uma estimativa (feriados não entram).

## Encomendas personalizadas (terços, cordões de oração etc.)

1. O cliente logado abre **Sob encomenda** (`/encomenda.html`) e descreve a peça: tipo, tradição, quantidade, nº de nós/contas, material, cor, cruz, CEP e telefone.
2. No painel, aba **Encomendas**, o administrador envia o **orçamento** (valor, frete e prazo de produção em dias úteis). O sistema calcula a data prevista de entrega.
3. O cliente vê o orçamento em **Minha conta** e **aprova ou recusa**. Aprovada: a loja combina o pagamento pelo telefone e inicia a produção (Em produção → Pronta → Entregue).

Rotas: `POST /encomendas` (`exigirLogin`, `validarEncomenda` — regra do tema: tipo e tradição), `GET /encomendas/minhas`, `PATCH /encomendas/:id/responder`, `GET /admin/encomendas`, `PATCH /admin/encomendas/:id` (`exigirAdmin`, `validarId`, `validarOrcamento`).

## Cadastrar seus produtos (komboskini, novenas, etc.)

1. Crie o administrador (uma vez): `npm run admin -- "Seu Nome" seu@email.com SuaSenhaForte`
2. Rode com `npm start` e abra `/admin.html`. Entre com esse e-mail e senha.
3. Em **Produtos**: nome, preço, estoque, categoria, tradição (Igreja sui iuris), material, descrição e foto. Marque "Visível na loja" para publicar.
4. Em **Categorias** crie novas (ex.: Novenas, Medalhas, Velas). Em **Pedidos** acompanhe pagamentos, marque como enviado (com código de rastreio) e entregue.

## Campos específicos do tema (produtos.json)

- `tradicao`: Igreja sui iuris da peça (Latina, Maronita, Melquita, Ucraniana, etc.) ou `Universal`
- `material`: material da peça
- Também: `categoria`, `estoque`, `descricao`, `imagem`, `ativo`

## Rotas e middlewares

| Rota | Middleware(s) | Bloqueio |
|---|---|---|
| Todas | `cors`, `express.json`, log global (com nome do grupo), sessão, CSRF | — |
| GET /produtos | `verificarArquivo` | 500 |
| GET /produtos/:id | `verificarArquivo`, `validarId` | 400 / 404 |
| POST /produtos | `exigirAdmin` + `validarProduto` + `validarTradicao` (regra do tema) | 400 / 401 / 403 |
| PUT /produtos/:id | `exigirAdmin` + `validarId` + `validarProduto` + `validarTradicao` | 400 / 404 |
| DELETE /produtos/:id | `exigirAdmin` + `validarId` | 400 / 404 |
| POST /usuarios | `limitar`, `validarUsuario` | 400 / 409 |
| POST /login | `limitar`, `validarLogin` | 400 / 401 |
| POST /carrinho/calcular | `validarCarrinho` | 400 / 404 / 409 |
| POST /pedidos | `exigirLogin`, `validarCarrinho`, `validarEndereco` | 400 / 401 / 409 |
| GET /pedidos/meus, /pedidos/:id | `exigirLogin` | 401 / 404 |
| POST /webhooks/mercadopago | confirma o pagamento direto na API do Mercado Pago | — |
| POST /uploads | `exigirAdmin`, `validarImagem` (confere os bytes do arquivo) | 400 |
| GET/PATCH /admin/pedidos | `exigirAdmin` | 401 / 403 |
| POST/DELETE /categorias | `exigirAdmin`, `validarCategoria` | 400 / 409 |
| DELETE /conta | `exigirLogin` (LGPD) | 401 |

**Regra de negócio do tema:** `validarTradicao` só aceita peças de uma Igreja sui iuris reconhecida (Latina ou uma das 23 Igrejas Orientais Católicas) ou `Universal`.

Em `npm start`, para testar rotas protegidas no Thunder Client/Postman: faça `POST /login` (o cookie fica salvo) e envie o header `X-CSRF-Token` com o valor do cookie `csrf`.

## Pagamento (Mercado Pago)

**Demonstração:** sem `MP_ACCESS_TOKEN` e fora de produção, o servidor entra em *modo demonstração*: o pedido é aprovado na hora, sem cobrança, para mostrar o fluxo completo (carrinho → entrega → pedido pago em "Minha conta"). Em produção esse modo nunca ativa.

1. Crie uma aplicação em mercadopago.com.br/developers e copie o **Access Token de teste** para `MP_ACCESS_TOKEN`.
2. Defina `BASE_URL` com o endereço público da loja (https). O retorno e o webhook (`/webhooks/mercadopago`) usam esse endereço, então localmente use um túnel (ex.: ngrok) para receber a confirmação.
3. Teste um pedido completo com usuários e cartões de teste do Mercado Pago. Só depois troque para o token de produção.
4. O cliente paga na página do Mercado Pago (Pix ou cartão): nenhum dado de cartão passa pelo nosso servidor. O pedido vira "Pago" quando o webhook confirma, conferindo valor e referência na API.

Pedidos não pagos em 2 horas são cancelados e o estoque volta para a vitrine.

## Publicar (Render, Railway ou VPS)

- Variáveis: `NODE_ENV=production`, `SESSION_SECRET`, `BASE_URL`, `MP_ACCESS_TOKEN`, `DATA_DIR`, `NOME_GRUPO`.
- **Os dados ficam em arquivos JSON** (exigência da atividade). Em Render/Railway o disco comum é apagado a cada deploy: crie um **disco/volume persistente**, monte (ex.: em `/var/data`) e aponte `DATA_DIR` para ele. Sem isso, produtos, usuários e pedidos se perdem. Faça backup dessa pasta.
- Comando de início: `npm start`. Crie o administrador pelo shell do servidor com `npm run admin -- ...`.
- O HTTPS é fornecido pela hospedagem; em produção os cookies são `Secure` e o HSTS é enviado.

## Segurança

Senhas com `scrypt`; sessão em cookie `HttpOnly`/`SameSite=Strict`/`Secure`; CSRF; limite de tentativas em login/cadastro; preços, estoque, cupom e frete calculados só no servidor; entradas sanitizadas e inseridas na página com `textContent`; upload validado pelos bytes do arquivo; CSP, X-Frame-Options, nosniff e HSTS; exclusão de conta (LGPD).

## Limitações conhecidas

- Armazenamento em JSON atende a uma loja pequena; para volume maior, migre para um banco (PostgreSQL).
- O frete usa a tabela editável `data/frete.json` (valor por região do CEP e frete grátis acima de um valor), não consulta Correios/Melhor Envio.
- Recuperação de senha por e-mail não implementada.
- Reembolsos são feitos no painel do Mercado Pago.
- `politica.html` e `termos.html` são modelos: complete os dados e peça revisão jurídica.

## Entrega da atividade

Cadastre cada integrante com `POST /usuarios` antes de subir o repositório. O `.gitignore` já exclui `node_modules`, `.env`, `pedidos.json` e `uploads`. Coloque os prints em `prints/`: sucessos (200/201), bloqueios 400 (inclusive `validarTradicao`), login inválido (401) e o terminal com o log do grupo.

### Prints incluídos

| Arquivo | O que o print comprova |
|---|---|
| `prints/01-listagem-200.png` | `GET /produtos` retorna a lista de produtos com `200 OK`. |
| `prints/02-busca-id-200.png` | `GET /produtos/1` retorna o produto solicitado com `200 OK`. |
| `prints/03-cadastro-miguel-201.png` | `POST /usuarios` cadastra Miguel com `201 Created`. |
| `prints/04-login-miguel-200.png` | `POST /login` autentica Miguel com `200 OK`, sem retornar a senha. |
| `prints/05-login-invalido-401.png` | `POST /login` com senha incorreta retorna `401 Unauthorized`. |
| `prints/06-login-incompleto-400.png` | `POST /login` sem senha é bloqueado por `validarLogin` com `400 Bad Request`. |
| `prints/07-validacao-padrao-400.png` | `POST /produtos` com nome vazio é bloqueado pela validação padrão com `400 Bad Request`. |
| `prints/08-preco-invalido-400.png` | `POST /produtos` com preço zero é bloqueado pela validação padrão com `400 Bad Request`. |
| `prints/09-regra-tradicao-400.png` | `POST /produtos` com tradição inválida é bloqueado por `validarTradicao` com `400 Bad Request`. |
| `prints/10-id-invalido-400.png` | `GET /produtos/abc` é bloqueado por `validarId` com `400 Bad Request`. |
| `prints/11-testes-terminal.png` | Saída do `npm run testar`, com todos os testes automatizados aprovados. |
