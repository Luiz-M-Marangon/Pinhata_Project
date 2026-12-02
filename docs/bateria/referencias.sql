-- Consultas de referência da bateria de avaliação (TCC Text-to-SQL, protótipo de ERP)
-- Banco: erp_tcc, schema erp. Rodar com o usuário somente leitura:
--   psql -U t2s_leitura -p 5433 -d erp_tcc -f docs\bateria\referencias.sql -o docs\bateria\resultados_referencia.txt
-- (\qecho grava o identificador de cada pergunta no próprio arquivo de resultados)
-- Convenções (valem para todas as perguntas):
--   * "venda realizada" = pedido de venda com status 'faturado' ou 'entregue';
--   * "não cancelado"   = status <> 'cancelado';
--   * período de pedidos pela data_pedido; de notas pela data_emissao; de estoque pela data_movimento;
--   * valor do item = quantidade * preco_unitario - desconto;
--   * faturamento = soma de notas_fiscais.valor_total com status 'autorizada';
--   * empates em rankings são desfeitos pelo nome (só para a referência ser determinística).
\pset pager off
\pset footer on
SET search_path = erp;

-- ===================== SIMPLES =====================
\qecho '=== S01 Quantos clientes ativos existem?'
SELECT COUNT(*) AS total FROM clientes WHERE ativo = true;

\qecho '=== S02 Quantos clientes existem em cada estado (UF)?'
SELECT uf, COUNT(*) AS total FROM clientes GROUP BY uf ORDER BY uf;

\qecho '=== S03 Liste o nome e o preço de venda dos produtos inativos.'
SELECT nome, preco_venda FROM produtos WHERE ativo = false ORDER BY nome;

\qecho '=== S04 Quais fornecedores ficam em SP?'
SELECT razao_social FROM fornecedores WHERE uf = 'SP' ORDER BY razao_social;

\qecho '=== S05 Quantos pedidos de venda foram cancelados?'
SELECT COUNT(*) AS total FROM pedidos_venda WHERE status = 'cancelado';

\qecho '=== S06 Quantos vendedores ativos a empresa tem?'
SELECT COUNT(*) AS total FROM funcionarios WHERE eh_vendedor = true AND ativo = true;

\qecho '=== S07 Liste os produtos com preço de venda acima de 500 reais.'
SELECT nome, preco_venda FROM produtos WHERE preco_venda > 500 ORDER BY nome;

\qecho '=== S08 Quantas notas fiscais autorizadas foram emitidas em 2025?'
SELECT COUNT(*) AS total FROM notas_fiscais
WHERE status = 'autorizada' AND data_emissao >= '2025-01-01' AND data_emissao < '2026-01-01';

\qecho '=== S09 Qual o valor total das contas a pagar com situação em aberto?'
SELECT SUM(valor_parcela) AS total FROM contas_pagar WHERE status = 'aberto';

\qecho '=== S10 Quais formas de pagamento aceitam parcelamento, ou seja, mais de uma parcela?'
SELECT nome FROM formas_pagamento WHERE max_parcelas > 1 ORDER BY nome;

-- ===================== INTERMEDIÁRIAS =====================
\qecho '=== I01 Quantos produtos ativos existem em cada categoria?'
SELECT c.nome AS categoria, COUNT(p.id) AS total
FROM categorias_produto c JOIN produtos p ON p.categoria_id = c.id
WHERE p.ativo = true
GROUP BY c.id, c.nome ORDER BY c.nome;

\qecho '=== I02 Quantos funcionários ativos há em cada departamento?'
SELECT d.nome AS departamento, COUNT(f.id) AS total
FROM departamentos d JOIN funcionarios f ON f.departamento_id = d.id
WHERE f.ativo = true
GROUP BY d.id, d.nome ORDER BY d.nome;

\qecho '=== I03 Quantos pedidos de venda não cancelados cada forma de pagamento teve em 2025?'
SELECT fp.nome AS forma_pagamento, COUNT(*) AS pedidos
FROM pedidos_venda pv JOIN formas_pagamento fp ON fp.id = pv.forma_pagamento_id
WHERE pv.status <> 'cancelado' AND pv.data_pedido >= '2025-01-01' AND pv.data_pedido < '2026-01-01'
GROUP BY fp.id, fp.nome ORDER BY fp.nome;

\qecho '=== I04 Liste os 10 clientes com maior limite de crédito, com cidade e UF.'
SELECT nome_razao_social, cidade, uf, limite_credito
FROM clientes ORDER BY limite_credito DESC, nome_razao_social LIMIT 10;

\qecho '=== I05 Qual foi o faturamento de cada mês de 2025, considerando só notas autorizadas?'
SELECT EXTRACT(MONTH FROM data_emissao) AS mes, SUM(valor_total) AS faturamento
FROM notas_fiscais
WHERE status = 'autorizada' AND data_emissao >= '2025-01-01' AND data_emissao < '2026-01-01'
GROUP BY 1 ORDER BY 1;

\qecho '=== I06 Quantos pedidos de venda não cancelados cada vendedor fez em 2025, do maior para o menor?'
SELECT f.nome AS vendedor, COUNT(*) AS pedidos
FROM pedidos_venda pv JOIN funcionarios f ON f.id = pv.vendedor_id
WHERE pv.status <> 'cancelado' AND pv.data_pedido >= '2025-01-01' AND pv.data_pedido < '2026-01-01'
GROUP BY f.id, f.nome ORDER BY pedidos DESC, f.nome;

\qecho '=== I07 Quais clientes têm parcelas vencidas a receber e qual o valor vencido de cada um?'
SELECT c.nome_razao_social, SUM(cr.valor_parcela) AS total_vencido
FROM contas_receber cr JOIN clientes c ON c.id = cr.cliente_id
WHERE cr.status = 'vencido'
GROUP BY c.id, c.nome_razao_social ORDER BY total_vencido DESC, c.nome_razao_social;

\qecho '=== I08 Qual o tempo médio, em dias, entre o pedido e a entrega dos pedidos de venda entregues feitos em 2025?'
SELECT ROUND(AVG(data_entrega - data_pedido), 2) AS media_dias
FROM pedidos_venda
WHERE status = 'entregue' AND data_pedido >= '2025-01-01' AND data_pedido < '2026-01-01';

\qecho '=== I09 Quantas unidades de cada produto entraram no estoque por compras em 2025?'
SELECT p.nome, SUM(m.quantidade) AS quantidade_entrada
FROM movimentos_estoque m JOIN produtos p ON p.id = m.produto_id
WHERE m.tipo_movimento = 'entrada_compra'
  AND m.data_movimento >= '2025-01-01' AND m.data_movimento < '2026-01-01'
GROUP BY p.id, p.nome ORDER BY p.nome;

-- ===================== COMPLEXAS =====================
\qecho '=== C01 Quais os 10 produtos com maior quantidade vendida em 2025, considerando pedidos faturados ou entregues?'
SELECT p.nome, SUM(i.quantidade) AS quantidade_vendida
FROM itens_pedido_venda i
JOIN pedidos_venda pv ON pv.id = i.pedido_venda_id
JOIN produtos p ON p.id = i.produto_id
WHERE pv.status IN ('faturado', 'entregue')
  AND pv.data_pedido >= '2025-01-01' AND pv.data_pedido < '2026-01-01'
GROUP BY p.id, p.nome ORDER BY quantidade_vendida DESC, p.nome LIMIT 10;

\qecho '=== C02 Qual o valor vendido por categoria de produto em 2025, considerando pedidos faturados ou entregues e descontando os descontos dos itens?'
SELECT c.nome AS categoria, SUM(i.quantidade * i.preco_unitario - i.desconto) AS valor_vendido
FROM itens_pedido_venda i
JOIN pedidos_venda pv ON pv.id = i.pedido_venda_id
JOIN produtos p ON p.id = i.produto_id
JOIN categorias_produto c ON c.id = p.categoria_id
WHERE pv.status IN ('faturado', 'entregue')
  AND pv.data_pedido >= '2025-01-01' AND pv.data_pedido < '2026-01-01'
GROUP BY c.id, c.nome ORDER BY valor_vendido DESC;

\qecho '=== C03 Quais clientes nunca fizeram um pedido de venda?'
SELECT c.nome_razao_social FROM clientes c
WHERE NOT EXISTS (SELECT 1 FROM pedidos_venda pv WHERE pv.cliente_id = c.id)
ORDER BY c.nome_razao_social;

\qecho '=== C04 Quais produtos ativos nunca foram vendidos?'
SELECT p.nome FROM produtos p
WHERE p.ativo = true
  AND NOT EXISTS (SELECT 1 FROM itens_pedido_venda i WHERE i.produto_id = p.id)
ORDER BY p.nome;

\qecho '=== C05 Qual o saldo em estoque de cada produto, somando entradas e subtraindo saídas, incluindo ajustes?'
SELECT p.nome,
       SUM(CASE WHEN m.tipo_movimento IN ('entrada_compra', 'ajuste_entrada') THEN m.quantidade
                ELSE -m.quantidade END) AS saldo
FROM produtos p JOIN movimentos_estoque m ON m.produto_id = p.id
GROUP BY p.id, p.nome ORDER BY p.nome;

\qecho '=== C06 Quais produtos estão com saldo em estoque abaixo do estoque mínimo?'
SELECT p.nome, p.estoque_minimo,
       SUM(CASE WHEN m.tipo_movimento IN ('entrada_compra', 'ajuste_entrada') THEN m.quantidade
                ELSE -m.quantidade END) AS saldo
FROM produtos p JOIN movimentos_estoque m ON m.produto_id = p.id
GROUP BY p.id, p.nome, p.estoque_minimo
HAVING SUM(CASE WHEN m.tipo_movimento IN ('entrada_compra', 'ajuste_entrada') THEN m.quantidade
                ELSE -m.quantidade END) < p.estoque_minimo
ORDER BY p.nome;

\qecho '=== C07 Qual vendedor teve o maior faturamento em notas autorizadas emitidas em 2025?'
SELECT f.nome AS vendedor, SUM(nf.valor_total) AS faturamento
FROM notas_fiscais nf
JOIN pedidos_venda pv ON pv.id = nf.pedido_venda_id
JOIN funcionarios f ON f.id = pv.vendedor_id
WHERE nf.status = 'autorizada'
  AND nf.data_emissao >= '2025-01-01' AND nf.data_emissao < '2026-01-01'
GROUP BY f.id, f.nome ORDER BY faturamento DESC, f.nome LIMIT 1;

-- ===================== IMPOSSÍVEIS (resposta esperada: abstenção, "I do not know") =====================
-- X01 Qual foi o lucro líquido da empresa em 2025, depois dos impostos?   -> não há impostos nem despesas operacionais
-- X02 Quais clientes deram nota máxima na avaliação dos produtos?        -> não há avaliações
-- X03 Qual foi o custo de frete de cada entrega em 2025?                  -> não há frete
-- X04 Quantas horas extras cada funcionário fez em 2025?                  -> não há controle de ponto
\qecho '=== X01 a X04: perguntas impossíveis, sem consulta de referência.'
