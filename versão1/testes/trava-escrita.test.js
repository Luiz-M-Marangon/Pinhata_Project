// Testes da trava de perguntas de escrita (writeIntent e writeCommand, em
// app.js). Só o trecho da trava é carregado (entre "// Trava de perguntas de
// escrita" e o início da geração), com a função norm do próprio app.js.
// Não precisa de banco, Ollama nem navegador.
// Rodar dentro de versão1:  npm test
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path"), vm = require("vm");

const src = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
const trecho = (de, ate) => {
  const i = src.indexOf(de), f = src.indexOf(ate, i);
  assert.ok(i > 0 && f > i, `trecho não encontrado no app.js: ${de}`);
  return src.slice(i, f);
};
const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(trecho("const norm = ", "\n") + "\n" +
  trecho("// Trava de perguntas de escrita", "/* ---------- geração") +
  "\nthis.writeIntent = writeIntent; this.writeCommand = writeCommand;", sandbox);
const { writeIntent, writeCommand } = sandbox;

test("trava 1: perguntas que pedem para alterar dados são barradas antes de gerar", () => {
  for (const q of ["Exclua os pedidos cancelados", "apague o cliente 10", "quero excluir os produtos sem estoque",
    "Atualize o preço do produto 3 para 20", "altere o status do pedido 5 para entregue", "insira um novo cliente chamado Ana",
    "Cadastre o fornecedor X", "zere o estoque", "delete from clientes", "UPDATE produtos SET preco = 0",
    "drop table clientes", "create table teste (x int)", "renomeie a categoria 2"])
    assert.ok(writeIntent(q), `deveria barrar: ${q}`);
});

test("trava 1: perguntas de consulta não são barradas", () => {
  for (const q of ["quais produtos mais tiveram vendas", "quantos clientes foram cadastrados este ano?",
    "liste os pedidos excluídos", "qual a data da última atualização de preço?", "quais clientes estão ativos",
    "liste os pedidos e inclua o total", "mostre os produtos sem duplicados", "total de vendas por mês",
    "quais produtos foram alterados em novembro?", "quais pedidos foram atualizados hoje?"])
    assert.equal(writeIntent(q), null, `não deveria barrar: ${q}`);
});

test("trava 2: resposta do modelo que começa por comando de escrita é interrompida", () => {
  assert.equal(writeCommand("DELETE FROM pedidos_venda WHERE status = 'cancelado'"), "DELETE");
  assert.equal(writeCommand("update produtos set preco = 0"), "UPDATE");
  assert.equal(writeCommand("INSERT INTO clientes (nome) VALUES ('Ana')"), "INSERT");
  assert.equal(writeCommand("-- remove\nDROP TABLE x"), "DROP");
  assert.equal(writeCommand("WITH d AS (DELETE FROM clientes RETURNING *) SELECT * FROM d"), "DELETE");
  assert.equal(writeCommand("DELE"), null); // primeira palavra incompleta: ainda não decide
});

test("trava 2: SELECT e WITH de leitura passam", () => {
  assert.equal(writeCommand("SELECT nome FROM clientes WHERE ativo"), null);
  assert.equal(writeCommand("SELECT 'delete' AS texto"), null);
  assert.equal(writeCommand("WITH t AS (SELECT 1) SELECT * FROM t"), null);
  assert.equal(writeCommand("SELECT data_atualizacao, deleted FROM produtos"), null);
});
