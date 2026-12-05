# Rodada final de avaliação (03/12/2026)

Esta pasta reúne o material da avaliação relatada no artigo do TCC. A rodada de **03/12/2026** é a única considerada nos resultados e **substitui a coleta anterior, de 02/12/2026**: os registros daquela coleta não preservavam o SQL original do modelo separado do SQL editado pelo analista. Antes da nova coleta, a gravação da ferramenta foi corrigida para guardar os dois em campos distintos (`sql_gerado` e `sql_executado`).

## Configuração da rodada

| Item | Valor |
|---|---|
| Modelo | `sqlcoder:15b` (Q4_0, digest `93bb0e8a904f`), via Ollama 0.40.19 |
| Parâmetros | temperatura 0, sem semente fixa; até 600 tokens de resposta; janela de 8.192 tokens; `keep_alive` de 30 min |
| Banco | `erp_tcc`, schema `erp`, PostgreSQL 19.0; dados em `../../erp/erp_tcc_completo.sql` |
| Cenários | **A**: estrutura das tabelas sem descrições. **B**: mesma estrutura com as descrições do dicionário |
| Tabelas por pergunta | Seleção automática da ferramenta, o mesmo conjunto em A e B (coluna `tabelas_enviadas` dos CSVs); em I05, a ferramenta registrou a seleção como "manual" porque, ao fixá-la em 02/12, a lista (`notas_fiscais`) diferiu da sugerida pela seleção automática; a mesma lista foi usada nos dois cenários |
| Exemplos pergunta–SQL | Nenhum nos dois cenários |
| Perguntas | As 30 de `perguntas.csv` (26 respondíveis e 4 impossíveis), uma geração por pergunta e cenário |
| Prompt | Formato do SQLCoder; as instruções incluíam a data do dia |

O `sqlcoder:7b` não participou da bateria: na etapa de interpretação do esquema, ele não produziu um dicionário utilizável.

## Arquivos

| Arquivo | Conteúdo |
|---|---|
| `perguntas.csv` | As 30 perguntas, com nível, tabelas da consulta de referência e se a ordem importa. S04 foi usada como "Quais fornecedores ficam na UF de SP?" |
| `referencias.sql` | Consultas de referência das 26 perguntas respondíveis, escritas pelo autor e executadas no `psql`, fora da ferramenta |
| `resultados_referencia.txt` | Saída de `referencias.sql` (o gabarito) |
| `contexto-erp_tcc-erp-2026-12-03.json` | Dicionário semântico usado no cenário B (descrições de tabelas e colunas) e as seleções de tabelas guardadas pela ferramenta. Exportado em 05/12/2026; o dicionário não foi alterado depois da coleta |
| `rodada-15b-cenario-A.csv`, `rodada-15b-cenario-B.csv` | Exportações da ferramenta com as 26 perguntas respondíveis de cada cenário: pergunta, tabelas e colunas enviadas, tempos, aceitação pelo banco, **`sql_gerado` (SQL original do modelo)** e **`sql_executado` (SQL executado, quando o analista o editou)** |
| `classificacao-final.csv` | Classificação final das 60 tentativas (30 por cenário), com validade sintática, correção semântica, abstenção, tempo e o motivo de cada erro |
| `bateria-testes.md` | Protocolo da avaliação |

## Como a classificação foi feita

- **Validade sintática:** o PostgreSQL aceitou o `sql_gerado` na conferência com `EXPLAIN`.
- **Correção semântica:** o resultado do `sql_gerado` equivale ao gabarito, pelas regras de `bateria-testes.md`. O `sql_executado` é a versão editada pelo analista e **não conta como acerto**. A coluna `situacao` das exportações registra a marcação feita durante a coleta; a classificação válida para o artigo é a de `classificacao-final.csv`, que avalia sempre o SQL original.
- **Apoio do Gemini:** o Google Gemini (modelo Flash 2.0) atuou como revisor técnico. Ele recebeu o DDL do banco, a mesma pergunta enviada ao SQLCoder e o SQL gerado, produziu uma consulta de apoio e indicou se o SQL gerado estava correto. Ele não escreveu nem revisou as consultas de referência. Em seguida, o autor revisou cada caso manualmente, comparando o SQL gerado e o seu resultado no banco completo com a resposta esperada.
- **Perguntas impossíveis:** X02 e X04 foram respondidas com "I do not know" nos dois cenários. Em X01 e X03, nos dois cenários, a geração terminou com erro após cerca de 60 s, sem produzir consulta. Como não há SQL, essas respostas não aparecem nas exportações da ferramenta e foram anotadas pelo autor em `classificacao-final.csv`.

## Resumo dos resultados (26 perguntas respondíveis)

| Métrica | Cenário A | Cenário B |
|---|---|---|
| Validade sintática | 22 (84,6%) | 22 (84,6%) |
| Correção semântica | 11 (42,3%) | 11 (42,3%) |
| Abstenção correta (4 impossíveis) | 2 | 2 |

Mudanças de A para B: um ganho (I04) e uma perda (I02).

## Como restaurar o banco avaliado

Requer `psql` 19 ou mais novo (o dump começa com `\restrict`).

```
createdb -p 5433 -U postgres erp_tcc
psql -p 5433 -U postgres -d erp_tcc -f erp/erp_tcc_completo.sql
```

Conferência: 400 clientes, 200 produtos, 4.000 pedidos de venda, 13.955 itens de pedido de venda, 3.437 notas fiscais e 13.284 movimentos de estoque. Depois, crie o usuário somente leitura `t2s_leitura` conforme o `README.md` da raiz e rode `referencias.sql` para reproduzir o gabarito.
