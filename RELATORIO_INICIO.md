# Relatório: como iniciar o site

## 1. Requisitos

- Node.js versão 20 ou superior
- npm
- Terminal do Windows

## 2. Abrir o projeto

No VS Code, abra a pasta do projeto:

```text
sacra-eternitas
```

Depois, abra o terminal no VS Code:

```text
Terminal > Novo Terminal
```

## 3. Instalar dependências

Na primeira execução, rode:

```bash
npm install
```

Isso instala as bibliotecas necessárias para o servidor.

## 4. Iniciar o servidor

Execute:

```bash
npm start
```

O terminal deve mostrar uma mensagem semelhante a:

```text
Servidor ativo em http://localhost:3000
```

Não feche esse terminal enquanto estiver usando o site.

## 5. Acessar o site

Abra no navegador:

```text
http://localhost:3000/
```

Páginas importantes:

- Loja: `http://localhost:3000/`
- Minha conta: `http://localhost:3000/conta.html`
- Painel administrativo: `http://localhost:3000/admin.html`

Use sempre o endereço acima. Não use `/public/` no navegador, pois o servidor entrega os arquivos públicos diretamente.

## 6. Entrar como administrador

Use o e-mail e a senha cadastrados para o administrador.

No projeto atual, o usuário administrativo existente é:

```text
E-mail: yanwillames02@gmail.com
```

A senha deve ser a senha real cadastrada no servidor. A senha de demonstração `Sacra@2026` funciona apenas no modo local, não em produção.

## 7. Cadastrar produtos

1. Acesse `http://localhost:3000/admin.html`.
2. Entre com a conta administrativa.
3. Na aba **Produtos**, preencha nome, preço, estoque, categoria, tradição e material.
4. Escolha uma foto, se desejar.
5. Marque **Visível na loja**.
6. Clique em **Salvar produto**.

Os produtos aparecem na loja após atualizar a página inicial.

## 8. Tema claro e escuro

No cabeçalho da loja existe o botão:

- **Tema escuro**
- **Tema claro**

A preferência é salva no navegador e permanece após recarregar a página.

## 9. Erros comuns

### Porta 3000 ocupada

Se aparecer `EADDRINUSE`, significa que o servidor já está rodando. Acesse o site normalmente, sem iniciar outro servidor.

### “Não foi possível entrar”

Verifique:

- O endereço usado: deve ser `http://localhost:3000/conta.html`.
- O e-mail digitado.
- A senha correta.
- Se o servidor está ativo no terminal.

### Página aberta pelo Live Preview

Endereços com `/public/` pertencem ao Live Preview e não executam as APIs do servidor. Use sempre `http://localhost:3000/`.

### Dependências ausentes

Se aparecer `Cannot find module`, execute novamente:

```bash
npm install
npm start
```

## 10. Encerrar o servidor

No terminal onde o servidor está rodando, pressione:

```text
Ctrl + C
```

## 11. Resumo

Comandos essenciais:

```bash
npm install
npm start
```

Endereço principal:

```text
http://localhost:3000/
```
