(function () {
  'use strict';

  let editandoId = null;
  let imagemAtual = '';
  let categorias = [];

  // ----- acesso -----
  async function iniciar() {
    const r = await api('GET', '/sessao');
    const u = r.ok && r.dados ? r.dados.usuario : null;
    const admin = (r.ok && r.dados && r.dados.atividade) || (!!u && u.papel === 'admin');
    $('acesso').hidden = admin;
    $('painel').hidden = !admin;
    $('sair').hidden = !u;
    if (r.ok && r.dados && r.dados.atividade) $('aviso-modo').hidden = false;
    if (admin) { await carregarOpcoes(); carregarProdutos(); }
  }

  $('form-login').addEventListener('submit', async ev => {
    ev.preventDefault();
    const r = await api('POST', '/login', { email: $('login-email').value, senha: $('login-senha').value });
    if (!r.ok) { $('msg-login').textContent = (r.dados && r.dados.erro) || 'Não foi possível entrar.'; return; }
    if (r.dados.usuario.papel !== 'admin') {
      await api('POST', '/logout');
      $('msg-login').textContent = 'Esta conta não é de administrador.';
      return;
    }
    iniciar();
  });
  $('sair').addEventListener('click', async () => { await api('POST', '/logout'); location.href = '/'; });

  // ----- abas -----
  function aba(nome) {
    ['resumo', 'produtos', 'pedidos', 'encomendas', 'categorias', 'config'].forEach(n => {
      $('tela-' + n).hidden = n !== nome;
      $('aba-' + n).classList.toggle('ativa', n === nome);
    });
    if (nome === 'resumo') carregarResumo();
    if (nome === 'config') carregarConfig();
    if (nome === 'pedidos') carregarPedidos();
    if (nome === 'encomendas') carregarEncomendas();
    if (nome === 'categorias') desenharCategorias();
  }
  ['resumo', 'produtos', 'pedidos', 'encomendas', 'categorias', 'config'].forEach(n => $('aba-' + n).addEventListener('click', () => aba(n)));

  // ----- opções (categorias e tradições) -----
  async function carregarOpcoes() {
    const [rc, rt] = await Promise.all([api('GET', '/categorias'), api('GET', '/tradicoes')]);
    categorias = rc.ok ? rc.dados : [];
    preencherSelect($('p-categoria'), categorias);
    preencherSelect($('p-tradicao'), rt.ok ? rt.dados : []);
  }
  function preencherSelect(sel, valores) {
    const atual = sel.value;
    sel.replaceChildren();
    valores.forEach(v => sel.appendChild(new Option(v, v)));
    if (atual) sel.value = atual;
  }

  // ----- produtos -----
  async function carregarProdutos() {
    const r = await api('GET', '/produtos?todos=1');
    const corpo = $('lista-produtos');
    corpo.replaceChildren();
    if (!r.ok) return;
    r.dados.forEach(p => {
      const tr = el('tr');
      const tdFoto = el('td');
      if (p.imagem) { const img = el('img'); img.src = p.imagem; img.alt = ''; tdFoto.appendChild(img); }
      tr.appendChild(tdFoto);
      [p.nome, p.categoria, p.tradicao, brl(p.preco), String(p.estoque), p.prazoPreparoDias > 0 ? p.prazoPreparoDias + ' d.u.' : 'Pronta entrega', p.ativo === false ? 'Não' : 'Sim']
        .forEach(t => tr.appendChild(el('td', '', t)));
      const tdAcoes = el('td'); const box = el('div', 'acoes');
      const editar = el('button', 'btn-sec', 'Editar');
      editar.addEventListener('click', () => preencherForm(p));
      const excluir = el('button', 'btn-perigo', 'Excluir');
      excluir.addEventListener('click', async () => {
        if (!confirm(`Excluir "${p.nome}"?`)) return;
        const rr = await api('DELETE', `/produtos/${p.id}`);
        if (!rr.ok) { $('msg-produto').textContent = (rr.dados && rr.dados.erro) || 'Erro ao excluir.'; return; }
        carregarProdutos();
      });
      box.append(editar, excluir); tdAcoes.appendChild(box); tr.appendChild(tdAcoes);
      corpo.appendChild(tr);
    });
  }

  function limparForm() {
    editandoId = null; imagemAtual = '';
    $('form-produto').reset();
    $('p-ativo').checked = true; $('p-estoque').value = 1; $('p-prazo').value = 0;
    $('p-previa').hidden = true;
    $('titulo-form').textContent = 'Novo produto';
    $('cancelar-edicao').hidden = true;
  }
  function preencherForm(p) {
    editandoId = p.id; imagemAtual = p.imagem || '';
    $('p-nome').value = p.nome; $('p-preco').value = p.preco; $('p-estoque').value = p.estoque; $('p-prazo').value = p.prazoPreparoDias || 0;
    $('p-categoria').value = p.categoria; $('p-tradicao').value = p.tradicao;
    $('p-material').value = p.material; $('p-descricao').value = p.descricao || '';
    $('p-ativo').checked = p.ativo !== false;
    $('p-previa').hidden = !imagemAtual; if (imagemAtual) $('p-previa').src = imagemAtual;
    $('titulo-form').textContent = `Editando: ${p.nome}`;
    $('cancelar-edicao').hidden = false;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  $('cancelar-edicao').addEventListener('click', limparForm);

  $('p-foto').addEventListener('change', () => {
    const arq = $('p-foto').files[0];
    if (!arq) return;
    if (arq.size > 3 * 1024 * 1024) { $('msg-produto').textContent = 'A imagem deve ter até 3 MB.'; $('p-foto').value = ''; return; }
    const leitor = new FileReader();
    leitor.onload = () => { $('p-previa').src = leitor.result; $('p-previa').hidden = false; };
    leitor.readAsDataURL(arq);
  });

  function lerArquivo(arq) {
    return new Promise((ok, falha) => {
      const l = new FileReader();
      l.onload = () => ok(String(l.result).split(',')[1]);
      l.onerror = falha;
      l.readAsDataURL(arq);
    });
  }

  $('form-produto').addEventListener('submit', async ev => {
    ev.preventDefault();
    const msg = $('msg-produto');
    msg.textContent = '';
    msg.className = 'erro';
    const eraEdicao = editandoId !== null;
    let imagem = imagemAtual;
    const arq = $('p-foto').files[0];
    if (arq) {
      const up = await api('POST', '/uploads', { dados: await lerArquivo(arq) });
      if (!up.ok) { msg.textContent = (up.dados && up.dados.erro) || 'Falha ao enviar a foto.'; return; }
      imagem = up.dados.url;
    }
    const corpo = {
      nome: $('p-nome').value, preco: Number($('p-preco').value), estoque: Number($('p-estoque').value), prazoPreparoDias: Number($('p-prazo').value),
      categoria: $('p-categoria').value, tradicao: $('p-tradicao').value, material: $('p-material').value,
      descricao: $('p-descricao').value, ativo: $('p-ativo').checked, imagem
    };
    const r = editandoId
      ? await api('PUT', `/produtos/${editandoId}`, corpo)
      : await api('POST', '/produtos', corpo);
    if (!r.ok) { msg.textContent = (r.dados && r.dados.erro) || 'Não foi possível salvar.'; return; }
    limparForm();
    msg.className = 'ok';
    msg.textContent = eraEdicao ? 'Produto atualizado com sucesso.' : 'Produto cadastrado com sucesso.';
    carregarProdutos();
  });

  // ----- categorias -----
  function desenharCategorias() {
    const box = $('lista-categorias');
    box.replaceChildren();
    categorias.forEach(c => {
      const linha = el('div', 'pedido');
      const topo = el('div', 'topo');
      const rem = el('button', 'btn-perigo', 'Remover');
      rem.addEventListener('click', async () => {
        const r = await api('DELETE', `/categorias/${encodeURIComponent(c)}`);
        $('msg-categoria').textContent = r.ok ? '' : ((r.dados && r.dados.erro) || 'Erro ao remover.');
        if (r.ok) { await carregarOpcoes(); desenharCategorias(); }
      });
      topo.append(el('strong', '', c), rem);
      linha.appendChild(topo); box.appendChild(linha);
    });
  }
  $('form-categoria').addEventListener('submit', async ev => {
    ev.preventDefault();
    const r = await api('POST', '/categorias', { nome: $('c-nome').value });
    $('msg-categoria').textContent = r.ok ? '' : ((r.dados && r.dados.erro) || 'Erro ao adicionar.');
    if (r.ok) { $('c-nome').value = ''; await carregarOpcoes(); desenharCategorias(); }
  });

  // ----- pedidos -----
  async function carregarPedidos() {
    const r = await api('GET', '/admin/pedidos');
    const box = $('lista-pedidos');
    box.replaceChildren();
    if (!r.ok || !r.dados.length) { box.appendChild(el('p', 'meta', 'Nenhum pedido ainda.')); return; }
    r.dados.forEach(p => box.appendChild(cartaoPedido(p)));
  }

  function cartaoPedido(p) {
    const box = el('div', 'pedido');
    const topo = el('div', 'topo');
    topo.append(el('strong', '', `Pedido #${p.id} · ${brl(p.total)}`), el('span', 'tag', STATUS[p.status] || p.status));
    box.appendChild(topo);
    box.appendChild(el('span', 'meta', p.cliente ? `${p.cliente.nome} · ${p.cliente.email}` : 'Cliente removido (LGPD)'));
    p.itens.forEach(i => box.appendChild(el('span', '', `${i.quantidade} × ${i.nome}`)));
    if (p.endereco) {
      const e = p.endereco;
      box.appendChild(el('span', 'meta',
        `${e.nome} · tel. ${e.telefone} · ${e.rua}, ${e.numero}${e.complemento ? ' ' + e.complemento : ''} · ${e.bairro} · ${e.cidade}/${e.uf} · CEP ${e.cep}`));
    }
    const opcoes = [];
    if (p.status === 'pago') opcoes.push('enviado');
    if (p.status === 'enviado') opcoes.push('entregue');
    if (['aguardando_pagamento', 'pago'].includes(p.status)) opcoes.push('cancelado');
    if (opcoes.length) {
      const form = el('div', 'acoes');
      const sel = el('select');
      opcoes.forEach(o => sel.appendChild(new Option(STATUS[o], o)));
      const rastreio = el('input'); rastreio.placeholder = 'Código de rastreio'; rastreio.maxLength = 40; rastreio.value = p.rastreio || '';
      const salvar = el('button', 'btn-sec', 'Atualizar');
      const aviso = el('span', 'erro');
      salvar.addEventListener('click', async () => {
        if (sel.value === 'cancelado' && !confirm('Cancelar este pedido?')) return;
        const r = await api('PATCH', `/admin/pedidos/${p.id}`, { status: sel.value, rastreio: rastreio.value });
        if (!r.ok) { aviso.textContent = (r.dados && r.dados.erro) || 'Erro ao atualizar.'; return; }
        carregarPedidos();
      });
      form.append(sel, rastreio, salvar, aviso);
      box.appendChild(form);
    }
    return box;
  }

  // ----- resumo -----
  async function carregarResumo() {
    const r = await api('GET', '/admin/resumo');
    if (!r.ok) return;
    const d = r.dados;
    const caixas = [
      ['Faturamento do mês', brl(d.faturamentoMes)], ['Faturamento total', brl(d.faturamentoTotal)],
      ['Pedidos para enviar', d.pedidosParaEnviar], ['Aguardando pagamento', d.pedidosAguardandoPagamento],
      ['Encomendas para orçar', d.encomendasParaOrcar], ['Encomendas em andamento', d.encomendasAprovadas],
      ['Produtos à venda', d.produtosAtivos]
    ];
    const box = $('cards-resumo'); box.replaceChildren();
    caixas.forEach(([t, v]) => { const c = el('div', 'num'); c.append(el('strong', '', String(v)), el('span', 'meta', t)); box.appendChild(c); });
    const ul = $('estoque-baixo'); ul.replaceChildren();
    if (!d.estoqueBaixo.length) ul.appendChild(el('li', '', 'Nenhum produto com estoque baixo.'));
    d.estoqueBaixo.forEach(p => ul.appendChild(el('li', '', `${p.nome} — ${p.estoque === 0 ? 'ESGOTADO' : p.estoque + ' un.'}`)));
  }

  // ----- frete e cupons -----
  async function carregarConfig() {
    const [rf, rc] = await Promise.all([api('GET', '/admin/frete'), api('GET', '/admin/cupons')]);
    if (rf.ok) {
      const f = rf.dados;
      $('f-padrao').value = f.valorPadrao; $('f-gratis').value = f.gratisAcimaDe; $('f-prazo').value = f.prazoPadraoDias;
      const corpo = $('tabela-frete'); corpo.replaceChildren();
      for (let d = 0; d <= 9; d++) {
        const tr = el('tr');
        const v = el('input'); v.type = 'number'; v.step = '0.01'; v.min = '0'; v.id = 'fv-' + d;
        v.value = f.porPrimeiroDigitoCep && f.porPrimeiroDigitoCep[d] !== undefined ? f.porPrimeiroDigitoCep[d] : '';
        const z = el('input'); z.type = 'number'; z.step = '1'; z.min = '0'; z.max = '60'; z.id = 'fz-' + d;
        z.value = f.prazoPorPrimeiroDigitoCep && f.prazoPorPrimeiroDigitoCep[d] !== undefined ? f.prazoPorPrimeiroDigitoCep[d] : '';
        const t1 = el('td'), t2 = el('td');
        t1.appendChild(v); t2.appendChild(z);
        tr.append(el('td', '', String(d)), t1, t2);
        corpo.appendChild(tr);
      }
    }
    if (rc.ok) desenharCupons(rc.dados);
  }

  function desenharCupons(cupons) {
    const ul = $('lista-cupons'); ul.replaceChildren();
    const codigos = Object.keys(cupons);
    if (!codigos.length) ul.appendChild(el('li', '', 'Nenhum cupom cadastrado.'));
    codigos.forEach(c => {
      const li = el('li', '', `${c} — ${cupons[c].percentual}% ${cupons[c].ativo ? '(ativo)' : '(desativado)'} `);
      const ed = el('button', 'btn-sec', 'Editar');
      ed.addEventListener('click', () => { $('cu-codigo').value = c; $('cu-pct').value = cupons[c].percentual; $('cu-ativo').checked = cupons[c].ativo; });
      const ex = el('button', 'btn-perigo', 'Excluir');
      ex.addEventListener('click', async () => {
        if (!confirm(`Excluir o cupom ${c}?`)) return;
        await api('DELETE', `/admin/cupons/${encodeURIComponent(c)}`);
        carregarConfig();
      });
      li.append(ed, ' ', ex);
      ul.appendChild(li);
    });
  }

  $('form-frete').addEventListener('submit', async ev => {
    ev.preventDefault();
    const msg = $('msg-frete'); msg.className = 'erro'; msg.textContent = '';
    const valores = {}, prazos = {};
    for (let d = 0; d <= 9; d++) { valores[d] = $('fv-' + d).value; prazos[d] = $('fz-' + d).value; }
    const r = await api('PUT', '/admin/frete', {
      valorPadrao: $('f-padrao').value, gratisAcimaDe: $('f-gratis').value, prazoPadraoDias: $('f-prazo').value,
      porPrimeiroDigitoCep: valores, prazoPorPrimeiroDigitoCep: prazos
    });
    if (!r.ok) { msg.textContent = (r.dados && r.dados.erro) || 'Erro ao salvar.'; return; }
    msg.className = 'ok'; msg.textContent = 'Frete salvo.';
  });

  $('form-cupom').addEventListener('submit', async ev => {
    ev.preventDefault();
    const msg = $('msg-cupom'); msg.className = 'erro'; msg.textContent = '';
    const codigo = $('cu-codigo').value.trim().toUpperCase();
    const r = await api('PUT', `/admin/cupons/${encodeURIComponent(codigo)}`, { percentual: $('cu-pct').value, ativo: $('cu-ativo').checked });
    if (!r.ok) { msg.textContent = (r.dados && r.dados.erro) || 'Erro ao salvar.'; return; }
    msg.className = 'ok'; msg.textContent = 'Cupom salvo.';
    $('form-cupom').reset(); $('cu-ativo').checked = true;
    carregarConfig();
  });

  // ----- encomendas personalizadas -----
  async function carregarEncomendas() {
    const r = await api('GET', '/admin/encomendas');
    const box = $('lista-encomendas');
    box.replaceChildren();
    if (!r.ok || !r.dados.length) { box.appendChild(el('p', 'meta', 'Nenhuma encomenda ainda.')); return; }
    r.dados.forEach(e => box.appendChild(cartaoEncomenda(e)));
  }

  function campo(placeholder, tipo, valor) {
    const i = el('input'); i.placeholder = placeholder; i.title = placeholder;
    if (tipo === 'number') { i.type = 'number'; i.min = '0'; i.step = tipo === 'number' ? 'any' : '1'; }
    if (valor !== undefined && valor !== null) i.value = valor;
    return i;
  }

  function cartaoEncomenda(e) {
    const box = el('div', 'pedido');
    const topo = el('div', 'topo');
    topo.append(el('strong', '', `Encomenda #${e.id} · ${e.quantidade} × ${e.tipo}`), el('span', 'tag', STATUS[e.status] || e.status));
    box.appendChild(topo);
    box.appendChild(el('span', 'meta', e.cliente ? `${e.cliente.nome} · ${e.cliente.email} · tel. ${e.telefone} · CEP ${e.cep}` : 'Cliente removido (LGPD)'));
    box.appendChild(el('span', 'meta', `Tradição ${e.tradicao}${e.nos ? ' · ' + e.nos + ' nós/contas' : ''}${e.material ? ' · material: ' + e.material : ''}${e.cor ? ' · cor: ' + e.cor : ''}${e.cruz ? ' · cruz: ' + e.cruz : ''}`));
    box.appendChild(el('span', '', e.descricao));
    const o = e.orcamento;
    if (o) box.appendChild(el('span', 'meta', `Orçamento: ${brl(o.valor)} + frete ${brl(o.frete)} · produção ${o.prazoProducaoDias} d.u. · entrega até ${fmtData(o.entregaPrevista)}`));
    const aviso = el('span', 'erro');
    const enviar = async corpo => {
      const r = await api('PATCH', `/admin/encomendas/${e.id}`, corpo);
      if (!r.ok) { aviso.textContent = (r.dados && r.dados.erro) || 'Erro ao atualizar.'; return; }
      carregarEncomendas();
    };
    if (['recebida', 'orcada'].includes(e.status)) {
      const f = el('div', 'acoes');
      const valor = campo('Valor (R$)', 'number', o && o.valor);
      const frete = campo('Frete (R$)', 'number', o && o.frete);
      const prazo = campo('Prazo de produção (dias úteis)', 'number', o && o.prazoProducaoDias);
      const obs = campo('Observação para o cliente'); obs.maxLength = 500; if (o) obs.value = o.observacao || '';
      const b = el('button', 'btn-cta', e.status === 'orcada' ? 'Atualizar orçamento' : 'Enviar orçamento');
      b.addEventListener('click', () => enviar({ valor: Number(valor.value), frete: frete.value, prazoProducaoDias: Number(prazo.value), observacao: obs.value }));
      f.append(valor, frete, prazo, obs, b);
      box.appendChild(f);
    }
    const seguinte = { aprovada: ['em_producao', 'Iniciar produção'], em_producao: ['pronta', 'Marcar como pronta'], pronta: ['entregue', 'Marcar como entregue'] }[e.status];
    if (seguinte || ['recebida', 'orcada'].includes(e.status)) {
      const f = el('div', 'acoes');
      if (seguinte) {
        const b = el('button', 'btn-sec', seguinte[1]);
        b.addEventListener('click', () => enviar({ status: seguinte[0] }));
        f.appendChild(b);
      }
      const c = el('button', 'btn-perigo', 'Cancelar encomenda');
      c.addEventListener('click', () => { if (confirm('Cancelar esta encomenda?')) enviar({ status: 'cancelada' }); });
      f.append(c, aviso);
      box.appendChild(f);
    } else if (e.status === 'aprovada') { /* já tratado acima */ }
    return box;
  }

  iniciar();
})();
