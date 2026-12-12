(function () {
  'use strict';

  const chave = 'tema-loja';
  let tema;

  try {
    tema = localStorage.getItem(chave);
  } catch (e) {
    tema = null;
  }

  if (tema !== 'claro' && tema !== 'escuro') {
    tema = 'escuro';
  }

  document.documentElement.dataset.theme = tema;

  function atualizar(botao) {
    const escuro = document.documentElement.dataset.theme === 'escuro';
    botao.textContent = escuro ? 'Tema claro' : 'Tema escuro';
    botao.setAttribute('aria-label', escuro ? 'Ativar tema claro' : 'Ativar tema escuro');
    botao.setAttribute('aria-pressed', String(escuro));
  }

  document.addEventListener('DOMContentLoaded', () => {
    const nav = document.querySelector('.nav-acoes');
    if (!nav) return;

    const botao = document.createElement('button');
    botao.id = 'toggle-tema';
    botao.type = 'button';
    botao.className = 'icone-btn';
    atualizar(botao);

    botao.addEventListener('click', () => {
      const novoTema = document.documentElement.dataset.theme === 'escuro' ? 'claro' : 'escuro';
      document.documentElement.dataset.theme = novoTema;
      try {
        localStorage.setItem(chave, novoTema);
      } catch (e) {
        // O tema continua funcionando mesmo quando o armazenamento é bloqueado.
      }
      atualizar(botao);
    });

    nav.appendChild(botao);
  });
})();
