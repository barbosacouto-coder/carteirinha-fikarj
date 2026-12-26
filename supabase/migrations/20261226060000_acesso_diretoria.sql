-- Acesso da diretoria (pedido do presidente em 26/12/2026): Financeiro e Secretaria,
-- ver e agir, sem a área da Presidência. Exige o código do celular (aal2) também no banco.
ALTER TABLE public.pag_usuarios DROP CONSTRAINT IF EXISTS pag_usuarios_papel_check;
ALTER TABLE public.pag_usuarios ADD CONSTRAINT pag_usuarios_papel_check
  CHECK (papel = ANY (ARRAY['admin'::text, 'consulta'::text, 'diretoria'::text]));

CREATE OR REPLACE FUNCTION public.pag_papel()
 RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
  select case
    when public.is_admin() then 'admin'
    when coalesce(auth.jwt() ->> 'aal', 'aal1') <> 'aal2' then null
    else (select u.papel from public.pag_usuarios u where lower(u.email) = lower(coalesce(auth.jwt()->>'email','')))
  end;
$function$;

CREATE OR REPLACE FUNCTION public.pag_pode_editar()
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$ select coalesce(public.pag_papel() in ('admin','diretoria'), false); $function$;

CREATE OR REPLACE FUNCTION public.pag_pode_ler()
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$ select coalesce(public.pag_papel() in ('admin','consulta','diretoria'), false); $function$;

-- Secretaria: cursos, seminários, encontros, competições e inscrições.
CREATE OR REPLACE FUNCTION public.portal_secretaria_pode()
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$ select coalesce(public.is_admin(), false) or coalesce(public.pag_papel() = 'diretoria', false); $function$;
REVOKE ALL ON FUNCTION public.portal_secretaria_pode() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.portal_secretaria_pode() TO authenticated;

DROP POLICY IF EXISTS portal_eventos_secretaria ON public.portal_eventos;
CREATE POLICY portal_eventos_secretaria ON public.portal_eventos FOR ALL TO authenticated
  USING ((SELECT public.portal_secretaria_pode())) WITH CHECK ((SELECT public.portal_secretaria_pode()));
DROP POLICY IF EXISTS portal_inscricoes_secretaria ON public.portal_inscricoes;
CREATE POLICY portal_inscricoes_secretaria ON public.portal_inscricoes FOR ALL TO authenticated
  USING ((SELECT public.portal_secretaria_pode())) WITH CHECK ((SELECT public.portal_secretaria_pode()));

-- Carine Aparecida Amaral Azevedo de Souza (e-mail informado pelo presidente).
INSERT INTO public.pag_usuarios (email, nome, papel)
VALUES ('carineas79@gmail.com', 'Carine Aparecida Amaral Azevedo de Souza', 'diretoria')
ON CONFLICT (email) DO UPDATE SET papel = 'diretoria', nome = EXCLUDED.nome;

-- Conta de login sem senha: ela cria a senha em "Esqueci minha senha" no admin.
DO $$
DECLARE v_id uuid := gen_random_uuid();
BEGIN
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE lower(email) = 'carineas79@gmail.com') THEN
    INSERT INTO auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token,
      email_change_token_new, email_change, email_change_token_current, phone_change, phone_change_token,
      reauthentication_token)
    VALUES ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated',
      'carineas79@gmail.com', '', now(), '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
      now(), now(), '', '', '', '', '', '', '', '');
    INSERT INTO auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    VALUES (v_id::text, v_id, jsonb_build_object('sub', v_id::text, 'email', 'carineas79@gmail.com',
      'email_verified', true, 'phone_verified', false), 'email', NULL, now(), now());
  END IF;
END $$;
