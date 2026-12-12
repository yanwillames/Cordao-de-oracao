(function () {
  'use strict';

  const params = new URLSearchParams(location.search);
  const destino = destinoSeguro(params.get('next'), null);

  function mostrarAba(login) {
    $('form-login').hidden = !login;
    $('form-cadastro').hidden = login;
    $('aba-login').classList.toggle('ativa', login);
    $('aba-cadastro').classList.toggle('ativa', !login);
    $('msg-visitante').textContent = '';
  }

  async function iniciar() {
    const r = await api('GET', '/sessao');
    const usuario = r.ok && r.dados ? r.dados.usuario : null;
    $('visitante').hidden = !!usuario;
    $('logado').hidden = !usuario;
    if (!usuario) return;
    $('nome-usuario').textContent = usuario.nome;
    $('email-usuario').textContent = usuario.email;
    $('link-admin').hidden = usuario.papel !== 'admin';
    carregarPedidos();
    carregarEncomendas();
    if (params.get('pedido')) acompanharPagamento();
  }

  function desenharPedido(p) {
    const box = el('div', 'pedido');
    const topo = el('div', 'topo');
    topo.append(el('strong', '', `Pedido #${p.id}`), el('span', 'tag', STATUS[p.status] || p.status));
    box.appendChild(topo);
    p.itens.forEach(i => box.appendChild(el('span', 'meta', `${i.quantidade} × ${i.nome}`)));
    box.appendChild(el('span', '', `Total: ${brl(p.total)}`));
    box.appendChild(el('span', 'meta', `Feito em ${new Date(p.criadoEm).toLocaleString('pt-BR')}`));
    if (p.rastreio) box.appendChild(el('span', 'meta', `Código de rastreio: ${p.rastreio}`));
    if (p.entregaPrevista && !['cancelado', 'entregue'].includes(p.status)) {
      box.appendChild(el('span', 'meta', `Entrega prevista: até ${fmtData(p.entregaPrevista)}`));
    }
    if (p.status === 'aguardando_pagamento') {
      box.appendChild(el('span', 'meta', `Se não for pago até ${new Date(p.expiraEm).toLocaleString('pt-BR')}, o pedido é cancelado.`));
    }
    return box;
  }

  async function carregarPedidos() {
    const r = await api('GET', '/pedidos/meus');
    const lista = $('pedidos');
    lista.replaceChildren();
    if (!r.ok || !r.dados.length) { lista.appendChild(el('p', 'meta', 'Você ainda não fez pedidos.')); return; }
    r.dados.forEach(p => lista.appendChild(desenharPedido(p)));
  }

  function desenharEncomenda(e) {
    const box = el('div', 'pedido');
    const topo = el('div', 'topo');
    topo.append(el('strong', '', `Encomenda #${e.id} · ${e.quantidade} × ${e.tipo}`), el('span', 'tag', STATUS[e.status] || e.status));
    box.appendChild(topo);
    box.appendChild(el('span', 'meta', `Tradição ${e.tradicao}${e.nos ? ' · ' + e.nos + ' nós/contas' : ''}${e.material ? ' · ' + e.material : ''}${e.cor ? ' · ' + e.cor : ''}`));
    box.appendChild(el('span', 'meta', e.descricao));
    const o = e.orcamento;
    if (o) {
      box.appendChild(el('span', '', `Orçamento: ${brl(o.valor)} + frete ${brl(o.frete)} = ${brl(o.valor + o.frete)}`));
      box.appendChild(el('span', 'meta', `Prazo de produção: ${o.prazoProducaoDias} dias úteis · Entrega prevista: até ${fmtData(o.entregaPrevista)}`));
      if (o.observacao) box.appendChild(el('span', 'meta', `Observação: ${o.observacao}`));
    }
    if (e.status === 'orcada') {
      const acoes = el('div', 'acoes');
      const aviso = el('span', 'erro');
      const resp = async acao => {
        const r = await api('PATCH', `/encomendas/${e.id}/responder`, { acao });
        if (!r.ok) { aviso.textContent = (r.dados && r.dados.erro) || 'Erro.'; return; }
        carregarEncomendas();
      };
      const ok = el('button', 'btn-cta', 'Aprovar orçamento');
      const no = el('button', 'btn-sec', 'Recusar');
      ok.addEventListener('click', () => resp('aprovar'));
      no.addEventListener('click', () => resp('recusar'));
      acoes.append(ok, no, aviso);
      box.appendChild(acoes);
    }
    if (e.status === 'aprovada') box.appendChild(el('span', 'meta', 'Aprovada! A loja entrará em contato pelo telefone informado para combinar o pagamento e iniciar a produção.'));
    return box;
  }

  async function carregarEncomendas() {
    const r = await api('GET', '/encomendas/minhas');
    const lista = $('encomendas');
    lista.replaceChildren();
    if (!r.ok || !r.dados.length) { lista.appendChild(el('p', 'meta', 'Você ainda não fez encomendas personalizadas.')); return; }
    r.dados.forEach(e => lista.appendChild(desenharEncomenda(e)));
  }

  // Ao voltar do Mercado Pago, a confirmação chega por webhook; consultamos algumas vezes.
  async function acompanharPagamento() {
    const aviso = $('aviso-pedido');
    aviso.textContent = 'Confirmando seu pagamento...';
    for (let i = 0; i < 6; i++) {
      const r = await api('GET', `/pedidos/${encodeURIComponent(params.get('pedido'))}`);
      if (r.ok && r.dados.status !== 'aguardando_pagamento') {
        aviso.textContent = r.dados.status === 'pago' ? 'Pagamento confirmado. Obrigado!' : '';
        carregarPedidos();
        return;
      }
      await new Promise(ok => setTimeout(ok, 4000));
    }
    aviso.textContent = 'Seu pagamento ainda não foi confirmado. Se você já pagou, a confirmação pode levar alguns minutos.';
    carregarPedidos();
  }

  async function entrar(email, senha) {
    const r = await api('POST', '/login', { email, senha });
    if (!r.ok) { $('msg-visitante').textContent = (r.dados && r.dados.erro) || 'Não foi possível entrar.'; return false; }
    if (destino) location.href = destino; else iniciar();
    return true;
  }

  $('aba-login').addEventListener('click', () => mostrarAba(true));
  $('aba-cadastro').addEventListener('click', () => mostrarAba(false));

  $('form-login').addEventListener('submit', ev => {
    ev.preventDefault();
    entrar($('login-email').value, $('login-senha').value);
  });

  $('form-cadastro').addEventListener('submit', async ev => {
    ev.preventDefault();
    const msg = $('msg-visitante');
    const r = await api('POST', '/usuarios', {
      nome: $('cad-nome').value, email: $('cad-email').value, senha: $('cad-senha').value,
      aceitouPolitica: $('cad-aceite').checked
    });
    if (!r.ok) { msg.textContent = (r.dados && r.dados.erro) || 'Não foi possível criar a conta.'; return; }
    entrar($('cad-email').value, $('cad-senha').value);
  });

  $('sair').addEventListener('click', async () => { await api('POST', '/logout'); location.href = '/'; });

  $('form-excluir').addEventListener('submit', async ev => {
    ev.preventDefault();
    if (!confirm('Tem certeza? Sua conta será excluída definitivamente.')) return;
    const r = await api('DELETE', '/conta', { senha: $('excluir-senha').value });
    if (!r.ok) { $('msg-excluir').textContent = (r.dados && r.dados.erro) || 'Não foi possível excluir.'; return; }
    location.href = '/';
  });

  iniciar();
})();
