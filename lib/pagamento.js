// Integração com o Mercado Pago (Checkout Pro: Pix, cartão e boleto ficam na página do Mercado Pago,
// então nenhum dado de cartão passa pelo nosso servidor).
const API = 'https://api.mercadopago.com';

// Modo demonstração: fora de produção e sem MP_ACCESS_TOKEN, o pedido é aprovado na hora (sem cobrar nada),
// para apresentar/testar o fluxo completo. Em produção isso NUNCA ativa.
const SIMULADO = process.env.NODE_ENV !== 'production' && !process.env.MP_ACCESS_TOKEN;

function token() {
  const t = process.env.MP_ACCESS_TOKEN;
  if (!t) throw new Error('MP_ACCESS_TOKEN não configurado.');
  return t;
}
function baseUrl() {
  return (process.env.BASE_URL || `http://localhost:${process.env.PORT || 3000}`).replace(/\/$/, '');
}

async function chamar(metodo, caminho, corpo) {
  const r = await fetch(API + caminho, {
    method: metodo,
    headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' },
    body: corpo ? JSON.stringify(corpo) : undefined,
    signal: AbortSignal.timeout(15000)
  });
  const dados = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Mercado Pago respondeu ${r.status}: ${dados.message || 'erro'}`);
  return dados;
}

async function criarPreferencia(pedido, usuario) {
  const base = baseUrl();
  const volta = `${base}/conta.html?pedido=${pedido.id}`;
  const dados = await chamar('POST', '/checkout/preferences', {
    items: [{
      id: String(pedido.id),
      title: `Pedido #${pedido.id} - Cordão de Oração`,
      quantity: 1,
      currency_id: 'BRL',
      unit_price: pedido.total
    }],
    payer: { email: usuario.email, name: usuario.nome },
    external_reference: String(pedido.id),
    back_urls: { success: volta, pending: volta, failure: volta },
    auto_return: 'approved',
    notification_url: `${base}/webhooks/mercadopago`,
    expires: true,
    expiration_date_to: pedido.expiraEm
  });
  return { id: dados.id, url: dados.init_point };
}

// O webhook nunca confia no corpo recebido: sempre consulta o pagamento direto na API do Mercado Pago.
async function buscarPagamento(id) {
  return chamar('GET', `/v1/payments/${encodeURIComponent(id)}`);
}

module.exports = { criarPreferencia, buscarPagamento, SIMULADO };
