-- Segunda verificação (TOTP) no admin e na Central.
-- Diz à tela de entrada se a conta logada tem acesso a algum painel, sem depender do nível
-- de verificação (aal). A tela usa isso para pedir o código do celular antes de abrir o painel.
-- Só informa o tipo de acesso da própria conta; não devolve dados de ninguém.
create or replace function public.painel_acesso_tipo()
returns text
language sql
stable
security definer
set search_path to ''
as $$
  select case
    when exists (select 1 from public.admins a
                 where lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', ''))) then 'admin'
    when exists (select 1 from public.central_dono d where d.user_id = (select auth.uid())) then 'dono'
    when exists (select 1 from public.pag_usuarios u
                 where lower(u.email) = lower(coalesce(auth.jwt() ->> 'email', ''))) then 'financeiro'
    else null
  end;
$$;

revoke all on function public.painel_acesso_tipo() from public, anon;
grant execute on function public.painel_acesso_tipo() to authenticated;
