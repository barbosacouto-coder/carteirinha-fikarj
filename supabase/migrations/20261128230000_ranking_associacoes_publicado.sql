-- Ranking das associações publicado para a carteirinha do atleta (aplicada no Supabase em 28/11/2026).
create table public.ranking_associacoes_publicado (
  sigla text primary key references public.associacoes(sigla) on update cascade on delete cascade,
  pos integer not null check (pos >= 1),
  total numeric not null default 0,
  ouro integer not null default 0,
  prata integer not null default 0,
  bronze integer not null default 0,
  quarto integer not null default 0,
  resultados integer not null default 0,
  atualizado_em date not null,
  publicado_em timestamptz not null default now()
);
alter table public.ranking_associacoes_publicado enable row level security;
create policy "Diretoria consulta ranking das associacoes" on public.ranking_associacoes_publicado
  for select to authenticated using ((select public.is_admin()));

create or replace function public.publicar_ranking_associacoes(lote jsonb, p_atualizado_em date)
returns integer
language plpgsql
security definer
set search_path to ''
as $fn$
declare n integer;
begin
  if not coalesce(public.is_admin(), false) then raise exception 'Acesso restrito'; end if;
  if jsonb_typeof(lote) is distinct from 'array' or jsonb_array_length(lote) = 0 then raise exception 'Lote invalido'; end if;
  if p_atualizado_em is null then raise exception 'Data invalida'; end if;
  if (select count(distinct x.sigla) from jsonb_to_recordset(lote) as x(sigla text)) <> jsonb_array_length(lote)
     or exists (select 1 from jsonb_to_recordset(lote) as x(sigla text) where not exists (select 1 from public.associacoes s where s.sigla = x.sigla)) then
    raise exception 'O lote tem associacoes invalidas ou duplicadas';
  end if;
  delete from public.ranking_associacoes_publicado where true;
  insert into public.ranking_associacoes_publicado (sigla, pos, total, ouro, prata, bronze, quarto, resultados, atualizado_em)
  select x.sigla, x.pos, x.total, x.ouro, x.prata, x.bronze, x.quarto, x.resultados, p_atualizado_em
  from jsonb_to_recordset(lote) as x(sigla text, pos integer, total numeric, ouro integer, prata integer, bronze integer, quarto integer, resultados integer);
  get diagnostics n = row_count;
  return n;
end;
$fn$;
revoke all on function public.publicar_ranking_associacoes(jsonb, date) from public, anon;
grant execute on function public.publicar_ranking_associacoes(jsonb, date) to authenticated;

-- login_atleta passa a devolver a posição da associação do atleta (campos ranking_assoc_entidade_*).
-- Aplicado por substituição no texto da função existente (acrescenta 4 chaves antes de 'foto_url').
do $do$
declare
  d text;
  novo text;
begin
  select pg_get_functiondef(p.oid) into d
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'login_atleta';
  novo := replace(d, $a$'foto_url', a.foto_url,$a$,
    $b$'ranking_assoc_entidade_pos', (select r.pos from public.ranking_associacoes_publicado r where r.sigla = a.associacao),
       'ranking_assoc_entidade_pontos', (select r.total from public.ranking_associacoes_publicado r where r.sigla = a.associacao),
       'ranking_assoc_entidade_total', (select count(*) from public.ranking_associacoes_publicado),
       'ranking_assoc_entidade_em', (select r.atualizado_em from public.ranking_associacoes_publicado r where r.sigla = a.associacao),
       'foto_url', a.foto_url,$b$);
  if novo = d then raise exception 'login_atleta nao foi alterada'; end if;
  execute novo;
end
$do$;
