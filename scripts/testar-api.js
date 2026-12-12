// Uso (com o servidor rodando em outro terminal: npm run atividade):  npm run testar
// Roda os testes dos quesitos da atividade e mostra o status esperado x obtido. Serve para conferir antes de tirar os prints.
const base = process.env.BASE_URL || `http://localhost:${process.env.PORT || 3000}`;
const sufixo = Date.now();
const email = `teste${sufixo}@exemplo.com`;
const validoProduto = { nome: 'Peça de teste', preco: 10, categoria: 'Terços', material: 'Madeira', tradicao: 'Latina' };
let falhas = 0;

async function t(nome, metodo, rota, corpo, esperado) {
  const r = await fetch(base + rota, {
    method: metodo,
    headers: corpo ? { 'Content-Type': 'application/json' } : {},
    body: corpo ? JSON.stringify(corpo) : undefined
  });
  const ok = r.status === esperado;
  if (!ok) falhas++;
  console.log(`${ok ? 'OK  ' : 'FALHA'} ${metodo} ${rota} -> ${r.status} (esperado ${esperado}) — ${nome}`);
  return r.status === 204 ? null : r.json().catch(() => null);
}

(async () => {
  await t('listagem', 'GET', '/produtos', null, 200);
  await t('busca por id', 'GET', '/produtos/1', null, 200);
  await t('id inexistente', 'GET', '/produtos/99999', null, 404);
  await t('validarId bloqueia', 'GET', '/produtos/abc', null, 400);
  await t('validação padrão (sem nome)', 'POST', '/produtos', { ...validoProduto, nome: '' }, 400);
  await t('validação padrão (preço 0)', 'POST', '/produtos', { ...validoProduto, preco: 0 }, 400);
  await t('middleware do tema (tradição inválida)', 'POST', '/produtos', { ...validoProduto, tradicao: 'Marciana' }, 400);
  const novo = await t('cadastro', 'POST', '/produtos', validoProduto, 201);
  const id = novo && novo.id;
  await t('edição', 'PUT', `/produtos/${id}`, { ...validoProduto, preco: 12 }, 200);
  await t('edição inexistente', 'PUT', '/produtos/99999', validoProduto, 404);
  await t('exclusão', 'DELETE', `/produtos/${id}`, null, 204);
  await t('exclusão inexistente', 'DELETE', `/produtos/${id}`, null, 404);
  await t('validarUsuario (campos)', 'POST', '/usuarios', { nome: 'X' }, 400);
  await t('validarUsuario (sem @)', 'POST', '/usuarios', { nome: 'X', email: 'semarroba', senha: '123456' }, 400);
  await t('cadastro de usuário', 'POST', '/usuarios', { nome: 'Teste Automático', email, senha: '123456' }, 201);
  await t('e-mail duplicado', 'POST', '/usuarios', { nome: 'Teste Automático', email, senha: '123456' }, 409);
  await t('login válido', 'POST', '/login', { email, senha: '123456' }, 200);
  await t('login inválido', 'POST', '/login', { email, senha: 'errada' }, 401);
  await t('validarLogin (falta senha)', 'POST', '/login', { email }, 400);
  console.log(falhas ? `\n${falhas} teste(s) falharam.` : '\nTodos os testes passaram.');
  console.log('Obs.: o usuário de teste foi gravado em data/usuarios.json; apague-o antes de subir para o GitHub.');
  process.exit(falhas ? 1 : 0);
})();
