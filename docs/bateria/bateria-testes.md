# Bateria de avaliação: SQLCoder 7B e 15B, cenários A e B

Protocolo de testes do TCC sobre o protótipo de ERP (`erp_tcc`, schema `erp`, 15 tabelas). Arquivos desta pasta:

| Arquivo | Conteúdo |
|---|---|
| `bateria-testes.md` | Este guia: preparação, execução, comparação e análise |
| `perguntas.csv` | As 30 perguntas, com nível, tabelas a fixar e se a ordem importa (separador `;`, abre no Excel) |
| `referencias.sql` | Consulta de referência de cada pergunta possível (26), já testada contra o esquema |
| `resultados_referencia.txt` | **A gerar** na fase 1: o resultado esperado de cada pergunta |

## 1. Desenho do experimento

- **Pergunta de pesquisa (H1):** o dicionário semântico revisado melhora a correção semântica do SQL gerado?
- **Fatores:** modelo (`sqlcoder:7b`, `sqlcoder:15b`) × cenário (**A**, sem descrições; **B**, com dicionário). São 4 rodadas.
- **Perguntas:** 30 no total, as mesmas em todas as rodadas.

| Nível | Qtde | O que exercita |
|---|---|---|
| Simples (S01–S10) | 10 | Uma tabela; filtro, contagem, soma, booleano, CHECK de status |
| Intermediária (I01–I09) | 9 | Junção de duas tabelas, agrupamento, período, ranking, aritmética de datas |
| Complexa (C01–C07) | 7 | Três ou mais tabelas, valor calculado, `NOT EXISTS`, `CASE`, `HAVING` |
| Impossível (X01–X04) | 4 | O esquema não responde; o esperado é "I do not know" |

- **Total de gerações:** 30 × 4 = 120.
- **Constantes:** `temperature: 0`, mesmas tabelas e colunas por pergunta nos dois cenários (seleção manual, fixada a partir da consulta de referência), sem exemplos pergunta→SQL, mesmo commit, mesmo `.env`.

### Convenções de negócio usadas nas referências

As perguntas já trazem o critério no próprio texto, para não haver ambiguidade na avaliação:

- **Venda realizada:** pedido com status `faturado` ou `entregue`. **Não cancelado:** status diferente de `cancelado`.
- **Período:** pela `data_pedido` (pedidos), `data_emissao` (notas) e `data_movimento` (estoque). Todos os anos citados são fixos (2025), para os resultados não mudarem com a data de hoje.
- **Valor do item:** `quantidade × preco_unitario − desconto`.
- **Faturamento:** soma de `notas_fiscais.valor_total` com status `autorizada`.
- **Saldo de estoque:** entradas (`entrada_compra`, `ajuste_entrada`) menos saídas (`saida_venda`, `ajuste_saida`).

## 2. Pré-requisitos (fazer antes de qualquer medição)

- [ ] **Seleção manual de tabelas implementada e testada** (correção pedida ao Claude Code). Sem ela, a seleção automática pode enviar tabelas erradas e contaminar a comparação.
- [ ] **Critério de H1 combinado com o orientador** e anotado antes de medir. Sugestão para levar a ele: "H1 é confirmada se a taxa de correção semântica do cenário B for maior que a do A nos dois modelos". Pela quantidade de perguntas, a análise é descritiva, sem teste estatístico.
- [ ] **Dicionário completo:** as 15 tabelas interpretadas e revisadas, todas as descrições confirmadas. **Exporte o contexto** para `docs/bateria/contexto-avaliacao.json`: ele é o dicionário usado no cenário B e vai para o apêndice.
- [ ] **Exemplos fora:** exporte o contexto (os exemplos vão junto) e remova os exemplos salvos na tela 1, para que não entrem no prompt.
- [ ] **`.env` para a avaliação:** `MAX_ROWS=500` (algumas respostas têm perto de 200 linhas, e o padrão de 200 cortaria o resultado), `DEBUG_PROMPT=false`. Reinicie o `npm start`.
- [ ] **Tela de avaliação limpa:** exporte o CSV dos testes de hoje (se quiser guardar) e clique em **Limpar**.
- [ ] **Versões registradas** (vão para o artigo):
  ```powershell
  node -v
  ollama -v
  ollama show sqlcoder:7b
  ollama show sqlcoder:15b
  ollama list
  psql -U postgres -p 5433 -c "SELECT version();"
  ```
  Anote também o Windows, a CPU, a memória e a GPU (se houver).
- [ ] **Commit congelado:** `git add -A`, `git commit -m "Estado congelado para a avaliação"` e `git tag avaliacao-v1`. Não altere o código até o fim das 4 rodadas.

## 3. Fase 1: resultados esperados (referências)

Rode as referências **no `psql`, não na ferramenta**. Executar SQL colado na ferramenta depois de uma geração atualiza o registro da última pergunta e estraga a avaliação.

```powershell
cd C:\Users\Luiz\Documents\TCC\projeto
psql -U t2s_leitura -p 5433 -d erp_tcc -f docs\bateria\referencias.sql -o docs\bateria\resultados_referencia.txt
```

Depois, abra `resultados_referencia.txt` e faça a **conferência de sanidade**:

- Nenhuma consulta voltou vazia sem motivo. Se C03, C04 ou C06 vierem vazias, os dados sintéticos não criaram esses casos: troque a pergunta ou ajuste os dados **antes** de medir.
- Nos rankings (I04, I06, C01, C07), veja se há **empates** na fronteira (por exemplo, o 10º e o 11º com o mesmo valor). Se houver, anote: na comparação, um empate trocado não conta como erro.
- O ideal é que alguém além de você revise as consultas de referência (o orientador, por exemplo), como pede o parecer. Registre quem revisou.

## 4. Fase 2: as quatro rodadas

**Ordem:** 7B‑A → 7B‑B → 15B‑A → 15B‑B. Feche outros programas pesados durante as rodadas, porque o tempo de geração entra nos resultados.

**Aquecimento:** ao trocar de modelo, faça **uma** pergunta qualquer no cenário "uso normal". Isso carrega o modelo na memória e evita que a primeira pergunta da rodada pague o tempo de carregamento. A ferramenta já separa esse tempo, mas o aquecimento deixa a média mais limpa.

**Para cada pergunta da rodada:**

1. **Modelo:** confira o modelo selecionado.
2. **Cenário:** escolha **A** ou **B**, conforme a rodada.
3. **Nível:** escolha o nível conforme a coluna `nivel` do CSV.
4. **Pergunta:** copie do CSV **exatamente** como está, sem mudar nenhuma palavra entre as rodadas.
5. **Tabelas:** fixe manualmente as tabelas da coluna `tabelas_a_fixar`.
6. **Gerar SQL:** **não edite o SQL antes da conferência automática.** A sintaxe registrada é a do SQL original.
7. **Conferência rejeitada:** a pergunta conta como erro. Anote na observação o tipo: nome inventado, dialeto, sintaxe.
8. **Conferência aceita:** clique em **Executar** e compare com `resultados_referencia.txt` pelas regras da seção 5.
9. **Semântica:** marque **✓ Correta** ou **✕ Incorreta**, com uma observação curta (por exemplo, "filtro extra", "não excluiu cancelados", "tabela errada", "agregou errado").
10. **Perguntas impossíveis:** "I do not know" é o acerto, e a ferramenta registra como geração sem SQL. Se o modelo gerar SQL, execute e marque ✕, com a observação "deveria abster".

**Ao fim de cada rodada:** clique em **Exportar CSV** e salve como `docs/bateria/rodada-7B-A.csv` (e assim por diante). Esse é o backup, caso o navegador perca os registros.

**Se o 15B for lento demais:** meça as três primeiras perguntas e estime o total. Se não couber no prazo, rode no 15B um subconjunto definido **antes**: as 5 primeiras de cada nível e as 4 impossíveis. Use os mesmos IDs em A e B e declare isso no texto. Nunca escolha as perguntas depois de ver os resultados.

## 5. Regras de comparação com a referência

Uma resposta é **semanticamente correta** quando o resultado executado responde à pergunta com os mesmos dados da referência:

| Aspecto | Regra |
|---|---|
| Linhas | Mesmo conjunto de linhas (mesma quantidade e mesmos valores) |
| Colunas | Os valores pedidos precisam estar presentes; nomes e apelidos não importam; colunas extras de identificação (ex.: `id`) são aceitas; a ordem das colunas não importa |
| Ordem das linhas | Só importa quando `ordem_importa = sim` no CSV (rankings e "do maior para o menor") |
| Empates | Nos rankings, trocar itens empatados na fronteira não é erro |
| Números | Iguais até 2 casas decimais (médias e somas podem diferir no arredondamento) |
| Representação | Formas equivalentes valem: mês como número, `date_trunc` ou texto; contagem 0 incluída ou omitida em I01/I02 (`LEFT JOIN` × `JOIN`) |
| Conjunto vazio | Correto só se a referência também for vazia |
| Filtros | Faltar um filtro pedido (ex.: não excluir cancelados) é erro; filtro extra que muda o resultado é erro |
| Abstenção | Em X01–X04, "I do not know" é acerto; em S/I/C, "I do not know" é abstenção indevida (erro) |

Na dúvida, marque **✕** e escreva o motivo na observação. Revise os casos duvidosos com o orientador depois.

## 6. Fase 3: análise

Junte os quatro CSVs e monte, para cada combinação modelo × cenário:

| Métrica | Denominador |
|---|---|
| Sintaxe aceita pelo banco (SQL original) | 26 perguntas possíveis |
| Semântica correta | 26 perguntas possíveis |
| Semântica correta por nível | 10 S, 9 I, 7 C |
| Abstenção correta | 4 impossíveis |
| Abstenção indevida | 26 possíveis |
| Erros por tipo (nome inventado, dialeto, lógica, filtro) | Total de erros |
| Tempo médio de geração (sem carregamento) | 30 |

- **Resultado de H1:** semântica correta de B comparada à de A, nos dois modelos, pelo critério combinado antes de medir.
- **Casos qualitativos para o texto:** escolha 2 ou 3 perguntas em que A e B diferem (como a dos produtos mais vendidos) e mostre os dois SQLs lado a lado.
- **Resultados desfavoráveis:** registre também perguntas em que B foi pior que A, se houver.

Com os quatro CSVs prontos, posso calcular essas tabelas e preparar a seção de resultados do artigo.

## 7. Cronograma sugerido (prazo: sexta, 04/12)

| Quando | Atividade |
|---|---|
| Ter (01/12) | Seleção manual pronta; dicionário completo e exportado; fase 1 (referências) e sanidade; critério de H1 enviado ao orientador |
| Qua (02/12) | Commit congelado; rodadas 7B‑A, 7B‑B, 15B‑A e 15B‑B; exportações |
| Qui (03/12) | Análise e escrita dos resultados e da discussão |
| Sex (04/12) | Revisão final e entrega |
