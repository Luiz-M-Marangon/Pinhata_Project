/* =============================================================================
 * Servidor da ferramenta Text-to-SQL — PostgreSQL + SQLCoder via Ollama
 * -----------------------------------------------------------------------------
 * Papel deste arquivo (a "API" da arquitetura do projeto):
 *   1. Servir a interface (index.html, styles.css, app.js).
 *   2. Conectar no PostgreSQL informado na tela e ler o esquema (tabelas,
 *      colunas e chaves) do schema escolhido, que servirá de contexto ao modelo.
 *   3. Fazer proxy das chamadas ao Ollama (evita bloqueio de CORS no navegador).
 *   4. Conferir (EXPLAIN) e executar consultas com camadas de proteção (abaixo).
 *
 * Segurança: o SQL gerado pelo modelo é tratado como ENTRADA NÃO CONFIÁVEL.
 * Camadas independentes — o SQL só chega ao banco se passar pela primeira, e o
 * banco aplica as demais mesmo que algo escape dela:
 *   a) Verificação no servidor (assertReadable): aceita apenas UMA instrução
 *      começando com SELECT ou WITH, depois de remover comentários e neutralizar
 *      strings; bloqueia comandos e funções perigosas. Não é um parser SQL
 *      completo; é a primeira barreira.
 *   b) Transação READ ONLY: toda consulta roda em transação de somente leitura;
 *      o próprio PostgreSQL recusa qualquer comando de escrita.
 *   c) Usuário do banco só com SELECT no schema do ERP (erp/03_permissoes.sql):
 *      a proteção mais eficaz, configurada no banco.
 *   d) Limites: statement_timeout em cada transação (PG_STATEMENT_TIMEOUT_MS) e
 *      no máximo MAX_ROWS linhas por execução (cursor com FETCH).
 *
 * Uso individual: o servidor escuta apenas em 127.0.0.1 e guarda a conexão
 * informada na tela somente na memória — nenhuma credencial é gravada em disco.
 * ========================================================================== */

const http = require("http"), fs = require("fs"), path = require("path");
const { Transform, pipeline } = require("stream");

// Carrega o arquivo .env da pasta deste arquivo (recurso do Node >= 20.12),
// independentemente da pasta de onde o servidor foi iniciado. Se o arquivo
// não existir, o servidor simplesmente segue com os valores padrão abaixo.
try { process.loadEnvFile(path.join(__dirname, ".env")); } catch {}

/* ---------- configuração externa (mude sem precisar tocar no código) ---------- */
const PORT = Number(process.env.PORT) || 3000;                          // porta da ferramenta
const OLLAMA_BASE_URL = process.env.OLLAMA_BASE_URL || "http://localhost:11434"; // endereço do Ollama
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || "sqlcoder:7b";        // modelo sugerido na interface
const MAX_ROWS = Math.max(1, Number(process.env.MAX_ROWS) || 200);      // linhas devolvidas por execução
// Tempo máximo de cada consulta no PostgreSQL (ms). Aplicado com SET LOCAL em
// toda transação; inteiro validado aqui porque entra no texto do SET.
const PG_STATEMENT_TIMEOUT_MS = Math.max(1000, Math.trunc(Number(process.env.PG_STATEMENT_TIMEOUT_MS) || 15000));
// Porta padrão do PostgreSQL usada quando a tela não informa outra (e sugerida
// no formulário pela /api/config). Nesta instalação o serviço está em 5433
// (o padrão do PostgreSQL é 5432); mude PG_PORT no .env se for outra.
const PG_PORT = Math.trunc(Number(process.env.PG_PORT)) || 5433;
// Janela de contexto do modelo (tokens). O que passar disso é DESCARTADO pelo
// Ollama sem aviso; o prompt chega pela metade e o modelo inventa nomes ou entra
// em loop. Valores maiores usam mais memória e deixam a geração mais lenta.
const OLLAMA_NUM_CTX = Math.max(512, Number(process.env.OLLAMA_NUM_CTX) || 8192);
// Interpretação do esquema pela IA (descrições sugeridas para revisão humana).
// O padrão é o próprio SQLCoder (escolhido na interface); DESC_MODEL é o modelo
// de uso geral oferecido como ALTERNATIVA opcional (ex.: para comparar no TCC).
const DESC_MODEL = process.env.DESC_MODEL || "gemma4:e4b";                  // alternativa opcional ao SQLCoder
const SAMPLE_ROWS = Math.min(200, Math.max(1, Number(process.env.SAMPLE_ROWS) || 20)); // linhas lidas por tabela
const MASK_SENSITIVE = String(process.env.DESC_MASK_SENSITIVE ?? "true").toLowerCase() !== "false"; // não ler CPF, e-mail, telefone...
// Diagnóstico (opcional, desligado por padrão): grava a ÚLTIMA geração de cada
// modelo (prompt enviado + resposta bruta do Ollama) em versão1/debug/. Serve
// para investigar respostas vazias ou estranhas. Contém o esquema e a pergunta:
// use só com banco de teste e desligue depois (AGENTS.md: minimizar logs de prompts).
const DEBUG_PROMPT = String(process.env.DEBUG_PROMPT || "").toLowerCase() === "true";
// Tempo máximo SEM receber nada do Ollama (segundos; 0 = sem limite). Na
// interpretação (stream: false) o Ollama só responde quando termina a tabela
// inteira; com o 15B isso pode passar de vários minutos.
const OLLAMA_TIMEOUT_S = Math.max(0, Number(process.env.OLLAMA_TIMEOUT_S ?? 1800) || 0);
// Quanto tempo o Ollama mantém o modelo carregado depois de cada chamada.
// O padrão do Ollama (5m) pode descarregar o 15B no meio de uma interpretação longa.
const OLLAMA_KEEP_ALIVE = process.env.OLLAMA_KEEP_ALIVE || "30m";

const STATIC = { "/": "index.html", "/index.html": "index.html", "/styles.css": "styles.css", "/app.js": "app.js" };
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8" };

// Opções da conexão PostgreSQL (preenchidas no /api/connect): host, port,
// database, schema, user, password. Ficam só na memória, nunca em disco ou log.
let pgOpts = null;
// Esquema da conexão atual: usado para validar os pedidos de amostra.
let pgSchema = null;

const send = (res, code, obj) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(obj)); };
const readBody = req => new Promise(ok => { let b = ""; req.on("data", c => b += c); req.on("end", () => ok(b)); });

// Chamada ao Ollama com o módulo http do Node, e NÃO com fetch: o fetch do Node
// (undici) desiste se a resposta não começar em 300 s (headersTimeout) e isso
// derrubava a interpretação com o 15B, que só responde no fim de cada tabela.
// Aqui o único limite é OLLAMA_TIMEOUT_S sem receber dados. "res" é a resposta ao
// navegador: se ele desistir (botão Parar), a chamada ao Ollama é cancelada.
function ollamaRequest(payload, res) {
  const u = new URL(OLLAMA_BASE_URL.replace(/\/+$/, "") + "/api/generate");
  const lib = u.protocol === "https:" ? require("https") : http;
  const body = JSON.stringify(payload);
  return new Promise((ok, no) => {
    const rq = lib.request(u, { method: "POST", headers: { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) } }, ok);
    rq.on("error", no);
    if (OLLAMA_TIMEOUT_S) rq.setTimeout(OLLAMA_TIMEOUT_S * 1000, () => rq.destroy(Object.assign(new Error("timeout"), { code: "OLLAMA_TIMEOUT" })));
    res.on("close", () => { if (!res.writableFinished) rq.destroy(); });
    rq.end(body);
  });
}
// Mensagens distintas para cada falha de conexão com o Ollama (AGENTS.md, seção 7).
function ollamaErrMsg(err) {
  if (err.code === "OLLAMA_TIMEOUT")
    return `O Ollama não respondeu em ${OLLAMA_TIMEOUT_S} s (modelo grande ou máquina lenta). Aumente OLLAMA_TIMEOUT_S no .env ou interprete menos colunas por vez.`;
  if (err.code === "ECONNRESET" || err.code === "EPIPE")
    return "A conexão com o Ollama caiu durante a geração: o processo do Ollama pode ter fechado ou ficado sem memória. Veja o server.log do Ollama e tente de novo.";
  return `Ollama indisponível em ${OLLAMA_BASE_URL}. Verifique se ele está em execução (ollama serve). (detalhe: ${err.code || err.message})`;
}

/* =============================================================================
 * CAMADA 1 — verificação da consulta antes de qualquer contato com o banco
 * ========================================================================== */

// Prepara o SQL para análise, numa única passada da esquerda para a direita
// (como o PostgreSQL lê): remove comentários e neutraliza tudo o que é texto,
// para que um ";" ou a palavra "DROP" dentro de aspas não confunda a checagem
// (ex.: WHERE nome = 'DROP TABLE' é inofensivo). Reconhece:
//   -- comentário de linha        /* comentário de bloco */
//   'texto' ('' é aspa escapada)  E'texto' (barra invertida escapa: E'\'')
//   $$texto$$ e $tag$texto$tag$   (dollar-quoting, usado em funções)
//   "identificador"               (nome entre aspas duplas)
// Strings viram '' e identificadores entre aspas viram "". Se "idents" for uma
// lista, recebe o conteúdo de cada identificador entre aspas, para conferir se
// é o nome de uma função bloqueada (ex.: "set_config"(...)).
// O lookbehind (?<![\w$]) evita tomar o fim de um nome como prefixo: em
// nome='a\' o "e" final de "nome" NÃO inicia uma string E'...'.
// Comentários de bloco aninhados (/* /* */ */) deixam sobrar " */": o texto
// fica visível e a checagem só pode ficar mais rígida, nunca mais frouxa.
const SQL_TOKENS = /--[^\n]*|\/\*[\s\S]*?\*\/|(?<![\w$])[eE]'(?:[^'\\]|\\[\s\S]|'')*'|'(?:[^']|'')*'|(?<![\w$])\$([A-Za-z_][A-Za-z0-9_]*)?\$[\s\S]*?\$\1\$|"((?:[^"]|"")*)"/g;
function stripForCheck(sql, idents) {
  return String(sql || "").replace(SQL_TOKENS, (m, _tag, ident) => {
    if (m.startsWith("--") || m.startsWith("/*")) return " ";
    if (m.startsWith('"')) { if (idents) idents.push(ident.replace(/""/g, '"')); return '""'; }
    return "''";
  });
}

// Comandos que alteram dados, estrutura, permissões, configuração da sessão ou
// o controle da transação. Procurados como palavras inteiras FORA de strings e
// de identificadores entre aspas (uma coluna chamada "comment" entre aspas passa).
const CMD_BLOQUEADOS = /\b(insert|update|delete|drop|alter|create|truncate|grant|revoke|merge|execute|exec|call|copy|declare|do|vacuum|analyze|analyse|reindex|cluster|lock|listen|unlisten|notify|refresh|prepare|deallocate|reset|set|security|comment|checkpoint|discard|load|import|begin|commit|rollback|savepoint)\b/i;
// Funções com efeito colateral (configuração, sinais a outros processos,
// travas), leitura de arquivos do servidor, acesso a outros bancos, ou que
// executam SQL recebido como texto (query_to_xml...), o que driblaria esta
// verificação. pg_sleep NÃO está aqui: o statement_timeout o interrompe.
const FUNC_BLOQUEADAS = /^(set_config|pg_terminate_backend|pg_cancel_backend|pg_signal_backend|pg_reload_conf|pg_rotate_logfile|pg_promote|pg_switch_wal|pg_create_restore_point|pg_log_backend_memory_contexts|pg_notify|pg_read_file|pg_read_binary_file|pg_ls_\w+|pg_stat_file|pg_file_\w+|lo_\w+|dblink\w*|pg_(?:try_)?advisory\w*|query_to_xml\w*|cursor_to_xml\w*|pg_import_system_collations)$/i;

// Aceita apenas UMA instrução de leitura: SELECT, ou WITH ... SELECT (CTE).
// Importante: isto NÃO é um parser SQL completo. É a primeira barreira; as
// garantias fortes vêm da transação READ ONLY (camada 2), do usuário do banco
// com privilégio apenas de SELECT (camada 3) e do statement_timeout (camada 4).
function assertReadable(sql) {
  const q = String(sql || "").trim().replace(/;+\s*$/, ""); // ignora o ; final
  // O .trim() depois de stripForCheck importa: um comentário no início da
  // consulta deixa um espaço para trás e a consulta começaria com espaço em branco.
  const idents = [];
  const clean = stripForCheck(q, idents).trim();
  if (!clean) throw new Error("Consulta vazia.");
  if (!/^(select|with)\b/i.test(clean))
    throw new Error("Somente consultas de leitura (SELECT ou WITH ... SELECT) são permitidas.");
  if (clean.includes(";"))
    throw new Error("Envie uma única instrução por vez (ponto e vírgula extra detectado).");
  // U&"..." escreve nomes com códigos Unicode (U&"\0073et_config") e esconderia
  // o nome real de uma função; não é necessário em consultas de relatório.
  if (/\bu&""/i.test(clean)) throw new Error('Identificadores Unicode (U&"...") não são permitidos.');
  // FOR UPDATE/SHARE (trava registros) antes da lista de comandos, para a
  // mensagem citar a cláusula inteira e não só "UPDATE".
  const trava = clean.match(/\bfor\s+(no\s+key\s+update|key\s+share|update|share)\b/i);
  if (trava) throw new Error(`SELECT FOR ${trava[1].replace(/\s+/g, " ").toUpperCase()} não é permitido.`);
  // Mesmo se algo escapasse daqui, a transação READ ONLY faria o banco recusar a escrita.
  const bad = clean.match(CMD_BLOQUEADOS);
  if (bad) throw new Error(`Comando não permitido detectado: ${bad[1].toUpperCase()}.`);
  if (/\binto\b/i.test(clean)) throw new Error("SELECT INTO não é permitido."); // cria tabela a partir de SELECT
  // Funções bloqueadas: chamadas pelo nome (com ou sem schema, ex.:
  // pg_catalog.set_config) ou com o nome entre aspas ("set_config").
  for (const m of clean.matchAll(/\b([a-z_][a-z0-9_$]*)\s*\(/gi))
    if (FUNC_BLOQUEADAS.test(m[1])) throw new Error(`Função não permitida: ${m[1].toLowerCase()}.`);
  for (const id of idents)
    if (FUNC_BLOQUEADAS.test(id)) throw new Error(`Função não permitida: ${id.toLowerCase()}.`);
  return q;
}

/* =============================================================================
 * Acesso ao PostgreSQL
 * ========================================================================== */

// Cada operação abre uma conexão nova, roda dentro de uma transação READ ONLY
// (camada 2 de segurança: o banco recusa escrita) e fecha em seguida. O rollback
// no final é proposital: leitura não precisa de commit e nada fica pendente.
// Uma conexão por operação (sem pool) basta para uso individual e garante que
// nenhum SET ou transação de uma consulta vaze para a seguinte.
// - statement_timeout (camada 4): o próprio PostgreSQL cancela consultas longas.
// - search_path: só o schema escolhido na tela, para o SQL do modelo funcionar
//   sem prefixo (ex.: "clientes" em vez de "erp.clientes").
// SET LOCAL vale só até o fim da transação; o ROLLBACK desfaz tudo.
async function pgRun(fn) {
  const { Client } = require("pg");
  const { schema, ...conn } = pgOpts;
  const client = new Client({ ...conn, connectionTimeoutMillis: 10000 }); // servidor inacessível não trava a tela
  // Erro assíncrono depois de conectado (ex.: o PostgreSQL foi reiniciado) não
  // pode derrubar o servidor da ferramenta; a operação em curso já falha sozinha.
  client.on("error", () => {});
  try {
    await client.connect();
    await client.query("BEGIN READ ONLY");
    await client.query(`SET LOCAL statement_timeout = ${PG_STATEMENT_TIMEOUT_MS}`); // número validado na configuração
    await client.query(`SET LOCAL search_path = ${qid(schema)}`);                   // identificador entre aspas
    return await fn(client);
  } finally {
    // Sempre: desfaz a transação (se houver) e fecha a conexão, com ou sem erro.
    await client.query("ROLLBACK").catch(() => {});
    await client.end().catch(() => {});
  }
}
// Consulta montada pela aplicação: valores sempre como parâmetros ($1, $2...).
const pgQuery = (client, sql, params = []) => client.query(sql, params).then(r => r.rows);

// Mensagens distintas para as falhas de conexão mais comuns (AGENTS.md, seção 7).
// O SQLSTATE (err.code) é estável entre versões e idiomas do PostgreSQL; o
// texto original vai junto como detalhe. Erros de consulta (sintaxe, coluna
// inexistente...) ganham tradução própria na etapa 7 do plano de migração.
// Com "localhost", o Node tenta IPv6 e IPv4 e pode devolver um AggregateError
// sem texto: o motivo real fica na sub-lista de erros.
function pgErrMsg(err) {
  if (!err) return "erro desconhecido";
  if (!err.message && Array.isArray(err.errors) && err.errors[0]) return pgErrMsg(err.errors[0]);
  // No Windows, o PostgreSQL em português envia os erros de autenticação em
  // WIN1252 antes de combinar a codificação; o driver lê como UTF-8 e os acentos
  // viram "�". Nesse caso, o detalhe passa a ser só o código SQLSTATE.
  let detalhe = err.message || err.code || "";
  if (detalhe.includes("�") && err.code) detalhe = "SQLSTATE " + err.code;
  const host = pgOpts ? `${pgOpts.host}:${pgOpts.port}` : "o servidor";
  const msg = {
    ECONNREFUSED: `o PostgreSQL não respondeu em ${host}. Verifique se o serviço está em execução e se a porta está certa.`,
    ENOTFOUND: `servidor "${pgOpts?.host}" não encontrado. Confira o nome do servidor.`,
    EAI_AGAIN: `servidor "${pgOpts?.host}" não encontrado. Confira o nome do servidor.`,
    ETIMEDOUT: `tempo esgotado tentando alcançar ${host}. Confira servidor, porta e firewall.`,
    "28P01": "usuário ou senha inválidos.",
    "28000": "o PostgreSQL recusou o acesso deste usuário a este banco (confira o pg_hba.conf e o nome do usuário).",
    "3D000": `o banco "${pgOpts?.database}" não existe neste servidor.`,
    "42501": "o usuário não tem permissão para esta operação.",
    "57014": `a consulta passou de ${PG_STATEMENT_TIMEOUT_MS / 1000} s e foi cancelada (PG_STATEMENT_TIMEOUT_MS).`,
    "57P03": "o PostgreSQL ainda está iniciando. Tente de novo em alguns segundos."
  }[err.code] || (/timeout expired|Connection terminated due to connection timeout/i.test(detalhe)
    ? `tempo esgotado tentando alcançar ${host}. Confira servidor, porta e firewall.` : null);
  return msg ? `${msg} (detalhe: ${detalhe})` : detalhe || "verifique servidor, porta, banco, usuário e senha";
}

// Sintaxe de outros bancos que o SQLCoder às vezes escreve (aprendeu com vários
// dialetos). Procurada no SQL sem comentários e sem strings; cada item vira uma
// dica acionável. As mensagens trazem "Sintaxe de outro banco:" para a
// interface reconhecê-las na avaliação (provável erro de dialeto).
const OUTROS_DIALETOS = [
  [/\bselect\s+(?:distinct\s+)?(?:first|top)\s+\(?\d/i, "SELECT FIRST n / TOP n (Firebird, SQL Server): no PostgreSQL use LIMIT n no final da consulta"],
  [/\bskip\s+\d/i, "SKIP n (Firebird): no PostgreSQL use OFFSET n"],
  [/\bcontaining\b/i, "CONTAINING (Firebird): no PostgreSQL use coluna ILIKE '%valor%'"],
  [/`/, "crases (MySQL): no PostgreSQL nomes vão entre aspas duplas, ou sem aspas se forem minúsculos"],
  [/\b(?:datediff|dateadd|timestampdiff|date_add|date_sub)\s*\(/i, "DATEDIFF/DATEADD (SQL Server, MySQL): no PostgreSQL subtraia datas (data1 - data2 dá dias) e some INTERVAL '30 days'"],
  [/\b(?:ifnull|nvl|isnull)\s*\(/i, "IFNULL/NVL/ISNULL (MySQL, Oracle, SQL Server): no PostgreSQL use COALESCE(valor, padrão)"],
  [/\bgroup_concat\s*\(/i, "GROUP_CONCAT (MySQL): no PostgreSQL use string_agg(coluna, ', ')"],
  [/\b(?:date_format|strftime)\s*\(/i, "DATE_FORMAT/STRFTIME (MySQL, SQLite): no PostgreSQL use to_char(data, 'DD/MM/YYYY')"],
  [/\bgetdate\s*\(/i, "GETDATE() (SQL Server): no PostgreSQL use now() ou CURRENT_DATE"]
];
function dialectTips(q) {
  const limpa = stripForCheck(q);
  return OUTROS_DIALETOS.filter(([re]) => re.test(limpa)).map(([, dica]) => dica);
}

// Linha, coluna e trecho da consulta onde o PostgreSQL apontou o erro.
// err.position conta caracteres (a partir de 1) no texto ENVIADO; "prefixo" é o
// tamanho do que o servidor pôs antes da consulta (EXPLAIN, DECLARE...).
function errPlace(err, q, prefixo) {
  const pos = Number(err.position) - prefixo;
  if (!(pos >= 1)) return null;
  const antes = q.slice(0, pos - 1);
  const linha = antes.split("\n").length;
  const coluna = pos - 1 - antes.lastIndexOf("\n");
  const trecho = q.slice(pos - 1).split("\n")[0].slice(0, 40).trim();
  return { fim: pos > q.trimEnd().length, texto: `linha ${linha}, coluna ${coluna}${trecho ? `, perto de "${trecho}"` : " (fim da consulta)"}` };
}

// Traduz os erros de consulta do PostgreSQL em dicas acionáveis, pelo código
// SQLSTATE (err.code, estável entre versões e idiomas). A dica aponta o ajuste
// que a pessoa pode fazer na caixa de SQL antes de conferir de novo; o texto
// original do PostgreSQL vai junto como detalhe, com a sugestão dele (err.hint)
// quando houver (ex.: 'Talvez você quis referenciar a coluna "clientes.nome"').
// Erros de conexão, senha, recursos e tempo esgotado (classes 08, 28, 3D, 53,
// 57) e erros de rede (ECONNREFUSED...) ficam com pgErrMsg.
function pgFriendly(err, q, prefixo = 0) {
  if (!err || !/^[0-9A-Z]{5}$/.test(err.code || "") || /^(08|28|3D|53|57)/.test(err.code)) return pgErrMsg(err);
  const local = errPlace(err, q, prefixo);
  const dialetos = dialectTips(q);
  const dialeto = dialetos.length ? ` Sintaxe de outro banco: ${dialetos.join("; ")}.` : "";
  const limpa = stripForCheck(q);
  let dica;
  switch (err.code) {
    case "42P01": dica = "Tabela inexistente no banco: provável nome inventado pelo modelo. Use só as tabelas do esquema."; break;
    case "42703": dica = "Coluna inexistente: provável nome inventado ou de outra tabela. Confira o nome no esquema (e a tabela ou apelido antes do ponto)."; break;
    case "42702": dica = "Nome de coluna ambíguo: existe em mais de uma tabela da consulta. Prefixe com a tabela ou o apelido (ex.: c.nome)."; break;
    case "42883": dica = dialeto ? "Função ou operador inexistente no PostgreSQL." : "Função ou operador inexistente no PostgreSQL, ou tipos incompatíveis (ex.: comparar texto com número). Confira o nome da função e os tipos das colunas."; break;
    case "42803": dica = "Uso inválido de GROUP BY: toda coluna do SELECT que não está numa agregação (COUNT, SUM...) precisa estar no GROUP BY."; break;
    case "42804": case "22P02": case "22007": case "22008": dica = "Valor incompatível com o tipo da coluna (ex.: comparar um boolean com 'S', ou uma data com texto em outro formato). Confira o tipo no esquema."; break;
    case "22012": dica = "Divisão por zero: use NULLIF(divisor, 0) no denominador."; break;
    case "25006": dica = "A consulta tentou escrever no banco e a transação somente leitura recusou."; break;
    case "42501": dica = "O usuário do banco não tem permissão para ler esse objeto (só as tabelas do schema do ERP são liberadas)."; break;
    case "42601": {
      const abre = (limpa.match(/\(/g) || []).length, fecha = (limpa.match(/\)/g) || []).length;
      // Final "pendurado": termina em vírgula, operador ou palavra que exige
      // continuação — sinal de que a geração foi cortada no meio.
      const pend = limpa.trim().match(/(\.|,|=|<|>|\(|\b(?:select|from|where|and|or|not|on|join|by|having|in|like|ilike|between|as|distinct|case|when|then|else|limit))\s*$/i);
      if (fecha > abre) dica = "Erro de sintaxe: há parêntese ')' sobrando.";
      else if (local?.fim && (pend || abre > fecha))
        dica = `Erro de sintaxe: a consulta parece incompleta (${pend ? `termina em "${pend[1]}"` : "tem parêntese '(' sem fechar"}). A geração pode ter sido cortada ou o modelo entrou em loop: complete o SQL na caixa ou gere de novo com menos tabelas marcadas.`;
      else dica = "Erro de sintaxe.";
      break;
    }
    default: dica = "O PostgreSQL recusou a consulta.";
  }
  const onde = local ? ` Posição: ${local.texto}.` : "";
  const sugestao = err.hint ? `; sugestão do PostgreSQL: ${err.hint}` : "";
  // Com sintaxe de outro banco reconhecida, a dica de dialeto vem PRIMEIRO nos
  // erros que ela costuma provocar. Ex.: DATEDIFF(day, a, b) dá 42703 ("coluna
  // day não existe") antes do 42883, porque o PostgreSQL resolve os argumentos
  // antes da função; começar por "Coluna inexistente" induziria a classificar o
  // caso como alucinação na avaliação. "sintaxe de outro banco:" continua no
  // texto para a interface reconhecer (dialectHints no app.js).
  if (dialetos.length && ["42703", "42601", "42883"].includes(err.code))
    return `Provável sintaxe de outro banco: ${dialetos.join("; ")}. ${dica}${onde} (detalhe: ${err.message}${sugestao})`;
  return `${dica}${dialeto}${onde} (detalhe: ${err.message}${sugestao})`;
}

/* ---------- leitura do esquema (contexto para o modelo) ---------- */
// Lê tabelas, colunas, chaves primárias (PK) e estrangeiras (FK) do schema
// escolhido, pelo catálogo do PostgreSQL (pg_catalog), com o schema como
// parâmetro ($1). Só tabelas reais (relkind 'r') e particionadas ('p'): views e
// objetos de sistema ficam fora. has_table_privilege mostra só o que o usuário
// pode ler. O tipo já vem escrito pelo format_type (ex.: numeric(12,2)).
// A ferramenta NÃO lê COMMENT ON do banco: as descrições vêm só do dicionário.
async function readPgSchema(client) {
  const schema = pgOpts.schema;
  const cols = await pgQuery(client, `
    SELECT c.relname AS t, a.attname AS n, format_type(a.atttypid, a.atttypmod) AS type
    FROM pg_attribute a
    JOIN pg_class c ON c.oid = a.attrelid
    JOIN pg_namespace ns ON ns.oid = c.relnamespace
    WHERE ns.nspname = $1 AND c.relkind IN ('r', 'p')
      AND a.attnum > 0 AND NOT a.attisdropped
      AND has_table_privilege(c.oid, 'SELECT')
    ORDER BY c.relname, a.attnum`, [schema]);
  // conkey/confkey são listas de colunas (chaves compostas): o unnest pareia
  // cada coluna local com a coluna referenciada na mesma posição.
  const keys = await pgQuery(client, `
    SELECT cl.relname AS t, a.attname AS n, con.contype AS k, rcl.relname AS rt, ra.attname AS rc
    FROM pg_constraint con
    JOIN pg_class cl ON cl.oid = con.conrelid
    JOIN pg_namespace ns ON ns.oid = cl.relnamespace
    CROSS JOIN LATERAL unnest(con.conkey, con.confkey) AS k(col, refcol)
    JOIN pg_attribute a ON a.attrelid = con.conrelid AND a.attnum = k.col
    LEFT JOIN pg_class rcl ON rcl.oid = con.confrelid
    LEFT JOIN pg_attribute ra ON ra.attrelid = con.confrelid AND ra.attnum = k.refcol
    WHERE ns.nspname = $1 AND con.contype IN ('p', 'f')`, [schema]);

  // Junta tudo em: { tables: [{ name, columns: [{ name, type, pk?, fk? }] }] }
  // (formato de que a interface depende em buildSchema; fk = "tabela(coluna)").
  const tables = new Map();
  for (const r of cols) {
    if (!tables.has(r.t)) tables.set(r.t, { name: r.t, columns: [] });
    tables.get(r.t).columns.push({ name: r.n, type: r.type });
  }
  for (const k of keys) {
    const col = tables.get(k.t)?.columns.find(x => x.name === k.n);
    if (!col) continue;
    if (k.k === "p") col.pk = true;
    else if (k.rt) col.fk = `${k.rt}(${k.rc})`;
  }
  // Schema inexistente, vazio ou sem permissão de SELECT: não há o que enviar ao
  // modelo. É tratado como falha para não substituir uma conexão que funcionava.
  if (!tables.size)
    throw new Error(`nenhuma tabela legível no schema "${schema}". Confira o nome do schema e se o usuário tem permissão de SELECT nas tabelas.`);
  return { tables: [...tables.values()] };
}

/* ---------- conexão ---------- */
// Monta as opções a partir do formulário e testa a conexão lendo o esquema.
// A conexão anterior só é substituída se a leitura do esquema der certo.
async function connectPostgres(cfg) {
  const prev = pgOpts;
  pgOpts = {
    host: String(cfg.host || "").trim(), port: Number(cfg.port) || PG_PORT, database: String(cfg.database || "").trim(),
    schema: String(cfg.schema || "").trim() || "public", // a interface passa a enviar o schema na etapa 8
    user: String(cfg.user || "").trim(), password: String(cfg.password ?? "")
  };
  try {
    pgSchema = await pgRun(readPgSchema);
    return pgSchema;
  } catch (err) {
    const msg = pgErrMsg(err); // antes de restaurar: a mensagem cita o servidor e o banco tentados
    pgOpts = prev; // falhou: mantém a conexão anterior (se havia uma)
    throw new Error("Não foi possível conectar ao PostgreSQL: " + msg);
  }
}

/* =============================================================================
 * CAMADA 2/3 aplicadas — validação e execução
 * ========================================================================== */

// Texto que o servidor põe antes da consulta verificada. Ficam em constantes
// porque pgFriendly desconta o tamanho deles da posição do erro (err.position).
const PREFIXO_EXPLAIN = "EXPLAIN\n";
const PREFIXO_CURSOR = "DECLARE t2s_cur NO SCROLL CURSOR FOR\n";

/* ---------- validação sem execução ---------- */
// EXPLAIN sem ANALYZE: o PostgreSQL analisa e planeja a consulta (confere
// sintaxe, tabelas, colunas, funções e tipos), mas NÃO a executa: nenhuma linha
// é lida e nada muda. Vale igualmente para consultas com WITH.
// Roda dentro de pgRun (transação READ ONLY, statement_timeout, search_path).
// A quebra de linha depois de EXPLAIN mantém a consulta intacta mesmo se ela
// começar com comentário; nada é acrescentado depois dela (um comentário de
// linha no final não "engole" texto do servidor).
async function validatePg(sql) {
  const q = assertReadable(sql); // camada 1
  if (!pgOpts) throw new Error("Nenhum banco conectado. Conecte ao PostgreSQL primeiro.");
  try {
    await pgRun(client => pgQuery(client, PREFIXO_EXPLAIN + q));
  } catch (err) {
    throw new Error(pgFriendly(err, q, PREFIXO_EXPLAIN.length)); // a pessoa pode corrigir o SQL e conferir de novo
  }
  return { ok: true };
}

// Converte valores para algo serializável em JSON e legível na tabela.
// Como o driver pg entrega cada tipo do PostgreSQL:
//   numeric e bigint chegam como TEXTO (preserva a precisão: mantemos assim);
//   boolean chega como true/false (mantido; a tabela mostra "true"/"false");
//   date chega como texto "AAAA-MM-DD" (parser trocado em executePg, sem fuso);
//   timestamp/timestamptz chegam como Date (exibidos no fuso local);
//   interval chega como objeto (convertido para o texto do PostgreSQL);
//   arrays e json/jsonb chegam como objetos JS (JSON curto).
function cleanValue(v) {
  if (v === null || v === undefined) return null;
  if (Buffer.isBuffer(v) || v instanceof Uint8Array) return "[binário]";
  if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) return String(v); // 'infinity' e afins
    // Formata no fuso local para não deslocar a data (evita o shift de UTC).
    const p = n => String(n).padStart(2, "0");
    return `${v.getFullYear()}-${p(v.getMonth() + 1)}-${p(v.getDate())} ${p(v.getHours())}:${p(v.getMinutes())}:${p(v.getSeconds())}`;
  }
  const t = typeof v;
  if (t === "string" || t === "number" || t === "boolean") return v;
  if (t === "bigint") return v.toString();
  if (t === "object" && typeof v.toPostgres === "function") return v.toPostgres() || "0"; // interval
  if (t === "object") { const j = JSON.stringify(v); return j.length > 200 ? j.slice(0, 199) + "…" : j; }
  return "[objeto]"; // tipos não reconhecidos aparecem como marcador
}

// Nomes de coluna únicos e na ordem do resultado. Duas colunas "nome" (ex.:
// cliente e vendedor) se sobrescreveriam num objeto e estragariam a comparação
// com a consulta de referência; a repetida vira "nome_2", "nome_3"...
function uniqueNames(names) {
  const usados = new Set();
  return names.map(n => {
    let nome = n, i = 2;
    while (usados.has(nome)) nome = `${n}_${i++}`;
    usados.add(nome);
    return nome;
  });
}

/* ---------- execução com resultados ---------- */
// Executa a consulta JÁ VERIFICADA e CONFIRMADA pelo usuário e devolve no máximo
// MAX_ROWS linhas. Busca-se MAX_ROWS + 1 apenas para saber se houve truncamento.
// Cursor (DECLARE + FETCH) na mesma transação READ ONLY de pgRun:
//   - o PostgreSQL entrega só as linhas pedidas, mesmo que a consulta case com
//     milhões (não materializa tudo no servidor da ferramenta);
//   - a ordem do ORDER BY é preservada (nada embrulha a consulta);
//   - funciona igual para WITH.
// O DECLARE é montado aqui com a consulta já verificada pela camada 1, que
// garante uma única instrução de leitura. A quebra de linha antes da consulta e
// nada depois dela: um comentário no início ou no fim não altera o comando.
// rowMode 'array' + result.fields: colunas de mesmo nome não se perdem.
async function executePg(sql) {
  const q = assertReadable(sql); // camada 1
  if (!pgOpts) throw new Error("Nenhum banco conectado. Conecte ao PostgreSQL primeiro.");
  const limit = MAX_ROWS + 1;
  // date (OID 1082) fica como texto: sem isso o driver cria um Date à meia-noite
  // local e a tabela mostraria "2026-01-05 00:00:00".
  const { types } = require("pg");
  const parsers = types && { getTypeParser: (oid, fmt) => oid === 1082 ? (v => v) : types.getTypeParser(oid, fmt) };
  const t0 = Date.now();
  let data;
  try {
    data = await pgRun(async client => {
      await client.query(PREFIXO_CURSOR + q);
      return client.query({ text: `FETCH FORWARD ${limit} FROM t2s_cur`, rowMode: "array", ...(parsers ? { types: parsers } : {}) });
    });
  } catch (err) {
    throw new Error(pgFriendly(err, q, PREFIXO_CURSOR.length)); // erro traduzido também na execução
  }
  const columns = uniqueNames((data.fields || []).map(f => f.name));
  const rows = data.rows.slice(0, MAX_ROWS).map(r => {
    const o = {};
    columns.forEach((c, i) => o[c] = cleanValue(r[i]));
    return o;
  });
  return {
    columns, // nomes das colunas na ordem do banco (também quando não há linhas)
    rows,
    rowCount: rows.length,
    truncated: data.rows.length > MAX_ROWS, // veio MAX_ROWS+1 => resultado foi cortado
    elapsedMs: Date.now() - t0
  };
}

/* =============================================================================
 * Amostra de valores para a interpretação do esquema pela IA
 * ========================================================================== */
// O modelo entende muito melhor uma coluna vendo valores reais (ex.: CLIENTE
// só tem 'S'/'N'; COD_TIPOPGTO vai de 1 a 4). Aqui lemos as primeiras
// SAMPLE_ROWS linhas de UMA tabela, em transação READ ONLY, e devolvemos até 8
// valores distintos por coluna (textos cortados em 40 caracteres). Nada é
// gravado; os valores vão só para o Ollama local.
// FILTRO DE PRIVACIDADE (skill de análise do banco, seção 4): é esta camada,
// no servidor, que decide o que pode sair do banco — não o prompt.
//   - Só são lidas as colunas que a pessoa classificou como SEGURAS na tela
//     (lista "safe" do pedido). Colunas "desconhecidas" ou "sensíveis" nem são
//     consultadas: o valor nunca sai do banco.
//   - Mesmo marcada como segura, a coluna é bloqueada se o nome indicar dado
//     pessoal (lista SENSIVEL abaixo), com DESC_MASK_SENSITIVE=true (padrão).
//   - Colunas binárias (bytea no PostgreSQL) nunca são lidas.
// Segurança do SQL: o nome da tabela e das colunas só é aceito se existir no
// esquema lido na conexão; os identificadores vão entre aspas duplas, com
// aspas internas duplicadas — o SQL nunca é montado com texto livre do usuário.
const SENSIVEL = /(CPF|CNPJ|^RG$|^RG_|_RG$|EMAIL|E_MAIL|FONE|CELULAR|SENHA|PASSWORD|TOKEN|ENDERE|LOGRADOURO|NASC|AGENCIA|CONTA_?CORRENTE|CARTAO|SALARIO)/i;
const qid = n => '"' + String(n).replace(/"/g, '""') + '"';
async function sampleTable(name, safe) {
  if (!pgOpts || !pgSchema) throw new Error("Nenhum banco conectado. Conecte ao PostgreSQL primeiro.");
  const t = pgSchema.tables.find(x => x.name === name);
  if (!t) throw new Error("Tabela não encontrada no esquema lido do banco.");
  const seguras = new Set(Array.isArray(safe) ? safe.map(String) : []); // sem lista = nenhum valor é lido
  // O tipo vem do format_type (etapa 3): binário é "bytea" (ou "bytea[]").
  const omitida = c => /^bytea\b/i.test(c.type) ? "binário"
    : (MASK_SENSITIVE && SENSIVEL.test(c.name)) ? "dado sensível"
    : !seguras.has(c.name) ? "não classificada como segura" : null;
  const ler = t.columns.filter(c => !omitida(c));
  const rows = ler.length
    // Tabela qualificada pelo schema da conexão; o limite vai como parâmetro ($1).
    ? await pgRun(client => pgQuery(client, `SELECT ${ler.map(c => qid(c.name)).join(", ")} FROM ${qid(pgOpts.schema)}.${qid(t.name)} LIMIT $1`, [SAMPLE_ROWS]))
        .catch(err => { throw new Error("Não foi possível ler a amostra: " + pgErrMsg(err)); })
    : [];
  const columns = {};
  for (const c of t.columns) {
    const om = omitida(c);
    if (om) { columns[c.name] = { omitted: om }; continue; }
    const vals = new Set(); let nulls = 0;
    for (const r of rows) {
      const v = cleanValue(r[c.name]);
      if (v === null) nulls++;
      else if (vals.size < 8) vals.add(String(v).slice(0, 40));
    }
    columns[c.name] = { values: [...vals], nulls };
  }
  return { table: t.name, rows: rows.length, columns };
}

/* ---------- diagnóstico opcional (DEBUG_PROMPT=true) ---------- */
// Repassa a resposta do Ollama sem alterar nada e, ao terminar, grava em
// debug/ultima-geracao-<modelo>.json: prompt, opções, resposta concatenada e a
// última mensagem do Ollama (motivo de parada, contagem de tokens).
function debugTap(payload, status) {
  const partes = [];
  return new Transform({
    transform(chunk, _enc, cb) { partes.push(chunk); cb(null, chunk); },
    flush(cb) {
      try {
        const txt = Buffer.concat(partes).toString("utf8");
        const msgs = txt.split("\n").filter(l => l.trim()).map(l => { try { return JSON.parse(l); } catch { return { naoJson: l }; } });
        const dir = path.join(__dirname, "debug");
        fs.mkdirSync(dir, { recursive: true });
        const nome = String(payload.model || "modelo").replace(/[^\w.-]+/g, "_");
        fs.writeFileSync(path.join(dir, `ultima-geracao-${nome}.json`), JSON.stringify({
          quando: new Date().toISOString(), status, modelo: payload.model, raw: payload.raw, format: payload.format,
          opcoes: payload.options, prompt: payload.prompt,
          resposta: msgs.map(m => m.response || "").join(""),
          final: msgs[msgs.length - 1] ? { ...msgs[msgs.length - 1], context: undefined } : null
        }, null, 2));
      } catch (e) { console.error("Falha ao gravar diagnóstico:", e.message); }
      cb();
    }
  });
}

/* =============================================================================
 * Servidor HTTP: interface estática + endpoints + proxy do Ollama
 * ========================================================================== */
const server = http.createServer(async (req, res) => {
  try {
    // Arquivos estáticos da interface.
    if (req.method === "GET" && STATIC[req.url]) {
      const file = STATIC[req.url];
      res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] });
      return res.end(fs.readFileSync(path.join(__dirname, file)));
    }
    // Configuração pública para a interface (nada de segredos aqui).
    if (req.method === "GET" && req.url === "/api/config")
      return send(res, 200, { pgPort: PG_PORT, maxRows: MAX_ROWS, model: OLLAMA_MODEL, numCtx: OLLAMA_NUM_CTX, descModel: DESC_MODEL, sampleRows: SAMPLE_ROWS, maskSensitive: MASK_SENSITIVE, sensitivePattern: SENSIVEL.source });
    // Proxy do Ollama: repassa a geração ao serviço local e evita CORS no navegador.
    // Só a rota de geração usada pela interface é liberada; as demais rotas do
    // Ollama (apagar, baixar ou copiar modelos etc.) não ficam expostas.
    if (req.url.startsWith("/ollama/")) {
      if (req.method !== "POST" || req.url !== "/ollama/api/generate")
        return send(res, 404, { error: "Rota do Ollama não disponível nesta ferramenta." });
      // A janela de contexto é definida aqui (configuração do servidor), não no navegador.
      const payload = JSON.parse((await readBody(req)) || "{}");
      payload.options = { ...payload.options, num_ctx: OLLAMA_NUM_CTX };
      payload.keep_alive ??= OLLAMA_KEEP_ALIVE; // mantém o modelo na memória entre as tabelas
      let r;
      try {
        r = await ollamaRequest(payload, res);
      } catch (err) {
        // Conexão recusada (Ollama desligado), tempo esgotado ou conexão caída: mensagens diferentes.
        if (res.destroyed) return; // o navegador já desistiu (botão Parar)
        return send(res, 502, { error: ollamaErrMsg(err) });
      }
      res.writeHead(r.statusCode, { "Content-Type": r.headers["content-type"] || "application/json" });
      // pipeline (em vez de .pipe) trata erros do stream sem derrubar o servidor e,
      // se o navegador interromper (botão Parar), cancela também a geração no Ollama.
      const etapas = [r];
      if (DEBUG_PROMPT) etapas.push(debugTap(payload, r.statusCode));
      return pipeline(...etapas, res, () => {});
    }
    // Endpoints da ferramenta. Erros caem no catch e viram mensagem em português.
    if (req.method === "POST" && req.url === "/api/connect")
      return send(res, 200, await connectPostgres(JSON.parse((await readBody(req)) || "{}")));
    if (req.method === "POST" && req.url === "/api/sample")
    { const b = JSON.parse((await readBody(req)) || "{}"); return send(res, 200, await sampleTable(b.table, b.safe)); }
    if (req.method === "POST" && req.url === "/api/validate")
      return send(res, 200, await validatePg(JSON.parse((await readBody(req)) || "{}").sql));
    if (req.method === "POST" && req.url === "/api/execute")
      return send(res, 200, await executePg(JSON.parse((await readBody(req)) || "{}").sql));
    send(res, 404, { error: "Não encontrado." });
  } catch (err) {
    // Erro do proxy do Ollama => 502 (serviço externo); demais => 400 (pedido inválido).
    if (!res.headersSent) send(res, req.url.startsWith("/ollama/") ? 502 : 400, { error: err.message });
    else res.end();
  }
});

// "node server.js" (ou npm start) sobe o servidor. Quando o arquivo é carregado
// por require (testes em testes/), nada escuta na rede: só as funções de
// verificação são exportadas para serem testadas isoladamente.
if (require.main === module) {
  server.listen(PORT, "127.0.0.1", () => {
    console.log(`Text-to-SQL em http://localhost:${PORT}`);
    if (DEBUG_PROMPT) console.log("Diagnóstico ligado: últimas gerações gravadas em versão1/debug/ (desligue DEBUG_PROMPT depois).");
  });
}
module.exports = { stripForCheck, assertReadable, connectPostgres, validatePg, executePg, cleanValue, pgFriendly, pgErrMsg, sampleTable, pgRun, getSchema: () => pgSchema };
