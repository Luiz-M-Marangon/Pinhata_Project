# AGENTS.md: orientações para agentes de IA

## 1. Missão
Você é um agente de desenvolvimento que ajuda a implementar, manter, depurar, testar e documentar uma ferramenta web **Text-to-SQL**. A ferramenta converte perguntas em português natural em consultas SQL para **PostgreSQL**, usando o **SQLCoder** executado localmente pelo **Ollama**. A validação acadêmica (TCC) é feita sobre um **protótipo de ERP** com dados sintéticos.

Atue como assistente técnico. Proponha mudanças verificáveis, explique decisões relevantes e nunca trate uma resposta de IA como garantia de correção.

**Tarefa atual:** migrar a ferramenta do Firebird 2.5 para o PostgreSQL. O plano, com critérios de aceite, está na seção 12. Siga a ordem dela.

## 2. Decisões registradas
- **30/11/2026, com o orientador:** o foco deixa de ser o ERP real da empresa (Firebird 2.5). O trabalho passa a usar um **protótipo de ERP** com os módulos mais comuns, em **PostgreSQL**, para demonstrar que a solução pode ser acoplada por qualquer empresa que use um banco relacional comum. Esta decisão **substitui** a anterior ("somente Firebird 2.5; não reintroduza PostgreSQL").
- **Substituir, não suportar os dois bancos:** a versão Firebird fica preservada no Git (tag `firebird-final`). Não crie camada de adaptação para os dois bancos sem pedido do autor.
- **Contextualização, não fine-tuning:** o "aprendizado" sobre o banco é o dicionário semântico revisado por humano e enviado como comentários no esquema. Os pesos não mudam. Não descreva isso como treino. Não crie scripts de treino sem decisão registrada (`docs/viabilidade-fine-tuning.md`).
- **SQLCoder e Ollama continuam.** Modelos: `sqlcoder:7b` e `sqlcoder:15b`. Não troque sem concordância do autor.
- Interface em HTML/CSS/JavaScript puros, sem frameworks e sem build. Única dependência de servidor após a migração: `pg` (node-postgres), o driver padrão do PostgreSQL para Node, escrito em JavaScript puro.

## 3. Arquitetura (pasta `versão1/`)
- **Interface web** (`index.html`, `app.js`, `styles.css`): pergunta, SQL editável, resultados limitados, tela de contexto e tela de avaliação.
- **API** (`server.js`): servidor Node.js sem framework. Serve a interface, lê o esquema, confere e executa consultas e faz proxy do Ollama. Endpoints: `/api/config`, `/api/connect`, `/api/sample`, `/api/validate`, `/api/execute`, `POST /ollama/api/generate`.
- **Interpretação do esquema:** o SQLCoder responde com `COMMENT ON TABLE/COLUMN ... IS '...'`, que a interface lê (`parseComments`). Tudo passa por revisão humana (níveis CONFIRMADA, INFERIDA, DESCONHECIDA, PENDENTE). `DESC_MODEL` é alternativa opcional.
- **Filtro de privacidade:** fica no servidor (`/api/sample`). Não mova esse controle para o prompt.
- **Banco:** PostgreSQL com o protótipo de ERP (scripts em `erp/`, criados pelo autor).

Todo o acesso ao banco está concentrado no `server.js`. A interface nunca fala com o banco diretamente. Preserve essa separação.

## 4. Fluxo esperado
1. A pessoa escreve a pergunta em português.
2. A interface monta o prompt (esquema das tabelas selecionadas, descrições, exemplos) e chama o proxy do Ollama.
3. O SQLCoder gera SQL para PostgreSQL.
4. O SQL aparece para revisão (editável) e o servidor o confere com `EXPLAIN`, sem executar.
5. A execução só ocorre após confirmação explícita, em transação somente leitura, com limite de tempo e de linhas.
6. A pessoa avalia a semântica; o registro vai para a tela de avaliação.

Confira as seções "Fluxo" e "Situação da migração" do `README.md` antes de afirmar que uma etapa existe.

## 5. Como iniciar uma tarefa
1. Leia este arquivo e o `README.md`.
2. Inspecione o código relevante antes de propor mudanças.
3. Faça a menor alteração coerente com o objetivo, seguindo o estilo existente (comentários em português explicando o porquê).
4. Execute os testes possíveis.
5. Informe o que mudou, como validar e o que não foi possível testar.

Não pergunte o que pode ser descoberto no repositório. Se faltar um dado indispensável, faça uma pergunta direta. Se puder avançar com segurança, declare a suposição.

## 6. Segurança obrigatória
Trate todo SQL gerado pelo modelo como **entrada não confiável**. Prompts não substituem controles na aplicação e no banco.

### SQL
- Permita somente leitura: `SELECT` e `WITH ... SELECT`.
- Rejeite escrita, alteração de estrutura, permissões, múltiplas instruções e CTEs que modificam dados (`WITH x AS (DELETE ...)`).
- Procurar palavras proibidas é só a primeira barreira. As garantias reais são: transação `READ ONLY`, usuário com apenas `SELECT` e `statement_timeout`.
- Use parâmetros (`$1`, `$2`) em consultas montadas pela aplicação. Identificadores vêm só do esquema lido e vão entre aspas duplas, com aspas internas duplicadas.
- Não execute SQL gerado em produção por iniciativa própria nem sem validação, autorização e revisão humana.
- Validade sintática não garante correção semântica.

### Dados e segredos
- Nunca grave senhas, tokens ou credenciais no código, na documentação, nos scripts `erp/` ou em logs. A conexão é informada na tela e fica só na memória.
- Não envie esquema ou dados a serviços externos.
- Use apenas dados sintéticos nos testes.
- Minimize logs de prompts e resultados (`DEBUG_PROMPT` desligado por padrão).
- Não exponha stack traces ao usuário.

## 7. Regras de implementação
- Siga a organização e as convenções existentes. Evite reescrever arquivos inteiros quando uma alteração localizada basta.
- Não remova comportamentos existentes que não dependam do Firebird (privacidade, exemplos, seleção automática, avaliação, histórico, exportação).
- Justifique dependências novas. Só `pg` está aprovada.
- Trate erros de conexão, timeout, modelo indisponível, saída inválida e erros SQL com mensagens distintas em português.
- Configure externamente: Ollama, modelo, limites e timeout (`.env`). Conexão com o banco: pela tela.
- Não invente tabelas, colunas, relações ou regras de negócio.

## 8. Integração SQLCoder/Ollama
- Mantenha o formato oficial do prompt (`### Task`, `### Instructions`, `### Database Schema`, `### Answer`) e `temperature: 0`.
- Envie somente o esquema necessário.
- Instrua o modelo a gerar SQL para **PostgreSQL** e a não inventar nomes.
- Diferencie falha de conexão, modelo inexistente, timeout e falha de geração.
- Valide a saída no servidor. Não confunda geração com execução.

## 9. Testes e avaliação acadêmica
- Hipóteses: **H1** (o dicionário melhora a correção semântica; critério definido com o orientador antes das medições) e **H2** (as camadas impedem escrita e limitam recursos, sem garantia absoluta).
- **Cenário A** (sem comentários) × **Cenário B** (com dicionário), com **as mesmas tabelas e colunas** nos dois. Modelos 7B e 15B.
- Registre: pergunta, nível, tabelas enviadas, consulta de referência, SQL original, SQL editado (separado), conferência, execução, linhas, avaliação humana, tempo e cenário.
- Métricas sobre o SQL **original** do modelo. Inclua perguntas impossíveis (abstenção correta × indevida).
- Não invente amostras, percentuais, tempos ou ganhos de produtividade. Registre resultados desfavoráveis.

## 10. Interface e experiência
- Mensagens claras, estados de carregamento, confirmação explícita antes de executar, separação entre geração, conferência e execução, resultado vazio tratado.
- Não indique precisão, validação ou execução garantidas quando isso não ocorreu.

## 11. Comunicação e entrega
Responda em português brasileiro. Ao concluir cada etapa, informe:
1. **Resumo:** o que mudou.
2. **Arquivos:** onde mudou.
3. **Motivo:** por que a solução foi escolhida.
4. **Validação:** testes realmente executados e resultados observados.
5. **Pendências:** o que ainda requer teste, decisão ou revisão humana.

Diferencie fatos observados, hipóteses e propostas. Não alegue sucesso sem evidência.

## 12. Plano de migração Firebird 2.5 → PostgreSQL

Prazo: entrega do TCC em 04/12/2026. Faça uma etapa por vez, teste e só então passe à próxima. As referências de linha valem para o código de 30/11/2026 e podem ter mudado.

### Etapa 0: preservar a versão atual
- `git tag firebird-final` no commit atual e `git checkout -b postgres`.
- Lembre o autor de **exportar o CSV** da tela de avaliação (os registros ficam no `localStorage`).
- **Aceite:** tag criada, trabalho na branch `postgres`.
- **Situação (30/11/2026): concluída.** Tag anotada `firebird-final` no commit `46c4d44` (inclui as últimas alterações da interface Firebird); branch `postgres` criada a partir dele. Tag e branch ainda não foram enviadas ao GitHub (`git push origin firebird-final postgres`, quando o autor decidir).

### Etapa 1: dependência
- `versão1/package.json`: trocar `node-firebird` por `pg`; atualizar `name` e `description` (ex.: `text-to-sql-postgres`). Atualizar a `description` do `package.json` da raiz.
- `npm install` em `versão1`.
- **Aceite:** `node -e "require('pg')"` funciona dentro de `versão1`.
- **Situação (30/11/2026): concluída.** `pg` 8.23.1 instalado (`^8.23.1`), `node-firebird` removido; nomes `text-to-sql-postgres` e versão 0.3.0. `node_modules/` saiu do Git (`.gitignore`); o `package-lock.json` continua versionado para reproduzir as versões. Até a etapa 2, o servidor sobe, mas conectar falha porque o `server.js` ainda carrega `node-firebird`.

### Etapa 2: `server.js`, conexão e acesso ao banco
Substitua `fbRun`, `fbQuery`, `fbErrMsg` e `connectFirebird` (l. 141–163 e 274–287).

- Opções da conexão vindas da tela: `host`, `port` (padrão 5432), `database`, `schema` (padrão `public`), `user`, `password`. Guardar só na memória (como `fbOpts` hoje; renomeie para `pgOpts`).
- Função `pgRun(fn)`: abre um `pg.Client`, executa `BEGIN READ ONLY`, `SET LOCAL statement_timeout = <PG_STATEMENT_TIMEOUT_MS>` e `SET LOCAL search_path = <schema entre aspas>`, chama `fn(client)`, faz `ROLLBACK` e fecha a conexão **sempre** (inclusive em erro). Nova variável `.env`: `PG_STATEMENT_TIMEOUT_MS` (padrão 15000), documentada no `.env.example`.
- Ao conectar, ler o esquema. A conexão anterior só é substituída se a leitura der certo (comportamento atual).
- **Aceite:** conectar com o usuário `t2s_leitura` lista as tabelas do schema do ERP; senha errada e servidor desligado geram mensagens diferentes e claras.
- **Situação (30/11/2026): implementada, aceite parcial.** `pgRun`, `pgQuery`, `pgErrMsg` e `connectPostgres` no `server.js`; `PG_STATEMENT_TIMEOUT_MS` no `.env.example`. Como o aceite exige listar as tabelas, `readPgSchema` (código da etapa 3) entrou junto. Testado via `/api/connect`: servidor desligado, senha errada (`28P01`), servidor inexistente e servidor sem resposta (10 s) geram mensagens distintas. **Falta:** conectar com sucesso ao `erp_tcc` com `t2s_leitura` (exige a senha do autor). Até a etapa 8 a interface não envia `schema` e o servidor usa `public`. Nos erros de autenticação, o PostgreSQL em português no Windows envia texto em WIN1252 antes de combinar a codificação; nesse caso o detalhe mostra só o SQLSTATE.

### Etapa 3: `server.js`, leitura do esquema
Substitua `FB_TYPES`, `fbType` e `readFbSchema` (l. 224–269). Formato de saída **inalterado**: `{ tables: [{ name, columns: [{ name, type, pk?, fk? }] }] }`, com `fk` no formato `tabela(coluna)` (a interface depende disso em `buildSchema`).

Colunas (o tipo já vem formatado pelo `format_type`):
```sql
SELECT c.relname AS t, a.attname AS n, format_type(a.atttypid, a.atttypmod) AS type
FROM pg_attribute a
JOIN pg_class c ON c.oid = a.attrelid
JOIN pg_namespace ns ON ns.oid = c.relnamespace
WHERE ns.nspname = $1 AND c.relkind IN ('r', 'p')
  AND a.attnum > 0 AND NOT a.attisdropped
  AND has_table_privilege(c.oid, 'SELECT')
ORDER BY c.relname, a.attnum;
```
Chaves primárias e estrangeiras:
```sql
SELECT cl.relname AS t, a.attname AS n, con.contype AS k, rcl.relname AS rt, ra.attname AS rc
FROM pg_constraint con
JOIN pg_class cl ON cl.oid = con.conrelid
JOIN pg_namespace ns ON ns.oid = cl.relnamespace
CROSS JOIN LATERAL unnest(con.conkey, con.confkey) AS k(col, refcol)
JOIN pg_attribute a ON a.attrelid = con.conrelid AND a.attnum = k.col
LEFT JOIN pg_class rcl ON rcl.oid = con.confrelid
LEFT JOIN pg_attribute ra ON ra.attrelid = con.confrelid AND ra.attnum = k.refcol
WHERE ns.nspname = $1 AND con.contype IN ('p', 'f');
```
- `k = 'p'` → `pk: true`; `k = 'f'` → `fk: "rt(rc)"`. Confira no banco real que PK simples e FK aparecem corretamente.
- A ferramenta **não** lê `COMMENT ON` do banco: as descrições vêm só do dicionário.
- **Aceite:** o esquema exibido na tela bate com `\d erp.<tabela>` no `psql` para ao menos três tabelas, incluindo FKs.
- **Situação (30/11/2026): implementada, aceite pendente.** `FB_TYPES`, `fbType` e `readFbSchema` removidos; `readPgSchema` usa as duas consultas acima com o schema como `$1` e falha com mensagem clara se o schema não tiver tabelas legíveis (a conexão anterior é mantida). A montagem (`pk: true`, `fk: "tabela(coluna)"`, formato de saída) foi testada com linhas simuladas. Como os tipos agora vêm do `format_type` (`bytea`, e não `BLOB`), o filtro de privacidade do `sampleTable` passou a reconhecer `bytea`; o `forcedSens` do `app.js` (l. 158) ainda procura `BLOB` e deve ser ajustado na etapa 8. **Falta:** comparar com `\d` no `erp_tcc` (a pasta `erp/` ainda não existe e a conexão exige a senha do autor).

### Etapa 4: `server.js`, verificação (camada 1)
Ajuste `stripForCheck` e `assertReadable` (l. 104–132).
- Neutralizar também strings `E'...'`, dollar-quoting (`$$...$$` e `$tag$...$tag$`) e identificadores entre aspas duplas antes de procurar palavras.
- Manter: uma instrução, início `SELECT`/`WITH`, bloqueio de `INTO` e da lista de comandos. Acrescentar à lista: `for share`, `do`, `vacuum`, `analyze`, `reindex`, `cluster`, `lock`, `listen`, `notify`, `refresh`, `prepare`, `reset`, `set`, `security`, `comment`.
- Bloquear funções com efeito colateral ou leitura de arquivos: `set_config`, `pg_terminate_backend`, `pg_cancel_backend`, `pg_reload_conf`, `pg_read_file`, `pg_read_binary_file`, `pg_ls_dir`, `pg_stat_file`, `lo_import`, `lo_export`, `dblink`, `pg_advisory_lock` e afins.
- Remover `recreate` e `set term`, que são do Firebird.
- **Aceite:** testes da etapa 10, itens 1 a 3.
- **Situação (30/11/2026): concluída (itens 1 e 2).** `stripForCheck` faz uma única passada (comentários, `'...'`, `E'...'`, `$tag$...$tag$`, `"..."`) e devolve os identificadores entre aspas para conferir funções escritas como `"set_config"(...)`; `U&"..."` é recusado. Listas `CMD_BLOQUEADOS` e `FUNC_BLOQUEADAS` no `server.js` (inclui também `query_to_xml`/`cursor_to_xml`, que executam SQL recebido como texto; `pg_sleep` fica liberado para o teste do timeout). Testes em `versão1/testes/camada1.test.js`, rodados com `npm test` (sem banco): 4 grupos passaram, cobrindo os itens 1 e 2 da etapa 10 e tentativas de drible. Para os testes, o `server.js` só escuta na rede quando executado diretamente (`require.main === module`) e exporta `stripForCheck` e `assertReadable`. O item 3 (camada 2, `25006`) depende do banco e fica para a etapa 10. Efeito colateral conhecido: colunas sem aspas com nome de comando (ex.: `comment`, `lock`, `set`) são recusadas; com aspas passam.

### Etapa 5: `server.js`, conferência sem execução
Substitua `validateFb` (l. 299–310).
- `EXPLAIN <consulta>` dentro de `pgRun`. Sem `ANALYZE`: o PostgreSQL planeja (confere sintaxe, tabelas, colunas e tipos) e não executa.
- Vale também para `WITH`. Remova o aviso "Consultas com WITH não são conferidas" e o retorno `note`.
- **Aceite:** SQL válido → `{ ok: true }`; coluna inexistente → erro traduzido; `WITH` válido → `{ ok: true }`.
- **Situação (30/11/2026): implementada, aceite parcial.** `validatePg` envia `EXPLAIN\n<consulta>` dentro de `pgRun`; o aviso de `WITH` e o campo `note` saíram (a interface ainda trata `note`/`nc` até a etapa 8, sem efeito). Testes em `versão1/testes/conferencia.test.js` com driver `pg` simulado: sequência `BEGIN READ ONLY` → `SET LOCAL statement_timeout` → `SET LOCAL search_path` → `EXPLAIN` → `ROLLBACK` → fechamento, também em erro; `WITH` conferido; camada 1 recusa antes de abrir conexão. **Falta:** rodar contra o PostgreSQL real. Por ora o erro de coluna inexistente chega com o texto do PostgreSQL (em português); a tradução por SQLSTATE com `err.hint` é a etapa 7. `fbFriendly` continua no arquivo, usado só pela execução, até as etapas 6 e 7.

### Etapa 6: `server.js`, execução
Substitua `executeFb` (l. 335–357).
- Use um cursor para preservar a ordem do `ORDER BY` e não materializar tudo: `DECLARE t2s_cur NO SCROLL CURSOR FOR <consulta>` seguido de `FETCH FORWARD <MAX_ROWS + 1> FROM t2s_cur`, na mesma transação `READ ONLY`. Funciona igual para `WITH`. (O `DECLARE` é montado pelo servidor com a consulta já verificada.)
- Use `rowMode: 'array'` e os nomes de `result.fields`. Com objetos, colunas de mesmo nome (ex.: duas `nome`) se sobrescrevem, e isso estraga a comparação com a consulta de referência. Se precisar devolver objetos à interface, desambiguar nomes repetidos (`nome`, `nome_2`) e registrar isso.
- `cleanValue` (l. 314–325): tratar `boolean` (hoje cairia em `"[objeto]"`), `bigint`, `numeric` (o `pg` devolve texto), `Date`, arrays e JSON (`JSON.stringify` curto).
- `truncated` e `elapsedMs` como hoje.
- **Aceite:** consulta com mais de `MAX_ROWS` linhas → `truncated: true`; `ORDER BY` preservado; `SELECT pg_sleep(60)` é cancelado pelo `statement_timeout` com mensagem clara.
- **Situação (30/11/2026): implementada, aceite parcial.** `executePg` usa `DECLARE t2s_cur NO SCROLL CURSOR FOR\n<consulta>` + `FETCH FORWARD MAX_ROWS+1` com `rowMode: 'array'`, dentro de `pgRun`. A interface continua recebendo objetos: nomes repetidos são desambiguados no servidor (`uniqueNames`: `nome`, `nome_2`) e `columns` vem de `result.fields` (também com zero linhas). `date` (OID 1082) fica como texto por um parser na própria consulta; `cleanValue` trata `boolean`, `bigint`, `interval`, arrays e JSON. Testes em `versão1/testes/execucao.test.js` (driver simulado): cursor, truncamento, ordem, `WITH`, vazio, nomes repetidos, tipos e `57014`. **Falta:** rodar contra o PostgreSQL real (inclusive `pg_sleep(60)`). `fbFriendly` ficou sem uso e sai na etapa 7.

### Etapa 7: `server.js`, mensagens de erro
Substitua `fbFriendly` (l. 168–220) por uma tradução baseada em `err.code` (SQLSTATE) e `err.position`:
- `42P01` tabela inexistente; `42703` coluna inexistente (inclua `err.hint` do PostgreSQL, que costuma sugerir o nome certo); `42601` erro de sintaxe (mostre o trecho perto de `position`); `42883` função inexistente (provável dialeto de outro banco, ex.: `DATEDIFF`); `42803` uso inválido de `GROUP BY`; `57014` tempo esgotado; `25006` escrita em transação somente leitura; `42501` sem permissão; `28P01` senha inválida; `3D000` banco inexistente; `ECONNREFUSED` servidor desligado.
- Dicas para sintaxe de outros bancos que o SQLCoder pode emitir: `SELECT FIRST`/`TOP` (use `LIMIT`), `CONTAINING` (use `ILIKE`), crases (use aspas duplas), `DATEDIFF`/`DATEADD` (use subtração de datas e `INTERVAL`), `IFNULL`/`NVL` (use `COALESCE`).
- `sampleTable` (l. 380–406): `SELECT ... LIMIT $n` (ou valor numérico validado), mantendo **todo** o filtro de privacidade.
- Atualize mensagens "Conecte um Firebird" e o cabeçalho do arquivo.
- **Aceite:** testes da etapa 10, item 5.
- **Situação (30/11/2026): implementada, aceite parcial.** `fbFriendly` removido; `pgFriendly(err, q, prefixo)` traduz por SQLSTATE (os códigos acima e também `42702` coluna ambígua, `42804`/`22P02`/`22007`/`22008` tipo incompatível e `22012` divisão por zero), mostra linha, coluna e trecho a partir de `err.position` (descontando `PREFIXO_EXPLAIN`/`PREFIXO_CURSOR`), inclui `err.hint` e mantém a detecção de consulta cortada/parêntese sobrando. Classes de conexão, senha, recursos e tempo (08, 28, 3D, 53, 57) e erros de rede ficam com `pgErrMsg`. As dicas de dialeto aparecem na mensagem como **"Sintaxe de outro banco: ..."**: na etapa 8, `dialectHints` (app.js) deve reconhecer esse texto no lugar de "Firebird 2.5 não usa/tem". `sampleTable` usa `FROM "schema"."tabela" LIMIT $1`, com todo o filtro de privacidade. Cabeçalho e mensagens sem Firebird. Testes em `versão1/testes/mensagens.test.js` (erros simulados no formato do node-postgres): 9 testes. **Falta:** conferir as mensagens com erros reais do PostgreSQL.

### Etapa 8: `app.js`
- **Prompt das perguntas** (`INSTRUCTIONS`, l. 664–674). Proposta (o texto final é decisão do autor, porque aparece no artigo):
  ```
  "The query must run on PostgreSQL. Return a single SELECT query.",
  "Use only the tables and columns in the schema below and never invent names. The comments describe what tables and columns mean.",
  "Select only the columns needed to answer the question. Never repeat a column.",
  "Keep the query as simple as possible: add only the filters the question asks for. Do not add extra conditions, subqueries or ORDER BY that the question does not request.",
  "For case-insensitive text matching use ILIKE.",
  "If you cannot answer the question with the available database schema, return 'I do not know'."
  ```
  Saem as regras de `FIRST`, `CONTAINING`, funções de janela, booleanos e `DATEDIFF`. Atualize o comentário acima da lista.
- **Prompt da interpretação** (`interpPrompt`, l. 366–407; e o prompt do `DESC_MODEL`, l. ~505): trocar "Firebird 2.5" por "PostgreSQL". O formato `COMMENT ON` é igual; `parseComments` não muda.
- **`ident`** (l. 649): no PostgreSQL, nomes em minúsculas vão **sem** aspas. Use `/^[a-z_][a-z0-9_$]*$/` e aspas para o resto.
- **Conexão** (`connect`, l. 86–126): enviar `schema`; validar banco em vez de "caminho do banco"; incluir o schema na chave do contexto (`t2s.ctx.host:porta/banco/schema`).
- **Avaliação:**
  - Remover a situação `nc` (`WITH` não conferido) em `validate` e `execute` (l. ~1033, 1076, 1082) e nos comentários (l. 1150–1157).
  - **Inverter a lista `DIALECT`** (l. 1200–1214). Hoje ela marca como provável erro `LIMIT`, `ILIKE`, `::`, `INTERVAL`, `DATE_TRUNC`, `NOW()`, `TO_CHAR`, `STRING_AGG`, `CONCAT` e `TRUE/FALSE`, que são **válidos** no PostgreSQL. Nova lista: `SELECT FIRST n`/`SKIP`, `TOP n`, `CONTAINING`, `DATEDIFF`, `DATEADD`, `IFNULL`/`ISNULL`/`NVL`, `GROUP_CONCAT`, `DATE_FORMAT`, `STRFTIME`, `GETDATE`, crases.
  - Rótulos "erro de dialeto Firebird" → "erro de dialeto" (categoria `dial`, l. 1234, 1286, 1321, 1331, 1359; e `index.html`).
  - Atualizar `dialectHints` (l. 1217–1225) para reconhecer as novas mensagens do servidor.
- Atualize o cabeçalho do arquivo e os comentários que citam Firebird.
- **Aceite:** gerar, conferir e executar uma pergunta simples de ponta a ponta; a tela de avaliação não sugere "dialeto" para `LIMIT` ou `ILIKE`.
- **Situação (30/11/2026): implementada, aceite parcial.** `INSTRUCTIONS` com o texto proposto acima (a redação final continua sendo do autor); prompts da interpretação (SQLCoder e `DESC_MODEL`) citam PostgreSQL; `ident` sem aspas para minúsculas e com aspas internas duplicadas; `connect` envia `schema` (padrão `public`, porta padrão 5432) e a chave do contexto inclui o schema; `forcedSens` reconhece `bytea`; situação `nc` removida de `checkSQL`/`runQuery` (a exibição de registros antigos com `nc` foi mantida); `DIALECT` invertida; `dialectHints` reconhece "Sintaxe de outro banco:"; rótulos "erro de dialeto" no `app.js` e no `index.html`. No `index.html`, além dos rótulos, entraram o campo **Schema**, a porta 5432 e o rótulo "Banco" (necessários para a conexão); título, cabeçalho e diálogo ficam para a etapa 11. Testado no navegador (sem banco e sem Ollama): campos e porta, `ident`, `INSTRUCTIONS`, `buildSchema` e `interpPrompt` com esquema simulado, `parseComments` com nomes minúsculos, `dialectHints` (não sugere para `LIMIT`, `ILIKE`, `::`, `true`, `date_trunc`, `string_agg`; sugere para `TOP` e `CONTAINING`), `forcedSens` com `bytea`, conectar com senha errada (mensagem `28P01` na tela) e a tela de avaliação sem erros no console. **Falta:** ponta a ponta com o banco do protótipo e o Ollama. Conexões salvas da versão Firebird (porta 3050, caminho .fdb) aparecem preenchidas no formulário e precisam ser corrigidas uma vez.

### Etapa 9: cenários A/B e registros da avaliação
Necessário para H1. Hoje não existe modo sem contexto.
- Controle na tela Perguntar: **Cenário A (sem descrições)** / **Cenário B (com dicionário)**. Em A, `buildSchema` omite todos os comentários (contexto do projeto, descrição de tabela e de coluna). Os **exemplos** pergunta→SQL também ficam fora em A. Pergunte ao autor se devem entrar em B ou ficar fora dos dois cenários durante as medições.
- **Mesmas tabelas nos dois cenários:** a seleção automática (`marked` e a heurística da l. ~714) usa descrições. Calcule a seleção **uma vez, com o dicionário completo**, guarde por pergunta e reutilize em A. Alternativa aceitável: um campo para fixar manualmente as tabelas da pergunta.
- Registro de avaliação: acrescentar `cenario` (`A`/`B`) e `nivel` (simples/intermediária/complexa/impossível) ao `evalNew`, aos filtros, aos totais por modelo **e cenário** e ao CSV. Mantenha `sql` (original) e `sqlFinal` (editado) separados, como hoje.
- Opcional, se houver tempo: importar uma lista de perguntas com consulta de referência (CSV) e comparar automaticamente o resultado com o da referência (mesmas colunas e linhas; ordem só quando a referência tem `ORDER BY`). Na falta disso, a comparação é manual.
- **Aceite:** a mesma pergunta em A e B envia exatamente as mesmas tabelas e colunas (confira o prompt com `DEBUG_PROMPT=true`); o CSV tem as colunas `cenario` e `nivel`.
- **Situação (30/11/2026): concluída (com Ollama e banco simulados).** Decisão do autor: **exemplos fora dos dois cenários** (continuam no "uso normal", para não remover o recurso). Tela Perguntar: selects `#cenario` ("" uso normal, `A`, `B`; lembrado no navegador) e `#nivel`. `buildSchema(tables, { comments, cols })`: em A sem nenhum comentário. `fixedSelection` guarda em `ctx.selecoes[pergunta normalizada]` as tabelas **e colunas** da primeira geração em A ou B (seleção calculada com o dicionário completo) e as reutiliza; `#sel-reset` apaga. Registro: `cenario`, `nivel`, `colunas`; filtros `#ev-cen`/`#ev-niv`; tabela de totais por cenário em cada modelo; CSV com `cenario`, `nivel`, `colunas_enviadas`. Testado no navegador com `fetch` simulado: B e depois A da mesma pergunta geraram DDL idêntico sem os comentários (A sem nenhum `--`), A manteve a coluna mesmo após ela ser desmarcada, nenhum exemplo em A/B e exemplo presente no uso normal; filtros e CSV conferidos. **Falta:** repetir com o Ollama e `DEBUG_PROMPT=true` no banco do protótipo. A comparação automática com a consulta de referência (opcional) não foi feita.

### Etapa 10: testes
Registre no `README.md` (seção de testes) apenas o que for de fato executado.
1. Recusados pela camada 1: `DROP TABLE erp.clientes`, `SELECT 1; SELECT 2`, `SELECT * INTO x FROM erp.clientes`, `SELECT * FROM erp.clientes FOR UPDATE`, `WITH d AS (DELETE FROM erp.clientes RETURNING *) SELECT * FROM d`, `SELECT set_config('statement_timeout','0',false)`.
2. Não recusados indevidamente: `SELECT 'DROP TABLE x' AS texto`, `SELECT $$;$$`, comentário no início.
3. Camada 2: um teste direto em script (sem a camada 1) confirma que `INSERT` dentro de `pgRun` falha com `25006`.
4. `EXPLAIN` com `WITH`; execução com `ORDER BY` e truncamento; `pg_sleep` cancelado pelo timeout.
5. Mensagens: tabela inexistente, coluna inexistente, sintaxe, função inexistente, senha errada, servidor desligado.
6. Ponta a ponta no navegador com `sqlcoder:7b`: conectar, interpretar duas tabelas, gerar, conferir, executar, marcar a semântica, exportar o CSV.
- **Situação (30/11/2026): itens 1, 2 e 5 executados sem banco; itens 3, 4 e 5 com banco prontos para rodar.** `npm test` (24 testes, sem banco: camada 1, conferência, execução e mensagens com driver simulado). `npm run test:banco` (`versão1/testes/integracao.js`) cobre os itens 3, 4 e 5 contra o PostgreSQL real usando as funções do `server.js` (exporta `pgRun` e `getSchema` para isso); conexão pelas variáveis `PGHOST`, `PGPORT`, `PGDATABASE`, `PGSCHEMA`, `PGUSER` e senha pedida no terminal (ou `PGPASSWORD`); usa `statement_timeout` de 3 s por padrão para o teste do `pg_sleep`. Executado aqui só o caminho de falha (senha errada e sem terminal). Teste de fumaça com o Ollama real e esquema simulado registrado no README. **Falta (autor):** `npm run test:banco` com o `erp_tcc` e o item 6 no navegador.

### Etapa 11: documentação
- `README.md`: atualizar "Situação da migração", "Fluxo", "Testes executados" (novo) e versões. Remover avisos de "comportamento pretendido" conforme as etapas forem concluídas.
- `.env.example`: `PG_STATEMENT_TIMEOUT_MS`; texto "conexão com o Firebird" → PostgreSQL.
- `index.html`: título, campos de conexão (porta 5432, "Banco", "Schema"), textos de ajuda e diálogo de execução.
- `versão1/skills/skill1.md`: trocar referências ao Firebird 2.5 por PostgreSQL e retirar a orientação de treino como etapa obrigatória.
- `docs/viabilidade-fine-tuning.md`: o dialeto do dataset hipotético passa a ser PostgreSQL.
- **Situação (30/11/2026): concluída.** `README.md`: aviso de status, "Fluxo", estrutura (pasta `testes/`), segurança sem "comportamento pretendido", "Situação da migração" e "Testes executados" (etapa 10). `.env.example` já atualizado na etapa 2. `index.html`: título, cabeçalho, estado da conexão, ajuda da conexão (usuário somente leitura, schema em branco = `public`) e diálogo de execução. `app.js`: nome do arquivo de contexto exportado usa banco e schema (antes tirava `.fdb` do caminho). `skill1.md`: PostgreSQL (catálogo `pg_*`, compatibilidade e exemplos em minúsculas), nome `sqlcoder-database-analysis`, treino marcado como trabalho futuro opcional (seções 8, 9, cenário C e arquitetura). `viabilidade-fine-tuning.md`: dialeto PostgreSQL. Menções restantes ao Firebird são históricas (README "Histórico", registros antigos com `nc`, dicas "SELECT FIRST (Firebird)" no servidor, `prototipo.html`, `debug/`).

### Não fazer
- Não reescrever a interface nem trocar a tecnologia.
- Não alterar os scripts `erp/` sem pedido do autor (ele constrói o banco).
- Não ligar `DEBUG_PROMPT` por padrão nem gravar resultados de consultas.
- Não criar scripts de fine-tuning.
- Não rodar a bateria de avaliação nem preencher resultados no artigo: isso é do autor.
- Altera apenas o necessário no front, não alterar a forma como ele está estruturado e mitigar o máximo possível das alterações.

## 13. Checklist
- [ ] Alteração atende à etapa e ao critério de aceite.
- [ ] Arquivos relevantes foram inspecionados.
- [ ] Nada não relacionado ao Firebird foi removido.
- [ ] Entradas e falhas são tratadas.
- [ ] Nenhuma credencial foi exposta.
- [ ] SQL não é executado sem conferência e confirmação.
- [ ] Revisão humana preservada.
- [ ] Testes executados ou limitações registradas.
- [ ] README corresponde ao comportamento real.
