// Testes da seleção automática de tabelas (selectTables, em app.js). O app.js
// roda no navegador; aqui só o trecho da seleção é carregado (entre
// "const MAX_AUTO_TABLES" e o comentário da seleção fixada), com o esquema e o
// contexto simulados. Não precisa de banco, Ollama nem navegador.
// Rodar dentro de versão1:  npm test
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path"), vm = require("vm");

const src = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
const ini = src.indexOf("const MAX_AUTO_TABLES"), fim = src.indexOf("// Seleção fixada da pergunta");
assert.ok(ini > 0 && fim > ini, "trecho da seleção não encontrado no app.js");

// Esquema simulado no estilo do protótipo de ERP (nomes no plural, FKs declaradas).
const db = { tables: [
  { name: "categorias_produto", columns: [{ name: "id", pk: true }, { name: "nome" }] },
  { name: "clientes", columns: [{ name: "id", pk: true }, { name: "nome" }, { name: "cidade" }, { name: "ativo" }] },
  { name: "produtos", columns: [{ name: "id", pk: true }, { name: "nome" }, { name: "preco" }, { name: "categoria_id", fk: "categorias_produto(id)" }] },
  { name: "pedidos_venda", columns: [{ name: "id", pk: true }, { name: "cliente_id", fk: "clientes(id)" }, { name: "data_pedido" }, { name: "status" }, { name: "total" }] },
  { name: "itens_pedido_venda", columns: [{ name: "id", pk: true }, { name: "pedido_id", fk: "pedidos_venda(id)" }, { name: "produto_id", fk: "produtos(id)" }, { name: "quantidade" }, { name: "valor_unitario" }] }
] };
const ctx = { tables: {} };
const sandbox = {
  db, ctx,
  tctx: n => (ctx.tables[n] ||= { desc: "", cols: {}, skip: {} }),
  marked: () => db.tables // todas as tabelas marcadas, com todas as colunas
};
vm.createContext(sandbox);
vm.runInContext(src.slice(ini, fim) + "\nthis.selectTables = selectTables;", sandbox);
// Array.from: arrays criados no contexto do vm têm outro protótipo (deepEqual estrito falharia).
const nomes = q => Array.from(sandbox.selectTables(q).tables, t => t.name);

test("tabela citada é semente: 'quais produtos mais tiveram vendas' -> produtos + itens_pedido_venda (FK)", () => {
  assert.deepEqual(nomes("quais produtos mais tiveram vendas"), ["produtos", "itens_pedido_venda"]);
  assert.match(sandbox.selectTables("quais produtos mais tiveram vendas").why, /citadas na pergunta \+ 1 escolhida/);
});

test("pergunta que só cita a tabela continua só nela", () => {
  assert.deepEqual(nomes("liste os clientes ativos"), ["clientes"]);
});

test("várias tabelas citadas entram todas", () => {
  assert.deepEqual(nomes("produtos e clientes").sort(), ["clientes", "produtos"]); // na ordem das tabelas marcadas
});

test("sem tabela citada, a cobertura gulosa funciona como antes", () => {
  assert.deepEqual(nomes("total de vendas por cidade do cliente"), ["pedidos_venda", "clientes"]);
});
