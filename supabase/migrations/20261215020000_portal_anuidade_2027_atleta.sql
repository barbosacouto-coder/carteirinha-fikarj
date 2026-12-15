-- Portal do filiado: situação da anuidade FIKARJ 2027 do próprio atleta.
--
-- Em dia: atletas.anuidade = '2027' ou anuidade FIKARJ 2027 paga e não estornada.
-- Fora de dia: devolve a chave Pix da FIKARJ e o valor pela graduação.
--
-- Valores definidos pela Presidência (14/12/2026):
--   Faixa preta (dan) ........ R$ 150  | árbitro em 3 dos 4 eventos de 2026: R$ 90
--   1º kyu ................... R$ 65   | árbitro ou mesário em 3 dos 4:     R$ 55
--   2º ao 13º kyu ............ R$ 45   | mesário em 3 dos 4:                R$ 35
-- Os eventos são os campeonatos FIKARJ de 2026 com conta_para_desconto.

CREATE OR REPLACE FUNCTION public.portal_anuidade_2027(p_cpf text, p_nasc date)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_cpf text := regexp_replace(coalesce(p_cpf, ''), '\D', '', 'g');
  a record;
  g record;
  v_categoria text;
  v_integral numeric;
  v_reduzido numeric;
  v_funcoes text[];
  v_eventos integer;
  v_atuacoes integer;
  v_em_dia boolean;
BEGIN
  IF length(v_cpf) <> 11 OR p_nasc IS NULL THEN RETURN NULL; END IF;
  IF (SELECT count(*) FROM public.login_tentativas
       WHERE cpf = v_cpf AND em > now() - interval '15 minutes') >= 5 THEN
    RAISE EXCEPTION 'muitas_tentativas';
  END IF;
  SELECT at.id, at.graduacao, at.anuidade INTO a
    FROM public.atletas at WHERE at.cpf = v_cpf AND at.nascimento = p_nasc;
  IF NOT FOUND THEN
    INSERT INTO public.login_tentativas (cpf) VALUES (v_cpf);
    RETURN NULL;
  END IF;

  v_em_dia := a.anuidade = '2027' OR EXISTS (
    SELECT 1 FROM public.pag_cobrancas c
      JOIN public.pag_pagamentos p ON p.cobranca_id = c.id
     WHERE c.atleta_id = a.id AND c.tipo = 'anuidade_fikarj' AND c.ano = 2027
       AND NOT c.cancelada
       AND NOT EXISTS (SELECT 1 FROM public.pag_estornos x
                        WHERE x.pagamento_id = p.id AND x.status = 'aprovado'));
  IF v_em_dia THEN
    RETURN jsonb_build_object('ano', 2027, 'em_dia', true);
  END IF;

  SELECT * INTO g FROM public.pag_grau(a.graduacao);
  IF g.nivel = 'dan' THEN
    v_categoria := 'Faixa preta'; v_integral := 150; v_reduzido := 90;
    v_funcoes := ARRAY['arbitro'];
  ELSIF g.nivel = 'kyu' AND g.numero = 1 THEN
    v_categoria := '1º kyu'; v_integral := 65; v_reduzido := 55;
    v_funcoes := ARRAY['arbitro', 'mesario'];
  ELSIF g.nivel = 'kyu' AND g.numero BETWEEN 2 AND 13 THEN
    v_categoria := '2º ao 13º kyu'; v_integral := 45; v_reduzido := 35;
    v_funcoes := ARRAY['mesario'];
  END IF;

  IF v_categoria IS NULL THEN
    RETURN jsonb_build_object('ano', 2027, 'em_dia', false, 'categoria', NULL,
      'pix_chave', '47669249000158', 'pix_tipo', 'CNPJ',
      'pix_recebedor', 'Federação Interestilos de Karate do Rio de Janeiro (FIKARJ)');
  END IF;

  SELECT count(*), count(*) FILTER (WHERE EXISTS (
           SELECT 1 FROM public.pag_atuacoes t
            WHERE t.evento_id = e.id AND t.atleta_id = a.id
              AND t.funcao = ANY (v_funcoes)))
    INTO v_eventos, v_atuacoes
    FROM public.pag_eventos e
   WHERE e.tipo = 'campeonato' AND e.conta_para_desconto
     AND e.data >= DATE '2026-01-01' AND e.data < DATE '2027-01-01';

  RETURN jsonb_build_object(
    'ano', 2027, 'em_dia', false,
    'categoria', v_categoria,
    'valor_integral', v_integral,
    'desconto', v_atuacoes >= 3,
    'valor', CASE WHEN v_atuacoes >= 3 THEN v_reduzido ELSE v_integral END,
    'eventos', v_eventos, 'atuacoes', v_atuacoes,
    'pix_chave', '47669249000158', 'pix_tipo', 'CNPJ',
    'pix_recebedor', 'Federação Interestilos de Karate do Rio de Janeiro (FIKARJ)');
END;
$function$;

REVOKE ALL ON FUNCTION public.portal_anuidade_2027(text, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.portal_anuidade_2027(text, date) TO anon, authenticated, service_role;
