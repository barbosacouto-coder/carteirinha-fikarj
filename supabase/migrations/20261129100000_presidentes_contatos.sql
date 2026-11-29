-- Contatos (WhatsApp e e-mail) dos presidentes das associacoes filiadas (lista oficial de 14/10/2026).
-- Os dados ficam numa tabela fechada; a interface so os acessa pelas funcoes abaixo, restritas a administradores.
-- A lista de presidentes vem de public.presidentes_associacao (sem associacoes convidadas).

CREATE TABLE public.presidentes_contatos (
  sigla text PRIMARY KEY
    REFERENCES public.associacoes (sigla) ON UPDATE CASCADE ON DELETE CASCADE,
  telefone text CHECK (telefone IS NULL OR telefone ~ '^55[0-9]{10,11}$'),
  email text CHECK (
    email IS NULL OR (char_length(email) <= 160 AND email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')
  ),
  atualizado_em timestamptz NOT NULL DEFAULT clock_timestamp(),
  atualizado_por uuid
);

ALTER TABLE public.presidentes_contatos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.presidentes_contatos FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.presidentes_contatos_listar()
RETURNS TABLE (
  sigla text,
  associacao text,
  presidente text,
  registro integer,
  telefone text,
  email text,
  atualizado_em timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT COALESCE(public.is_admin(), false) THEN
    RAISE EXCEPTION 'Acesso negado' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
    SELECT pa.sigla, a.nome, t.nome, pa.registro, c.telefone, c.email, c.atualizado_em
      FROM public.presidentes_associacao AS pa
      JOIN public.associacoes AS a ON a.sigla = pa.sigla
      LEFT JOIN public.atletas AS t ON t.registro = pa.registro
      LEFT JOIN public.presidentes_contatos AS c ON c.sigla = pa.sigla
     ORDER BY a.nome, pa.sigla;
END;
$function$;

CREATE OR REPLACE FUNCTION public.presidentes_contatos_salvar(
  p_sigla text,
  p_telefone text,
  p_email text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_tel text := regexp_replace(COALESCE(p_telefone, ''), '[^0-9]', '', 'g');
  v_email text := NULLIF(btrim(COALESCE(p_email, '')), '');
BEGIN
  IF v_uid IS NULL OR NOT COALESCE(public.is_admin(), false) THEN
    RAISE EXCEPTION 'Acesso negado' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.presidentes_associacao AS pa WHERE pa.sigla = p_sigla) THEN
    RAISE EXCEPTION 'Associacao fora da lista oficial' USING ERRCODE = '22023';
  END IF;

  IF v_tel = '' THEN
    v_tel := NULL;
  ELSIF v_tel ~ '^[0-9]{10,11}$' THEN
    v_tel := '55' || v_tel;
  ELSIF v_tel !~ '^55[0-9]{10,11}$' THEN
    RAISE EXCEPTION 'Telefone invalido' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.presidentes_contatos AS c (sigla, telefone, email, atualizado_em, atualizado_por)
  VALUES (p_sigla, v_tel, v_email, clock_timestamp(), v_uid)
  ON CONFLICT (sigla) DO UPDATE
    SET telefone = EXCLUDED.telefone,
        email = EXCLUDED.email,
        atualizado_em = EXCLUDED.atualizado_em,
        atualizado_por = EXCLUDED.atualizado_por;
END;
$function$;

REVOKE ALL ON FUNCTION public.presidentes_contatos_listar() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.presidentes_contatos_salvar(text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.presidentes_contatos_listar() TO authenticated;
GRANT EXECUTE ON FUNCTION public.presidentes_contatos_salvar(text, text, text) TO authenticated;
