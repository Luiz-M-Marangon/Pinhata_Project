--
-- PostgreSQL database dump
--

\restrict NJSfmyC53KFhWD3XOV5d3PHnxlNlebyU5WbwwYqjo6tjZoJP5Coo2aasROzManu

-- Dumped from database version 19.0
-- Dumped by pg_dump version 19.0

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: erp; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA erp;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: categorias_produto; Type: TABLE; Schema: erp; Owner: -
--

CREATE TABLE erp.categorias_produto (
    id integer NOT NULL,
    nome text NOT NULL,
    ativo boolean DEFAULT true NOT NULL
);


--
-- Name: categorias_produto_id_seq; Type: SEQUENCE; Schema: erp; Owner: -
--

ALTER TABLE erp.categorias_produto ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME erp.categorias_produto_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: clientes; Type: TABLE; Schema: erp; Owner: -
--

CREATE TABLE erp.clientes (
    id integer NOT NULL,
    nome_razao_social text NOT NULL,
    tipo_pessoa text NOT NULL,
    cpf_cnpj text NOT NULL,
    email text NOT NULL,
    telefone text,
    cidade text NOT NULL,
    uf character(2) NOT NULL,
    limite_credito numeric(12,2) DEFAULT 0 NOT NULL,
    data_cadastro date NOT NULL,
    ativo boolean DEFAULT true NOT NULL,
    CONSTRAINT clientes_limite_credito_check CHECK ((limite_credito >= (0)::numeric)),
    CONSTRAINT clientes_tipo_pessoa_check CHECK ((tipo_pessoa = ANY (ARRAY['PF'::text, 'PJ'::text])))
);


--
-- Name: clientes_id_seq; Type: SEQUENCE; Schema: erp; Owner: -
--

ALTER TABLE erp.clientes ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME erp.clientes_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: contas_pagar; Type: TABLE; Schema: erp; Owner: -
--

CREATE TABLE erp.contas_pagar (
    id integer NOT NULL,
    pedido_compra_id integer NOT NULL,
    fornecedor_id integer NOT NULL,
    numero_parcela integer NOT NULL,
    data_emissao date NOT NULL,
    data_vencimento date NOT NULL,
    data_pagamento date,
    valor_parcela numeric(12,2) NOT NULL,
    valor_pago numeric(12,2),
    status text NOT NULL,
    CONSTRAINT contas_pagar_check CHECK ((data_vencimento >= data_emissao)),
    CONSTRAINT contas_pagar_check1 CHECK ((((status = 'pago'::text) AND (data_pagamento IS NOT NULL) AND (valor_pago IS NOT NULL)) OR ((status <> 'pago'::text) AND (data_pagamento IS NULL)))),
    CONSTRAINT contas_pagar_numero_parcela_check CHECK ((numero_parcela >= 1)),
    CONSTRAINT contas_pagar_status_check CHECK ((status = ANY (ARRAY['aberto'::text, 'pago'::text, 'vencido'::text, 'cancelado'::text]))),
    CONSTRAINT contas_pagar_valor_pago_check CHECK (((valor_pago IS NULL) OR (valor_pago > (0)::numeric))),
    CONSTRAINT contas_pagar_valor_parcela_check CHECK ((valor_parcela > (0)::numeric))
);


--
-- Name: contas_pagar_id_seq; Type: SEQUENCE; Schema: erp; Owner: -
--

ALTER TABLE erp.contas_pagar ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME erp.contas_pagar_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: contas_receber; Type: TABLE; Schema: erp; Owner: -
--

CREATE TABLE erp.contas_receber (
    id integer NOT NULL,
    nota_fiscal_id integer NOT NULL,
    cliente_id integer NOT NULL,
    numero_parcela integer NOT NULL,
    data_emissao date NOT NULL,
    data_vencimento date NOT NULL,
    data_pagamento date,
    valor_parcela numeric(12,2) NOT NULL,
    valor_pago numeric(12,2),
    status text NOT NULL,
    CONSTRAINT contas_receber_check CHECK ((data_vencimento >= data_emissao)),
    CONSTRAINT contas_receber_check1 CHECK ((((status = 'pago'::text) AND (data_pagamento IS NOT NULL) AND (valor_pago IS NOT NULL)) OR ((status <> 'pago'::text) AND (data_pagamento IS NULL)))),
    CONSTRAINT contas_receber_numero_parcela_check CHECK ((numero_parcela >= 1)),
    CONSTRAINT contas_receber_status_check CHECK ((status = ANY (ARRAY['aberto'::text, 'pago'::text, 'vencido'::text, 'cancelado'::text]))),
    CONSTRAINT contas_receber_valor_pago_check CHECK (((valor_pago IS NULL) OR (valor_pago > (0)::numeric))),
    CONSTRAINT contas_receber_valor_parcela_check CHECK ((valor_parcela > (0)::numeric))
);


--
-- Name: contas_receber_id_seq; Type: SEQUENCE; Schema: erp; Owner: -
--

ALTER TABLE erp.contas_receber ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME erp.contas_receber_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: departamentos; Type: TABLE; Schema: erp; Owner: -
--

CREATE TABLE erp.departamentos (
    id integer NOT NULL,
    nome text NOT NULL,
    centro_custo text NOT NULL,
    ativo boolean DEFAULT true NOT NULL
);


--
-- Name: departamentos_id_seq; Type: SEQUENCE; Schema: erp; Owner: -
--

ALTER TABLE erp.departamentos ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME erp.departamentos_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: formas_pagamento; Type: TABLE; Schema: erp; Owner: -
--

CREATE TABLE erp.formas_pagamento (
    id integer NOT NULL,
    nome text NOT NULL,
    max_parcelas integer NOT NULL,
    ativo boolean DEFAULT true NOT NULL,
    CONSTRAINT formas_pagamento_max_parcelas_check CHECK (((max_parcelas >= 1) AND (max_parcelas <= 12)))
);


--
-- Name: formas_pagamento_id_seq; Type: SEQUENCE; Schema: erp; Owner: -
--

ALTER TABLE erp.formas_pagamento ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME erp.formas_pagamento_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: fornecedores; Type: TABLE; Schema: erp; Owner: -
--

CREATE TABLE erp.fornecedores (
    id integer NOT NULL,
    razao_social text NOT NULL,
    cnpj text NOT NULL,
    email text NOT NULL,
    telefone text,
    cidade text NOT NULL,
    uf character(2) NOT NULL,
    ativo boolean DEFAULT true NOT NULL
);


--
-- Name: fornecedores_id_seq; Type: SEQUENCE; Schema: erp; Owner: -
--

ALTER TABLE erp.fornecedores ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME erp.fornecedores_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: funcionarios; Type: TABLE; Schema: erp; Owner: -
--

CREATE TABLE erp.funcionarios (
    id integer NOT NULL,
    departamento_id integer NOT NULL,
    nome text NOT NULL,
    cpf text NOT NULL,
    email text NOT NULL,
    telefone text,
    cargo text NOT NULL,
    data_admissao date NOT NULL,
    salario numeric(12,2) NOT NULL,
    eh_vendedor boolean DEFAULT false NOT NULL,
    ativo boolean DEFAULT true NOT NULL,
    CONSTRAINT funcionarios_salario_check CHECK ((salario > (0)::numeric))
);


--
-- Name: funcionarios_id_seq; Type: SEQUENCE; Schema: erp; Owner: -
--

ALTER TABLE erp.funcionarios ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME erp.funcionarios_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: itens_pedido_compra; Type: TABLE; Schema: erp; Owner: -
--

CREATE TABLE erp.itens_pedido_compra (
    id integer NOT NULL,
    pedido_compra_id integer NOT NULL,
    produto_id integer NOT NULL,
    quantidade numeric(12,3) NOT NULL,
    custo_unitario numeric(12,2) NOT NULL,
    CONSTRAINT itens_pedido_compra_custo_unitario_check CHECK ((custo_unitario >= (0)::numeric)),
    CONSTRAINT itens_pedido_compra_quantidade_check CHECK ((quantidade > (0)::numeric))
);


--
-- Name: itens_pedido_compra_id_seq; Type: SEQUENCE; Schema: erp; Owner: -
--

ALTER TABLE erp.itens_pedido_compra ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME erp.itens_pedido_compra_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: itens_pedido_venda; Type: TABLE; Schema: erp; Owner: -
--

CREATE TABLE erp.itens_pedido_venda (
    id integer NOT NULL,
    pedido_venda_id integer NOT NULL,
    produto_id integer NOT NULL,
    quantidade numeric(12,3) NOT NULL,
    preco_unitario numeric(12,2) NOT NULL,
    desconto numeric(12,2) DEFAULT 0 NOT NULL,
    CONSTRAINT itens_pedido_venda_check CHECK ((desconto <= (quantidade * preco_unitario))),
    CONSTRAINT itens_pedido_venda_desconto_check CHECK ((desconto >= (0)::numeric)),
    CONSTRAINT itens_pedido_venda_preco_unitario_check CHECK ((preco_unitario >= (0)::numeric)),
    CONSTRAINT itens_pedido_venda_quantidade_check CHECK ((quantidade > (0)::numeric))
);


--
-- Name: itens_pedido_venda_id_seq; Type: SEQUENCE; Schema: erp; Owner: -
--

ALTER TABLE erp.itens_pedido_venda ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME erp.itens_pedido_venda_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: movimentos_estoque; Type: TABLE; Schema: erp; Owner: -
--

CREATE TABLE erp.movimentos_estoque (
    id integer NOT NULL,
    produto_id integer NOT NULL,
    pedido_venda_id integer,
    pedido_compra_id integer,
    tipo_movimento text NOT NULL,
    quantidade numeric(12,3) NOT NULL,
    data_movimento timestamp without time zone NOT NULL,
    motivo text,
    CONSTRAINT movimentos_estoque_quantidade_check CHECK ((quantidade > (0)::numeric)),
    CONSTRAINT movimentos_estoque_tipo_movimento_check CHECK ((tipo_movimento = ANY (ARRAY['entrada_compra'::text, 'saida_venda'::text, 'ajuste_entrada'::text, 'ajuste_saida'::text])))
);


--
-- Name: movimentos_estoque_id_seq; Type: SEQUENCE; Schema: erp; Owner: -
--

ALTER TABLE erp.movimentos_estoque ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME erp.movimentos_estoque_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: notas_fiscais; Type: TABLE; Schema: erp; Owner: -
--

CREATE TABLE erp.notas_fiscais (
    id integer NOT NULL,
    pedido_venda_id integer NOT NULL,
    numero_nf integer NOT NULL,
    serie text DEFAULT '1'::text NOT NULL,
    data_emissao timestamp without time zone NOT NULL,
    valor_total numeric(12,2) NOT NULL,
    status text NOT NULL,
    CONSTRAINT notas_fiscais_status_check CHECK ((status = ANY (ARRAY['autorizada'::text, 'cancelada'::text]))),
    CONSTRAINT notas_fiscais_valor_total_check CHECK ((valor_total >= (0)::numeric))
);


--
-- Name: notas_fiscais_id_seq; Type: SEQUENCE; Schema: erp; Owner: -
--

ALTER TABLE erp.notas_fiscais ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME erp.notas_fiscais_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: pedidos_compra; Type: TABLE; Schema: erp; Owner: -
--

CREATE TABLE erp.pedidos_compra (
    id integer NOT NULL,
    fornecedor_id integer NOT NULL,
    comprador_id integer NOT NULL,
    data_pedido date NOT NULL,
    data_previsao_entrega date NOT NULL,
    data_recebimento date,
    status text NOT NULL,
    CONSTRAINT pedidos_compra_check CHECK ((data_previsao_entrega >= data_pedido)),
    CONSTRAINT pedidos_compra_check1 CHECK (((data_recebimento IS NULL) OR (data_recebimento >= data_pedido))),
    CONSTRAINT pedidos_compra_status_check CHECK ((status = ANY (ARRAY['aberto'::text, 'recebido'::text, 'cancelado'::text])))
);


--
-- Name: pedidos_compra_id_seq; Type: SEQUENCE; Schema: erp; Owner: -
--

ALTER TABLE erp.pedidos_compra ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME erp.pedidos_compra_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: pedidos_venda; Type: TABLE; Schema: erp; Owner: -
--

CREATE TABLE erp.pedidos_venda (
    id integer NOT NULL,
    cliente_id integer NOT NULL,
    vendedor_id integer NOT NULL,
    forma_pagamento_id integer NOT NULL,
    data_pedido date NOT NULL,
    data_entrega date,
    status text NOT NULL,
    observacao text,
    CONSTRAINT pedidos_venda_check CHECK (((data_entrega IS NULL) OR (data_entrega >= data_pedido))),
    CONSTRAINT pedidos_venda_status_check CHECK ((status = ANY (ARRAY['aberto'::text, 'faturado'::text, 'entregue'::text, 'cancelado'::text])))
);


--
-- Name: pedidos_venda_id_seq; Type: SEQUENCE; Schema: erp; Owner: -
--

ALTER TABLE erp.pedidos_venda ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME erp.pedidos_venda_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: produtos; Type: TABLE; Schema: erp; Owner: -
--

CREATE TABLE erp.produtos (
    id integer NOT NULL,
    categoria_id integer NOT NULL,
    sku text NOT NULL,
    nome text NOT NULL,
    unidade_medida text DEFAULT 'UN'::text NOT NULL,
    preco_custo numeric(12,2) NOT NULL,
    preco_venda numeric(12,2) NOT NULL,
    estoque_minimo numeric(12,3) DEFAULT 0 NOT NULL,
    data_inativacao date,
    ativo boolean DEFAULT true NOT NULL,
    CONSTRAINT produtos_check CHECK ((((ativo = true) AND (data_inativacao IS NULL)) OR ((ativo = false) AND (data_inativacao IS NOT NULL)))),
    CONSTRAINT produtos_estoque_minimo_check CHECK ((estoque_minimo >= (0)::numeric)),
    CONSTRAINT produtos_preco_custo_check CHECK ((preco_custo >= (0)::numeric)),
    CONSTRAINT produtos_preco_venda_check CHECK ((preco_venda >= (0)::numeric))
);


--
-- Name: produtos_id_seq; Type: SEQUENCE; Schema: erp; Owner: -
--

ALTER TABLE erp.produtos ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME erp.produtos_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: categorias_produto categorias_produto_nome_key; Type: CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.categorias_produto
    ADD CONSTRAINT categorias_produto_nome_key UNIQUE (nome);


--
-- Name: categorias_produto categorias_produto_pkey; Type: CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.categorias_produto
    ADD CONSTRAINT categorias_produto_pkey PRIMARY KEY (id);


--
-- Name: clientes clientes_cpf_cnpj_key; Type: CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.clientes
    ADD CONSTRAINT clientes_cpf_cnpj_key UNIQUE (cpf_cnpj);


--
-- Name: clientes clientes_pkey; Type: CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.clientes
    ADD CONSTRAINT clientes_pkey PRIMARY KEY (id);


--
-- Name: contas_pagar contas_pagar_pkey; Type: CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.contas_pagar
    ADD CONSTRAINT contas_pagar_pkey PRIMARY KEY (id);


--
-- Name: contas_receber contas_receber_pkey; Type: CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.contas_receber
    ADD CONSTRAINT contas_receber_pkey PRIMARY KEY (id);


--
-- Name: departamentos departamentos_centro_custo_key; Type: CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.departamentos
    ADD CONSTRAINT departamentos_centro_custo_key UNIQUE (centro_custo);


--
-- Name: departamentos departamentos_nome_key; Type: CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.departamentos
    ADD CONSTRAINT departamentos_nome_key UNIQUE (nome);


--
-- Name: departamentos departamentos_pkey; Type: CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.departamentos
    ADD CONSTRAINT departamentos_pkey PRIMARY KEY (id);


--
-- Name: formas_pagamento formas_pagamento_nome_key; Type: CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.formas_pagamento
    ADD CONSTRAINT formas_pagamento_nome_key UNIQUE (nome);


--
-- Name: formas_pagamento formas_pagamento_pkey; Type: CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.formas_pagamento
    ADD CONSTRAINT formas_pagamento_pkey PRIMARY KEY (id);


--
-- Name: fornecedores fornecedores_cnpj_key; Type: CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.fornecedores
    ADD CONSTRAINT fornecedores_cnpj_key UNIQUE (cnpj);


--
-- Name: fornecedores fornecedores_pkey; Type: CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.fornecedores
    ADD CONSTRAINT fornecedores_pkey PRIMARY KEY (id);


--
-- Name: funcionarios funcionarios_cpf_key; Type: CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.funcionarios
    ADD CONSTRAINT funcionarios_cpf_key UNIQUE (cpf);


--
-- Name: funcionarios funcionarios_email_key; Type: CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.funcionarios
    ADD CONSTRAINT funcionarios_email_key UNIQUE (email);


--
-- Name: funcionarios funcionarios_pkey; Type: CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.funcionarios
    ADD CONSTRAINT funcionarios_pkey PRIMARY KEY (id);


--
-- Name: itens_pedido_compra itens_pedido_compra_pkey; Type: CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.itens_pedido_compra
    ADD CONSTRAINT itens_pedido_compra_pkey PRIMARY KEY (id);


--
-- Name: itens_pedido_venda itens_pedido_venda_pkey; Type: CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.itens_pedido_venda
    ADD CONSTRAINT itens_pedido_venda_pkey PRIMARY KEY (id);


--
-- Name: movimentos_estoque movimentos_estoque_pkey; Type: CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.movimentos_estoque
    ADD CONSTRAINT movimentos_estoque_pkey PRIMARY KEY (id);


--
-- Name: notas_fiscais notas_fiscais_numero_nf_key; Type: CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.notas_fiscais
    ADD CONSTRAINT notas_fiscais_numero_nf_key UNIQUE (numero_nf);


--
-- Name: notas_fiscais notas_fiscais_pedido_venda_id_key; Type: CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.notas_fiscais
    ADD CONSTRAINT notas_fiscais_pedido_venda_id_key UNIQUE (pedido_venda_id);


--
-- Name: notas_fiscais notas_fiscais_pkey; Type: CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.notas_fiscais
    ADD CONSTRAINT notas_fiscais_pkey PRIMARY KEY (id);


--
-- Name: pedidos_compra pedidos_compra_pkey; Type: CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.pedidos_compra
    ADD CONSTRAINT pedidos_compra_pkey PRIMARY KEY (id);


--
-- Name: pedidos_venda pedidos_venda_pkey; Type: CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.pedidos_venda
    ADD CONSTRAINT pedidos_venda_pkey PRIMARY KEY (id);


--
-- Name: produtos produtos_pkey; Type: CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.produtos
    ADD CONSTRAINT produtos_pkey PRIMARY KEY (id);


--
-- Name: produtos produtos_sku_key; Type: CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.produtos
    ADD CONSTRAINT produtos_sku_key UNIQUE (sku);


--
-- Name: idx_contas_pagar_fornecedor_id; Type: INDEX; Schema: erp; Owner: -
--

CREATE INDEX idx_contas_pagar_fornecedor_id ON erp.contas_pagar USING btree (fornecedor_id);


--
-- Name: idx_contas_pagar_pedido_compra_id; Type: INDEX; Schema: erp; Owner: -
--

CREATE INDEX idx_contas_pagar_pedido_compra_id ON erp.contas_pagar USING btree (pedido_compra_id);


--
-- Name: idx_contas_receber_cliente_id; Type: INDEX; Schema: erp; Owner: -
--

CREATE INDEX idx_contas_receber_cliente_id ON erp.contas_receber USING btree (cliente_id);


--
-- Name: idx_contas_receber_nota_fiscal_id; Type: INDEX; Schema: erp; Owner: -
--

CREATE INDEX idx_contas_receber_nota_fiscal_id ON erp.contas_receber USING btree (nota_fiscal_id);


--
-- Name: idx_funcionarios_departamento_id; Type: INDEX; Schema: erp; Owner: -
--

CREATE INDEX idx_funcionarios_departamento_id ON erp.funcionarios USING btree (departamento_id);


--
-- Name: idx_itens_pedido_compra_pedido_id; Type: INDEX; Schema: erp; Owner: -
--

CREATE INDEX idx_itens_pedido_compra_pedido_id ON erp.itens_pedido_compra USING btree (pedido_compra_id);


--
-- Name: idx_itens_pedido_compra_produto_id; Type: INDEX; Schema: erp; Owner: -
--

CREATE INDEX idx_itens_pedido_compra_produto_id ON erp.itens_pedido_compra USING btree (produto_id);


--
-- Name: idx_itens_pedido_venda_pedido_id; Type: INDEX; Schema: erp; Owner: -
--

CREATE INDEX idx_itens_pedido_venda_pedido_id ON erp.itens_pedido_venda USING btree (pedido_venda_id);


--
-- Name: idx_itens_pedido_venda_produto_id; Type: INDEX; Schema: erp; Owner: -
--

CREATE INDEX idx_itens_pedido_venda_produto_id ON erp.itens_pedido_venda USING btree (produto_id);


--
-- Name: idx_movimentos_estoque_pedido_compra_id; Type: INDEX; Schema: erp; Owner: -
--

CREATE INDEX idx_movimentos_estoque_pedido_compra_id ON erp.movimentos_estoque USING btree (pedido_compra_id);


--
-- Name: idx_movimentos_estoque_pedido_venda_id; Type: INDEX; Schema: erp; Owner: -
--

CREATE INDEX idx_movimentos_estoque_pedido_venda_id ON erp.movimentos_estoque USING btree (pedido_venda_id);


--
-- Name: idx_movimentos_estoque_produto_id; Type: INDEX; Schema: erp; Owner: -
--

CREATE INDEX idx_movimentos_estoque_produto_id ON erp.movimentos_estoque USING btree (produto_id);


--
-- Name: idx_notas_fiscais_pedido_venda_id; Type: INDEX; Schema: erp; Owner: -
--

CREATE INDEX idx_notas_fiscais_pedido_venda_id ON erp.notas_fiscais USING btree (pedido_venda_id);


--
-- Name: idx_pedidos_compra_comprador_id; Type: INDEX; Schema: erp; Owner: -
--

CREATE INDEX idx_pedidos_compra_comprador_id ON erp.pedidos_compra USING btree (comprador_id);


--
-- Name: idx_pedidos_compra_fornecedor_id; Type: INDEX; Schema: erp; Owner: -
--

CREATE INDEX idx_pedidos_compra_fornecedor_id ON erp.pedidos_compra USING btree (fornecedor_id);


--
-- Name: idx_pedidos_venda_cliente_id; Type: INDEX; Schema: erp; Owner: -
--

CREATE INDEX idx_pedidos_venda_cliente_id ON erp.pedidos_venda USING btree (cliente_id);


--
-- Name: idx_pedidos_venda_forma_pagamento_id; Type: INDEX; Schema: erp; Owner: -
--

CREATE INDEX idx_pedidos_venda_forma_pagamento_id ON erp.pedidos_venda USING btree (forma_pagamento_id);


--
-- Name: idx_pedidos_venda_vendedor_id; Type: INDEX; Schema: erp; Owner: -
--

CREATE INDEX idx_pedidos_venda_vendedor_id ON erp.pedidos_venda USING btree (vendedor_id);


--
-- Name: idx_produtos_categoria_id; Type: INDEX; Schema: erp; Owner: -
--

CREATE INDEX idx_produtos_categoria_id ON erp.produtos USING btree (categoria_id);


--
-- Name: contas_pagar contas_pagar_fornecedor_id_fkey; Type: FK CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.contas_pagar
    ADD CONSTRAINT contas_pagar_fornecedor_id_fkey FOREIGN KEY (fornecedor_id) REFERENCES erp.fornecedores(id);


--
-- Name: contas_pagar contas_pagar_pedido_compra_id_fkey; Type: FK CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.contas_pagar
    ADD CONSTRAINT contas_pagar_pedido_compra_id_fkey FOREIGN KEY (pedido_compra_id) REFERENCES erp.pedidos_compra(id);


--
-- Name: contas_receber contas_receber_cliente_id_fkey; Type: FK CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.contas_receber
    ADD CONSTRAINT contas_receber_cliente_id_fkey FOREIGN KEY (cliente_id) REFERENCES erp.clientes(id);


--
-- Name: contas_receber contas_receber_nota_fiscal_id_fkey; Type: FK CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.contas_receber
    ADD CONSTRAINT contas_receber_nota_fiscal_id_fkey FOREIGN KEY (nota_fiscal_id) REFERENCES erp.notas_fiscais(id);


--
-- Name: funcionarios funcionarios_departamento_id_fkey; Type: FK CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.funcionarios
    ADD CONSTRAINT funcionarios_departamento_id_fkey FOREIGN KEY (departamento_id) REFERENCES erp.departamentos(id);


--
-- Name: itens_pedido_compra itens_pedido_compra_pedido_compra_id_fkey; Type: FK CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.itens_pedido_compra
    ADD CONSTRAINT itens_pedido_compra_pedido_compra_id_fkey FOREIGN KEY (pedido_compra_id) REFERENCES erp.pedidos_compra(id);


--
-- Name: itens_pedido_compra itens_pedido_compra_produto_id_fkey; Type: FK CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.itens_pedido_compra
    ADD CONSTRAINT itens_pedido_compra_produto_id_fkey FOREIGN KEY (produto_id) REFERENCES erp.produtos(id);


--
-- Name: itens_pedido_venda itens_pedido_venda_pedido_venda_id_fkey; Type: FK CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.itens_pedido_venda
    ADD CONSTRAINT itens_pedido_venda_pedido_venda_id_fkey FOREIGN KEY (pedido_venda_id) REFERENCES erp.pedidos_venda(id);


--
-- Name: itens_pedido_venda itens_pedido_venda_produto_id_fkey; Type: FK CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.itens_pedido_venda
    ADD CONSTRAINT itens_pedido_venda_produto_id_fkey FOREIGN KEY (produto_id) REFERENCES erp.produtos(id);


--
-- Name: movimentos_estoque movimentos_estoque_pedido_compra_id_fkey; Type: FK CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.movimentos_estoque
    ADD CONSTRAINT movimentos_estoque_pedido_compra_id_fkey FOREIGN KEY (pedido_compra_id) REFERENCES erp.pedidos_compra(id);


--
-- Name: movimentos_estoque movimentos_estoque_pedido_venda_id_fkey; Type: FK CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.movimentos_estoque
    ADD CONSTRAINT movimentos_estoque_pedido_venda_id_fkey FOREIGN KEY (pedido_venda_id) REFERENCES erp.pedidos_venda(id);


--
-- Name: movimentos_estoque movimentos_estoque_produto_id_fkey; Type: FK CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.movimentos_estoque
    ADD CONSTRAINT movimentos_estoque_produto_id_fkey FOREIGN KEY (produto_id) REFERENCES erp.produtos(id);


--
-- Name: notas_fiscais notas_fiscais_pedido_venda_id_fkey; Type: FK CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.notas_fiscais
    ADD CONSTRAINT notas_fiscais_pedido_venda_id_fkey FOREIGN KEY (pedido_venda_id) REFERENCES erp.pedidos_venda(id);


--
-- Name: pedidos_compra pedidos_compra_comprador_id_fkey; Type: FK CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.pedidos_compra
    ADD CONSTRAINT pedidos_compra_comprador_id_fkey FOREIGN KEY (comprador_id) REFERENCES erp.funcionarios(id);


--
-- Name: pedidos_compra pedidos_compra_fornecedor_id_fkey; Type: FK CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.pedidos_compra
    ADD CONSTRAINT pedidos_compra_fornecedor_id_fkey FOREIGN KEY (fornecedor_id) REFERENCES erp.fornecedores(id);


--
-- Name: pedidos_venda pedidos_venda_cliente_id_fkey; Type: FK CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.pedidos_venda
    ADD CONSTRAINT pedidos_venda_cliente_id_fkey FOREIGN KEY (cliente_id) REFERENCES erp.clientes(id);


--
-- Name: pedidos_venda pedidos_venda_forma_pagamento_id_fkey; Type: FK CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.pedidos_venda
    ADD CONSTRAINT pedidos_venda_forma_pagamento_id_fkey FOREIGN KEY (forma_pagamento_id) REFERENCES erp.formas_pagamento(id);


--
-- Name: pedidos_venda pedidos_venda_vendedor_id_fkey; Type: FK CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.pedidos_venda
    ADD CONSTRAINT pedidos_venda_vendedor_id_fkey FOREIGN KEY (vendedor_id) REFERENCES erp.funcionarios(id);


--
-- Name: produtos produtos_categoria_id_fkey; Type: FK CONSTRAINT; Schema: erp; Owner: -
--

ALTER TABLE ONLY erp.produtos
    ADD CONSTRAINT produtos_categoria_id_fkey FOREIGN KEY (categoria_id) REFERENCES erp.categorias_produto(id);


--
-- PostgreSQL database dump complete
--

\unrestrict NJSfmyC53KFhWD3XOV5d3PHnxlNlebyU5WbwwYqjo6tjZoJP5Coo2aasROzManu

