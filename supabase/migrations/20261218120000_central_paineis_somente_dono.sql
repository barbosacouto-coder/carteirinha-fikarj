-- Central de Painéis: ferramenta pessoal. Só a conta cadastrada em central_dono
-- lê, envia, substitui ou apaga os painéis (antes: qualquer public.is_admin()).
-- A matrícula do dono (user_id) é inserida direto no banco, fora do repositório público.

create table if not exists public.central_dono (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.central_dono enable row level security;
revoke all on public.central_dono from anon, authenticated;

create or replace function public.is_central_dono()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.central_dono where user_id = (select auth.uid()));
$$;
revoke all on function public.is_central_dono() from public, anon;
grant execute on function public.is_central_dono() to authenticated;

drop policy if exists central_paineis_admin_select on storage.objects;
create policy central_paineis_admin_select on storage.objects for select to authenticated
using (bucket_id = 'central-paineis' and (select public.is_central_dono()));

drop policy if exists central_paineis_admin_insert on storage.objects;
create policy central_paineis_admin_insert on storage.objects for insert to authenticated
with check (bucket_id = 'central-paineis' and (select public.is_central_dono()));

drop policy if exists central_paineis_admin_update on storage.objects;
create policy central_paineis_admin_update on storage.objects for update to authenticated
using (bucket_id = 'central-paineis' and (select public.is_central_dono()))
with check (bucket_id = 'central-paineis' and (select public.is_central_dono()));

drop policy if exists central_paineis_admin_delete on storage.objects;
create policy central_paineis_admin_delete on storage.objects for delete to authenticated
using (bucket_id = 'central-paineis' and (select public.is_central_dono()));
