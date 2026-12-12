// Loja: vitrine, carrinho lateral e checkout. Preços e totais vêm sempre do servidor.
(function () {
  'use strict';

  let produtos = [];
  let usuario = null;
  let categoriaSelecionada = '';
  let faixaPrecoSelecionada = '';
  let carrinho = lerCarrinho(); // [{ id, quantidade }]

  function lerCarrinho() {
    try {
      const dados = JSON.parse(localStorage.getItem('carrinho') || '[]');
      return Array.isArray(dados)
        ? dados.filter(i => Number.isInteger(i.id) && Number.isInteger(i.quantidade) && i.quantidade > 0)
        : [];
    } catch (e) { return []; }
  }
  function salvarCarrinho() {
    try { localStorage.setItem('carrinho', JSON.stringify(carrinho)); } catch (e) { /* ignora */ }
    $('contador').textContent = carrinho.reduce((s, i) => s + i.quantidade, 0);
  }

  // ----- sessão -----
  async function carregarSessao() {
    const r = await api('GET', '/sessao');
    usuario = r.ok && r.dados ? r.dados.usuario : null;
    const link = $('link-conta');
    link.textContent = usuario ? 'Minha conta' : 'Entrar';
  }

  // ----- catálogo -----
  async function carregar() {
    $('status').textContent = 'Carregando coleção...';
    const [rp, rc] = await Promise.all([api('GET', '/produtos'), api('GET', '/categorias')]);
    if (!rp.ok) { $('status').textContent = 'Não foi possível carregar a coleção agora.'; return; }
    produtos = rp.dados;
    $('status').textContent = '';
    montarCategorias(rc.ok ? rc.dados : []);
    montarAtalhosPreco();
    preencherTradicoes();
    desenhar();
    salvarCarrinho();
  }

  function montarCategorias(categorias) {
    const menu = $('menu');
    menu.replaceChildren();
    const atalhos = $('atalhos-categoria');
    atalhos.replaceChildren();
    criarAtalhoCategoria('', 'Todas');
    categorias.forEach(c => {
      const b = el('button', 'menu-item', c);
      b.addEventListener('click', () => {
        selecionarCategoria(c);
        $('vitrine').scrollIntoView({ behavior: 'smooth' });
      });
      menu.appendChild(b);
      criarAtalhoCategoria(c, c);
    });
    const sobre = el('a', 'menu-item', 'Sobre a Arte');
    sobre.href = '#manifesto';
    menu.appendChild(sobre);
  }

  function criarAtalhoCategoria(valor, rotulo) {
    const b = el('button', 'atalho-filtro', rotulo);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(categoriaSelecionada === valor));
    b.addEventListener('click', () => selecionarCategoria(valor));
    $('atalhos-categoria').appendChild(b);
  }

  function selecionarCategoria(valor) {
    categoriaSelecionada = valor;
    $('atalhos-categoria').querySelectorAll('button').forEach(b => {
      b.setAttribute('aria-pressed', String(b.textContent === (valor || 'Todas')));
    });
    desenhar();
  }

  function montarAtalhosPreco() {
    const opcoes = [
      ['', 'Qualquer preço'],
      ['ate-50', 'Até R$ 50'],
      ['50-100', 'R$ 50 a R$ 100'],
      ['100-200', 'R$ 100 a R$ 200'],
      ['200-500', 'R$ 200 a R$ 500'],
      ['acima-500', 'Acima de R$ 500']
    ];
    const grupo = $('atalhos-preco');
    grupo.replaceChildren();
    opcoes.forEach(([valor, rotulo]) => {
      const b = el('button', 'atalho-filtro', rotulo);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(faixaPrecoSelecionada === valor));
      b.addEventListener('click', () => {
        faixaPrecoSelecionada = valor;
        grupo.querySelectorAll('button').forEach(item => {
          item.setAttribute('aria-pressed', String(item === b));
        });
        desenhar();
      });
      grupo.appendChild(b);
    });
  }

  function preencherTradicoes() {
    [...new Set(produtos.map(p => p.tradicao))].sort()
      .forEach(t => $('filtro-tradicao').appendChild(new Option(t, t)));
  }

  function desenhar() {
    const termo = $('busca').value.trim().toLowerCase();
    const trad = $('filtro-tradicao').value;
    const grade = $('grade');
    grade.replaceChildren();
    const lista = produtos.filter(p =>
      (!categoriaSelecionada || p.categoria === categoriaSelecionada) &&
      (!trad || p.tradicao === trad) &&
      (!$('so-disponiveis').checked || p.estoque > 0) &&
      (!faixaPrecoSelecionada ||
        (faixaPrecoSelecionada === 'ate-50' && p.preco <= 50) ||
        (faixaPrecoSelecionada === '50-100' && p.preco > 50 && p.preco <= 100) ||
        (faixaPrecoSelecionada === '100-200' && p.preco > 100 && p.preco <= 200) ||
        (faixaPrecoSelecionada === '200-500' && p.preco > 200 && p.preco <= 500) ||
        (faixaPrecoSelecionada === 'acima-500' && p.preco > 500)) &&
      (!termo || `${p.nome} ${p.material} ${p.tradicao} ${p.descricao || ''}`.toLowerCase().includes(termo)));
    const ordem = $('ordenar').value;
    if (ordem === 'menor') lista.sort((a, b) => a.preco - b.preco);
    if (ordem === 'maior') lista.sort((a, b) => b.preco - a.preco);
    if (ordem === 'nome') lista.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    if (ordem === 'novos') lista.sort((a, b) => b.id - a.id);
    if (!lista.length) { $('status').textContent = 'Nenhuma peça encontrada.'; return; }
    $('status').textContent = '';
    lista.forEach(p => {
      const card = el('article', 'card');
      if (p.imagem) {
        const figura = el('figure', 'foto-produto');
        const img = el('img', 'foto');
        img.src = p.imagem;
        img.alt = p.nome;
        img.loading = 'lazy';
        const linkFoto = el('a');
        linkFoto.href = `produto.html?id=${p.id}`;
        linkFoto.setAttribute('aria-label', `Ver detalhes de ${p.nome}`);
        linkFoto.appendChild(img);
        figura.appendChild(linkFoto);
        card.appendChild(figura);
      } else {
        card.appendChild(el('div', 'foto vazia', '☦'));
      }
      card.appendChild(el('span', 'selo', p.estoque > 0 && p.estoque <= 5 ? 'Poucas unidades' : 'Disponível'));
      const titulo = el('h3');
      const linkTitulo = el('a', 'link-produto', p.nome);
      linkTitulo.href = `produto.html?id=${p.id}`;
      titulo.appendChild(linkTitulo);
      card.appendChild(titulo);
      card.appendChild(el('p', 'meta', `${p.categoria} · Tradição ${p.tradicao}`));
      card.appendChild(el('p', 'meta', p.material));
      if (p.descricao) card.appendChild(el('p', 'meta', p.descricao));
      card.appendChild(el('p', 'preco', brl(p.preco)));
      const prazo = p.prazoPreparoDias > 0 ? `feito sob demanda: preparo de ${p.prazoPreparoDias} dias úteis` : 'pronta entrega';
      card.appendChild(el('p', 'meta disp', p.estoque > 0 ? `${p.estoque} em estoque · ${prazo}` : 'Esgotado no momento'));
      const btn = el('button', 'btn-cta', p.estoque > 0 ? 'Adicionar ao Carrinho' : 'Esgotado');
      btn.disabled = p.estoque <= 0;
      btn.addEventListener('click', () => adicionar(p.id));
      card.appendChild(btn);
      grade.appendChild(card);
    });
  }

  // ----- carrinho -----
  function adicionar(id) {
    const item = carrinho.find(i => i.id === id);
    if (item) item.quantidade += 1; else carrinho.push({ id, quantidade: 1 });
    salvarCarrinho();
    abrirCarrinho();
  }
  function alterar(id, delta) {
    const item = carrinho.find(i => i.id === id);
    if (!item) return;
    item.quantidade += delta;
    if (item.quantidade <= 0) carrinho = carrinho.filter(i => i.id !== id);
    salvarCarrinho();
    atualizarCarrinho();
  }

  function corpoCarrinho() {
    return {
      itens: carrinho,
      cupom: $('cupom').value.trim() || undefined,
      cep: $('cep').value.replace(/\D/g, '') || undefined
    };
  }

  async function atualizarCarrinho() {
    const lista = $('itens'), resumo = $('resumo'), msg = $('msg-carrinho');
    lista.replaceChildren(); resumo.replaceChildren(); msg.textContent = '';
    $('finalizar').disabled = carrinho.length === 0;
    if (!carrinho.length) { msg.textContent = 'Seu carrinho está vazio.'; return; }

    const r = await api('POST', '/carrinho/calcular', corpoCarrinho());
    if (!r.ok) { msg.textContent = (r.dados && r.dados.erro) || 'Erro ao calcular o carrinho.'; desenharItensLocais(); return; }
    r.dados.itens.forEach(i => {
      const li = el('li');
      li.appendChild(el('strong', '', i.nome));
      li.appendChild(el('span', 'meta', `${brl(i.precoUnitario)} × ${i.quantidade} = ${brl(i.total)}`));
      li.appendChild(controlesQtd(i.id, i.quantidade));
      lista.appendChild(li);
    });
    linha(resumo, 'Subtotal', brl(r.dados.subtotal));
    if (r.dados.desconto) linha(resumo, 'Desconto', '− ' + brl(r.dados.desconto));
    linha(resumo, 'Frete', r.dados.frete === null ? 'informe o CEP' : (r.dados.frete === 0 ? 'Grátis' : brl(r.dados.frete)));
    linha(resumo, 'Total', brl(r.dados.total));
    if (r.dados.entregaPrevista) {
      linha(resumo, 'Entrega prevista', `até ${fmtData(r.dados.entregaPrevista)} (${r.dados.prazoDias} dias úteis)`);
    } else {
      linha(resumo, 'Entrega prevista', 'informe o CEP');
    }
  }

  function desenharItensLocais() {
    const lista = $('itens');
    carrinho.forEach(i => {
      const p = produtos.find(x => x.id === i.id);
      if (!p) return;
      const li = el('li');
      li.appendChild(el('strong', '', p.nome));
      li.appendChild(controlesQtd(i.id, i.quantidade));
      lista.appendChild(li);
    });
  }

  function controlesQtd(id, qtd) {
    const box = el('div', 'qtd');
    const menos = el('button', '', '−'); menos.setAttribute('aria-label', 'Diminuir');
    const mais = el('button', '', '+'); mais.setAttribute('aria-label', 'Aumentar');
    menos.addEventListener('click', () => alterar(id, -1));
    mais.addEventListener('click', () => alterar(id, 1));
    box.append(menos, el('span', '', String(qtd)), mais);
    return box;
  }
  function linha(dl, rotulo, valor) { dl.append(el('dt', '', rotulo), el('dd', '', valor)); }

  function abrirCarrinho() {
    $('drawer').classList.add('aberto'); $('drawer').setAttribute('aria-hidden', 'false'); $('veu').hidden = false;
    atualizarCarrinho();
  }
  function fecharCarrinho() {
    $('drawer').classList.remove('aberto'); $('drawer').setAttribute('aria-hidden', 'true'); $('veu').hidden = true;
  }

  // ----- checkout -----
  function aoFinalizar() {
    if (!usuario) { location.href = 'conta.html?next=/'; return; }
    const cep = $('cep').value.replace(/\D/g, '');
    if (cep.length !== 8) { $('msg-carrinho').textContent = 'Informe o CEP e clique em Calcular antes de finalizar.'; return; }
    $('form-entrega').hidden = false;
    $('end-nome').value = $('end-nome').value || usuario.nome;
    $('end-nome').focus();
  }

  async function enviarPedido(ev) {
    ev.preventDefault();
    const msg = $('msg-carrinho');
    const botao = ev.submitter;
    botao.disabled = true; msg.textContent = 'Criando seu pedido...';
    const corpo = corpoCarrinho();
    corpo.endereco = {
      nome: $('end-nome').value, telefone: $('end-telefone').value, cep: $('cep').value,
      rua: $('end-rua').value, numero: $('end-numero').value, complemento: $('end-complemento').value,
      bairro: $('end-bairro').value, cidade: $('end-cidade').value, uf: $('end-uf').value
    };
    const r = await api('POST', '/pedidos', corpo);
    botao.disabled = false;
    if (!r.ok) { msg.textContent = (r.dados && r.dados.erro) || 'Não foi possível criar o pedido.'; return; }
    carrinho = []; salvarCarrinho();
    location.href = r.dados.pagamentoUrl; // página segura do Mercado Pago
  }

  // ----- eventos -----
  $('busca').addEventListener('input', desenhar);
  $('filtro-tradicao').addEventListener('change', desenhar);
  $('btn-carrinho').addEventListener('click', abrirCarrinho);
  $('fechar-carrinho').addEventListener('click', fecharCarrinho);
  $('veu').addEventListener('click', fecharCarrinho);
  $('calcular').addEventListener('click', atualizarCarrinho);
  $('finalizar').addEventListener('click', aoFinalizar);
  $('form-entrega').addEventListener('submit', enviarPedido);

  try {
    if (!localStorage.getItem('cookies-ok')) $('cookies').hidden = false;
  } catch (e) { $('cookies').hidden = false; }
  $('aceitar-cookies').addEventListener('click', () => {
    try { localStorage.setItem('cookies-ok', '1'); } catch (e) { /* ignora */ }
    $('cookies').hidden = true;
  });

  ['ordenar', 'so-disponiveis'].forEach(id => $(id).addEventListener('change', desenhar));
  carregarSessao();
  carregar().then(() => { if (new URLSearchParams(location.search).get('carrinho')) abrirCarrinho(); });
})();
