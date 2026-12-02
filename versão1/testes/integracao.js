// Testes com o PostgreSQL REAL (itens 3, 4 e 5 da etapa 10 do AGENTS.md e
// conferência do esquema da etapa 3). Usa as funções do server.js diretamente.
// Não altera nada no banco: tudo roda nas transações READ ONLY da ferramenta.
//
// Rodar dentro de versão1 (o banco do protótipo precisa existir):
//   npm run test:banco
// Conexão pelas variáveis padrão do PostgreSQL, com estes padrões:
//   PGHOST=localhost PGPORT=5433 (ou PG_PORT do .env) PGDATABASE=erp_tcc PGSCHEMA=erp PGUSER=t2s_leitura
// A senha é pedida no terminal (não aparece) se PGPASSWORD não estiver definida.
// Nunca grave a senha em arquivo.
//
// Para o teste do pg_sleep não demorar, o limite de tempo usado aqui é 3 s
// (defina PG_STATEMENT_TIMEOUT_MS para testar outro valor, ex.: 15000).
process.env.PG_STATEMENT_TIMEOUT_MS ||= "3000";
const readline = require("readline");
const s = require("../server.js");

const cfg = {
  host: process.env.PGHOST || "localhost", port: process.env.PGPORT || process.env.PG_PORT || "5433",
  database: process.env.PGDATABASE || "erp_tcc", schema: process.env.PGSCHEMA || "erp",
  user: process.env.PGUSER || "t2s_leitura"
};

// Lê a senha sem mostrar o que é digitado.
function askPassword(){
  if (process.env.PGPASSWORD != null) return Promise.resolve(process.env.PGPASSWORD);
  if (!process.stdin.isTTY) return Promise.reject(new Error("Defina PGPASSWORD ou rode em um terminal interativo."));
  return new Promise(ok => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = t => { if (t.includes("Senha")) process.stdout.write(t); };
    rl.question(`Senha de ${cfg.user}@${cfg.host}:${cfg.port}/${cfg.database}: `, p => { rl.close(); process.stdout.write("\n"); ok(p); });
  });
}

let ok = 0, falhas = 0;
async function caso(nome, fn){
  try { const det = await fn(); ok++; console.log(`✔ ${nome}${det ? " — " + det : ""}`); }
  catch (e) { falhas++; console.log(`✖ ${nome} — ${e.message}`); }
}
const espera = (cond, msg) => { if (!cond) throw new Error(msg); };
// Espera que a promessa falhe com mensagem que case com "re".
async function recusa(p, re){
  try { await p; } catch (e) { espera(re.test(e.message), `mensagem inesperada: ${e.message}`); return e.message; }
  throw new Error("deveria ter falhado");
}

(async () => {
  const password = await askPassword();
  console.log(`Banco ${cfg.database}, schema ${cfg.schema}, usuário ${cfg.user}; statement_timeout ${process.env.PG_STATEMENT_TIMEOUT_MS} ms; MAX_ROWS ${process.env.MAX_ROWS || "(do .env ou 200)"}\n`);

  // Conexão e esquema (etapas 2 e 3).
  let tabela = null;
  await caso("conectar e ler o esquema", async () => {
    await s.connectPostgres({ ...cfg, password });
    const tabs = s.getSchema().tables;
    tabela = tabs[0];
    return `${tabs.length} tabela(s)`;
  });
  if (!tabela){ console.log("\nSem conexão: os demais testes dependem dela."); process.exit(1); }
  // Resumo no formato de \d para comparar no psql (aceite da etapa 3).
  console.log("\nEsquema lido (compare com \\d " + cfg.schema + ".<tabela> no psql):");
  for (const t of s.getSchema().tables)
    console.log(`  ${t.name}: ` + t.columns.map(c => `${c.name} ${c.type}${c.pk ? " PK" : ""}${c.fk ? " → " + c.fk : ""}`).join(", "));
  console.log("");

  // Item 3: camada 2 sozinha (sem a camada 1), direto em pgRun.
  await caso("item 3: CREATE TABLE dentro de pgRun falha com 25006", async () => {
    try { await s.pgRun(c => c.query("CREATE TABLE t2s_teste_escrita (x int)")); }
    catch (e) { espera(e.code === "25006", `código ${e.code}: ${e.message}`); return e.message; }
    throw new Error("a escrita NÃO foi recusada");
  });
  await caso(`item 3: INSERT em ${tabela.name} dentro de pgRun falha com 25006`, async () => {
    try { await s.pgRun(c => c.query(`INSERT INTO "${tabela.name.replace(/"/g, '""')}" DEFAULT VALUES`)); }
    catch (e) { espera(e.code === "25006", `código ${e.code}: ${e.message}`); return e.message; }
    throw new Error("a escrita NÃO foi recusada");
  });

  // Item 4: EXPLAIN com WITH; execução com ORDER BY e truncamento; pg_sleep.
  await caso("item 4: EXPLAIN aceita WITH", async () => {
    const r = await s.validatePg("WITH x AS (SELECT 1 AS n) SELECT n FROM x");
    espera(r.ok === true, JSON.stringify(r));
  });
  await caso(`item 4: EXPLAIN aceita SELECT em ${tabela.name}`, async () => {
    espera((await s.validatePg(`SELECT * FROM ${tabela.name} LIMIT 5`)).ok === true, "recusado");
  });
  await caso("item 4: execução preserva ORDER BY e trunca em MAX_ROWS", async () => {
    const r = await s.executePg("SELECT g FROM generate_series(1, 100000) AS g ORDER BY g DESC");
    espera(r.truncated === true, "truncated deveria ser true");
    espera(r.rows[0].g === 100000 && r.rows[1].g === 99999, `ordem errada: ${r.rows[0].g}, ${r.rows[1].g}`);
    return `${r.rowCount} linhas devolvidas, truncated: true, ${r.elapsedMs} ms`;
  });
  await caso("item 4: colunas de mesmo nome e tipos (boolean, numeric, date)", async () => {
    const r = await s.executePg("SELECT 'a' AS nome, 'b' AS nome, true AS ativo, 12.50::numeric(12,2) AS total, DATE '2026-01-05' AS dia");
    espera(r.columns.join() === "nome,nome_2,ativo,total,dia", r.columns.join());
    const l = r.rows[0];
    espera(l.ativo === true && l.total === "12.50" && l.dia === "2026-01-05", JSON.stringify(l));
    return JSON.stringify(l);
  });
  const segs = Number(process.env.PG_STATEMENT_TIMEOUT_MS) / 1000;
  await caso(`item 4: pg_sleep(${segs + 5}) é cancelado pelo statement_timeout`, async () => {
    const t0 = Date.now();
    const msg = await recusa(s.executePg(`SELECT pg_sleep(${segs + 5})`), /foi cancelada/);
    return `${((Date.now() - t0) / 1000).toFixed(1)} s · ${msg}`;
  });

  // Item 5: mensagens.
  await caso("item 5: tabela inexistente", () => recusa(s.validatePg("SELECT * FROM tabela_que_nao_existe"), /^Tabela inexistente/));
  await caso("item 5: coluna inexistente", () => recusa(s.validatePg(`SELECT coluna_que_nao_existe FROM ${tabela.name}`), /^Coluna inexistente/));
  // Com sintaxe de outro banco reconhecida, a mensagem começa pela dica de dialeto.
  await caso("item 5: erro de sintaxe (TOP)", () => recusa(s.validatePg(`SELECT TOP 5 * FROM ${tabela.name}`), /^Provável sintaxe de outro banco: SELECT FIRST n \/ TOP n.*LIMIT.*Erro de sintaxe/));
  // DATEDIFF(day, ...): o PostgreSQL resolve os argumentos antes da função e
  // responde 42703 (coluna "day" não existe), não 42883.
  await caso("item 5: DATEDIFF(day, ...) dá 42703 com a dica de DATEDIFF no início", () => recusa(s.validatePg("SELECT DATEDIFF(day, now(), now())"), /^Provável sintaxe de outro banco: DATEDIFF\/DATEADD.*Coluna inexistente/));
  await caso("item 5: DATEDIFF('day', ...) dá 42883 com a dica de DATEDIFF no início", () => recusa(s.validatePg("SELECT DATEDIFF('day', now(), now())"), /^Provável sintaxe de outro banco: DATEDIFF\/DATEADD.*Função ou operador inexistente/));
  await caso("item 5: senha errada", () => recusa(s.connectPostgres({ ...cfg, password: password + "-errada" }), /usuário ou senha inválidos/));
  await caso("item 5: servidor desligado (porta 1)", () => recusa(s.connectPostgres({ ...cfg, port: "1", password }), /não respondeu/));
  await caso("item 5: a conexão anterior continua valendo após as falhas", async () => {
    espera((await s.validatePg("SELECT 1")).ok === true, "conexão perdida");
  });

  // Amostra (filtro de privacidade): sem colunas seguras, nada é lido.
  await caso(`amostra de ${tabela.name} sem colunas seguras não lê valores`, async () => {
    const r = await s.sampleTable(tabela.name, []);
    espera(r.rows === 0 && Object.values(r.columns).every(c => c.omitted), JSON.stringify(r).slice(0, 200));
  });

  console.log(`\n${ok} passaram, ${falhas} falharam.`);
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.error("Erro:", e.message); process.exit(1); });
