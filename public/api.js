// Utilitários compartilhados pelas páginas. Todo texto vindo da API entra na página com textContent.
(function () {
  'use strict';

  function csrf() {
    const m = document.cookie.match(/(?:^|; )csrf=([^;]*)/);
    return m ? decodeURIComponent(m[1]) : '';
  }

  window.api = async function (metodo, url, corpo) {
    const opt = { method: metodo, headers: {}, credentials: 'same-origin' };
    if (corpo !== undefined) {
      opt.headers['Content-Type'] = 'application/json';
      opt.body = JSON.stringify(corpo);
    }
    const t = csrf();
    if (t) opt.headers['X-CSRF-Token'] = t;
    try {
      const r = await fetch(url, opt);
      let dados = null;
      if (r.status !== 204) { try { dados = await r.json(); } catch (e) { /* sem corpo */ } }
      return { ok: r.ok, status: r.status, dados };
    } catch (e) {
      return { ok: false, status: 0, dados: { erro: 'Sem conexão com o servidor.' } };
    }
  };

  window.$ = id => document.getElementById(id);
  window.brl = v => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  window.el = function (tag, classe, texto) {
    const e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto !== undefined) e.textContent = texto;
    return e;
  };
  window.STATUS = {
    aguardando_pagamento: 'Aguardando pagamento', pago: 'Pago', enviado: 'Enviado',
    entregue: 'Entregue', cancelado: 'Cancelado',
    // encomendas personalizadas
    recebida: 'Recebida', orcada: 'Orçamento enviado', aprovada: 'Aprovada', recusada: 'Recusada',
    em_producao: 'Em produção', pronta: 'Pronta', cancelada: 'Cancelada'
  };
  // 'AAAA-MM-DD' -> '25/12/2026'
  window.fmtData = function (iso) {
    return iso ? new Date(iso + 'T12:00:00').toLocaleDateString('pt-BR') : '';
  };
  // só aceita caminhos internos como destino de redirecionamento
  window.destinoSeguro = function (valor, padrao) {
    return typeof valor === 'string' && /^\/(?!\/)[\w\-./?=&]*$/.test(valor) ? valor : padrao;
  };

  // Dados da loja (WhatsApp, e-mail, responsável LGPD) vêm do servidor: /config
  window.carregarLoja = async function () {
    const r = await window.api('GET', '/config');
    const L = r.ok && r.dados ? r.dados : {};
    document.querySelectorAll('[data-loja]').forEach(e => {
      e.textContent = L[e.dataset.loja] || e.dataset.vazio || '';
    });
    document.querySelectorAll('[data-loja-mail]').forEach(a => {
      if (L.email) { a.href = 'mailto:' + L.email; a.textContent = L.email; } else { a.textContent = 'e-mail informado na página Ajuda'; a.removeAttribute('href'); }
    });
    document.querySelectorAll('[data-loja-wa]').forEach(a => {
      if (L.whatsapp) { a.href = 'https://wa.me/' + L.whatsapp; a.textContent = 'WhatsApp'; } else { a.hidden = true; }
    });
    document.querySelectorAll('a.whatsapp').forEach(a => {
      if (L.whatsapp) a.href = 'https://wa.me/' + L.whatsapp; else a.hidden = true;
    });
    document.querySelectorAll('[data-loja-insta]').forEach(a => {
      if (L.instagram) { a.href = 'https://instagram.com/' + L.instagram; a.textContent = '@' + L.instagram; } else { a.hidden = true; }
    });
    return L;
  };
  document.addEventListener('DOMContentLoaded', () => window.carregarLoja());
})();
