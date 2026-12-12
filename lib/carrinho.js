// Cálculo de carrinho 100% no servidor: preço, estoque, cupom e frete nunca vêm do navegador.
const store = require('./store');

const arred = v => Math.round(v * 100) / 100;

// ---- prazos (dias úteis, sem feriados: é uma estimativa) ----
function hojeBR() { // 'AAAA-MM-DD' no fuso de Brasília
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
}
function somarDiasUteis(n) { // data de hoje + n dias úteis, como 'AAAA-MM-DD'
  const d = new Date(hojeBR() + 'T12:00:00Z');
  let falta = n;
  while (falta > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    const w = d.getUTCDay();
    if (w !== 0 && w !== 6) falta--;
  }
  return d.toISOString().slice(0, 10);
}
function diasTransporte(cep) { // dias úteis de transporte, pela tabela editável data/frete.json
  const cfg = store.ler('frete.json');
  const tabela = cfg.prazoPorPrimeiroDigitoCep || {};
  const d = String(cep).replace(/\D/g, '')[0];
  return Object.hasOwn(tabela, d) ? tabela[d] : (cfg.prazoPadraoDias ?? 7);
}

function calcular({ itens, cupom, cep }) {
  const catalogo = store.ler('produtos.json');
  let subtotal = 0;
  let preparo = 0; // maior prazo de preparo entre os itens (0 = pronta entrega)
  const detalhe = [];
  for (const it of itens) {
    const p = catalogo.find(x => x.id === it.id && x.ativo !== false);
    if (!p) return { status: 404, erro: `Produto ${it.id} não encontrado.` };
    if (it.quantidade > p.estoque) {
      return { status: 409, erro: `Estoque insuficiente para "${p.nome}" (disponível: ${p.estoque}).` };
    }
    const total = arred(p.preco * it.quantidade);
    subtotal += total;
    preparo = Math.max(preparo, p.prazoPreparoDias || 0);
    detalhe.push({ id: p.id, nome: p.nome, precoUnitario: p.preco, quantidade: it.quantidade, total });
  }
  subtotal = arred(subtotal);

  let desconto = 0;
  let cupomAplicado = null;
  if (cupom) {
    const cupons = store.ler('cupons.json');
    const codigo = String(cupom).trim().toUpperCase();
    const c = Object.hasOwn(cupons, codigo) ? cupons[codigo] : null;
    if (!c || !c.ativo) return { status: 400, erro: 'Cupom inválido.' };
    desconto = arred(subtotal * (c.percentual / 100));
    cupomAplicado = codigo;
  }

  let frete = null;
  let prazoDias = null;
  let entregaPrevista = null;
  if (cep) {
    const digitos = String(cep).replace(/\D/g, '');
    if (digitos.length !== 8) return { status: 400, erro: 'CEP inválido: informe 8 dígitos.' };
    const cfg = store.ler('frete.json');
    const tabela = cfg.porPrimeiroDigitoCep || {};
    const base = Object.hasOwn(tabela, digitos[0]) ? tabela[digitos[0]] : cfg.valorPadrao;
    frete = subtotal - desconto >= cfg.gratisAcimaDe ? 0 : base;
    prazoDias = preparo + diasTransporte(digitos);
    entregaPrevista = somarDiasUteis(prazoDias);
  }

  const total = arred(subtotal - desconto + (frete || 0));
  return { dados: { itens: detalhe, subtotal, desconto, cupom: cupomAplicado, frete, total,
    prazoPreparoDias: preparo, prazoDias, entregaPrevista } };
}

// Reserva (baixa) ou devolve estoque. sinal = -1 reserva, +1 devolve.
function ajustarEstoque(itens, sinal) {
  const catalogo = store.ler('produtos.json');
  for (const it of itens) {
    const p = catalogo.find(x => x.id === it.id);
    if (p) p.estoque = Math.max(0, p.estoque + sinal * it.quantidade);
  }
  store.salvar('produtos.json', catalogo);
}

module.exports = { calcular, ajustarEstoque, arred, somarDiasUteis, diasTransporte };
