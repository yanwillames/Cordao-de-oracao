(function () {
  'use strict';
  function contarCarrinho() {
    try {
      const c = JSON.parse(localStorage.getItem('carrinho') || '[]');
      $('contador').textContent = c.reduce((s, i) => s + (i.quantidade || 0), 0);
    } catch (e) { $('contador').textContent = '0'; }
  }

  function adicionar(id, qtd, max) {
    let c = [];
    try { c = JSON.parse(localStorage.getItem('carrinho') || '[]'); } catch (e) { c = []; }
    if (!Array.isArray(c)) c = [];
    const item = c.find(i => i.id === id);
    const novo = (item ? item.quantidade : 0) + qtd;
    if (novo > max) return false;
    if (item) item.quantidade = novo; else c.push({ id, quantidade: qtd });
    try { localStorage.setItem('carrinho', JSON.stringify(c)); } catch (e) { /* ignora */ }
    contarCarrinho();
    return true;
  }

  async function iniciar() {
    contarCarrinho();
    const id = Number(new URLSearchParams(location.search).get('id'));
    if (!Number.isInteger(id) || id < 1) { $('status').textContent = 'Peça não encontrada.'; return; }
    const r = await api('GET', `/produtos/${id}`);
    if (!r.ok) { $('status').textContent = 'Peça não encontrada ou indisponível.'; return; }
    const p = r.dados;
    document.title = `${p.nome} — Cordão de Oração`;
    $('meta-desc').content = `${p.nome}: ${p.categoria} de tradição ${p.tradicao}, ${p.material}. ${p.descricao || ''}`.slice(0, 200);
    $('og-title').content = p.nome;
    if (p.imagem) $('og-img').content = p.imagem;

    const foto = $('foto');
    if (p.imagem) { const img = el('img'); img.src = p.imagem; img.alt = p.nome; foto.appendChild(img); }
    else foto.appendChild(el('div', 'vazia', '☦'));
    $('p-selo').textContent = p.estoque > 0 && p.estoque <= 5 ? 'Edição limitada' : 'Feito à mão';
    $('p-nome').textContent = p.nome;
    $('p-preco').textContent = brl(p.preco);
    $('p-desc').textContent = p.descricao || '';
    $('p-categoria').textContent = p.categoria;
    $('p-tradicao').textContent = p.tradicao;
    $('p-material').textContent = p.material;
    $('p-disp').textContent = p.estoque > 0 ? `${p.estoque} em estoque` : 'Esgotado no momento';
    $('p-prazo').textContent = p.prazoPreparoDias > 0
      ? `Feito sob demanda: preparo de ${p.prazoPreparoDias} dias úteis antes do envio`
      : 'Pronta entrega';
    $('qtd').max = p.estoque;
    if (p.estoque <= 0) { $('adicionar').disabled = true; $('adicionar').textContent = 'Esgotado'; }
    $('adicionar').addEventListener('click', () => {
      const msg = $('msg');
      const q = Number($('qtd').value);
      if (!Number.isInteger(q) || q < 1) { msg.className = 'erro'; msg.textContent = 'Informe uma quantidade válida.'; return; }
      if (!adicionar(p.id, q, p.estoque)) { msg.className = 'erro'; msg.textContent = `Só há ${p.estoque} unidade(s) em estoque.`; return; }
      msg.className = 'ok';
      msg.replaceChildren('Adicionado ao carrinho! ');
      const a = el('a', '', 'Ver carrinho e finalizar'); a.href = '/?carrinho=1'; msg.appendChild(a);
    });
    $('produto').hidden = false;
    $('status').textContent = '';

    const todos = await api('GET', '/produtos');
    if (todos.ok) {
      const rel = todos.dados.filter(x => x.id !== p.id && x.categoria === p.categoria).slice(0, 4);
      rel.forEach(x => {
        const a = el('a'); a.href = `produto.html?id=${x.id}`;
        if (x.imagem) { const i = el('img'); i.src = x.imagem; i.alt = x.nome; i.loading = 'lazy'; a.appendChild(i); }
        a.append(el('strong', '', x.nome), el('div', 'preco', brl(x.preco)));
        $('relacionados').appendChild(a);
      });
      $('rel-secao').hidden = !rel.length;
    }
  }
  iniciar();
})();
