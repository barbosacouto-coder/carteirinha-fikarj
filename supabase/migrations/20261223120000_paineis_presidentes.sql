-- Painéis para presidentes de associação (23/12/2026).
-- Guarda painéis HTML que só presidentes (lista public.presidentes_associacao) abrem
-- pela Área do presidente na carteirinha, confirmando CPF + nascimento
-- (mesmo limite de 5 tentativas/15 min do login). Primeiro painel: Competições 2027.
create table if not exists public.paineis_presidentes (
  slug text primary key,
  titulo text not null,
  html text not null,
  atualizado_em timestamptz not null default now()
);
alter table public.paineis_presidentes enable row level security;
revoke all on public.paineis_presidentes from anon, authenticated;

create or replace function public.presidente_confere(p_cpf text, p_nasc date)
returns text
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_cpf text := regexp_replace(coalesce(p_cpf, ''), '\D', '', 'g');
  v_sigla text;
  v_erros int;
begin
  if length(v_cpf) <> 11 or p_nasc is null then return null; end if;
  select count(*) into v_erros from public.login_tentativas where cpf = v_cpf and em > now() - interval '15 minutes';
  if v_erros >= 5 then raise exception 'muitas_tentativas'; end if;
  select p.sigla into v_sigla
    from public.presidentes_associacao p join public.atletas a on a.registro = p.registro
   where a.cpf = v_cpf and a.nascimento = p_nasc
   limit 1;
  if v_sigla is null then insert into public.login_tentativas (cpf) values (v_cpf); end if;
  return v_sigla;
end;
$function$;
revoke all on function public.presidente_confere(text, date) from public, anon, authenticated;

create or replace function public.presidente_paineis(p_cpf text, p_nasc date)
returns json
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if public.presidente_confere(p_cpf, p_nasc) is null then return null; end if;
  return coalesce((select json_agg(json_build_object('slug', slug, 'titulo', titulo, 'atualizado_em', atualizado_em) order by titulo)
                     from public.paineis_presidentes), '[]'::json);
end;
$function$;
revoke all on function public.presidente_paineis(text, date) from public;
grant execute on function public.presidente_paineis(text, date) to anon, authenticated;

create or replace function public.presidente_painel_html(p_cpf text, p_nasc date, p_slug text)
returns text
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if public.presidente_confere(p_cpf, p_nasc) is null then return null; end if;
  return (select html from public.paineis_presidentes where slug = p_slug);
end;
$function$;
revoke all on function public.presidente_painel_html(text, date, text) from public;
grant execute on function public.presidente_painel_html(text, date, text) to anon, authenticated;

-- Só o dono da Central grava ou troca um painel dos presidentes (pela Central, logado).
create or replace function public.central_salvar_painel_presidentes(p_slug text, p_titulo text, p_html text)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if not public.is_central_dono() then raise exception 'sem_permissao'; end if;
  if coalesce(p_slug, '') = '' or coalesce(p_html, '') = '' then raise exception 'dados_invalidos'; end if;
  insert into public.paineis_presidentes (slug, titulo, html, atualizado_em)
  values (p_slug, p_titulo, p_html, now())
  on conflict (slug) do update set titulo = excluded.titulo, html = excluded.html, atualizado_em = now();
end;
$function$;
revoke all on function public.central_salvar_painel_presidentes(text, text, text) from public, anon;
grant execute on function public.central_salvar_painel_presidentes(text, text, text) to authenticated;
