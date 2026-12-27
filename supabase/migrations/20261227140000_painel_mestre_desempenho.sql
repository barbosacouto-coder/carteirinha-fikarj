-- Cada nome do cadastro é normalizado uma única vez por consulta (antes, uma vez por resultado).
create or replace function public.painel_resultados()
returns table (nome text, nome_norm text, ev text, ck text, col int, equipe boolean, origem text, atleta_id bigint)
language sql stable security definer set search_path to '' as $$
  with h as (select dados from public.ranking_historico_fikarj order by criado_em desc limit 1),
  r as (select e, coalesce(e->>'atl', '') as atl, public.painel_chave_assoc(e->>'eq') as eq
        from h, lateral jsonb_array_elements(h.dados->'resultados') e
        where coalesce(e->>'st', '') in ('', 'A')),
  p as (
    select e, btrim(m) as nome, atl ~* '^\s*equipe\M.*\(.*\)' as equipe,
      case when eq in ('AFCDF', 'KOBAYASHI', 'SEI') then public.painel_chave_assoc(e->>'or_') else eq end as origem
    from r, lateral unnest(case when atl ~* '^\s*equipe\M.*\(.*\)'
                                then string_to_array(substring(atl from '\((.*)\)'), ',')
                                else array[atl] end) m
  ),
  q as materialized (select p.*, public.painel_norm(p.nome) as n from p where p.nome <> ''),
  a as materialized (select id, public.painel_norm(nome) as n, public.painel_chave_assoc(associacao) as assoc from public.atletas)
  select q.nome, q.n, q.e->>'ev', q.e->>'ck', (q.e->>'col')::int, q.equipe, q.origem,
         case when d.nome_normalizado is not null then d.atleta_id else c.id end
  from q
  left join public.painel_nomes d on d.nome_normalizado = q.n and d.origem = q.origem
  left join lateral (
    select min(a.id) as id from a
    where (case when q.origem = 'STI' and q.e->>'ev' = 'tca' then a.assoc in ('GKDK', 'KGK') else a.assoc = q.origem end)
      and (case when q.equipe then split_part(a.n, ' ', 1) = split_part(q.n, ' ', 1)
                               and regexp_replace(a.n, '^.* ', '') = regexp_replace(q.n, '^.* ', '')
                else a.n = q.n end)
    having count(*) = 1
  ) c on true
$$;

