// Testes das mensagens de erro (item 5 da etapa 10) e da amostra de valores,
// com erros e driver "pg" SIMULADOS no formato do node-postgres (code =
// SQLSTATE, position, hint). Não precisam de PostgreSQL. As mensagens reais do
// banco são conferidas com o protótipo (etapa 10).
// Rodar dentro de versão1:  npm test
const test = require("node:test");
const assert = require("node:assert/strict");

const log = [];
class FakeClient {
  on() {}
  async connect() {}
  async end() {}
  async query(sql, params) {
    log.push({ sql: String(sql).replace(/\s+/g, " ").trim(), params });
    if (/pg_attribute a\s+JOIN pg_class/.test(sql))
      return { rows: ["id", "nome", "cpf", "ativo", "foto"].map((n, i) => ({ t: "clientes", n, type: ["integer", "text", "text", "boolean", "bytea"][i] })) };
    if (/FROM pg_constraint/.test(sql)) return { rows: [] };
    if (/LIMIT \$1/.test(sql)) return { rows: [{ id: 1, nome: "Ana", ativo: true }, { id: 2, nome: "Bia", ativo: null }] };
    return { rows: [] };
  }
}
require.cache[require.resolve("pg")] = { id: "pg", filename: require.resolve("pg"), loaded: true, exports: { Client: FakeClient, types: { getTypeParser: () => v => v } } };

const { pgFriendly, pgErrMsg, connectPostgres, sampleTable } = require("../server.js");
const erro = (code, message, extra = {}) => Object.assign(new Error(message), { code, ...extra });
const P = "EXPLAIN\n".length; // prefixo que validatePg põe antes da consulta

test("tabela inexistente (42P01)", () => {
  const q = "SELECT * FROM cliente";
  const m = pgFriendly(erro("42P01", 'relação "cliente" não existe', { position: String(P + 15) }), q, P);
  assert.match(m, /^Tabela inexistente/);
  assert.match(m, /linha 1, coluna 15, perto de "cliente"/);
});

test("coluna inexistente (42703) inclui a sugestão do PostgreSQL", () => {
  const q = "SELECT c.nome_cliente FROM clientes c";
  const m = pgFriendly(erro("42703", 'coluna c.nome_cliente não existe', { position: String(P + 8), hint: 'Talvez você quis referenciar a coluna "c.nome".' }), q, P);
  assert.match(m, /^Coluna inexistente/);
  assert.match(m, /sugestão do PostgreSQL: Talvez você quis referenciar a coluna "c.nome"/);
});

test("erro de sintaxe (42601) mostra o trecho e a dica de outro banco", () => {
  const q = "SELECT TOP 10 nome\nFROM clientes";
  const m = pgFriendly(erro("42601", 'erro de sintaxe em ou próximo a "10"', { position: String(P + 12) }), q, P);
  // A dica de dialeto vem primeiro; o texto genérico do código vem depois.
  assert.match(m, /^Provável sintaxe de outro banco: SELECT FIRST n \/ TOP n .*use LIMIT n.*\. Erro de sintaxe\./);
  assert.match(m, /linha 1, coluna 12, perto de "10 nome"/);
});

test("consulta cortada no fim (42601) é apontada como incompleta", () => {
  const q = "SELECT nome FROM clientes WHERE";
  const m = pgFriendly(erro("42601", "erro de sintaxe no fim da entrada", { position: String(P + q.length + 1) }), q, P);
  assert.match(m, /parece incompleta \(termina em "WHERE"\)/);
  assert.match(m, /\(fim da consulta\)/);
});

test("DATEDIFF('day', ...) dá 42883: dica de DATEDIFF no início", () => {
  const q = "SELECT DATEDIFF('day', data_emissao, now()) FROM notas_fiscais";
  const m = pgFriendly(erro("42883", "função datediff(unknown, date, timestamp with time zone) não existe"), q);
  assert.match(m, /^Provável sintaxe de outro banco: DATEDIFF\/DATEADD .*\. Função ou operador inexistente no PostgreSQL\./);
});

test("DATEDIFF(day, ...) dá 42703 (coluna \"day\"): dica de DATEDIFF no início, não alucinação", () => {
  // O PostgreSQL resolve os argumentos antes da função: "day" vira coluna inexistente.
  const q = "SELECT DATEDIFF(day, now(), now())";
  const m = pgFriendly(erro("42703", 'coluna "day" não existe', { position: String(P + 17) }), q, P);
  assert.match(m, /^Provável sintaxe de outro banco: DATEDIFF\/DATEADD .*\. Coluna inexistente/);
  assert.match(m, /perto de "day, now\(\), now\(\)\)"/);
  // A interface (dialectHints) reconhece a mensagem como provável erro de dialeto.
  assert.match(m, /Sintaxe de outro banco:/i);
  // Sem sintaxe de outro banco, 42703 continua começando por "Coluna inexistente".
  assert.match(pgFriendly(erro("42703", 'coluna "nome_x" não existe'), "SELECT nome_x FROM clientes"), /^Coluna inexistente/);
});

test("outras dicas de dialeto: CONTAINING, crases, IFNULL", () => {
  const m = pgFriendly(erro("42601", "erro de sintaxe"), "SELECT IFNULL(`nome`, '') FROM clientes WHERE nome CONTAINING 'a'");
  assert.match(m, /CONTAINING/); assert.match(m, /crases/); assert.match(m, /COALESCE/);
  // Palavras dentro de strings não geram dica.
  assert.doesNotMatch(pgFriendly(erro("42601", "x"), "SELECT 'TOP 10 CONTAINING' AS t"), /outro banco/);
});

test("GROUP BY (42803), tipo incompatível (22P02), escrita (25006)", () => {
  assert.match(pgFriendly(erro("42803", "x"), "SELECT a, COUNT(*) FROM t"), /GROUP BY/);
  assert.match(pgFriendly(erro("22P02", "x"), "SELECT 1 FROM clientes WHERE ativo = 'S'"), /boolean/);
  assert.match(pgFriendly(erro("25006", "não é possível executar INSERT em uma transação somente leitura"), "SELECT 1"), /somente leitura recusou/);
});

test("erros de conexão e tempo esgotado ficam com pgErrMsg", () => {
  assert.match(pgFriendly(erro("28P01", "x"), "SELECT 1"), /usuário ou senha inválidos/);
  assert.match(pgFriendly(erro("3D000", "x"), "SELECT 1"), /não existe neste servidor/);
  assert.match(pgFriendly(erro("57014", "x"), "SELECT 1"), /foi cancelada/);
  assert.match(pgFriendly(erro("ECONNREFUSED", "connect ECONNREFUSED 127.0.0.1:5432"), "SELECT 1"), /não respondeu/);
  assert.match(pgErrMsg(erro("28P01", "autentica��o")), /\(detalhe: SQLSTATE 28P01\)/);
});

test("amostra: LIMIT como parâmetro e filtro de privacidade mantido", async () => {
  await connectPostgres({ host: "localhost", database: "erp_tcc", schema: "erp", user: "t2s_leitura", password: "teste" });
  log.length = 0;
  const r = await sampleTable("clientes", ["id", "nome", "cpf", "foto"]); // "ativo" não foi marcada como segura
  const sel = log.find(x => /LIMIT \$1/.test(x.sql));
  assert.equal(sel.sql, 'SELECT "id", "nome" FROM "erp"."clientes" LIMIT $1');
  assert.equal(typeof sel.params[0], "number");
  assert.deepEqual(r.columns.cpf, { omitted: "dado sensível" });
  assert.deepEqual(r.columns.foto, { omitted: "binário" });
  assert.deepEqual(r.columns.ativo, { omitted: "não classificada como segura" });
  assert.deepEqual(r.columns.nome, { values: ["Ana", "Bia"], nulls: 0 });
  await assert.rejects(sampleTable("tabela_fora_do_esquema", ["x"]), /Tabela não encontrada/);
});
