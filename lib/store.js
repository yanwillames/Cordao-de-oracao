// Armazenamento em arquivos JSON (exigido pela atividade).
// Em produção, aponte DATA_DIR para um disco/volume persistente da hospedagem.
const fs = require('fs');
const path = require('path');

const SEED_DIR = path.join(__dirname, '..', 'data');
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : SEED_DIR;
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');

const PADROES = {
  'usuarios.json': [],
  'produtos.json': [],
  'pedidos.json': [],
  'encomendas.json': [],
  'categorias.json': [
    'Ícones', 'Imagens Sacras', 'Terços', 'Rosários', 'Komboskini', 'Livros',
    'Novenas', 'Cruzes', 'Medalhas', 'Escapulários', 'Velas',
    'Artigos Litúrgicos', 'Incensários', 'Água Benta', 'Estampas Devocionais',
    'Kits de Oração'
  ],
  'cupons.json': {
    MEMENTO10: { percentual: 10, ativo: true },
    ETERNIDADE15: { percentual: 15, ativo: true }
  },
  // Tabela de frete editável: valor por 1º dígito do CEP; grátis acima de "gratisAcimaDe".
  'frete.json': { gratisAcimaDe: 400, valorPadrao: 24.9, porPrimeiroDigitoCep: {}, prazoPadraoDias: 7, prazoPorPrimeiroDigitoCep: { '5': 3, '4': 5, '6': 5 } }
};

function caminho(nome) { return path.join(DATA_DIR, nome); }
function existe(nome) { return fs.existsSync(caminho(nome)); }
function ler(nome) { return JSON.parse(fs.readFileSync(caminho(nome), 'utf8')); }
function salvar(nome, dados) {
  const arq = caminho(nome);
  const tmp = arq + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(dados, null, 2), 'utf8');
  fs.renameSync(tmp, arq);
}

function iniciar() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  const seed = path.join(SEED_DIR, 'produtos.json');
  // CATALOGO_VAZIO=true: a loja no ar começa sem os produtos de exemplo, só com o que você cadastrar
  if (process.env.CATALOGO_VAZIO !== 'true' && DATA_DIR !== SEED_DIR && !existe('produtos.json') && fs.existsSync(seed)) {
    fs.copyFileSync(seed, caminho('produtos.json'));
  }
  for (const [nome, padrao] of Object.entries(PADROES)) {
    if (!existe(nome)) salvar(nome, padrao);
  }
}

module.exports = { DATA_DIR, UPLOADS_DIR, caminho, existe, ler, salvar, iniciar };
