(function () {
  'use strict';
  const TIPOS = ['Terço', 'Rosário', 'Komboskini', 'Chotki', 'Cordão de oração', 'Outro'];
  const CAMPOS = ['tipo', 'tradicao', 'quantidade', 'nos', 'material', 'cor', 'cruz', 'descricao', 'cep', 'telefone'];
  let logado = false;

  function preencher(sel, valores) {
    sel.replaceChildren();
    valores.forEach(v => sel.appendChild(new Option(v, v)));
  }

  function guardarRascunho() {
    const d = {};
    CAMPOS.forEach(c => { d[c] = $('e-' + c).value; });
    try { sessionStorage.setItem('rascunho-encomenda', JSON.stringify(d)); } catch (e) { /* ignora */ }
  }
  function restaurarRascunho() {
    try {
      const d = JSON.parse(sessionStorage.getItem('rascunho-encomenda') || 'null');
      if (d) CAMPOS.forEach(c => { if (d[c] !== undefined) $('e-' + c).value = d[c]; });
    } catch (e) { /* ignora */ }
  }

  async function iniciar() {
    preencher($('e-tipo'), TIPOS);
    const t = await api('GET', '/tradicoes');
    preencher($('e-tradicao'), t.ok ? t.dados : []);
    $('e-tradicao').value = 'Latina';
    restaurarRascunho();
    const r = await api('GET', '/sessao');
    logado = !!(r.ok && r.dados && r.dados.usuario);
    $('aviso-login').hidden = logado;
  }

  $('form-encomenda').addEventListener('submit', async ev => {
    ev.preventDefault();
    const msg = $('msg-encomenda');
    msg.className = 'erro'; msg.textContent = '';
    if (!logado) { // visitante: guarda o que foi digitado e pede o login só agora
      guardarRascunho();
      location.href = 'conta.html?next=/encomenda.html';
      return;
    }
    const r = await api('POST', '/encomendas', {
      tipo: $('e-tipo').value, tradicao: $('e-tradicao').value, quantidade: Number($('e-quantidade').value),
      nos: $('e-nos').value, material: $('e-material').value, cor: $('e-cor').value, cruz: $('e-cruz').value,
      descricao: $('e-descricao').value, cep: $('e-cep').value, telefone: $('e-telefone').value
    });
    if (!r.ok) { msg.textContent = (r.dados && r.dados.erro) || 'Não foi possível enviar.'; return; }
    try { sessionStorage.removeItem('rascunho-encomenda'); } catch (e) { /* ignora */ }
    msg.className = 'ok';
    msg.textContent = `Encomenda #${r.dados.id} recebida! Você receberá o orçamento em "Minha conta". Redirecionando...`;
    setTimeout(() => { location.href = 'conta.html'; }, 1800);
  });

  iniciar();
})();
