-- Anuidade 2027 paga pela carteirinha, com comprovante, para a FIKARJ e a CNKB.
-- Valores: Tabela Oficial de Custas FIKARJ 2027 (revisão de 24/12/2026):
--   FIKARJ faixa preta R$ 150, 1º Kyu R$ 75, 10º ao 2º Kyu R$ 55 (até 28/02/2027).
--   CNKB (só faixas pretas, segue a tabela da Confederação): R$ 170 até 15/12/2026,
--   R$ 200 até 15/01/2027 e R$ 220 depois.
-- Uma só tabela de valores (pag_tabela_anuidade_2027) para a carteirinha, o Financeiro
-- (pag_calcular_anuidade) e o Controle de anuidades do admin.

-- 1) Tabela única de valores da anuidade 2027.
CREATE OR REPLACE FUNCTION public.pag_tabela_anuidade_2027()
RETURNS TABLE (ano integer, tipo text, categoria text, valor numeric, valido_ate date)
LANGUAGE sql IMMUTABLE SET search_path TO '' AS $$
  VALUES
    (2027, 'anuidade_fikarj', 'preta',    150::numeric, DATE '2027-02-28'),
    (2027, 'anuidade_fikarj', '1kyu',      75::numeric, DATE '2027-02-28'),
    (2027, 'anuidade_fikarj', 'kyu_10_2',  55::numeric, DATE '2027-02-28'),
    (2027, 'anuidade_cnkb',   'preta',    170::numeric, DATE '2026-12-15'),
    (2027, 'anuidade_cnkb',   'preta',    200::numeric, DATE '2027-01-15'),
    (2027, 'anuidade_cnkb',   'preta',    220::numeric, NULL::date)
$$;
REVOKE ALL ON FUNCTION public.pag_tabela_anuidade_2027() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.pag_tabela_anuidade_2027() TO authenticated, service_role;

-- Valor vigente na data: a primeira faixa que ainda vale; depois da última, vale a última.
CREATE OR REPLACE FUNCTION public._pag_valor_tabela_2027(p_tipo text, p_categoria text, p_data date)
RETURNS numeric LANGUAGE sql IMMUTABLE SET search_path TO '' AS $$
  SELECT t.valor FROM public.pag_tabela_anuidade_2027() t
   WHERE t.tipo = p_tipo AND t.categoria = p_categoria
   ORDER BY (t.valido_ate IS NULL OR t.valido_ate >= p_data) DESC,
            CASE WHEN t.valido_ate IS NULL OR t.valido_ate >= p_data THEN coalesce(t.valido_ate, DATE '9999-12-31') END ASC,
            coalesce(t.valido_ate, DATE '9999-12-31') DESC
   LIMIT 1
$$;
REVOKE ALL ON FUNCTION public._pag_valor_tabela_2027(text, text, date) FROM PUBLIC;

-- 2) O Financeiro passa a ler a mesma tabela (os valores são os mesmos de antes).
CREATE OR REPLACE FUNCTION public.pag_calcular_anuidade(p_atleta bigint, p_tipo text, p_ano integer, p_data date, OUT categoria text, OUT valor_bruto numeric, OUT desconto_pct numeric, OUT desconto_motivo text, OUT valor_final numeric, OUT vencimento date)
 RETURNS record
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE
  d record;
BEGIN
  categoria := public.pag_categoria_anuidade(
    (SELECT graduacao FROM public.atletas WHERE id = p_atleta)
  );
  IF categoria IS NULL THEN
    RAISE EXCEPTION 'Graduação do atleta % não reconhecida', p_atleta;
  END IF;
  IF p_tipo = 'anuidade_cnkb' AND categoria <> 'preta' THEN
    RAISE EXCEPTION 'Anuidade CNKB é só para faixas pretas';
  END IF;

  desconto_pct := 0;
  IF p_ano = 2027 AND p_data >= DATE '2026-12-01'
      AND p_tipo IN ('anuidade_fikarj', 'anuidade_cnkb') THEN
    valor_bruto := public._pag_valor_tabela_2027(p_tipo, categoria, p_data);
    IF p_tipo = 'anuidade_cnkb' THEN
      vencimento := DATE '2027-03-31';
    ELSE
      vencimento := DATE '2027-02-28';
      SELECT a.valor INTO valor_final
        FROM public.pag_descontos_autorizados_2027 a
       WHERE a.atleta_id = p_atleta AND a.categoria = pag_calcular_anuidade.categoria
         AND p_data >= a.final_data;
      IF FOUND THEN
        desconto_motivo := 'Desconto de arbitragem ou mesa autorizado pela Presidência';
        desconto_pct := (valor_bruto - valor_final) * 100 / valor_bruto;
        RETURN;
      END IF;
    END IF;
  ELSE
    SELECT t.valor INTO valor_bruto
      FROM public.pag_tabela_valores t
     WHERE t.ano = p_ano AND t.tipo = p_tipo
       AND t.categoria = pag_calcular_anuidade.categoria
     ORDER BY (t.valido_ate >= p_data) DESC,
       CASE WHEN t.valido_ate >= p_data THEN t.valido_ate END ASC,
       t.valido_ate DESC
     LIMIT 1;

    SELECT max(t.valido_ate) INTO vencimento
      FROM public.pag_tabela_valores t
     WHERE t.ano = p_ano AND t.tipo = p_tipo
       AND t.categoria = pag_calcular_anuidade.categoria;

    IF p_tipo = 'anuidade_fikarj' AND valor_bruto IS NOT NULL THEN
      SELECT x.pct, x.motivo INTO d FROM public.pag_desconto(p_atleta, p_ano) x;
      desconto_pct := d.pct;
      desconto_motivo := d.motivo;
    END IF;
  END IF;

  IF valor_bruto IS NULL THEN
    RAISE EXCEPTION 'Sem valor cadastrado para % % %', p_tipo, categoria, p_ano;
  END IF;
  valor_final := round(valor_bruto * (1 - desconto_pct / 100), 2);
END;
$function$;

-- 3) Comprovantes enviados pelo atleta.
CREATE TABLE IF NOT EXISTS public.portal_anuidade_envios (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  atleta_id bigint NOT NULL REFERENCES public.atletas(id) ON DELETE CASCADE,
  ano integer NOT NULL DEFAULT 2027 CHECK (ano = 2027),
  tipo text NOT NULL CHECK (tipo IN ('anuidade_fikarj', 'anuidade_cnkb')),
  valor numeric(10,2) NOT NULL CHECK (valor > 0),
  comprovante_path text NOT NULL,
  enviado_em timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'confirmado', 'recusado')),
  motivo text,
  revisado_por uuid,
  revisado_em timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS portal_anuidade_envios_um_pendente
  ON public.portal_anuidade_envios (atleta_id, ano, tipo) WHERE status = 'pendente';
CREATE INDEX IF NOT EXISTS portal_anuidade_envios_status ON public.portal_anuidade_envios (status, enviado_em);
ALTER TABLE public.portal_anuidade_envios ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS portal_anuidade_envios_ler ON public.portal_anuidade_envios;
CREATE POLICY portal_anuidade_envios_ler ON public.portal_anuidade_envios
  FOR SELECT TO authenticated USING (coalesce(public.pag_pode_ler(), false));
REVOKE ALL ON public.portal_anuidade_envios FROM anon;
GRANT SELECT ON public.portal_anuidade_envios TO authenticated;

-- 4) Situação de uma anuidade para o atleta.
CREATE OR REPLACE FUNCTION public._portal_anuidade_item(p_atleta bigint, p_tipo text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE
  a record;
  v_cat text;
  v_em_dia boolean;
  v_valor numeric;
  v_motivo text;
  e record;
  v_hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  SELECT at.id, at.graduacao, at.anuidade, at.anuidade_cnkb INTO a FROM public.atletas at WHERE at.id = p_atleta;
  IF NOT FOUND THEN RETURN NULL; END IF;
  v_cat := public.pag_categoria_anuidade(a.graduacao);
  IF p_tipo = 'anuidade_cnkb' AND v_cat IS DISTINCT FROM 'preta' THEN RETURN NULL; END IF;

  v_em_dia := EXISTS (
      SELECT 1 FROM public.pag_cobrancas c
        JOIN public.pag_pagamentos p ON p.cobranca_id = c.id
       WHERE c.atleta_id = a.id AND c.tipo = p_tipo AND c.ano = 2027 AND NOT c.cancelada
         AND NOT EXISTS (SELECT 1 FROM public.pag_estornos x WHERE x.pagamento_id = p.id AND x.status = 'aprovado'))
    OR EXISTS (
      SELECT 1 FROM public.pag_processos_registro_2027 pr
        JOIN public.pag_cobrancas c ON c.id = pr.cobranca_id
       WHERE c.atleta_id = a.id AND NOT c.cancelada AND pr.tipo <> 'diploma_dangai'
         AND (p_tipo = 'anuidade_fikarj' OR pr.cnkb_valor > 0));
  IF p_tipo = 'anuidade_fikarj' THEN
    v_em_dia := v_em_dia OR btrim(coalesce(a.anuidade, '')) = '2027';
  ELSE
    v_em_dia := v_em_dia OR btrim(coalesce(a.anuidade_cnkb, '')) = '2027'
      OR EXISTS (SELECT 1 FROM public.pag_cnkb_operacoes_2027 o
                  WHERE o.atleta_id = a.id AND o.ano = 2027 AND o.cancelada_em IS NULL);
  END IF;

  IF NOT v_em_dia AND v_cat IS NOT NULL THEN
    BEGIN
      SELECT c.valor_final, c.desconto_motivo INTO v_valor, v_motivo
        FROM public.pag_calcular_anuidade(a.id, p_tipo, 2027, greatest(v_hoje, DATE '2026-12-01')) c;
    EXCEPTION WHEN OTHERS THEN v_valor := NULL; v_motivo := NULL;
    END;
  END IF;

  SELECT x.status, x.enviado_em, x.motivo, x.valor INTO e
    FROM public.portal_anuidade_envios x
   WHERE x.atleta_id = a.id AND x.tipo = p_tipo AND x.ano = 2027
   ORDER BY x.enviado_em DESC LIMIT 1;

  RETURN jsonb_build_object(
    'tipo', p_tipo,
    'em_dia', v_em_dia,
    'valor', v_valor,
    'desconto_motivo', v_motivo,
    'envio', CASE WHEN e.status IS NULL OR v_em_dia THEN NULL ELSE jsonb_build_object(
      'status', e.status, 'enviado_em', e.enviado_em, 'motivo', e.motivo, 'valor', e.valor) END);
END $$;
REVOKE ALL ON FUNCTION public._portal_anuidade_item(bigint, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public._portal_anuidade_item(bigint, text) TO service_role;

-- 5) A carteirinha pergunta a situação (CPF + nascimento). Mantém as chaves antigas.
CREATE OR REPLACE FUNCTION public.portal_anuidade_2027(p_cpf text, p_nasc date)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE
  v_id bigint;
  v_grad text;
  v_cat text;
  f jsonb;
  k jsonb;
BEGIN
  v_id := public._atleta_confere(p_cpf, p_nasc);
  IF v_id IS NULL THEN RETURN NULL; END IF;
  SELECT graduacao INTO v_grad FROM public.atletas WHERE id = v_id;
  v_cat := public.pag_categoria_anuidade(v_grad);
  f := public._portal_anuidade_item(v_id, 'anuidade_fikarj');
  k := public._portal_anuidade_item(v_id, 'anuidade_cnkb');
  RETURN jsonb_build_object(
    'ano', 2027,
    'em_dia', coalesce((f->>'em_dia')::boolean, false),
    'categoria', CASE v_cat WHEN 'preta' THEN 'Faixa preta' WHEN '1kyu' THEN '1º Kyu'
                            WHEN 'kyu_10_2' THEN '10º ao 2º Kyu' END,
    'valor', f->'valor',
    'fikarj', f,
    'cnkb', k,
    'pix_chave', '47669249000158', 'pix_tipo', 'CNPJ',
    'pix_recebedor', 'Federação Interestilos de Karate do Rio de Janeiro (FIKARJ)');
END $$;
REVOKE ALL ON FUNCTION public.portal_anuidade_2027(text, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.portal_anuidade_2027(text, date) TO anon, authenticated, service_role;

-- 6) A Presidência confirma: lança no Financeiro e marca a anuidade em dia.
CREATE OR REPLACE FUNCTION public.pag_anuidade_envio_confirmar(p_envio bigint, p_data date DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE
  e record;
  v_nome text;
  v_data date;
  v_hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  IF auth.uid() IS NULL OR NOT coalesce(public.pag_pode_editar(), false) THEN
    RAISE EXCEPTION 'Sem permissão' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO e FROM public.portal_anuidade_envios WHERE id = p_envio FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Comprovante não encontrado'; END IF;
  IF e.status <> 'pendente' THEN RAISE EXCEPTION 'Este comprovante já foi conferido'; END IF;
  v_data := coalesce(p_data, (e.enviado_em AT TIME ZONE 'America/Sao_Paulo')::date);
  IF v_data > v_hoje OR v_data < DATE '2026-12-01' THEN
    RAISE EXCEPTION 'A data do pagamento deve ser entre 01/12/2026 e hoje';
  END IF;
  IF coalesce((public._portal_anuidade_item(e.atleta_id, e.tipo)->>'em_dia')::boolean, false) THEN
    RAISE EXCEPTION 'Esta anuidade já está em dia no portal. Use Recusar e informe que já estava paga.';
  END IF;
  SELECT nome INTO v_nome FROM public.atletas WHERE id = e.atleta_id;

  IF e.tipo = 'anuidade_fikarj' THEN
    PERFORM public.pag_lancar_anuidade(e.atleta_id, 'anuidade_fikarj', 2027, v_data, e.valor,
      'pix', e.comprovante_path, 'Comprovante enviado pela carteirinha');
    UPDATE public.atletas SET anuidade = '2027' WHERE id = e.atleta_id;
  ELSE
    PERFORM public.pag_cnkb_registrar_2027(e.atleta_id, 'intermediado', v_data, e.valor, 'pix',
      coalesce(v_nome, 'Atleta'), e.comprovante_path, true);
    UPDATE public.atletas SET anuidade_cnkb = '2027' WHERE id = e.atleta_id;
  END IF;

  UPDATE public.portal_anuidade_envios
     SET status = 'confirmado', motivo = NULL, revisado_por = auth.uid(), revisado_em = now()
   WHERE id = e.id;
  RETURN jsonb_build_object('ok', true, 'tipo', e.tipo, 'valor', e.valor, 'data', v_data);
END $$;
REVOKE ALL ON FUNCTION public.pag_anuidade_envio_confirmar(bigint, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.pag_anuidade_envio_confirmar(bigint, date) TO authenticated;

CREATE OR REPLACE FUNCTION public.pag_anuidade_envio_recusar(p_envio bigint, p_motivo text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT coalesce(public.pag_pode_editar(), false) THEN
    RAISE EXCEPTION 'Sem permissão' USING ERRCODE = '42501';
  END IF;
  IF length(btrim(coalesce(p_motivo, ''))) < 3 THEN RAISE EXCEPTION 'Escreva o motivo da recusa'; END IF;
  UPDATE public.portal_anuidade_envios
     SET status = 'recusado', motivo = left(btrim(p_motivo), 300), revisado_por = auth.uid(), revisado_em = now()
   WHERE id = p_envio AND status = 'pendente';
  IF NOT FOUND THEN RAISE EXCEPTION 'Este comprovante já foi conferido'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.pag_anuidade_envio_recusar(bigint, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.pag_anuidade_envio_recusar(bigint, text) TO authenticated;
