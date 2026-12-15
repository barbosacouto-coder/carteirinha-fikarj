-- A confirmação compara o lote atual com o confirmado. Corrigir acentos no nome
-- de um atleta (ex.: MARCIO -> MÁRCIO) fazia o lote parecer diferente sem que
-- nenhum pagamento tivesse mudado. A comparação passa a ignorar o nome.
CREATE OR REPLACE FUNCTION public.anuidades_lote_sem_nome(p_lote jsonb)
RETURNS jsonb
LANGUAGE sql
IMMUTABLE
SET search_path TO ''
AS $function$
  SELECT coalesce(jsonb_agg(e - 'nome' ORDER BY (e->>'id')::bigint), '[]'::jsonb)
    FROM jsonb_array_elements(coalesce(p_lote, '[]'::jsonb)) e
$function$;

REVOKE ALL ON FUNCTION public.anuidades_lote_sem_nome(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.anuidades_lote_sem_nome(jsonb) TO authenticated, service_role;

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
  SELECT jsonb_build_object('em', confirmado_em, 'titular', titular,
           'mesmo_lote', public.anuidades_lote_sem_nome(pagamentos) = public.anuidades_lote_sem_nome(lote))
    INTO registro
    FROM fikarj_protocolos.confirmacoes_anuidades
   WHERE ano = p_ano AND entidade = p_entidade;
  RETURN jsonb_build_object('entidade', p_entidade, 'pagamentos', lote, 'confirmacao', registro);
END;
$function$;
