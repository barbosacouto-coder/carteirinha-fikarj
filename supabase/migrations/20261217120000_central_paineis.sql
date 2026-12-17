-- Central de Painéis: área privada para os painéis HTML da federação.
-- Só administradores (public.is_admin()) leem, enviam, substituem ou apagam.
-- O site (GitHub Pages) é público; por isso os painéis ficam aqui, e não no repositório.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('central-paineis', 'central-paineis', false, 31457280, array['text/html', 'application/json'])
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists central_paineis_admin_select on storage.objects;
create policy central_paineis_admin_select
on storage.objects for select to authenticated
using (bucket_id = 'central-paineis' and (select public.is_admin()));

drop policy if exists central_paineis_admin_insert on storage.objects;
create policy central_paineis_admin_insert
on storage.objects for insert to authenticated
with check (bucket_id = 'central-paineis' and (select public.is_admin()));

drop policy if exists central_paineis_admin_update on storage.objects;
create policy central_paineis_admin_update
on storage.objects for update to authenticated
using (bucket_id = 'central-paineis' and (select public.is_admin()))
with check (bucket_id = 'central-paineis' and (select public.is_admin()));

drop policy if exists central_paineis_admin_delete on storage.objects;
create policy central_paineis_admin_delete
on storage.objects for delete to authenticated
using (bucket_id = 'central-paineis' and (select public.is_admin()));
