// Uso: npm run admin -- "Seu Nome" seu@email.com SuaSenhaForte
// Cria (ou promove) o usuário administrador da loja.
const store = require('../lib/store');
const { hashSenha } = require('../lib/senha');

const [nome, emailBruto, senha] = process.argv.slice(2);
if (!nome || !emailBruto || !senha) {
  console.error('Uso: npm run admin -- "Seu Nome" seu@email.com SuaSenhaForte');
  process.exit(1);
}
const email = emailBruto.trim().toLowerCase();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { console.error('E-mail inválido.'); process.exit(1); }
if (senha.length < 8) { console.error('Use uma senha com ao menos 8 caracteres.'); process.exit(1); }

store.iniciar();
const lista = store.ler('usuarios.json');
const existente = lista.find(u => u.email === email);
if (existente) {
  existente.papel = 'admin';
  existente.senha = hashSenha(senha);
  console.log(`Usuário ${email} promovido a administrador e senha atualizada.`);
} else {
  const id = lista.reduce((m, u) => Math.max(m, u.id), 0) + 1;
  lista.push({ id, nome, email, senha: hashSenha(senha), papel: 'admin' });
  console.log(`Administrador ${email} criado.`);
}
store.salvar('usuarios.json', lista);
