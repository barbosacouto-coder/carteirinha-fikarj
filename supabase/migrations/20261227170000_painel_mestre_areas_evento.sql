-- Número de áreas (kotos) por evento, mostrado junto do nome na aba Atuação (27/12/2026).
create table public.painel_eventos_info (
  evento_id bigint primary key references public.pag_eventos(id) on delete cascade,
  areas int not null check (areas > 0)
);
alter table public.painel_eventos_info enable row level security;
revoke all on public.painel_eventos_info from anon, authenticated;

do $mig$
declare d text; alvo text := 'select e.nome as evento';
begin
  d := pg_get_functiondef('public.painel_mestre_ficha(bigint)'::regprocedure);
  if position(alvo in d) = 0 then raise exception 'ficha inesperada'; end if;
  execute replace(d, alvo, $n$select e.nome || coalesce((select ' (' || i.areas || ' kotos)' from public.painel_eventos_info i where i.evento_id = e.id), '') as evento$n$);
end $mig$;
