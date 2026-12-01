// Testes da execução (executePg) com um driver "pg" SIMULADO: não precisam de
// PostgreSQL. Conferem o cursor (DECLARE + FETCH de MAX_ROWS + 1), o
// truncamento, a ordem das linhas, colunas de mesmo nome, a conversão dos
// valores e a mensagem de tempo esgotado. O cancelamento real de pg_sleep pelo
// statement_timeout é conferido com o banco do protótipo (etapa 10).
// Rodar dentro de versão1:  npm test
process.env.MAX_ROWS = "3"; // antes de carregar o server.js
const test = require("node:test");
const assert = require("node:assert/strict");

const log = [];
let declarada = "", ultimaFetch = null;
class FakeClient {
  on() {}
  async connect() {}
  async end() { log.push("END"); }
  async query(cfg) {
    const sql = typeof cfg === "string" ? cfg : cfg.text;
    log.push(sql.replace(/\s+/g, " ").trim());
    if (/pg_attribute a\s+JOIN pg_class/.test(sql)) return { rows: [{ t: "clientes", n: "id", type: "integer" }] };
    if (/FROM pg_constraint/.test(sql)) return { rows: [] };
    if (sql.startsWith("DECLARE")) {
      declarada = sql;
      if (/pg_sleep/.test(sql)) throw Object.assign(new Error("cancelando comando devido ao tempo de espera"), { code: "57014" });
      return { rows: [] };
    }
    if (sql.startsWith("FETCH")) {
      ultimaFetch = cfg;
      const n = Number(/FORWARD (\d+)/.exec(sql)[1]);
      if (/vazia/.test(declarada)) return { fields: [{ name: "id" }], rows: [] };
      if (/duas_nome/.test(declarada)) return { fields: [{ name: "nome" }, { name: "nome" }, { name: "nome_2" }], rows: [["Ana", "Bia", "x"]] };
      if (/tipos/.test(declarada)) return { fields: [{ name: "ativo" }, { name: "total" }, { name: "lista" }, { name: "j" }, { name: "b" }],
        rows: [[true, "1234.50", [1, 2], { a: 1 }, Buffer.from("x")]] };
      // 10 linhas em ordem decrescente: o FETCH devolve só as n primeiras.
      const todas = Array.from({ length: 10 }, (_, i) => [10 - i]);
      return { fields: [{ name: "id" }], rows: todas.slice(0, n) };
    }
    return { rows: [] };
  }
}
const types = { getTypeParser: () => v => v };
require.cache[require.resolve("pg")] = { id: "pg", filename: require.resolve("pg"), loaded: true, exports: { Client: FakeClient, types } };

const { connectPostgres, executePg, cleanValue } = require("../server.js");

test.before(() => connectPostgres({ host: "localhost", database: "erp_tcc", schema: "erp", user: "t2s_leitura", password: "teste" }));

test("cursor: DECLARE com a consulta e FETCH de MAX_ROWS + 1, em transação READ ONLY", async () => {
  log.length = 0;
  await executePg("SELECT id FROM clientes ORDER BY id DESC");
  assert.equal(log[0], "BEGIN READ ONLY");
  assert.equal(log[3], "DECLARE t2s_cur NO SCROLL CURSOR FOR SELECT id FROM clientes ORDER BY id DESC");
  assert.equal(log[4], "FETCH FORWARD 4 FROM t2s_cur");
  assert.deepEqual(log.slice(-2), ["ROLLBACK", "END"]);
  assert.equal(ultimaFetch.rowMode, "array");
  assert.equal(typeof ultimaFetch.types.getTypeParser, "function");
});

test("truncamento e ordem preservada", async () => {
  const r = await executePg("SELECT id FROM clientes ORDER BY id DESC");
  assert.equal(r.truncated, true);
  assert.equal(r.rowCount, 3);
  assert.deepEqual(r.rows.map(x => x.id), [10, 9, 8]);
  assert.equal(typeof r.elapsedMs, "number");
});

test("WITH usa o mesmo cursor", async () => {
  log.length = 0;
  await executePg("WITH t AS (SELECT id FROM clientes) SELECT * FROM t");
  assert.ok(log.includes("DECLARE t2s_cur NO SCROLL CURSOR FOR WITH t AS (SELECT id FROM clientes) SELECT * FROM t"));
});

test("conjunto vazio devolve as colunas e nenhuma linha", async () => {
  const r = await executePg("SELECT id FROM clientes WHERE 'vazia' = ''");
  assert.deepEqual(r, { ...r, columns: ["id"], rows: [], rowCount: 0, truncated: false });
});

test("colunas de mesmo nome não se sobrescrevem", async () => {
  const r = await executePg("SELECT 'duas_nome'");
  assert.deepEqual(r.columns, ["nome", "nome_2", "nome_2_2"]);
  assert.deepEqual(r.rows[0], { nome: "Ana", nome_2: "Bia", nome_2_2: "x" });
});

test("conversão de tipos do driver pg", async () => {
  const r = await executePg("SELECT 'tipos'");
  assert.deepEqual(r.rows[0], { ativo: true, total: "1234.50", lista: "[1,2]", j: '{"a":1}', b: "[binário]" });
  assert.equal(cleanValue(10n), "10");
  assert.equal(cleanValue({ toPostgres: () => "1 day" }), "1 day");
  assert.equal(cleanValue("2026-01-05"), "2026-01-05");
  assert.equal(cleanValue(null), null);
});

test("tempo esgotado (57014) vira mensagem clara e a conexão é fechada", async () => {
  log.length = 0;
  await assert.rejects(executePg("SELECT pg_sleep(60)"), /foi cancelada \(PG_STATEMENT_TIMEOUT_MS\)/);
  assert.deepEqual(log.slice(-2), ["ROLLBACK", "END"]);
});
