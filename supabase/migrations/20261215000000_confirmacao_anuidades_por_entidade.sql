-- Confirmação de anuidades pela Presidência: uma confirmação por entidade.
--
-- Até aqui havia uma única confirmação por ano (PRIMARY KEY (ano)) que juntava
-- anuidade FIKARJ e anuidade CNKB num lote só. São cobranças distintas, então
-- cada uma passa a ter a sua confirmação: PRIMARY KEY (ano, entidade).
--
-- A confirmação já existente (2027, 62 pagamentos) é dividida em duas linhas,
-- preservando titular e data da confirmação original.
--
-- Backup da confirmação original, antes da divisão.
CREATE TABLE IF NOT EXISTS fikarj_protocolos.confirmacoes_anuidades_bkp_20261215 AS
  SELECT * FROM fikarj_protocolos.confirmacoes_anuidades;

ALTER TABLE fikarj_protocolos.confirmacoes_anuidades
  ADD COLUMN IF NOT EXISTS entidade text;

ALTER TABLE fikarj_protocolos.confirmacoes_anuidades
  DROP CONSTRAINT IF EXISTS confirmacoes_anuidades_pkey;

-- Divide cada confirmação antiga (entidade nula) em CNKB e FIKARJ.
-- Só cria a linha de uma entidade se ela tinha pagamentos no lote original.
INSERT INTO fikarj_protocolos.confirmacoes_anuidades
  (ano, entidade, titular, confirmado_em, pagamentos)
SELECT c.ano, t.entidade, c.titular, c.confirmado_em, f.lote
  FROM fikarj_protocolos.confirmacoes_anuidades c
 CROSS JOIN (VALUES ('cnkb', 'anuidade_cnkb'), ('fikarj', 'anuidade_fikarj')) AS t(entidade, tipo)
 CROSS JOIN LATERAL (
   SELECT coalesce(jsonb_agg(x.e ORDER BY x.ord), '[]'::jsonb) AS lote
     FROM jsonb_array_elements(c.pagamentos) WITH ORDINALITY AS x(e, ord)
    WHERE x.e ->> 'tipo' = t.tipo
 ) f
 WHERE c.entidade IS NULL
   AND f.lote <> '[]'::jsonb;

DELETE FROM fikarj_protocolos.confirmacoes_anuidades WHERE entidade IS NULL;

ALTER TABLE fikarj_protocolos.confirmacoes_anuidades
  ALTER COLUMN entidade SET NOT NULL,
  ADD CONSTRAINT confirmacoes_anuidades_entidade_check
    CHECK (entidade IN ('cnkb', 'fikarj')),
  ADD CONSTRAINT confirmacoes_anuidades_pkey PRIMARY KEY (ano, entidade);

-- Nova função: confirma uma entidade por vez. Mesma regra de acesso da anterior.
CREATE OR REPLACE FUNCTION public.confirmar_anuidades_presidencia(
  p_ano integer,
  p_entidade text,
  p_revisado jsonb DEFAULT NULL::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_tipo text;
  lote jsonb;
  registro jsonb;
BEGIN
  IF NOT coalesce(public.is_admin(), false)
     OR NOT EXISTS (
       SELECT 1 FROM fikarj_protocolos.assinatura_presidencia
        WHERE titular = auth.uid()
     ) THEN
    RAISE EXCEPTION 'Acesso restrito à Presidência' USING ERRCODE = '42501';
  END IF;
  v_tipo := CASE p_entidade
              WHEN 'cnkb' THEN 'anuidade_cnkb'
              WHEN 'fikarj' THEN 'anuidade_fikarj'
            END;
  IF v_tipo IS NULL THEN
    RAISE EXCEPTION 'Entidade inválida: use fikarj ou cnkb' USING ERRCODE = '22023';
  END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'id', p.id, 'tipo', c.tipo, 'matricula', a.registro,
           'nome', a.nome, 'valor', p.valor, 'data', p.data_pagamento
         ) ORDER BY p.id), '[]')
    INTO lote
    FROM public.pag_pagamentos p
    JOIN public.pag_cobrancas c ON c.id = p.cobranca_id
    JOIN public.atletas a ON a.id = c.atleta_id
   WHERE c.ano = p_ano AND NOT c.cancelada
     AND c.tipo = v_tipo
     AND NOT EXISTS (
       SELECT 1 FROM public.pag_estornos e
        WHERE e.pagamento_id = p.id AND e.status = 'aprovado'
     );
  IF p_revisado IS NOT NULL THEN
    IF lote = '[]' OR lote <> p_revisado THEN
      RAISE EXCEPTION 'O lote mudou. Confira novamente.';
    END IF;
    INSERT INTO fikarj_protocolos.confirmacoes_anuidades (ano, entidade, titular, pagamentos)
    VALUES (p_ano, p_entidade, auth.uid(), lote)
    ON CONFLICT (ano, entidade) DO NOTHING;
  END IF;
  SELECT jsonb_build_object('em', confirmado_em, 'titular', titular, 'mesmo_lote', pagamentos = lote)
    INTO registro
    FROM fikarj_protocolos.confirmacoes_anuidades
   WHERE ano = p_ano AND entidade = p_entidade;
  RETURN jsonb_build_object('entidade', p_entidade, 'pagamentos', lote, 'confirmacao', registro);
END;
$function$;

REVOKE ALL ON FUNCTION public.confirmar_anuidades_presidencia(integer, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirmar_anuidades_presidencia(integer, text, jsonb)
  TO authenticated, service_role;

-- A função antiga (ano, revisado) deixa de confirmar: confirmar só por entidade.
-- Continua listando, para não quebrar uma página antiga aberta.
CREATE OR REPLACE FUNCTION public.confirmar_anuidades_presidencia(
  p_ano integer,
  p_revisado jsonb DEFAULT NULL::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  lote jsonb;
BEGIN
  IF NOT coalesce(public.is_admin(), false)
     OR NOT EXISTS (
       SELECT 1 FROM fikarj_protocolos.assinatura_presidencia
        WHERE titular = auth.uid()
     ) THEN
    RAISE EXCEPTION 'Acesso restrito à Presidência' USING ERRCODE = '42501';
  END IF;
  IF p_revisado IS NOT NULL THEN
    RAISE EXCEPTION 'A confirmação agora é separada: anuidade FIKARJ e anuidade CNKB. Atualize a página.';
  END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'id', p.id, 'tipo', c.tipo, 'matricula', a.registro,
           'nome', a.nome, 'valor', p.valor, 'data', p.data_pagamento
         ) ORDER BY p.id), '[]')
    INTO lote
    FROM public.pag_pagamentos p
    JOIN public.pag_cobrancas c ON c.id = p.cobranca_id
    JOIN public.atletas a ON a.id = c.atleta_id
   WHERE c.ano = p_ano AND NOT c.cancelada
     AND c.tipo IN ('anuidade_fikarj', 'anuidade_cnkb')
     AND NOT EXISTS (
       SELECT 1 FROM public.pag_estornos e
        WHERE e.pagamento_id = p.id AND e.status = 'aprovado'
     );
  RETURN jsonb_build_object('pagamentos', lote, 'confirmacao', NULL);
END;
$function$;

