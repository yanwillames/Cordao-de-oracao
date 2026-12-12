// Sessão por cookie assinado (HttpOnly, SameSite=Strict, Secure em produção) + CSRF + papéis.
const crypto = require('crypto');
const store = require('./store');

// Modo da atividade: rotas de produtos abertas para os testes/prints. Ative com: npm run atividade
const ATIVIDADE = process.argv.includes('--atividade');
const PRODUCAO = process.env.NODE_ENV === 'production';

const SEGREDO = process.env.SESSION_SECRET || (PRODUCAO ? null : crypto.randomBytes(32).toString('hex'));
if (!SEGREDO) {
  console.error('Defina a variável SESSION_SECRET (texto longo e aleatório) em produção.');
  process.exit(1);
}
const DURACAO_MS = 7 * 24 * 3600 * 1000;

function assinar(texto) {
  return crypto.createHmac('sha256', SEGREDO).update(texto).digest('base64url');
}
function criarToken(uid) {
  const corpo = Buffer.from(JSON.stringify({ uid, exp: Date.now() + DURACAO_MS })).toString('base64url');
  return `${corpo}.${assinar(corpo)}`;
}
function lerToken(token) {
  if (typeof token !== 'string') return null;
  const [corpo, ass] = token.split('.');
  if (!corpo || !ass) return null;
  const a = Buffer.from(ass), b = Buffer.from(assinar(corpo));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const dados = JSON.parse(Buffer.from(corpo, 'base64url').toString());
    return dados.exp > Date.now() ? dados : null;
  } catch (e) { return null; }
}
function cookies(req) {
  const saida = {};
  (req.headers.cookie || '').split(';').forEach(par => {
    const i = par.indexOf('=');
    if (i > 0) {
      try { saida[par.slice(0, i).trim()] = decodeURIComponent(par.slice(i + 1).trim()); } catch (e) { /* ignora */ }
    }
  });
  return saida;
}
function atributos(httpOnly) {
  return `Path=/; SameSite=Strict; Max-Age=${DURACAO_MS / 1000}${httpOnly ? '; HttpOnly' : ''}${PRODUCAO ? '; Secure' : ''}`;
}

function iniciarSessao(res, uid) {
  const csrf = crypto.randomBytes(24).toString('hex');
  res.setHeader('Set-Cookie', [`sessao=${criarToken(uid)}; ${atributos(true)}`, `csrf=${csrf}; ${atributos(false)}`]);
}
function encerrarSessao(res) {
  res.setHeader('Set-Cookie', ['sessao=; Path=/; Max-Age=0', 'csrf=; Path=/; Max-Age=0']);
}

// Global: descobre o usuário logado a partir do cookie (papel vem sempre do arquivo, não do token).
function carregarSessao(req, res, next) {
  req.usuario = null;
  const dados = lerToken(cookies(req).sessao);
  if (dados && store.existe('usuarios.json')) {
    req.usuario = store.ler('usuarios.json').find(u => u.id === dados.uid) || null;
  }
  next();
}

// Global: exige token CSRF em alterações feitas com sessão ativa (requisições sem sessão não precisam).
function exigirCsrf(req, res, next) {
  if (ATIVIDADE && req.path === '/login') return next();
  if (!req.usuario || ['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const cookie = cookies(req).csrf || '';
  const header = String(req.headers['x-csrf-token'] || '');
  const a = Buffer.from(cookie), b = Buffer.from(header);
  if (!cookie || a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(403).json({ erro: 'Token CSRF inválido. Recarregue a página.' });
  }
  next();
}

function exigirLogin(req, res, next) {
  if (!req.usuario) return res.status(401).json({ erro: 'Faça login para continuar.' });
  next();
}

function ehAdmin(req) {
  return ATIVIDADE || (!!req.usuario && req.usuario.papel === 'admin');
}
function exigirAdmin(req, res, next) {
  if (ATIVIDADE) return next();
  if (!req.usuario) return res.status(401).json({ erro: 'Faça login como administrador.' });
  if (req.usuario.papel !== 'admin') return res.status(403).json({ erro: 'Acesso restrito ao administrador.' });
  next();
}

module.exports = {
  ATIVIDADE, PRODUCAO, iniciarSessao, encerrarSessao, carregarSessao,
  exigirCsrf, exigirLogin, exigirAdmin, ehAdmin
};
