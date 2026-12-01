// Testes da camada 1 (assertReadable): verificação do SQL antes de qualquer
// contato com o banco. Não precisam de PostgreSQL nem de Ollama.
// Rodar dentro de versão1:  npm test   (ou: node --test)
// Itens 1 e 2 da etapa 10 do AGENTS.md, mais tentativas de driblar a verificação.
const test = require("node:test");
const assert = require("node:assert/strict");
const { assertReadable, stripForCheck } = require("../server.js");

const recusa = (sql, motivo) => assert.throws(() => assertReadable(sql), motivo, `deveria recusar: ${sql}`);
const aceita = sql => assert.doesNotThrow(() => assertReadable(sql), `deveria aceitar: ${sql}`);

test("item 1: recusa escrita, várias instruções e efeitos colaterais", () => {
  recusa("DROP TABLE erp.clientes", /Somente consultas de leitura/);
  recusa("SELECT 1; SELECT 2", /única instrução/);
  recusa("SELECT * INTO x FROM erp.clientes", /SELECT INTO/);
  recusa("SELECT * FROM erp.clientes FOR UPDATE", /FOR UPDATE/);
  recusa("WITH d AS (DELETE FROM erp.clientes RETURNING *) SELECT * FROM d", /DELETE/);
  recusa("SELECT set_config('statement_timeout','0',false)", /COMMENT|SET|set_config/i);
});

test("item 2: não recusa consultas legítimas", () => {
  aceita("SELECT 'DROP TABLE x' AS texto");
  aceita("SELECT $$;$$");
  aceita("-- clientes ativos\nSELECT nome FROM clientes WHERE ativo");
  aceita("/* comentário */ SELECT 1");
  aceita("SELECT nome FROM clientes WHERE nome ILIKE '%silva%' ORDER BY nome LIMIT 10;");
  aceita("WITH t AS (SELECT cliente_id, SUM(total) AS s FROM pedidos_venda GROUP BY 1) SELECT * FROM t ORDER BY s DESC");
  aceita("SELECT date_trunc('month', data_pedido)::date AS mes, COUNT(*) FROM pedidos_venda WHERE data_pedido >= now() - INTERVAL '1 year' GROUP BY 1");
  aceita("SELECT \"update\", \"comment\" FROM \"set\"");           // nomes entre aspas não são comandos
  aceita("SELECT E'it\\'s ; DROP' AS t");                          // \' escapa a aspa na string E'...'
  aceita("SELECT $tag$ ; DELETE $tag$ AS t");
  aceita("SELECT nome FROM clientes FETCH FIRST 5 ROWS ONLY");
  aceita("SELECT pg_sleep(1)");                                    // o statement_timeout cuida disso
  aceita("SELECT conjunto_id, data_atualizacao FROM movimentos_estoque"); // "set"/"update" só como parte do nome
});

test("recusa tentativas de driblar a verificação", () => {
  recusa("SELECT 1 /* ; */ ; DELETE FROM clientes", /única instrução/);
  recusa("SELECT pg_catalog.set_config('a','b',false)", /SET|set_config/i);
  recusa("SELECT \"set_config\"('a','b',false)", /set_config/);
  recusa("SELECT U&\"\\0073et_config\"('a','b',false)", /Unicode/);
  recusa("SELECT pg_read_file('/etc/passwd')", /pg_read_file/);
  recusa("SELECT lo_import('/tmp/x')", /lo_import/);
  recusa("SELECT pg_terminate_backend(123)", /pg_terminate_backend/);
  recusa("SELECT pg_advisory_lock(1)", /LOCK|pg_advisory_lock/i);
  recusa("SELECT query_to_xml('select 1', true, true, '')", /query_to_xml/);
  recusa("SELECT * FROM dblink('host=x', 'select 1') AS t(a int)", /dblink/);
  recusa("SELECT * FROM clientes FOR SHARE", /FOR SHARE/);
  recusa("SELECT * FROM clientes FOR NO KEY UPDATE", /UPDATE/);
  recusa("SELECT 1 WHERE nome='a\\' ; DROP TABLE clientes; --'", /única instrução|DROP/); // 'a\' é string comum
  recusa("WITH x AS (SELECT 1) INSERT INTO t SELECT * FROM x", /INSERT/);
  recusa("SELECT $a$ x $a$; VACUUM", /única instrução|VACUUM/);
  recusa("EXPLAIN ANALYZE DELETE FROM clientes", /Somente consultas de leitura/);
  recusa("", /vazia/);
  recusa("-- só comentário", /vazia/);
});

test("stripForCheck neutraliza strings, dollar-quoting e identificadores", () => {
  const ids = [];
  assert.equal(stripForCheck(`SELECT 'a;b', E'c\\'d', $$e;f$$, "Nome X" -- fim`, ids).trim(), `SELECT '', '', '', ""`);
  assert.deepEqual(ids, ["Nome X"]);
});
