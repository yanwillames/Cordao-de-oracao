// Cordão de Oração — loja virtual de Arte Sacra Católica (Igreja Latina e Igrejas sui iuris)
// Atividade Final de Desenvolvimento WEB (UEPB) — Node.js + Express + arquivos JSON
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const store = require('./lib/store');
const auth = require('./lib/auth');
const { hashSenha, conferirSenha, semSenha } = require('./lib/senha');
const carrinho = require('./lib/carrinho');
const pagamento = require('./lib/pagamento');

const NOME_PROJETO = process.env.NOME_GRUPO || 'Cordão de Oração';
const PORTA = process.env.PORT || 3000;

// Igreja Latina + as 23 Igrejas Orientais Católicas sui iuris (+ "Universal" para peças comuns a todas)
const TRADICOES = [
  'Latina',
  'Copta', 'Etíope', 'Eritreia',
  'Maronita', 'Siríaca', 'Siro-malankara',
  'Armênia',
  'Caldeia', 'Siro-malabar',
  'Albanesa', 'Bielorrussa', 'Búlgara', 'Croata-Sérvia', 'Grega', 'Húngara',
  'Ítalo-Albanesa', 'Macedônia', 'Melquita', 'Romena', 'Russa', 'Rutena', 'Eslovaca', 'Ucraniana',
  'Universal'
];
const HORAS_PARA_PAGAR = 2;
const SENHA_DEMO = 'Sacra@2026'; // senha de demonstração do README (bloqueada em produção)

store.iniciar();

// ---------- utilitários ----------
// remove tags/caracteres de controle (defesa em profundidade contra XSS; o front usa textContent)
function limpar(texto) {
  return String(texto).replace(/[<>]/g, '').replace(/[\u0000-\u001f\u007f]/g, '').trim();
}
function texto(valor, max) {
  return typeof valor === 'string' ? limpar(valor).slice(0, max) : '';
}
const proximoId = lista => lista.reduce((m, x) => Math.max(m, x.id), 0) + 1;

// ---------- middlewares globais ----------
const app = express();
app.disable('x-powered-by');
if (auth.PRODUCAO) app.set('trust proxy', 1); // Render/Railway ficam atrás de um proxy HTTPS
app.use(cors({ origin: false })); // mesmo domínio; o painel e a loja são servidos por este servidor

// JSON pequeno em todas as rotas, exceto /uploads (que tem parser próprio, maior)
const jsonPequeno = express.json({ limit: '20kb' });
app.use((req, res, next) => (req.path === '/uploads' ? next() : jsonPequeno(req, res, next)));

// Log global: nome do projeto/grupo, horário, método e rota
app.use((req, res, next) => {
  const agora = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  console.log(`[${NOME_PROJETO}] ${agora} | ${req.method} ${req.originalUrl.split('?')[0]}`);
  next();
});

// Cabeçalhos HTTP de segurança
app.use((req, res, next) => {
  res.setHeader('Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; " +
    "font-src https://fonts.gstatic.com; img-src 'self' data:; object-src 'none'; base-uri 'self'; " +
    "form-action 'self'; frame-ancestors 'none'");
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  if (auth.PRODUCAO) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  next();
});

app.use(auth.carregarSessao);
app.use(auth.exigirCsrf);

// ---------- middlewares específicos ----------
const tentativas = new Map();
function limitar(max, janelaMs) {
  return (req, res, next) => {
    if (auth.ATIVIDADE) return next(); // testes/prints/apresentação: sem bloqueio por tentativas
    const chave = `${req.ip}:${req.path}`;
    const agora = Date.now();
    const reg = tentativas.get(chave);
    if (!reg || agora > reg.fim) {
      tentativas.set(chave, { total: 1, fim: agora + janelaMs });
      return next();
    }
    reg.total += 1;
    if (reg.total > max) {
      return res.status(429).json({ erro: 'Muitas tentativas. Aguarde alguns minutos.' });
    }
    next();
  };
}
setInterval(() => {
  const agora = Date.now();
  for (const [k, v] of tentativas) if (agora > v.fim) tentativas.delete(k);
}, 10 * 60 * 1000).unref();

function verificarArquivo(req, res, next) {
  if (!store.existe('produtos.json')) {
    return res.status(500).json({ erro: 'Arquivo de dados não encontrado no servidor.' });
  }
  next();
}

function validarId(req, res, next) {
  if (!/^\d+$/.test(req.params.id)) {
    return res.status(400).json({ erro: 'ID inválido: use apenas números.' });
  }
  next();
}

// Validação padrão dos campos do produto
function validarProduto(req, res, next) {
  const b = req.body || {};
  const nome = texto(b.nome, 120);
  const preco = Number(b.preco);
  const estoque = b.estoque === undefined ? 0 : Number(b.estoque);
  const categorias = store.ler('categorias.json');
  // Modo atividade: o corpo mínimo (nome, preco, tradicao) já cadastra; categoria e material ganham padrão
  if (auth.ATIVIDADE) {
    if (!b.categoria) b.categoria = categorias.includes('Artigos Litúrgicos') ? 'Artigos Litúrgicos' : categorias[0];
    if (!b.material) b.material = 'Não informado';
  }
  const material = texto(b.material, 80);

  if (!nome) return res.status(400).json({ erro: 'O campo "nome" é obrigatório.' });
  if (!Number.isFinite(preco) || preco <= 0 || preco > 100000) {
    return res.status(400).json({ erro: 'O campo "preco" deve ser um número maior que 0.' });
  }
  if (!categorias.includes(b.categoria)) {
    return res.status(400).json({ erro: `Categoria inválida. Use: ${categorias.join(', ')}.` });
  }
  if (!material) return res.status(400).json({ erro: 'O campo "material" é obrigatório.' });
  if (!Number.isInteger(estoque) || estoque < 0 || estoque > 100000) {
    return res.status(400).json({ erro: 'O campo "estoque" deve ser um inteiro maior ou igual a 0.' });
  }
  const prazo = b.prazoPreparoDias === undefined || b.prazoPreparoDias === '' ? 0 : Number(b.prazoPreparoDias);
  if (!Number.isInteger(prazo) || prazo < 0 || prazo > 90) {
    return res.status(400).json({ erro: 'O prazo de preparo deve ser um número inteiro de dias úteis (0 a 90).' });
  }
  const imagem = b.imagem || '';
  const imagemPublica = /^\/imagens\/[a-z0-9-]+\.(jpg|png|webp)$/.test(imagem) &&
    fs.existsSync(path.join(__dirname, 'public', imagem.slice(1)));
  req.produto = {
    nome, preco: carrinho.arred(preco), categoria: b.categoria, material, estoque, prazoPreparoDias: prazo,
    descricao: texto(b.descricao, 1000),
    imagem: /^\/uploads\/[a-f0-9]{32}\.(jpg|png|webp)$/.test(imagem) || imagemPublica ? imagem : '',
    ativo: b.ativo !== false
  };
  next();
}

// Regra de negócio do tema: a peça deve pertencer a uma tradição reconhecida
// (Igreja Latina ou Igreja Oriental Católica sui iuris) ou ser "Universal".
function validarTradicao(req, res, next) {
  const tradicao = req.body && req.body.tradicao;
  if (!TRADICOES.includes(tradicao)) {
    return res.status(400).json({
      erro: 'Tradição inválida. Informe a Igreja sui iuris da peça (ex.: Latina, Maronita, Melquita, Ucraniana) ou "Universal".',
      tradicoesAceitas: TRADICOES
    });
  }
  req.produto.tradicao = tradicao;
  next();
}

function validarUsuario(req, res, next) {
  const b = req.body || {};
  const nome = texto(b.nome, 100);
  const email = texto(b.email, 120).toLowerCase();
  const senha = typeof b.senha === 'string' ? b.senha : '';
  if (!nome || !email || !senha) {
    return res.status(400).json({ erro: 'Campos obrigatórios: nome, email e senha.' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ erro: 'E-mail inválido: deve conter "@" e domínio.' });
  }
  if (!auth.ATIVIDADE && senha.length < 6 || senha.length > 200) {
    return res.status(400).json({ erro: 'A senha deve ter entre 6 e 200 caracteres.' });
  }
  // LGPD: fora do modo da atividade, o aceite da Política de Privacidade é obrigatório
  if (!auth.ATIVIDADE && b.aceitouPolitica !== true) {
    return res.status(400).json({ erro: 'É necessário aceitar a Política de Privacidade.' });
  }
  req.usuario_novo = { nome, email, senha, aceitouPoliticaEm: b.aceitouPolitica === true ? new Date().toISOString() : null };
  next();
}

function validarLogin(req, res, next) {
  const b = req.body || {};
  if (typeof b.email !== 'string' || !b.email.trim() || typeof b.senha !== 'string' || !b.senha) {
    return res.status(400).json({ erro: 'Informe email e senha.' });
  }
  next();
}

function validarCarrinho(req, res, next) {
  const { itens } = req.body || {};
  if (!Array.isArray(itens) || itens.length === 0 || itens.length > 50) {
    return res.status(400).json({ erro: 'Envie "itens": lista com {id, quantidade}.' });
  }
  const vistos = new Set();
  for (const it of itens) {
    if (!it || !Number.isInteger(it.id) || !Number.isInteger(it.quantidade) || it.quantidade < 1 || it.quantidade > 99) {
      return res.status(400).json({ erro: 'Cada item precisa de id e quantidade inteiros (1 a 99).' });
    }
    if (vistos.has(it.id)) return res.status(400).json({ erro: 'Item repetido no carrinho.' });
    vistos.add(it.id);
  }
  next();
}

function validarEndereco(req, res, next) {
  const e = (req.body && req.body.endereco) || {};
  const end = {
    nome: texto(e.nome, 100),
    telefone: String(e.telefone || '').replace(/\D/g, ''),
    cep: String(e.cep || '').replace(/\D/g, ''),
    rua: texto(e.rua, 120),
    numero: texto(e.numero, 15),
    complemento: texto(e.complemento, 60),
    bairro: texto(e.bairro, 80),
    cidade: texto(e.cidade, 80),
    uf: texto(e.uf, 2).toUpperCase()
  };
  if (!end.nome || !end.rua || !end.numero || !end.bairro || !end.cidade) {
    return res.status(400).json({ erro: 'Preencha nome, rua, número, bairro e cidade.' });
  }
  if (end.cep.length !== 8) return res.status(400).json({ erro: 'CEP inválido: informe 8 dígitos.' });
  if (!/^[A-Z]{2}$/.test(end.uf)) return res.status(400).json({ erro: 'UF inválida (ex.: PB).' });
  if (end.telefone.length < 10 || end.telefone.length > 11) {
    return res.status(400).json({ erro: 'Telefone inválido: informe DDD + número.' });
  }
  req.endereco = end;
  next();
}

function validarCategoria(req, res, next) {
  const nome = texto((req.body || {}).nome, 40);
  if (!nome) return res.status(400).json({ erro: 'Informe o nome da categoria.' });
  req.categoria = nome;
  next();
}

// ---------- rotas: produtos ----------
app.get('/produtos', verificarArquivo, (req, res) => {
  let lista = store.ler('produtos.json');
  if (!(req.query.todos === '1' && auth.ehAdmin(req))) lista = lista.filter(p => p.ativo !== false);
  res.status(200).json(lista);
});

app.get('/produtos/:id', verificarArquivo, validarId, (req, res) => {
  const item = store.ler('produtos.json').find(p => p.id === Number(req.params.id));
  if (!item || (item.ativo === false && !auth.ehAdmin(req))) {
    return res.status(404).json({ erro: 'Produto não encontrado.' });
  }
  res.status(200).json(item);
});

app.post('/produtos', verificarArquivo, auth.exigirAdmin, validarProduto, validarTradicao, (req, res) => {
  const lista = store.ler('produtos.json');
  const novo = { id: proximoId(lista), ...req.produto };
  lista.push(novo);
  store.salvar('produtos.json', lista);
  res.status(201).json(novo);
});

app.put('/produtos/:id', verificarArquivo, auth.exigirAdmin, validarId, validarProduto, validarTradicao, (req, res) => {
  const lista = store.ler('produtos.json');
  const i = lista.findIndex(p => p.id === Number(req.params.id));
  if (i === -1) return res.status(404).json({ erro: 'Produto não encontrado.' });
  lista[i] = { id: lista[i].id, ...req.produto };
  store.salvar('produtos.json', lista);
  res.status(200).json(lista[i]);
});

app.delete('/produtos/:id', verificarArquivo, auth.exigirAdmin, validarId, (req, res) => {
  const lista = store.ler('produtos.json');
  const i = lista.findIndex(p => p.id === Number(req.params.id));
  if (i === -1) return res.status(404).json({ erro: 'Produto não encontrado.' });
  lista.splice(i, 1);
  store.salvar('produtos.json', lista);
  res.status(204).send();
});

// ---------- categorias e tradições ----------
app.get('/categorias', verificarArquivo, (req, res) => res.status(200).json(store.ler('categorias.json')));
app.get('/tradicoes', (req, res) => res.status(200).json(TRADICOES));

app.post('/categorias', auth.exigirAdmin, validarCategoria, (req, res) => {
  const lista = store.ler('categorias.json');
  if (lista.some(c => c.toLowerCase() === req.categoria.toLowerCase())) {
    return res.status(409).json({ erro: 'Categoria já existe.' });
  }
  lista.push(req.categoria);
  store.salvar('categorias.json', lista);
  res.status(201).json(lista);
});

app.delete('/categorias/:nome', auth.exigirAdmin, (req, res) => {
  const lista = store.ler('categorias.json');
  if (!lista.includes(req.params.nome)) return res.status(404).json({ erro: 'Categoria não encontrada.' });
  if (store.ler('produtos.json').some(p => p.categoria === req.params.nome)) {
    return res.status(409).json({ erro: 'Há produtos nessa categoria. Mova ou exclua os produtos antes.' });
  }
  store.salvar('categorias.json', lista.filter(c => c !== req.params.nome));
  res.status(204).send();
});

// ---------- upload de imagens (somente admin) ----------
const parserUpload = express.json({ limit: '5mb' });
function validarImagem(req, res, next) {
  const bruto = String((req.body && req.body.dados) || '').replace(/^data:[^;]+;base64,/, '');
  if (!bruto || !/^[A-Za-z0-9+/=]+$/.test(bruto)) return res.status(400).json({ erro: 'Imagem inválida.' });
  const buf = Buffer.from(bruto, 'base64');
  if (buf.length === 0 || buf.length > 3 * 1024 * 1024) {
    return res.status(400).json({ erro: 'A imagem deve ter até 3 MB.' });
  }
  let ext = null; // o tipo é conferido pelos bytes iniciais, não pelo nome enviado
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) ext = 'jpg';
  else if (buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) ext = 'png';
  else if (buf.slice(0, 4).toString('latin1') === 'RIFF' && buf.slice(8, 12).toString('latin1') === 'WEBP') ext = 'webp';
  if (!ext) return res.status(400).json({ erro: 'Formato não aceito. Envie JPG, PNG ou WEBP.' });
  req.imagem = { buf, ext };
  next();
}
app.post('/uploads', auth.exigirAdmin, parserUpload, validarImagem, (req, res) => {
  const nome = `${crypto.randomBytes(16).toString('hex')}.${req.imagem.ext}`;
  fs.writeFileSync(path.join(store.UPLOADS_DIR, nome), req.imagem.buf);
  res.status(201).json({ url: `/uploads/${nome}` });
});

// ---------- carrinho (cálculo no servidor) ----------
app.post('/carrinho/calcular', verificarArquivo, validarCarrinho, (req, res) => {
  const r = carrinho.calcular(req.body);
  if (r.erro) return res.status(r.status).json({ erro: r.erro });
  res.status(200).json(r.dados);
});

// ---------- usuários e sessão ----------
app.post('/usuarios', limitar(10, 15 * 60 * 1000), validarUsuario, (req, res) => {
  const lista = store.ler('usuarios.json');
  const { nome, email, senha, aceitouPoliticaEm } = req.usuario_novo;
  if (lista.some(u => u.email === email)) {
    return res.status(409).json({ erro: 'E-mail já cadastrado.' });
  }
  const novo = { id: proximoId(lista), nome, email, senha: hashSenha(senha), papel: 'cliente', aceitouPoliticaEm };
  lista.push(novo);
  store.salvar('usuarios.json', lista);
  res.status(201).json(semSenha(novo));
});

app.post('/login', limitar(10, 15 * 60 * 1000), validarLogin, (req, res) => {
  if (auth.PRODUCAO && req.body.senha === SENHA_DEMO) { // a senha de demonstração do README nunca vale no ar
    return res.status(401).json({ erro: 'E-mail ou senha incorretos.' });
  }
  const email = limpar(req.body.email).toLowerCase();
  const usuario = store.ler('usuarios.json').find(u => u.email === email);
  if (!usuario || !conferirSenha(req.body.senha, usuario.senha)) {
    return res.status(401).json({ erro: 'E-mail ou senha incorretos.' });
  }
  auth.iniciarSessao(res, usuario.id);
  res.status(200).json({ mensagem: 'Login realizado com sucesso.', usuario: semSenha(usuario) });
});

app.post('/logout', (req, res) => {
  auth.encerrarSessao(res);
  res.status(200).json({ mensagem: 'Sessão encerrada.' });
});

app.get('/sessao', (req, res) => {
  res.status(200).json({ usuario: req.usuario ? semSenha(req.usuario) : null, atividade: auth.ATIVIDADE });
});

// LGPD: o cliente exclui a própria conta. Pedidos são mantidos sem dados pessoais (obrigação fiscal a confirmar com o contador).
app.delete('/conta', auth.exigirLogin, limitar(5, 15 * 60 * 1000), (req, res) => {
  const senha = (req.body && req.body.senha) || '';
  if (!conferirSenha(String(senha), req.usuario.senha)) {
    return res.status(401).json({ erro: 'Senha incorreta.' });
  }
  const uid = req.usuario.id;
  store.salvar('usuarios.json', store.ler('usuarios.json').filter(u => u.id !== uid));
  store.salvar('pedidos.json', store.ler('pedidos.json').map(p =>
    p.usuarioId === uid ? { ...p, usuarioId: null, endereco: null } : p));
  store.salvar('encomendas.json', store.ler('encomendas.json').map(e =>
    e.usuarioId === uid ? { ...e, usuarioId: null, telefone: '', cep: '' } : e));
  auth.encerrarSessao(res);
  res.status(204).send();
});

// ---------- pedidos ----------
function devolverEstoqueSeAberto(pedido) {
  if (['aguardando_pagamento', 'pago'].includes(pedido.status)) {
    carrinho.ajustarEstoque(pedido.itens, +1);
  }
}

app.post('/pedidos', auth.exigirLogin, validarCarrinho, validarEndereco, async (req, res) => {
  const r = carrinho.calcular({ itens: req.body.itens, cupom: req.body.cupom, cep: req.endereco.cep });
  if (r.erro) return res.status(r.status).json({ erro: r.erro });

  carrinho.ajustarEstoque(r.dados.itens, -1); // reserva imediatamente (síncrono, sem corrida)
  const pedidos = store.ler('pedidos.json');
  const pedido = {
    id: proximoId(pedidos),
    usuarioId: req.usuario.id,
    ...r.dados,
    endereco: req.endereco,
    status: 'aguardando_pagamento',
    criadoEm: new Date().toISOString(),
    expiraEm: new Date(Date.now() + HORAS_PARA_PAGAR * 3600 * 1000).toISOString(),
    pagamento: null,
    rastreio: ''
  };
  pedidos.push(pedido);
  store.salvar('pedidos.json', pedidos);

  if (pagamento.SIMULADO) { // demonstração: aprova sem cobrar (ver lib/pagamento.js)
    const atual = store.ler('pedidos.json');
    const p = atual.find(x => x.id === pedido.id);
    p.status = 'pago';
    p.pagamento = { preferenceId: 'demo', paymentId: 'demo' };
    store.salvar('pedidos.json', atual);
    return res.status(201).json({ pedido: { id: pedido.id, total: pedido.total }, pagamentoUrl: `/conta.html?pedido=${pedido.id}` });
  }

  try {
    const pref = await pagamento.criarPreferencia(pedido, req.usuario);
    const atual = store.ler('pedidos.json');
    const p = atual.find(x => x.id === pedido.id);
    p.pagamento = { preferenceId: pref.id, paymentId: null };
    store.salvar('pedidos.json', atual);
    res.status(201).json({ pedido: { id: pedido.id, total: pedido.total }, pagamentoUrl: pref.url });
  } catch (e) {
    console.error('Falha ao criar pagamento:', e.message);
    const atual = store.ler('pedidos.json');
    const p = atual.find(x => x.id === pedido.id);
    devolverEstoqueSeAberto(p);
    p.status = 'cancelado';
    store.salvar('pedidos.json', atual);
    res.status(502).json({ erro: 'Não foi possível iniciar o pagamento agora. Tente novamente em instantes.' });
  }
});

function publico(p) {
  return { id: p.id, itens: p.itens, subtotal: p.subtotal, desconto: p.desconto, frete: p.frete, total: p.total,
    status: p.status, criadoEm: p.criadoEm, expiraEm: p.expiraEm, rastreio: p.rastreio,
    entregaPrevista: p.entregaPrevista || null };
}

app.get('/pedidos/meus', auth.exigirLogin, (req, res) => {
  const meus = store.ler('pedidos.json').filter(p => p.usuarioId === req.usuario.id).reverse();
  res.status(200).json(meus.map(publico));
});

app.get('/pedidos/:id', auth.exigirLogin, validarId, (req, res) => {
  const p = store.ler('pedidos.json').find(x => x.id === Number(req.params.id));
  if (!p || (p.usuarioId !== req.usuario.id && req.usuario.papel !== 'admin')) {
    return res.status(404).json({ erro: 'Pedido não encontrado.' });
  }
  res.status(200).json(publico(p));
});

// Webhook do Mercado Pago: confirma o pagamento consultando a API (não confia no corpo da notificação).
app.post('/webhooks/mercadopago', async (req, res) => {
  try {
    const tipo = req.query.type || req.query.topic || (req.body && req.body.type);
    const id = req.query['data.id'] || (req.body && req.body.data && req.body.data.id);
    if (tipo !== 'payment' || !id) return res.status(200).json({ ignorado: true });

    const pg = await pagamento.buscarPagamento(id);
    const pedidos = store.ler('pedidos.json');
    const pedido = pedidos.find(p => String(p.id) === String(pg.external_reference));
    if (pedido && pg.status === 'approved' && Math.abs(Number(pg.transaction_amount) - pedido.total) < 0.01) {
      if (pedido.status === 'aguardando_pagamento') {
        pedido.status = 'pago';
        pedido.pagamento = { ...(pedido.pagamento || {}), paymentId: String(pg.id) };
        store.salvar('pedidos.json', pedidos);
      } else if (pedido.status === 'cancelado') {
        console.warn(`Pagamento aprovado para o pedido #${pedido.id} já cancelado: conferir/reembolsar no Mercado Pago.`);
      }
    }
    res.status(200).json({ ok: true });
  } catch (e) {
    console.error('Webhook:', e.message);
    res.status(500).json({ erro: 'Falha ao processar notificação.' });
  }
});

// Pedidos não pagos a tempo são cancelados e o estoque volta à vitrine
setInterval(() => {
  try {
    const pedidos = store.ler('pedidos.json');
    let mudou = false;
    for (const p of pedidos) {
      if (p.status === 'aguardando_pagamento' && new Date(p.expiraEm) < new Date()) {
        devolverEstoqueSeAberto(p);
        p.status = 'cancelado';
        mudou = true;
      }
    }
    if (mudou) store.salvar('pedidos.json', pedidos);
  } catch (e) { console.error('Limpeza de pedidos:', e.message); }
}, 5 * 60 * 1000).unref();

// ---------- administração de pedidos ----------
app.get('/admin/pedidos', auth.exigirAdmin, (req, res) => {
  const usuarios = store.ler('usuarios.json');
  const lista = store.ler('pedidos.json').slice().reverse().map(p => {
    const u = usuarios.find(x => x.id === p.usuarioId);
    return { ...publico(p), endereco: p.endereco, cliente: u ? { nome: u.nome, email: u.email } : null };
  });
  res.status(200).json(lista);
});

app.patch('/admin/pedidos/:id', auth.exigirAdmin, validarId, (req, res) => {
  const status = req.body && req.body.status;
  if (!['enviado', 'entregue', 'cancelado'].includes(status)) {
    return res.status(400).json({ erro: 'Status inválido. Use: enviado, entregue ou cancelado.' });
  }
  const pedidos = store.ler('pedidos.json');
  const p = pedidos.find(x => x.id === Number(req.params.id));
  if (!p) return res.status(404).json({ erro: 'Pedido não encontrado.' });
  if (status === 'enviado' && p.status !== 'pago') return res.status(409).json({ erro: 'Só é possível enviar pedidos pagos.' });
  if (status === 'entregue' && p.status !== 'enviado') return res.status(409).json({ erro: 'Só é possível entregar pedidos enviados.' });
  if (status === 'cancelado') {
    if (!['aguardando_pagamento', 'pago'].includes(p.status)) return res.status(409).json({ erro: 'Este pedido não pode mais ser cancelado.' });
    devolverEstoqueSeAberto(p);
  }
  p.status = status;
  if (typeof req.body.rastreio === 'string') p.rastreio = texto(req.body.rastreio, 40);
  store.salvar('pedidos.json', pedidos);
  res.status(200).json(publico(p));
});

// ---------- encomendas personalizadas (terços, cordões de oração etc.) ----------
const TIPOS_ENCOMENDA = ['Terço', 'Rosário', 'Komboskini', 'Chotki', 'Cordão de oração', 'Outro'];
const STATUS_ADMIN_ENCOMENDA = ['em_producao', 'pronta', 'entregue', 'cancelada'];
const PROXIMO_STATUS = { aprovada: ['em_producao', 'cancelada'], em_producao: ['pronta', 'cancelada'], pronta: ['entregue', 'cancelada'] };

// Regra de negócio do tema: a encomenda precisa indicar a tradição (Igreja sui iuris) e o tipo de peça
function validarEncomenda(req, res, next) {
  const b = req.body || {};
  if (!TIPOS_ENCOMENDA.includes(b.tipo)) {
    return res.status(400).json({ erro: `Tipo inválido. Use: ${TIPOS_ENCOMENDA.join(', ')}.` });
  }
  if (!TRADICOES.includes(b.tradicao)) {
    return res.status(400).json({ erro: 'Informe a tradição (Igreja sui iuris) da peça ou "Universal".', tradicoesAceitas: TRADICOES });
  }
  const quantidade = Number(b.quantidade);
  if (!Number.isInteger(quantidade) || quantidade < 1 || quantidade > 100) {
    return res.status(400).json({ erro: 'A quantidade deve ser um inteiro de 1 a 100.' });
  }
  const descricao = texto(b.descricao, 1000);
  if (descricao.length < 10) {
    return res.status(400).json({ erro: 'Descreva o que você quer (mínimo de 10 caracteres).' });
  }
  const nos = b.nos === undefined || b.nos === '' || b.nos === null ? null : Number(b.nos);
  if (nos !== null && (!Number.isInteger(nos) || nos < 1 || nos > 500)) {
    return res.status(400).json({ erro: 'O número de nós/contas deve ser um inteiro de 1 a 500.' });
  }
  const cep = String(b.cep || '').replace(/\D/g, '');
  const telefone = String(b.telefone || '').replace(/\D/g, '');
  if (cep.length !== 8) return res.status(400).json({ erro: 'CEP inválido: informe 8 dígitos.' });
  if (telefone.length < 10 || telefone.length > 11) return res.status(400).json({ erro: 'Telefone inválido: informe DDD + número.' });
  req.encomenda = {
    tipo: b.tipo, tradicao: b.tradicao, quantidade, nos, descricao,
    material: texto(b.material, 80), cor: texto(b.cor, 60), cruz: texto(b.cruz, 80), cep, telefone
  };
  next();
}

// Validação dos campos que a administração pode alterar (orçamento e andamento)
function validarOrcamento(req, res, next) {
  const b = req.body || {};
  const o = {};
  if (b.status !== undefined) {
    if (!STATUS_ADMIN_ENCOMENDA.includes(b.status)) {
      return res.status(400).json({ erro: `Status inválido. Use: ${STATUS_ADMIN_ENCOMENDA.join(', ')} (o orçamento é enviado informando "valor").` });
    }
    o.status = b.status;
  }
  if (b.valor !== undefined) {
    const v = Number(b.valor);
    if (!Number.isFinite(v) || v <= 0 || v > 100000) return res.status(400).json({ erro: 'O valor do orçamento deve ser maior que 0.' });
    o.valor = carrinho.arred(v);
  }
  if (b.frete !== undefined && b.frete !== '') {
    const f = Number(b.frete);
    if (!Number.isFinite(f) || f < 0 || f > 1000) return res.status(400).json({ erro: 'O frete deve ser um valor entre 0 e 1000.' });
    o.frete = carrinho.arred(f);
  }
  if (b.prazoProducaoDias !== undefined) {
    const d = Number(b.prazoProducaoDias);
    if (!Number.isInteger(d) || d < 0 || d > 180) return res.status(400).json({ erro: 'O prazo de produção deve ser um inteiro de dias úteis (0 a 180).' });
    o.prazoProducaoDias = d;
  }
  if (typeof b.observacao === 'string') o.observacao = texto(b.observacao, 500);
  if (!Object.keys(o).length) return res.status(400).json({ erro: 'Nada para atualizar.' });
  req.orcamento = o;
  next();
}

function encomendaPublica(e) {
  const { usuarioId, ...resto } = e;
  return resto;
}

app.post('/encomendas', auth.exigirLogin, limitar(20, 15 * 60 * 1000), validarEncomenda, (req, res) => {
  const lista = store.ler('encomendas.json');
  const nova = {
    id: proximoId(lista), usuarioId: req.usuario.id, ...req.encomenda,
    status: 'recebida', criadoEm: new Date().toISOString(), orcamento: null
  };
  lista.push(nova);
  store.salvar('encomendas.json', lista);
  res.status(201).json(encomendaPublica(nova));
});

app.get('/encomendas/minhas', auth.exigirLogin, (req, res) => {
  const minhas = store.ler('encomendas.json').filter(e => e.usuarioId === req.usuario.id).reverse();
  res.status(200).json(minhas.map(encomendaPublica));
});

// O cliente aprova ou recusa o orçamento recebido
app.patch('/encomendas/:id/responder', auth.exigirLogin, validarId, (req, res) => {
  const acao = req.body && req.body.acao;
  if (!['aprovar', 'recusar'].includes(acao)) return res.status(400).json({ erro: 'Ação inválida. Use: aprovar ou recusar.' });
  const lista = store.ler('encomendas.json');
  const e = lista.find(x => x.id === Number(req.params.id) && x.usuarioId === req.usuario.id);
  if (!e) return res.status(404).json({ erro: 'Encomenda não encontrada.' });
  if (e.status !== 'orcada') return res.status(409).json({ erro: 'Só é possível responder a uma encomenda com orçamento enviado.' });
  e.status = acao === 'aprovar' ? 'aprovada' : 'recusada';
  store.salvar('encomendas.json', lista);
  res.status(200).json(encomendaPublica(e));
});

app.get('/admin/encomendas', auth.exigirAdmin, (req, res) => {
  const usuarios = store.ler('usuarios.json');
  const lista = store.ler('encomendas.json').slice().reverse().map(e => {
    const u = usuarios.find(x => x.id === e.usuarioId);
    return { ...encomendaPublica(e), cliente: u ? { nome: u.nome, email: u.email } : null };
  });
  res.status(200).json(lista);
});

app.patch('/admin/encomendas/:id', auth.exigirAdmin, validarId, validarOrcamento, (req, res) => {
  const lista = store.ler('encomendas.json');
  const e = lista.find(x => x.id === Number(req.params.id));
  if (!e) return res.status(404).json({ erro: 'Encomenda não encontrada.' });
  const o = req.orcamento;
  const transporte = () => carrinho.diasTransporte(e.cep || '00000000');

  if (o.valor !== undefined) { // enviar/atualizar orçamento
    if (!['recebida', 'orcada'].includes(e.status)) return res.status(409).json({ erro: 'Esta encomenda não aceita novo orçamento.' });
    const prazo = o.prazoProducaoDias !== undefined ? o.prazoProducaoDias : (e.orcamento && e.orcamento.prazoProducaoDias);
    if (prazo === undefined || prazo === null) return res.status(400).json({ erro: 'Informe o prazo de produção (dias úteis) junto com o valor.' });
    e.orcamento = {
      valor: o.valor, frete: o.frete !== undefined ? o.frete : 0, prazoProducaoDias: prazo,
      entregaPrevista: carrinho.somarDiasUteis(prazo + transporte()),
      observacao: o.observacao || '', orcadoEm: new Date().toISOString()
    };
    e.status = 'orcada';
  } else if (o.status) { // andamento
    const permitidos = PROXIMO_STATUS[e.status] || [];
    if (!permitidos.includes(o.status)) {
      if (o.status === 'cancelada' && ['recebida', 'orcada'].includes(e.status)) { /* pode cancelar antes de aprovar */ }
      else return res.status(409).json({ erro: 'Mudança de status não permitida neste momento.' });
    }
    e.status = o.status;
    if (o.status === 'em_producao' && e.orcamento) { // a contagem do prazo começa quando a produção começa
      e.orcamento.entregaPrevista = carrinho.somarDiasUteis(e.orcamento.prazoProducaoDias + transporte());
    }
  } else if (o.observacao !== undefined && e.orcamento) {
    e.orcamento.observacao = o.observacao;
  } else {
    return res.status(400).json({ erro: 'Nada para atualizar.' });
  }
  store.salvar('encomendas.json', lista);
  res.status(200).json(encomendaPublica(e));
});

// ---------- dados da loja, painel e configurações ----------
const LOJA = {
  nome: process.env.NOME_LOJA || 'Cordão de Oração',
  whatsapp: String(process.env.WHATSAPP || '').replace(/\D/g, ''),
  email: process.env.EMAIL_CONTATO || '',
  instagram: String(process.env.INSTAGRAM || '').replace(/^@/, ''),
  razaoSocial: process.env.RAZAO_SOCIAL || '',
  documento: process.env.CNPJ_CPF || ''
};
const baseUrl = () => (process.env.BASE_URL || `http://localhost:${PORTA}`).replace(/\/$/, '');

// A página lê estes dados para mostrar WhatsApp, e-mail e responsável pelos dados (LGPD)
app.get('/config', (req, res) => res.status(200).json(LOJA));
app.get('/saude', (req, res) => res.status(200).json({ ok: true }));

app.get('/robots.txt', (req, res) => {
  res.type('text/plain').send(`User-agent: *\nDisallow: /admin.html\nDisallow: /conta.html\nSitemap: ${baseUrl()}/sitemap.xml\n`);
});
app.get('/sitemap.xml', (req, res) => {
  const fixas = ['/', '/encomenda.html', '/ajuda.html', '/politica.html', '/termos.html'];
  const produtos = store.ler('produtos.json').filter(p => p.ativo !== false).map(p => `/produto.html?id=${p.id}`);
  const xml = [...fixas, ...produtos].map(u => `  <url><loc>${baseUrl()}${u}</loc></url>`).join('\n');
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${xml}\n</urlset>\n`);
});

app.get('/admin/resumo', auth.exigirAdmin, (req, res) => {
  const pedidos = store.ler('pedidos.json');
  const produtos = store.ler('produtos.json');
  const encomendas = store.ler('encomendas.json');
  const mes = new Date().toISOString().slice(0, 7);
  const pagos = pedidos.filter(p => ['pago', 'enviado', 'entregue'].includes(p.status));
  const soma = lista => carrinho.arred(lista.reduce((t, p) => t + (p.total || 0), 0));
  res.status(200).json({
    faturamentoTotal: soma(pagos),
    faturamentoMes: soma(pagos.filter(p => String(p.criadoEm).startsWith(mes))),
    pedidosParaEnviar: pedidos.filter(p => p.status === 'pago').length,
    pedidosAguardandoPagamento: pedidos.filter(p => p.status === 'aguardando_pagamento').length,
    encomendasParaOrcar: encomendas.filter(e => e.status === 'recebida').length,
    encomendasAprovadas: encomendas.filter(e => ['aprovada', 'em_producao'].includes(e.status)).length,
    produtosAtivos: produtos.filter(p => p.ativo !== false).length,
    estoqueBaixo: produtos.filter(p => p.ativo !== false && p.estoque <= 2).map(p => ({ id: p.id, nome: p.nome, estoque: p.estoque }))
  });
});

// Frete e prazos: editáveis no painel (em hospedagem não dá para editar os arquivos JSON na mão)
function validarFrete(req, res, next) {
  const b = req.body || {};
  const num = (v, min, max) => Number.isFinite(Number(v)) && v !== '' && v !== null && Number(v) >= min && Number(v) <= max;
  if (!num(b.valorPadrao, 0, 1000)) return res.status(400).json({ erro: 'O frete padrão deve estar entre 0 e 1000.' });
  if (!num(b.gratisAcimaDe, 0, 100000)) return res.status(400).json({ erro: 'O valor do frete grátis deve estar entre 0 e 100000.' });
  if (!Number.isInteger(Number(b.prazoPadraoDias)) || !num(b.prazoPadraoDias, 0, 60)) return res.status(400).json({ erro: 'O prazo padrão deve ser um inteiro de 0 a 60 dias úteis.' });
  const valores = {}, prazos = {};
  for (let d = 0; d <= 9; d++) {
    const v = (b.porPrimeiroDigitoCep || {})[d], z = (b.prazoPorPrimeiroDigitoCep || {})[d];
    if (v !== undefined && v !== '' && v !== null) {
      if (!num(v, 0, 1000)) return res.status(400).json({ erro: `Frete inválido para o CEP iniciado em ${d}.` });
      valores[d] = carrinho.arred(Number(v));
    }
    if (z !== undefined && z !== '' && z !== null) {
      if (!Number.isInteger(Number(z)) || !num(z, 0, 60)) return res.status(400).json({ erro: `Prazo inválido para o CEP iniciado em ${d}.` });
      prazos[d] = Number(z);
    }
  }
  req.frete = {
    gratisAcimaDe: carrinho.arred(Number(b.gratisAcimaDe)), valorPadrao: carrinho.arred(Number(b.valorPadrao)),
    porPrimeiroDigitoCep: valores, prazoPadraoDias: Number(b.prazoPadraoDias), prazoPorPrimeiroDigitoCep: prazos
  };
  next();
}
app.get('/admin/frete', auth.exigirAdmin, (req, res) => res.status(200).json(store.ler('frete.json')));
app.put('/admin/frete', auth.exigirAdmin, validarFrete, (req, res) => {
  store.salvar('frete.json', req.frete);
  res.status(200).json(req.frete);
});

function validarCupom(req, res, next) {
  const codigo = String(req.params.codigo || '').toUpperCase();
  const b = req.body || {};
  if (!/^[A-Z0-9]{3,20}$/.test(codigo)) return res.status(400).json({ erro: 'O código deve ter de 3 a 20 letras ou números, sem espaços.' });
  const percentual = Number(b.percentual);
  if (!Number.isFinite(percentual) || percentual < 1 || percentual > 90) return res.status(400).json({ erro: 'O desconto deve ser de 1% a 90%.' });
  req.cupom = { codigo, dados: { percentual, ativo: b.ativo !== false } };
  next();
}
app.get('/admin/cupons', auth.exigirAdmin, (req, res) => res.status(200).json(store.ler('cupons.json')));
app.put('/admin/cupons/:codigo', auth.exigirAdmin, validarCupom, (req, res) => {
  const cupons = store.ler('cupons.json');
  cupons[req.cupom.codigo] = req.cupom.dados;
  store.salvar('cupons.json', cupons);
  res.status(200).json({ codigo: req.cupom.codigo, ...req.cupom.dados });
});
app.delete('/admin/cupons/:codigo', auth.exigirAdmin, (req, res) => {
  const cupons = store.ler('cupons.json');
  const codigo = String(req.params.codigo || '').toUpperCase();
  if (!Object.hasOwn(cupons, codigo)) return res.status(404).json({ erro: 'Cupom não encontrado.' });
  delete cupons[codigo];
  store.salvar('cupons.json', cupons);
  res.status(204).end();
});

// ---------- páginas estáticas ----------
app.use('/uploads', express.static(store.UPLOADS_DIR, { index: false }));
app.use(express.static(path.join(__dirname, 'public')));

app.use((req, res) => res.status(404).json({ erro: 'Rota não encontrada.' }));

app.listen(PORTA, () => {
  console.log(`[${NOME_PROJETO}] Servidor ativo em http://localhost:${PORTA}`);
  if (auth.ATIVIDADE) {
    console.log('MODO ATIVIDADE: rotas de produtos abertas, sem login de administrador. Não use em produção.');
  }
  if (pagamento.SIMULADO) console.log('MODO DEMONSTRAÇÃO DE PAGAMENTO: sem MP_ACCESS_TOKEN, os pedidos são aprovados sem cobrança.');
  else if (!process.env.MP_ACCESS_TOKEN) console.log('Aviso: MP_ACCESS_TOKEN ausente — o pagamento ficará indisponível.');
});
