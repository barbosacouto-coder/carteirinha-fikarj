-- Atuação que vale para um período, sem evento cadastrado um a um (27/12/2026). Os dados ficam só no banco.
create table public.painel_atuacoes_gerais (
  atleta_id bigint not null references public.atletas(id) on delete cascade,
  descricao text not null,
  funcao text not null,
  registro text not null,
  primary key (atleta_id, descricao, funcao)
);
alter table public.painel_atuacoes_gerais enable row level security;
revoke all on public.painel_atuacoes_gerais from anon, authenticated;

do $mig$
declare d text; novo text;
begin
  d := pg_get_functiondef('public.painel_mestre_ficha(bigint)'::regprocedure);
  novo := $n$'atuacao', coalesce((select json_agg(json_build_object('evento', x.evento, 'data', x.data, 'funcao', x.funcao, 'registro', x.registro) order by x.data nulls first, x.funcao)
      from (select e.nome as evento, e.data, t.funcao, t.registro
              from (select evento_id, funcao, 'Lançado no portal'::text as registro from public.pag_atuacoes where atleta_id = a.id
                    union all
                    select evento_id, funcao, registro from public.painel_atuacoes where atleta_id = a.id) t
              join public.pag_eventos e on e.id = t.evento_id
            union all
            select g.descricao, null::date, g.funcao, g.registro from public.painel_atuacoes_gerais g where g.atleta_id = a.id) x), '[]'::json),
    $n$;
  if position($k$'atuacao'$k$ in d) = 0 or position($k$'financeiro'$k$ in d) = 0 then raise exception 'ficha inesperada'; end if;
  execute substr(d, 1, position($k$'atuacao'$k$ in d) - 1) || novo || substr(d, position($k$'financeiro'$k$ in d));
end $mig$;
