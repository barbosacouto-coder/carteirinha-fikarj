create table fikarj_protocolos.exames_revisoes (
  anterior jsonb not null, resultado text not null, documento text not null,
  responsavel uuid not null, registrado_em timestamptz not null default clock_timestamp()
);
alter table fikarj_protocolos.exames_revisoes enable row level security;
revoke all on fikarj_protocolos.exames_revisoes from public, anon, authenticated;

create function public.exames_painel() returns setof jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null or not coalesce(public.is_admin(),false) then
    raise exception 'Acesso negado' using errcode='42501';
  end if;
  return query
    select jsonb_build_object('registro',g.registro,'id',g.atleta_id,'nome',a.nome,
      'associacao',a.associacao,'exame',g.exame,'anterior',g.anterior,'nova',g.graduacao,
      'estado',g.estado,'atual',a.graduacao,'data_atual',a.data_exame,
      'cadastro_ok',a.graduacao is not distinct from g.anterior and a.data_exame is not distinct from g.exame_anterior,
      'confirmado',r.confirmado_em is not null,'documento',r.evidencia,
      'opcoes',case when g.estado='pendente' then (select jsonb_agg(distinct b.graduacao order by b.graduacao) from public.atletas b where b.graduacao is not null) end)
    from fikarj_protocolos.graduacoes_programadas g
    join public.atletas a on a.id=g.atleta_id and a.registro=g.registro
    left join fikarj_protocolos.graduacoes_resultados_confirmados r on (r.registro,r.atleta_id,r.exame,r.graduacao)=(g.registro,g.atleta_id,g.exame,g.graduacao)
    where g.estado in ('pendente','revisao')
    order by g.exame,a.associacao,a.nome;
end; $$;

create function public.exames_resolver(p_linha jsonb,p_resultado text,p_documento text)
returns text language plpgsql security definer set search_path='' as $$
declare
  g fikarj_protocolos.graduacoes_programadas%rowtype;
  a public.atletas%rowtype;
  v jsonb;
  d date := (statement_timestamp() at time zone 'America/Sao_Paulo')::date;
begin
  if auth.uid() is null or not coalesce(public.is_admin(),false) then
    raise exception 'Acesso negado' using errcode='42501';
  end if;
  if length(trim(coalesce(p_documento,''))) not between 3 and 1000 then
    raise exception 'Informe o documento comprobatório.';
  end if;
  select * into a from public.atletas where registro=(p_linha->>'registro')::int for update;
  select * into g from fikarj_protocolos.graduacoes_programadas where registro=a.registro for update;
  select x into v from public.exames_painel() x where x->>'registro'=p_linha->>'registro';
  if v is null or v is distinct from p_linha or g.exame is null or g.exame>d
     or exists(select from public.atletas_removidos where registro=g.registro) then
    raise exception 'Dados alterados ou exame indisponível. Atualize a lista.';
  end if;
  if nullif(trim(p_resultado),'') is null then raise exception 'Informe a graduação.'; end if;
  insert into fikarj_protocolos.exames_revisoes(anterior,resultado,documento,responsavel)
    values(v,p_resultado,trim(p_documento),auth.uid());
  if g.estado='pendente' and not (v->>'confirmado')::boolean then
    if not (v->>'cadastro_ok')::boolean or p_resultado=a.graduacao
       or not exists(select from public.atletas where graduacao=p_resultado) then
      raise exception 'Confira o cadastro e escolha uma graduação válida.';
    end if;
    update fikarj_protocolos.graduacoes_programadas set graduacao=p_resultado where registro=g.registro;
    return 'Agendamento corrigido. Confira e confirme os aprovados.';
  end if;
  if g.estado<>'revisao' or not (v->>'confirmado')::boolean
     or a.data_exame is distinct from g.exame or p_resultado is distinct from a.graduacao then
    raise exception 'Só é possível conciliar com a graduação vigente na mesma data de exame.';
  end if;
  if p_resultado is distinct from g.graduacao then
    insert into fikarj_protocolos.graduacoes_resultados_confirmados
      (registro,atleta_id,exame,graduacao,evidencia,homologado_por)
      values(g.registro,g.atleta_id,g.exame,p_resultado,trim(p_documento),auth.uid())
      on conflict (registro,atleta_id,exame,graduacao) do nothing;
  end if;
  update fikarj_protocolos.graduacoes_programadas set graduacao=p_resultado,
    estado='aplicado',aplicado_em=clock_timestamp() where registro=g.registro;
  return 'Revisão encerrada. Graduação e data do cadastro preservadas.';
end; $$;
revoke all on function public.exames_painel(),public.exames_resolver(jsonb,text,text) from public,anon;
grant execute on function public.exames_painel(),public.exames_resolver(jsonb,text,text) to authenticated;
notify pgrst,'reload schema';
