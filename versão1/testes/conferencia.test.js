// Testes da conferência sem execução (validatePg) e do envelope pgRun, com um
// driver "pg" SIMULADO: não precisam de PostgreSQL. Conferem a sequência de
// comandos que o servidor envia ao banco (BEGIN READ ONLY, SET LOCAL, EXPLAIN,
// ROLLBACK) e que a conexão é sempre fechada, inclusive em erro.
// O comportamento do PostgreSQL real (EXPLAIN aceitar ou recusar) é conferido
// no teste de ponta a ponta com o banco do protótipo (etapa 10).
// Rodar dentro de versão1:  npm test
const test = require("node:test");
const assert = require("node:assert/strict");

// Driver simulado: registra cada comando e responde como o catálogo do banco.
const log = [];
let fechadas = 0;
class FakeClient {
  constructor(opts) { this.opts = opts; }
  on() {}
  async connect() { log.push("CONNECT"); }
  async end() { fechadas++; log.push("END"); }
  async query(sql, params) {
    log.push(sql.replace(/\s+/g, " ").trim());
    if (/pg_attribute a\s+JOIN pg_class/.test(sql))
      return { rows: [{ t: "clientes", n: "id", type: "integer" }, { t: "clientes", n: "nome", type: "character varying(120)" }] };
    if (/FROM pg_constraint/.test(sql)) return { rows: [{ t: "clientes", n: "id", k: "p" }] };
    if (/^EXPLAIN/.test(sql) && /coluna_x/.test(sql))
      throw Object.assign(new Error('coluna "coluna_x" não existe'), { code: "42703" });
    return { rows: [] };
  }
}
require.cache[require.resolve("pg")] = { id: "pg", filename: require.resolve("pg"), loaded: true, exports: { Client: FakeClient } };

const { connectPostgres, validatePg } = require("../server.js");

test("validatePg: EXPLAIN dentro de transação READ ONLY, sem executar", async () => {
  await connectPostgres({ host: "localhost", port: "5433", database: "erp_tcc", schema: "erp", user: "t2s_leitura", password: "teste" });
  log.length = 0; fechadas = 0;
  assert.deepEqual(await validatePg("SELECT nome FROM clientes;"), { ok: true });
  // O valor vem de PG_STATEMENT_TIMEOUT_MS (o .env local pode mudá-lo).
  assert.match(log[2], /^SET LOCAL statement_timeout = \d+$/);
  log[2] = "SET LOCAL statement_timeout = <ms>";
  assert.deepEqual(log, [
    "CONNECT",
    "BEGIN READ ONLY",
    "SET LOCAL statement_timeout = <ms>",
    'SET LOCAL search_path = "erp"',
    "EXPLAIN SELECT nome FROM clientes",
    "ROLLBACK",
    "END"
  ]);
});

test("validatePg: WITH também é conferido (sem aviso 'note')", async () => {
  log.length = 0;
  const r = await validatePg("WITH t AS (SELECT id FROM clientes) SELECT * FROM t");
  assert.deepEqual(r, { ok: true });
  assert.ok(log.includes("EXPLAIN WITH t AS (SELECT id FROM clientes) SELECT * FROM t"));
});

test("validatePg: erro do banco vira mensagem e a conexão é fechada", async () => {
  log.length = 0; fechadas = 0;
  await assert.rejects(validatePg("SELECT coluna_x FROM clientes"), /coluna "coluna_x" não existe/);
  assert.equal(fechadas, 1);
  assert.deepEqual(log.slice(-2), ["ROLLBACK", "END"]);
});

test("validatePg: a camada 1 recusa antes de abrir conexão", async () => {
  log.length = 0;
  await assert.rejects(validatePg("DELETE FROM clientes"), /Somente consultas de leitura/);
  assert.deepEqual(log, []);
});
