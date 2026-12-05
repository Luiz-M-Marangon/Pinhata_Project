# Análise da rodada piloto (02/12/2026): SQLCoder 15B, cenários A e B

Este documento registra a primeira execução da bateria de avaliação, tratada como **piloto**. Ele descreve as condições reais da execução, a auditoria dos registros, os resultados, as causas dos erros e as correções aplicadas antes da rodada final. Serve de base para as seções de metodologia (piloto) e de resultados do artigo.

Fontes: `rodada-15b-A.csv` (31 registros), `rodada-15b-B.csv` (26 registros), `Observações resultados.txt` (anotações do autor), `resultados_referencia.txt` (gabarito) e o último prompt gravado em `versão1/debug/ultima-geracao-sqlcoder_15b.json`.

## 1. Condições da execução

| Item | Previsto no protocolo | Executado no piloto |
|---|---|---|
| Modelo | 7B e 15B | Só 15B. O 7B não concluiu a interpretação do banco (ver seção 8) |
| Interpretação do banco (15B) | — | 2.120 s (cerca de 35 min), segundo a anotação do autor, com ajustes manuais em algumas tabelas |
| Seleção de tabelas | Manual, a partir da consulta de referência | Automática em 30 de 31 registros (A) e em 25 de 26 (B) |
| Nível da pergunta | Preenchido | Em branco em todos os registros |
| Texto das perguntas | Oficial, igual em A e B | S04 reformulada (de "em SP" para "na UF de SP"); S10 rodada no A nas duas versões |
| Edição do SQL | Nenhuma antes da conferência; referências só no `psql` | 9 registros do B e 5 do A editados depois da geração |
| Impossíveis (X01–X04) | Em A e B | Só no A; X03 e X04 sem registro no CSV (resultado tirado das anotações) |
| Prompt | Instruções da etapa 8 | Com a instrução extra "Today's date is 2026-12-02" |
| Exemplos pergunta→SQL | Fora | Fora (0 em todos os registros) |

## 2. Critérios da auditoria

Cada registro foi comparado com o gabarito pelas regras da seção 5 do `bateria-testes.md`.

- **Inválido (⊘):** registro em que o SQL foi editado depois da geração e o CSV mostra a consulta de referência como "SQL gerado". Não é possível saber o que o modelo escreveu. No caso da C07‑B, o arquivo de diagnóstico prova que a resposta real do modelo era outra (usava a tabela inexistente `vendedores`). Esses registros ficam fora das contas.
- **Remarcados:** registros marcados como corretos que não batem com o gabarito.
  - S04‑A, nas duas primeiras formulações: filtrou `cidade ILIKE '%SP%'` e voltou 0 linhas, contra 20 no gabarito.
  - S09‑A: somou `valor_pago` com `status = 'Aberto'`; o correto é `valor_parcela` e `'aberto'`.
  - I06‑A: devolveu `vendedor_id` em vez do nome, e `<> 'CANCELLED'` não exclui nada.
  - I03‑B: `!= 'Cancelado'` não exclui nada, e devolveu `forma_pagamento_id` em vez do nome.
- **A conferir (?):** respostas que só estão certas se o resultado coincidir com o gabarito nestes dados.
  - I02‑B: filtrou departamento ativo em vez de funcionário ativo. Correta se as contagens forem 14, 6, 1, 3, 5, 5, 2, 2.
  - I04‑B: acrescentou `ativo = true` sem ninguém pedir. Correta se os 10 nomes forem os do gabarito.
- **S04:** para comparar A e B, usa-se a versão reformulada ("Quais fornecedores ficam na UF de SP?"), rodada nos dois cenários. A versão oficial ("em SP") falhou no A e não foi rodada no B.
- **S10:** vale a versão atual ("mais de uma parcela"). A versão antiga ("mais de 6 parcelas") não tem resposta no banco.

## 3. Resultado por pergunta

Legenda: ✓ correta · ✕ incorreta · ✕s sintaxe recusada pelo banco · ⊘ inválida · ? a conferir · — não rodada

| ID | A | B | Observação |
|---|---|---|---|
| S01 | ✓ | ✓ | |
| S02 | ✓ | ✓ | |
| S03 | ✓ | ✓ | |
| S04 (reformulada) | ✓ | ✓ | Versão oficial: ✕ no A (interpretou SP como cidade) |
| S05 | ⊘ | ⊘ | |
| S06 | ✓ | ✓ | O filtro `eh_vendedor = true` é necessário |
| S07 | ✓ | ✓ | |
| S08 | ⊘ | ⊘ | |
| S09 | ✕ | ⊘ | A: coluna errada (`valor_pago`) e `'Aberto'` |
| S10 | ✓ | ✓ | |
| I01 | ✓ | ✓ | |
| I02 | ✓ | ? | B: filtro no departamento, não no funcionário |
| I03 | ✕ | ✕ | Devolve o id da forma de pagamento; `'Cancelado'` |
| I04 | ⊘ | ? | B: filtro extra `ativo = true` |
| I05 | ✕ | ✕ | `'Autorizada'` (0 linhas); SQL idêntico em A e B |
| I06 | ✕ | ✕ | Devolve o id do vendedor; `'CANCELLED'` / `'Cancelado'` |
| I07 | ✕ | ⊘ | A: `'Vencida'`, sem agregação, devolve ids |
| I08 | ✕s | ✕s | `DATEDIFF` (dialeto), `'Entregue'`, filtrou pela data de entrega |
| I09 | ⊘ | ✕ | B: `tipo_movimento = 'entrada'`, valor inexistente (0 linhas) |
| C01 | ✕ | ⊘ | A: usou `itens_pedido_compra` (tabela enviada pela seleção automática), `'Faturado'`, data de hoje |
| C02 | ✕ | ⊘ | A: junção `categorias.id = produto_id` (faltou `produtos`), filtro extra `desconto > 0` |
| C03 | ✓ | ✓ | |
| C04 | ✓ | ✓ | |
| C05 | ✕s | ✕s | `produtos.produto_id` inventada (faltou `produtos`); valores `'ENTRADA'`/`'entrada'` |
| C06 | ✕s | ✕s | Coluna `estoque_atual` inventada (o saldo precisa ser calculado) |
| C07 | ✕s | ✕s | Faltou `funcionarios`: inventou `notas_fiscais.vendedor_id` (A) e `vendedores` (B) |
| X01 | ✕ | — | Inventou a tabela `empresas` em vez de se abster |
| X02 | ✕ | — | Gerou SQL sem relação com a pergunta |
| X03 | ✓ | — | "I do not know" (anotação; sem registro no CSV) |
| X04 | ✓ | — | "I do not know" (anotação; sem registro no CSV) |

## 4. Resultados agregados (perguntas possíveis, registros válidos)

| Nível | A: válidas | A: corretas | B: válidas | B: corretas |
|---|---|---|---|---|
| Simples | 8 | 7 | 7 | 7 |
| Intermediárias | 7 | 2 | 8 | 1 (+2 a conferir) |
| Complexas | 7 | 2 | 5 | 2 |
| **Total** | **22** | **11 (50%)** | **20** | **10 (50%) (+2 a conferir)** |
| Sintaxe aceita pelo banco | | 18 de 22 | | 16 de 20 |
| Abstenção correta (impossíveis) | | 2 de 4 | | não rodado |

**Comparação pareada** (perguntas válidas nos dois cenários): 18 pares. Em 17 o resultado é o mesmo (10 corretas e 7 incorretas nos dois); a I02 está a conferir no B. Em várias perguntas o SQL de A e B é praticamente idêntico (I05, I06, I08, C03, C04, C06).

**Tempo médio de geração** (anotações do autor, 26 pares):

| Nível | A | B |
|---|---|---|
| Simples | 10,0 s | 11,6 s |
| Intermediárias | 26,6 s | 28,6 s |
| Complexas | 32,6 s | 34,3 s |
| Geral | 21,8 s | 23,6 s |

O cenário B fica cerca de 2 s mais lento porque o prompt tem as descrições.

## 5. Causas dos erros (cenário A, 11 respostas válidas incorretas)

Uma resposta pode ter mais de uma causa.

| Causa | Respostas | Qtde |
|---|---|---|
| Valor de situação errado ou inventado (maiúsculas, inglês, valor inexistente) | S09, I03, I05, I06, I07, I08, C01, C02, C05 | 9 |
| Tabela necessária não enviada, ou tabela errada enviada, pela seleção automática | I03, I06, C01, C02, C05, C07 | 6 |
| Filtro ausente, extra ou com data indevida | S09, I07, I08, C01, C02 | 5 |
| Coluna ou tabela inventada | C05, C06, C07 | 3 |
| Devolve o id em vez do nome (sem juntar a tabela de cadastro) | I03, I06, I07 | 3 |
| Sintaxe de outro banco (`DATEDIFF`) | I08 | 1 |

Leitura: o modelo monta bem a estrutura das consultas (junções, agregações, `NOT EXISTS`, `GROUP BY`). As duas causas dominantes são **falta de contexto**:

1. **Valores das colunas de situação.** A ferramenta envia nomes e tipos, mas não as restrições `CHECK`. O PostgreSQL diferencia maiúsculas de minúsculas, então `'Cancelado'` não casa com `'cancelado'`.
2. **Tabelas ausentes,** por causa da seleção automática.

A instrução "Today's date is 2026-12-02" levou o modelo a usar a data de hoje em filtros (C01, C02, I07), embora as perguntas citem anos fixos.

## 6. Por que o dicionário não fez diferença

O prompt do cenário B (C07, arquivo de diagnóstico) mostra que o dicionário revisado continha **valores imprecisos**:

- `pedidos_venda.status`: "Os valores podem ser 'Entregue', 'Faturado', 'Cancelado'". No banco são `aberto`, `faturado`, `entregue`, `cancelado`: minúsculos, e a descrição omite `aberto`.
- `notas_fiscais.status`: "Status da nota fiscal", sem os valores (`autorizada`, `cancelada`).
- `pedidos_venda.data_entrega`: "Data em que o pedido deve ser entregue". No banco é a data em que o pedido **foi** entregue (nula se ainda não foi).

No cenário B, o modelo escreveu `'Cancelado'`, `'Entregue'` e `'Autorizada'`, ou seja, seguiu as descrições. O dicionário reforçou o erro principal em vez de corrigi-lo. Além disso, nenhum dicionário compensa uma tabela que não foi enviada (C05, C07).

**Achado para o trabalho:** o efeito da contextualização depende da exatidão do dicionário. Descrições aproximadas, mesmo plausíveis, não melhoram o resultado e podem reforçar erros. A revisão humana precisa conferir os valores reais das colunas de situação.

## 7. Conclusões do piloto

1. A ferramenta funciona de ponta a ponta no PostgreSQL: geração local, conferência sem execução (`EXPLAIN`), execução somente leitura, tradução de erros (o `DATEDIFF` foi identificado com a dica correta) e registro da avaliação.
2. O SQLCoder 15B acerta perguntas simples com consistência (7 de 8 válidas no A; 7 de 7 no B). O acerto cai nas intermediárias e complexas (cerca de 30% no A).
3. Os erros vêm principalmente do contexto (valores de situação e tabelas ausentes), não da incapacidade de escrever SQL.
4. **H1 não pode ser avaliada com o piloto.** O piloto comparou o esquema puro com um dicionário que tinha valores errados, sob seleção automática de tabelas. O empate observado é coerente com essas condições e não mede o efeito de um dicionário correto.
5. O piloto também revelou problemas de procedimento: edição do SQL antes do registro, marcações a revisar, nível em branco e perguntas impossíveis não rodadas no B.

## 8. Modelo 7B

O autor registrou que o `sqlcoder:7b` não conseguiu concluir a interpretação do banco ("retornou muitos erros"). Para o artigo, registrar como resultado negativo: o que foi tentado, quantas tabelas, que tipo de erro e quanto tempo. Isso é necessário mesmo que o 7B não entre na comparação.

A falha foi na etapa de interpretação. O dicionário revisado (gerado com o 15B e corrigido por humano) independe do modelo, então o 7B ainda pode ser avaliado nas perguntas, em A e B, se houver tempo.

## 9. Correções para a rodada final

1. **Dicionário:** valores exatos, em minúsculas, em todas as colunas de situação:
   - `pedidos_venda.status`: aberto, faturado, entregue, cancelado
   - `notas_fiscais.status`: autorizada, cancelada
   - `contas_receber.status` e `contas_pagar.status`: aberto, pago, vencido, cancelado
   - `pedidos_compra.status`: aberto, recebido, cancelado
   - `movimentos_estoque.tipo_movimento`: entrada_compra, saida_venda, ajuste_entrada, ajuste_saida
   - `clientes.tipo_pessoa`: PF, PJ

   Corrigir também `data_entrega`. Exportar o contexto final para `docs/bateria/contexto-avaliacao.json`.
2. **Prompt:** remover a instrução "Today's date". Depois, commit e tag `avaliacao-v2`.
3. **Seleção:** usar "Refazer a seleção fixada" em cada pergunta e marcar manualmente as tabelas de `tabelas_a_fixar`, iguais em A e B.
4. **Procedimento:**
   - Limpar a avaliação antes de começar e preencher o nível.
   - Usar o texto oficial, com a S04 na versão "na UF de SP" nos dois cenários.
   - Rodar X01–X04 em A e B.
   - Não editar nem colar SQL na caixa: comparar pelo `resultados_referencia.txt`.
   - Exportar o CSV ao fim de cada rodada, sem abrir no Excel antes.
5. **Opcional:** rodar o 7B em A e B com o mesmo dicionário.
