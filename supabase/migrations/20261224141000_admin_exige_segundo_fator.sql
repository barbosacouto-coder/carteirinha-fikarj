-- Trava do banco: funções e dados de administrador só funcionam para sessões que
-- passaram pela segunda verificação (código do celular, nível aal2).
-- Senha sozinha (aal1) deixa de abrir dados do admin e da Central.
-- Para desfazer: recriar as duas funções sem a condição do "aal".
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path to ''
as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
     and exists (select 1 from public.admins a
                 where lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;

create or replace function public.is_central_dono()
returns boolean
language sql
stable
security definer
set search_path to ''
as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
     and exists (select 1 from public.central_dono where user_id = (select auth.uid()));
$$;
