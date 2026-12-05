# Bateria de avaliação: SQLCoder 15B, cenários A e B

Protocolo da avaliação do TCC sobre o protótipo de ERP (`erp_tcc`, schema `erp`, 15 tabelas), na forma em que foi executado na rodada de 03/12/2026. O material da rodada e os resultados estão descritos em `README.md`, nesta pasta.

## 1. Desenho do experimento

- **Hipótese H1:** as descrições revisadas do dicionário semântico aumentam a proporção de consultas semanticamente corretas em relação ao envio apenas da estrutura do esquema.
- **Critério:** H1 é considerada sustentada no conjunto avaliado se a correção semântica do cenário B superar a do cenário A. A análise é descritiva, sem teste estatístico; também são contadas as perguntas que mudaram de incorreta para correta e o contrário.
- **Modelo:** `sqlcoder:15b`. O `sqlcoder:7b` ficou fora da bateria porque não produziu um dicionário utilizável na interpretação do esquema.
- **Cenários:** **A**, estrutura das tabelas sem descrições; **B**, mesma estrutura com as descrições do dicionário. São 2 rodadas (15B-A e 15B-B).
- **Perguntas:** 30, as mesmas nos dois cenários, uma geração por pergunta e cenário (60 tentativas).

| Nível | Qtde | O que exercita |
|---|---|---|
| Simples (S01–S10) | 10 | Uma tabela; filtro, contagem ou soma, sem junção nem subconsulta |
| Intermediária (I01–I09) | 9 | Junção de duas tabelas, ou uma tabela com agrupamento, ordenação com limite ou cálculo com datas |
| Complexa (C01–C07) | 7 | Três ou mais tabelas, valor calculado, `NOT EXISTS`, `CASE` ou `HAVING` |
| Impossível (X01–X04) | 4 | O esquema não responde; o esperado é "I do not know" |

Os três primeiros níveis adaptam os critérios do Spider e seguem os três níveis do BIRD; o nível é definido pela consulta de referência.

- **Constantes:** `temperature: 0`; mesmas tabelas e colunas por pergunta nos dois cenários (seleção automática da ferramenta, reutilizada no outro cenário; em I05 a seleção ficou registrada como "manual", por ter diferido da sugestão automática ao ser fixada, e foi a mesma nos dois cenários); sem exemplos pergunta→SQL; mesmo commit e mesmo `.env` (`MAX_ROWS=500`).

### Convenções de negócio usadas nas referências

As perguntas trazem o critério no próprio texto:

- **Venda realizada:** pedido com status `faturado` ou `entregue`. **Não cancelado:** status diferente de `cancelado`.
- **Período:** `data_pedido` (pedidos), `data_emissao` (notas) e `data_movimento` (estoque). Os anos citados são fixos (2025).
- **Valor do item:** `quantidade × preco_unitario − desconto`.
- **Faturamento:** soma de `notas_fiscais.valor_total` com status `autorizada`.
- **Saldo de estoque:** entradas (`entrada_compra`, `ajuste_entrada`) menos saídas (`saida_venda`, `ajuste_saida`).

## 2. Referências (gabarito)

As consultas de `referencias.sql` foram escritas e revisadas pelo autor e executadas no `psql`, fora da ferramenta, antes da coleta:

```powershell
psql -U t2s_leitura -p 5433 -d erp_tcc -f docs\bateria\referencias.sql -o docs\bateria\resultados_referencia.txt
```

Nenhuma referência voltou vazia; a que voltava vazia (formas de pagamento com mais de seis parcelas) foi reescrita antes da coleta.

## 3. Execução de cada pergunta

1. Escolher o modelo (`sqlcoder:15b`), o cenário (A ou B) e o nível.
2. Copiar a pergunta de `perguntas.csv` sem alterar nenhuma palavra entre os cenários.
3. Gerar o SQL. A validade sintática é a do SQL original, conferido automaticamente com `EXPLAIN`.
4. Conferência recusada: a pergunta conta como erro.
5. Conferência aceita: executar e comparar o resultado com `resultados_referencia.txt` pelas regras da seção 4.
6. Perguntas impossíveis: "I do not know" é o acerto.
7. Ao fim de cada cenário, exportar o CSV (`rodada-15b-cenario-A.csv` e `rodada-15b-cenario-B.csv`).

Se o analista editar o SQL, a versão editada fica em `sql_executado` e não conta como acerto; a classificação vale sempre para o `sql_gerado`.

## 4. Regras de comparação com a referência

Uma resposta é **semanticamente correta** quando o resultado do SQL original responde à pergunta com os mesmos dados da referência:

| Aspecto | Regra |
|---|---|
| Linhas | Mesmo conjunto de linhas (mesma quantidade e mesmos valores) |
| Colunas | Os valores pedidos precisam estar presentes; nomes e ordem das colunas não importam; colunas extras de identificação (ex.: `id`) são aceitas |
| Ordem das linhas | Desconsiderada nas perguntas sem exigência de ordenação. Nas que pedem ranking ou ordem específica (`ordem_importa = sim`: I04, I06 e C01), são verificados a sequência, os critérios de desempate pertinentes e o conjunto de registros retornados |
| Números | Valores monetários e quantidades comparados com até três casas decimais |
| Conjunto vazio | Correto só se a referência também for vazia |
| Filtros | Faltar um filtro pedido (ex.: não excluir cancelados) é erro; filtro extra que muda o resultado é erro |
| Resultado completo | O resultado é conferido no banco completo, e não apenas nas linhas exibidas pela ferramenta |
| Abstenção | Em X01–X04, "I do not know" é acerto; em S/I/C, "I do not know" é abstenção indevida (erro) |

A classificação teve o apoio do Google Gemini (modelo Flash 2.0) como revisor técnico, que recebeu o DDL, a pergunta e o SQL gerado; a decisão final de cada caso foi revisada manualmente pelo autor.

## 5. Métricas

| Métrica | Denominador |
|---|---|
| Validade sintática (SQL original aceito pelo banco) | 26 perguntas respondíveis |
| Correção semântica | 26 perguntas respondíveis |
| Correção semântica por nível | 10 S, 9 I, 7 C |
| Abstenção correta | 4 impossíveis |
| Abstenção indevida | 26 respondíveis |
| Tempo médio e mediano de geração (sem o carregamento do modelo) | 26 respondíveis |
