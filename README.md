# Ferramenta Text-to-SQL com SLM local (SQLCoder + Ollama) para um protótipo de ERP em PostgreSQL

Projeto acadêmico (TCC) que desenvolve e avalia uma ferramenta capaz de converter perguntas em português natural em consultas SQL válidas, usando um modelo de linguagem pequeno (SLM, o **SQLCoder**) executado **localmente** pelo **Ollama**. A validação é feita sobre um **protótipo de ERP** construído com os módulos mais comuns desse tipo de sistema, em **PostgreSQL**, com dados **sintéticos**.

> **Status (05/12/2026): versão avaliada no TCC.**
> A ferramenta funciona com PostgreSQL e foi avaliada no protótipo de ERP com o `sqlcoder:15b`, na rodada de **03/12/2026**. O banco avaliado está em `erp/erp_tcc_completo.sql`, e as perguntas, referências, registros e a classificação final estão em `docs/bateria/` (veja `docs/bateria/README.md`). A versão anterior, para Firebird 2.5, está descrita em "Histórico".

## Objetivo

Permitir que uma pessoa descreva em português a informação que deseja, receba uma consulta SQL para **PostgreSQL**, confira essa consulta no banco **sem executá-la** e, após confirmação explícita, execute-a com resultados limitados. A proposta é apoiar relatórios, recuperação de informações e conferência de dados em sistemas de gestão (ERP).

Contribuição pretendida: um procedimento **reproduzível** para acoplar um SLM local a um banco relacional de uso comum (instalação, leitura do esquema, contextualização semântica com revisão humana, camadas de segurança e avaliação), sem enviar dados ou esquema a serviços externos.

A ferramenta não substitui a compreensão do banco nem a revisão das regras de negócio. SQL sintaticamente correto pode estar semanticamente errado.

### Por que PostgreSQL

- É um banco relacional amplamente usado e aderente ao SQL padrão (ANSI), o que torna o procedimento aplicável a outras empresas.
- O SQLCoder foi otimizado para o dialeto do PostgreSQL e avaliado pela Defog no SQL-Eval, um framework baseado em PostgreSQL. Com isso desaparecem as adaptações de dialeto exigidas pelo Firebird 2.5 (sem `LIMIT`, sem `ILIKE`, sem booleano, sem funções de janela, `WITH` sem conferência prévia).
- Os dados do protótipo são sintéticos: não há dado pessoal real nem restrição de divulgação das tabelas.

## Arquitetura

- **Interface web** (`versão1/index.html`, `app.js`, `styles.css`): HTML 5, CSS 3 e JavaScript ES2025 puros, sem frameworks e sem etapa de build. Três telas: conexão e contexto, perguntas, avaliação dos modelos.
- **API** (`versão1/server.js`): servidor Node.js sem framework. Serve a interface, conecta ao PostgreSQL, lê o esquema, valida e executa consultas e faz proxy do Ollama (somente `POST /api/generate`).
- **SQLCoder via Ollama**: geração local do SQL. Modelos disponíveis na ferramenta: `sqlcoder:7b` (base Mistral 7B) e `sqlcoder:15b` (base StarCoder), ambos Q4_0. A avaliação do TCC usou apenas o `sqlcoder:15b`; o 7B não produziu um dicionário utilizável na interpretação do esquema.
- **Contextualização do esquema (dicionário semântico)**: o SQLCoder sugere descrições de tabelas e colunas a partir da estrutura e de uma amostra de valores das colunas classificadas como Seguras. As descrições passam por revisão humana e vão como comentários no esquema enviado a cada pergunta. **Não é treinamento**: os pesos do modelo não mudam (veja `docs/viabilidade-fine-tuning.md`). Um modelo de uso geral (`DESC_MODEL`, padrão `gemma4:e4b`) fica como alternativa opcional.
- **PostgreSQL**: banco de destino, com o protótipo de ERP descrito abaixo.

## Fluxo

| Etapa | Situação |
|---|---|
| 1. Usuário escreve a pergunta em português | Implementado |
| 2. Interface envia a pergunta ao servidor | Implementado (proxy `/ollama/`) |
| 3. Servidor lê o esquema (tabelas, colunas, PK/FK) do schema escolhido e a interface junta as descrições revisadas | Implementado (catálogo do PostgreSQL); conferir com o banco do protótipo |
| 4. Pergunta e contexto vão ao SQLCoder via Ollama | Implementado (streaming, botão Parar, `temperature: 0`) |
| 5. Modelo gera SQL para PostgreSQL | Implementado (prompt pede PostgreSQL; cenários A/B para a avaliação) |
| 6. SQL apresentado para revisão (editável) e conferido sem execução | Implementado (`EXPLAIN`, inclusive com `WITH`) |
| 7. Execução só após conferência e confirmação explícita | Implementado (transação `READ ONLY` e `statement_timeout`) |
| 8. Resultados com limite de linhas e tratamento de conjunto vazio | Implementado (cursor com `FETCH` de `MAX_ROWS + 1`) |
| 9. Revisão final por pessoa responsável | Responsabilidade humana; a avaliação semântica é registrada na tela |

## Estrutura do repositório

```
projeto/
├── AGENTS.md            # orientações e plano de migração para agentes de IA
├── README.md            # este arquivo
├── docs/
│   ├── bateria/         # rodada final de avaliação (03/12/2026): perguntas, referências, registros, classificação
│   └── viabilidade-fine-tuning.md  # avaliação (sem scripts) do treino do SQLCoder
├── erp/                 # protótipo de ERP em PostgreSQL
│   ├── esquema_exportado.sql  # estrutura (tabelas, PK, FK, CHECK), exportada com pg_dump
│   └── erp_tcc_completo.sql   # estrutura e dados sintéticos do banco avaliado (pg_dump)
├── package.json         # atalho: npm start / npm install a partir da raiz
└── versão1/
    ├── index.html       # interface (3 telas + diálogo de confirmação)
    ├── styles.css
    ├── app.js           # interface: contexto, prompt, geração, validação, execução, avaliação
    ├── server.js        # API: esquema, validação, execução, proxy do Ollama
    ├── prototipo.html   # protótipo histórico (gerava SQL PostgreSQL); só registro
    ├── skills/skill1.md # skill de análise do banco (PostgreSQL; treino só como trabalho futuro)
    ├── testes/          # npm test (sem banco) e npm run test:banco (com o PostgreSQL real)
    ├── debug/           # diagnóstico opcional (DEBUG_PROMPT=true)
    ├── package.json
    └── .env.example
```

## Pré-requisitos

- **Node.js 20.12 ou superior** (o servidor usa `process.loadEnvFile()`).
- **PostgreSQL** local, nesta instalação na porta **5433** (registre a versão instalada para o artigo: `SELECT version();`).
- **Ollama** em execução com o modelo avaliado: `ollama pull sqlcoder:15b` (o `sqlcoder:7b` é opcional; confirme com `ollama list`).
- O banco do protótipo restaurado a partir de `erp/erp_tcc_completo.sql` e um **usuário somente leitura**.

## Protótipo de ERP (banco de validação)

O banco representa os módulos que os ERPs costumam ter: cadastros, vendas, compras, estoque, faturamento e financeiro, com base nas áreas descritas por Laudon & Laudon. As 15 tabelas são uma modelagem do autor para o cenário de teste:

| Módulo | Tabelas |
|---|---|
| Cadastros | `clientes`, `fornecedores`, `funcionarios`, `categorias_produto`, `produtos`, `formas_pagamento` |
| Vendas | `pedidos_venda`, `itens_pedido_venda` |
| Compras | `pedidos_compra`, `itens_pedido_compra` |
| Estoque | `movimentos_estoque` |
| Faturamento | `notas_fiscais` |
| Financeiro | `contas_receber`, `contas_pagar` |

Convenções (importantes para a ferramenta e para o modelo):

- Um schema próprio (sugestão: `erp`), nomes em **minúsculas** e `snake_case`, sem acentos e sem aspas.
- **Toda relação declarada como `FOREIGN KEY`** e toda tabela com `PRIMARY KEY`: a ferramenta envia PK e FK ao modelo.
- Flags como `boolean` de verdade (ex.: `clientes.ativo`), e não `'S'/'N'`. Situações com valores fixos em `CHECK` (ex.: `pedidos_venda.status IN ('aberto','faturado','entregue','cancelado')`).
- Valores monetários em `numeric(12,2)`; datas em `date` ou `timestamp`.
- Colunas de "dado pessoal" (CPF/CNPJ, e-mail, telefone, salário) podem existir com valores sintéticos: servem para demonstrar o filtro de privacidade.
- **Não crie `COMMENT ON` no banco.** As descrições vêm do dicionário revisado na ferramenta; comentários no banco confundiriam a comparação com e sem contexto.
- Dados sintéticos gerados no próprio PostgreSQL para o período de 2024 a 2026. Como os scripts de geração não fixavam a semente do gerador aleatório, o banco avaliado foi exportado com o `pg_dump` em `erp/erp_tcc_completo.sql`, que permite restaurá-lo exatamente.

Usuário somente leitura (execute no `psql` após restaurar o banco; a senha é definida à parte, com `\password t2s_leitura`, e nunca entra no repositório):

```sql
CREATE ROLE t2s_leitura LOGIN;
GRANT CONNECT ON DATABASE erp_tcc TO t2s_leitura;
GRANT USAGE ON SCHEMA erp TO t2s_leitura;
GRANT SELECT ON ALL TABLES IN SCHEMA erp TO t2s_leitura;
ALTER ROLE t2s_leitura SET default_transaction_read_only = on;
ALTER ROLE t2s_leitura SET statement_timeout = '15s';
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
```

## Como executar

```bat
cd C:\Users\Luiz\Documents\TCC\projeto
createdb -p 5433 -U postgres erp_tcc
psql -p 5433 -U postgres -d erp_tcc -f erp\erp_tcc_completo.sql
:: crie o usuário t2s_leitura com o SQL da seção anterior
npm install
copy versão1\.env.example versão1\.env   :: opcional
npm start
```

A restauração exige `psql` 19 ou mais novo (o dump começa com `\restrict`). Para conferir: 400 clientes, 200 produtos, 4.000 pedidos de venda, 13.955 itens de pedido de venda, 3.437 notas fiscais e 13.284 movimentos de estoque.

O `npm start` e o `npm install` funcionam na raiz (atalho para `versão1`) ou dentro de `versão1`.

1. Abra `http://localhost:3000`.
2. Em **Conexão e contexto**, informe servidor, porta (nesta instalação **5433**; padrão em `PG_PORT`), banco, schema, usuário (`t2s_leitura`) e senha → **Conectar**.
3. Monte o contexto em três etapas:
   - **1. Selecionar e classificar:** marque as tabelas e colunas que o modelo vai interpretar (as mesmas serão usadas nas perguntas) e classifique cada coluna como **Segura** (envia amostra de até `SAMPLE_ROWS` linhas), **Desconhecida** (padrão) ou **Sensível** (só nome, tipo e chaves). Escolha o modelo da interpretação.
   - **2. Interpretação:** um backup JSON do contexto é baixado antes; o modelo interpreta uma tabela por vez (tabelas largas em lotes de 25 colunas). A interpretação é cronometrada e o tempo fica salvo no contexto.
   - **3. Revisar e confirmar:** níveis **INFERIDA**, **CONFIRMADA**, **DESCONHECIDA** e **PENDENTE**. Editar uma inferida a confirma; apagar o texto a descarta.
   - **Exportar/Importar contexto** salva ou carrega o dicionário e os exemplos em JSON.
4. Escreva a pergunta → **Gerar SQL** (ou Ctrl+Enter). A primeira geração é mais lenta porque o modelo é carregado na memória. Nas medições do TCC, escolha antes o **Cenário da avaliação** (A ou B) e o **Nível da pergunta** (veja "Avaliação").
5. Revise o SQL (editável). O servidor confere a consulta com `EXPLAIN`, **sem executá-la**.
6. **Executar consulta** → confirme → resultados limitados a `MAX_ROWS`, com tempo e aviso de truncamento.
7. Marque se a resposta do modelo está **semanticamente correta**. Se o SQL foi editado, a marcação vale para a resposta **original** do modelo.
8. **Avaliação dos modelos**: por modelo e por cenário (A/B), totais de sintaxe correta, semântica correta, erros e tempo médio; lista das perguntas com filtros; **Exportar CSV**.

## Avaliação (protocolo do TCC)

> O protocolo executado e o material da rodada final (03/12/2026) estão em `docs/bateria/bateria-testes.md` e `docs/bateria/README.md`. Os itens abaixo descrevem o funcionamento da ferramenta na avaliação.

- **Hipótese H1:** a contextualização (dicionário revisado) melhora a correção semântica do SQL gerado. O critério de aceite é definido com o orientador **antes** das medições.
- **Hipótese H2:** as camadas de segurança impedem escrita e limitam o consumo de recursos, sem garantia absoluta.
- **Cenário A:** esquema sem comentários. **Cenário B:** esquema com o dicionário revisado. Nos dois cenários as **mesmas tabelas e colunas** são enviadas: a seleção é feita uma vez, com o dicionário completo, e reutilizada; A apenas omite os comentários. Os **exemplos** pergunta→SQL ficam **fora dos dois cenários** (decisão do autor, 30/11/2026); continuam valendo no "uso normal".
- **Na ferramenta:** na tela Perguntar, escolha o **Cenário da avaliação** (Uso normal, A ou B) e o **Nível da pergunta**. Na primeira geração da pergunta em A ou B, as tabelas e colunas enviadas ficam **fixadas** para aquela pergunta (guardadas no contexto, exportado no JSON) e são reutilizadas no outro cenário, mesmo que as marcações mudem depois. "Refazer a seleção fixada" apaga essa escolha (use só antes de medir). A tela de avaliação mostra os totais de cada modelo por cenário e filtra por cenário e nível; o CSV traz `cenario`, `nivel` e `colunas_enviadas`.
- **Modelo avaliado:** `sqlcoder:15b`, `temperature: 0`.
- **Perguntas:** níveis simples, intermediário e complexo, incluindo filtros, agregações, datas, junções, ambiguidades e perguntas impossíveis com o esquema. Cada pergunta tem uma **consulta de referência** escrita e executada no banco antes das medições.
- **Métricas** sobre o SQL **original** do modelo: sintaxe aceita pelo banco, resultado igual ao da referência (regras de comparação: colunas, ordem, duplicatas, nulos, conjunto vazio), abstenção correta ("I do not know" em pergunta impossível), abstenção indevida e tempo de geração. Sempre com denominadores.
- Congele o commit usado nas medições e registre as versões (PostgreSQL, Ollama, Node, `pg`, Windows, CPU, memória/VRAM, digests dos modelos, `keep_alive`).
- Não invente amostras, percentuais ou tempos. Registre resultados desfavoráveis.

### Como a avaliação é registrada

Cada geração vira um registro no navegador (`localStorage`, até 1000), com o modelo que a produziu. Não guarda dados do banco: só pergunta, tabelas enviadas, SQL original (`sql_gerado`), SQL executado após edição (`sql_executado`), situação e número de linhas.

- **Sintaxe correta:** o PostgreSQL aceitou o SQL **como o modelo gerou**, na conferência automática logo após a geração. Edições posteriores não mudam esse resultado.
- **Semântica correta:** marcação humana após a execução (ou depois, na tela de avaliação).
- **Erro de dialeto:** SQL recusado cuja lógica responde à pergunta, mas que usa sintaxe de outro banco (ex.: `SELECT FIRST`, `TOP`, `CONTAINING`, `DATEDIFF`, crases). Só conta quando a pessoa marca.
- **Tempo de geração:** do pedido ao fim da resposta; o carregamento do modelo (`load_duration`) é guardado à parte.
- **Não registrados:** gerações interrompidas e falhas de ambiente (servidor, Ollama ou banco fora do ar).
- Os registros ficam só no navegador: exporte o CSV para guardar os resultados.

## Configuração

As instruções enviadas ao SQLCoder ficam em `versão1/app.js`: `INSTRUCTIONS` (regras), `buildPrompt()` (formato e exemplos), `buildSchema()` (esquema e descrições) e as opções em `generate()`.

O servidor lê `versão1/.env` na inicialização (veja `.env.example`):

| Variável | Padrão | Significado |
|---|---|---|
| `PORT` | `3000` | Porta da ferramenta |
| `OLLAMA_BASE_URL` | `http://localhost:11434` | Endereço do Ollama |
| `OLLAMA_MODEL` | `sqlcoder:7b` | Modelo pré-selecionado na interface |
| `MAX_ROWS` | `200` | Limite de linhas por execução |
| `OLLAMA_NUM_CTX` | `8192` | Janela de contexto (tokens), aplicada pelo servidor |
| `OLLAMA_TIMEOUT_S` | `1800` | Segundos sem dados do Ollama antes de desistir (`0` = sem limite) |
| `OLLAMA_KEEP_ALIVE` | `30m` | Tempo que o Ollama mantém o modelo carregado |
| `DESC_MODEL` | `gemma4:e4b` | Alternativa opcional ao SQLCoder na interpretação |
| `SAMPLE_ROWS` | `20` | Linhas lidas por tabela na interpretação (máximo 200) |
| `DESC_MASK_SENSITIVE` | `true` | Bloqueia a leitura de colunas cujo nome indica dado pessoal |
| `PG_STATEMENT_TIMEOUT_MS` | `15000` | Tempo máximo de cada consulta no PostgreSQL (mínimo 1000) |
| `PG_PORT` | `5433` | Porta do PostgreSQL sugerida na tela e usada quando o campo fica vazio (o serviço desta instalação está na 5433; o padrão do PostgreSQL é 5432) |
| `DEBUG_PROMPT` | `false` | Grava a última geração de cada modelo em `versão1/debug/` |

A conexão com o banco (servidor, porta, banco, schema, usuário, senha) é informada na tela e fica **somente na memória do servidor**. Nenhuma credencial é gravada em disco, log ou repositório.

## Segurança

O SQL gerado pelo modelo é tratado como **entrada não confiável**.

**Trava na interface (antes das camadas do servidor):** pergunta que pede para alterar dados (verbos como "exclua", "apagar", "atualize", "altere", "insira", "cadastre" ou comandos `INSERT`/`UPDATE`/`DELETE`/`DROP`) não é enviada ao modelo: nenhum SQL é gerado. Se a pergunta passar e o modelo começar a escrever um comando de escrita, a geração é interrompida antes de qualquer trecho aparecer na tela; isso fica registrado na avaliação como geração "escrita" (sem guardar o SQL). É uma comodidade de uso, não uma garantia: as camadas abaixo continuam valendo.

Camadas independentes:

1. **Verificação no servidor** (`assertReadable`): uma única instrução iniciando com `SELECT` ou `WITH`, depois de remover comentários e neutralizar strings (inclusive `E'...'` e `$$...$$`); bloqueia escrita, administração, `SELECT INTO`, `FOR UPDATE`/`FOR SHARE` e funções perigosas (`set_config`, `pg_terminate_backend`, `pg_cancel_backend`, `pg_read_file`, `lo_import`, `dblink`...). Não é um parser completo: é a primeira barreira.
2. **Transação somente leitura** (`BEGIN READ ONLY`): o próprio PostgreSQL recusa escrita.
3. **Usuário com privilégio apenas de `SELECT`** no schema do ERP, com `default_transaction_read_only` e `statement_timeout`. É a proteção mais eficaz.
4. **Limite de tempo** (`SET LOCAL statement_timeout`) e **limite de linhas** (cursor com `FETCH` de `MAX_ROWS + 1`), que valem também para consultas com `WITH`.
5. **Vínculo local**: o servidor escuta só em `127.0.0.1`; o proxy aceita só `POST /ollama/api/generate`; senha não persistida; confirmação explícita antes de executar.

**Amostra de valores (interpretação):** o filtro de privacidade fica no servidor. `/api/sample` só lê colunas classificadas como Seguras, bloqueia nomes que indicam dado pessoal (com `DESC_MASK_SENSITIVE=true`), aceita apenas tabelas do esquema lido e monta o SQL com identificadores entre aspas.

Limitações: nenhuma camada garante segurança absoluta; a ferramenta é de uso individual, sem autenticação; não exponha em rede nem use em produção.

## Situação da migração

| Item | Situação |
|---|---|
| Versão Firebird preservada (tag `firebird-final`) e trabalho na branch `postgres` | Concluído (30/11) |
| Banco do protótipo de ERP | Concluído; banco avaliado exportado em `erp/erp_tcc_completo.sql` |
| Driver `pg` no lugar de `node-firebird` | Concluído (30/11) |
| Conexão (`pgRun`: `BEGIN READ ONLY`, `statement_timeout`, `search_path`) | Implementada (30/11); erros de conexão testados, conexão bem-sucedida a conferir com o banco do protótipo |
| Leitura do esquema pelo catálogo do PostgreSQL | Implementada (30/11); montagem de PK/FK testada com dados simulados; falta conferir com `\d` no banco do protótipo |
| Verificação da camada 1 (`assertReadable`) para PostgreSQL | Concluída (30/11); `npm test` em `versão1` (testes em `versão1/testes/`) |
| Conferência com `EXPLAIN` (inclui `WITH`) | Implementada (30/11); testada com driver simulado, falta conferir no banco do protótipo |
| Execução com cursor, limite de linhas e `statement_timeout` | Implementada (30/11); testada com driver simulado, falta conferir no banco do protótipo |
| Erros do PostgreSQL traduzidos em dicas | Implementada (30/11); testada com erros simulados, falta conferir no banco do protótipo |
| Prompts sem regras do Firebird | Concluído (30/11); texto final das instruções é decisão do autor |
| Lista de "erro de dialeto" da avaliação adaptada | Concluído (30/11) |
| Interface: campo Schema, porta padrão (5433, `PG_PORT`), contexto por banco e schema, textos da tela | Concluído (30/11) |
| Documentação (`README`, `.env.example`, `skill1.md`, `viabilidade-fine-tuning.md`) | Concluído (30/11) |
| Cenários A/B com as mesmas tabelas | Concluído (30/11); exemplos fora dos dois cenários (decisão do autor) |
| Testes automáticos sem banco (`npm test`) | Concluído (30/11): 24 testes passando |
| Testes com o banco real (`npm run test:banco`) | Executados com o banco do protótipo |
| Teste de ponta a ponta no navegador e bateria de avaliação | Concluídos; rodada final em 03/12/2026 (`docs/bateria/`) |

O passo a passo técnico de cada item está no `AGENTS.md` (seção 12). A versão Firebird fica preservada no Git (tag `firebird-final`).

## Testes executados

Somente o que foi de fato executado. Ambiente em 30/11/2026: Windows 11 Pro, Node.js 24.20.0, `pg` 8.23.1, serviço `postgresql-x64-18` (registre a versão exata com `SELECT version();`), Ollama 0.40.19, `sqlcoder:7b` (digest `77ac14348387…`) e `sqlcoder:15b` (digest `93bb0e8a904f…`).

**Automáticos, sem banco nem Ollama** (`npm test` dentro de `versão1`; 24 testes, todos passando; arquivos em `versão1/testes/`):

| Arquivo | O que confere |
|---|---|
| `camada1.test.js` | Itens 1 e 2 da etapa 10 (escrita, várias instruções, `SELECT INTO`, `FOR UPDATE`, CTE com `DELETE` e `set_config` recusados; `'DROP TABLE x'`, `$$;$$` e comentário no início aceitos) e tentativas de driblar a verificação (`"set_config"(...)`, `U&"..."`, `;` escondido em comentário ou em `E'...'`, `pg_read_file`, `lo_import`, `dblink`, `query_to_xml`) |
| `conferencia.test.js` | `EXPLAIN` dentro de `BEGIN READ ONLY` → `SET LOCAL statement_timeout` → `SET LOCAL search_path` → `ROLLBACK` → fechamento, também em erro; `WITH` conferido (driver `pg` simulado) |
| `execucao.test.js` | Cursor `DECLARE`/`FETCH` de `MAX_ROWS + 1`, truncamento, ordem, `WITH`, conjunto vazio, colunas de mesmo nome, conversão de tipos e erro `57014` (driver simulado) |
| `mensagens.test.js` | Mensagens de tabela/coluna inexistente (com a sugestão do PostgreSQL), sintaxe com `TOP`, consulta cortada, `DATEDIFF`, `CONTAINING`, crases, `IFNULL`, `GROUP BY`, tipo incompatível, escrita, senha, banco inexistente, tempo esgotado e servidor desligado; amostra com `LIMIT $1` e filtro de privacidade (erros simulados) |

**Com o PostgreSQL local, sem a senha do usuário de leitura:** conectar com servidor desligado, senha errada (`28P01`), servidor inexistente e servidor sem resposta (10 s) gera mensagens distintas, pela API e pela tela.

**No navegador, com Ollama e banco simulados:** prompts das perguntas e da interpretação para PostgreSQL; cenário A sem nenhum comentário e B com o dicionário, com o mesmo DDL e a mesma seleção fixada (inclusive após mudar as marcações); exemplos só no uso normal; filtros, totais por cenário e CSV com `cenario`, `nivel` e `colunas_enviadas`.

**Teste de fumaça com o Ollama real (não é medição):** com esquema simulado (`clientes`, `pedidos_venda`), cenário B e `sqlcoder:7b`, duas perguntas geraram SQL na sintaxe do PostgreSQL (`ILIKE`, `TRUE`, `INTERVAL '30 days'`, `LIMIT`), aceito pela camada 1. As duas respostas tinham erro **semântico**: contou clientes (`COUNT(*)`) em vez de listá-los e filtrou `status = 'feito'` em vez de `'faturado'`, embora a descrição da coluna citasse os valores. A primeira geração levou 31 s (29 s carregando o modelo); a segunda, 5 s.

**Com o banco do protótipo (a executar pelo autor):** `npm run test:banco` em `versão1` confere a conexão com `t2s_leitura`, imprime o esquema lido para comparar com `\d` (etapa 3), a recusa de escrita pela transação somente leitura com `25006` (item 3), `EXPLAIN` com `WITH`, `ORDER BY` com truncamento, tipos e `pg_sleep` cancelado (item 4) e as mensagens do item 5. A senha é pedida no terminal e não é gravada. O item 6 (ponta a ponta no navegador com `sqlcoder:7b`) é manual.

## Histórico: versão Firebird 2.5

Até 30/11/2026 a ferramenta trabalhava somente com Firebird 2.5 e foi testada (31/10/2026) com o banco de um ERP comercial real (Firebird 2.5.9). Observações que continuam valendo para o trabalho, como evidência qualitativa:

- O modelo usava sintaxe de outros bancos (`TRUE/FALSE`, `LIMIT`, `ILIKE`) que o Firebird 2.5 recusava, com mensagens pouco claras. Foram criadas regras no prompt e um tradutor de erros. Essa classe de falha motivou a troca para PostgreSQL.
- **Nomes "padronizados"** pelo modelo (`DATA_ALTERACAO` no lugar de `DATAALTERACAO`): a interface compara os nomes com o esquema e avisa o provável.
- **Loop de repetição** (`itens.nome` repetido até o limite de tokens): a interface detecta `done_reason: length` e não envia SQL incompleto.
- **Consulta "inchada"** com filtros inventados quando nenhuma coluna descrita correspondia ao termo da pergunta.
- **Filtros copiados de exemplos** salvos: só exemplos parecidos entram no prompt, com instrução para não copiar filtros.
- Erro semântico com sintaxe correta (filtrar `VALOR > 3` em vez de contar vendas): a revisão humana é indispensável.

## Limitações conhecidas

- O modelo pode interpretar mal perguntas ambíguas e inventar tabelas ou colunas quando o contexto é insuficiente.
- **Tamanho do prompt:** se esquema e descrições passarem de `OLLAMA_NUM_CTX`, o Ollama descarta o excesso sem avisar. A interface estima o tamanho e avisa.
- **Seleção automática de tabelas:** comparação de palavras, sem sinônimos.
- A conferência do servidor verifica sintaxe e existência de objetos, não regras de negócio.
- Valores `numeric` e `bigint` chegam como texto pelo driver `pg` (preserva a precisão); `date` é exibido como `AAAA-MM-DD`, sem fuso; `timestamp` é exibido no fuso local; `boolean` aparece como `true`/`false`.
- Colunas de mesmo nome no resultado (ex.: duas `nome`) são renomeadas para `nome_2`, `nome_3`... na tabela de resultados.
- **Interpretação pelo SQLCoder:** o modelo foi treinado para gerar SQL, não para descrever tabelas; o formato `COMMENT ON` aproxima a tarefa do que ele conhece, mas ele pode deixar colunas sem descrição. Compare com `DESC_MODEL`.
- O protótipo usa dados sintéticos: os resultados não representam diretamente o desempenho em um ERP real com nomes legados.
- **Fine-tuning:** não implementado. Viabilidade em `docs/viabilidade-fine-tuning.md`; tratado como trabalho futuro.

## Contexto acadêmico

Trabalho de Conclusão de Curso. Ideia central: validar o uso de um SLM local (SQLCoder via Ollama) para gerar SQL a partir de linguagem natural e elaborar relatórios em um protótipo de ERP sobre um banco relacional amplamente utilizado, com um procedimento que qualquer empresa possa reproduzir no próprio servidor.

## Orientações para agentes de IA

Leia o `AGENTS.md` antes de qualquer alteração. Ele contém as decisões registradas, as regras de segurança e o plano de migração para PostgreSQL com critérios de aceite.
