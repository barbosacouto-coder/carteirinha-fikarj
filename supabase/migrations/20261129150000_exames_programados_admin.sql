-- Exames programados no admin (29/11/2026).
-- O cadastro central agenda trocas de faixa (fikarj_protocolos.graduacoes_programadas), mas a troca só é
-- aplicada depois que a Presidência confirma o resultado (aprovados + documento). Até aqui essa confirmação
-- não tinha tela; estas funções a expõem ao painel, restritas a administradores logados.

create or replace function public.exames_programados_listar()
returns table (
  registro integer, nome text, associacao text, exame date,
  anterior text, nova text, estado text, cadastro_ok boolean, confirmado boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if auth.uid() is null or not coalesce(public.is_admin(), false) then
    raise exception 'Acesso negado' using errcode = '42501';
  end if;
  return query
    select g.registro, a.nome, a.associacao, g.exame, g.anterior, g.graduacao, g.estado,
           (a.graduacao is not distinct from g.anterior and a.data_exame is not distinct from g.exame_anterior),
           exists (select 1 from fikarj_protocolos.graduacoes_resultados_confirmados r
                    where (r.registro, r.atleta_id, r.exame, r.graduacao) = (g.registro, g.atleta_id, g.exame, g.graduacao))
      from fikarj_protocolos.graduacoes_programadas g
      join public.atletas a on a.id = g.atleta_id
     where g.estado in ('pendente', 'revisao')
     order by g.exame, a.associacao, a.nome;
end;
$function$;

-- Confirma os aprovados de um exame (com o documento que comprova) e aplica as novas faixas na hora.
-- Quem não for marcado continua agendado, sem troca.
create or replace function public.exames_confirmar_aprovados(p_exame date, p_registros integer[], p_evidencia text)
returns json
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_hoje date := (statement_timestamp() at time zone 'America/Sao_Paulo')::date;
  v_reg integer;
  g fikarj_protocolos.graduacoes_programadas%rowtype;
  v_conf integer := 0;
  v_apl integer;
begin
  if v_uid is null or not coalesce(public.is_admin(), false) then
    raise exception 'Acesso negado' using errcode = '42501';
  end if;
  if p_exame is null or p_exame > v_hoje then
    raise exception 'O resultado só pode ser confirmado a partir da data do exame.' using errcode = '22023';
  end if;
  if coalesce(array_length(p_registros, 1), 0) = 0 then
    raise exception 'Marque ao menos um atleta aprovado.' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p_evidencia, ''))) < 3 then
    raise exception 'Informe o documento que comprova o resultado (ex.: ata do exame).' using errcode = '22023';
  end if;

  foreach v_reg in array p_registros loop
    select * into g from fikarj_protocolos.graduacoes_programadas
     where registro = v_reg and exame = p_exame and estado = 'pendente';
    if not found then
      raise exception 'O registro % não está agendado (pendente) para o exame de %.', v_reg, to_char(p_exame, 'DD/MM/YYYY')
        using errcode = '22023';
    end if;
    if not exists (select 1 from fikarj_protocolos.graduacoes_resultados_confirmados r
                    where (r.registro, r.atleta_id, r.exame, r.graduacao) = (g.registro, g.atleta_id, g.exame, g.graduacao)) then
      perform fikarj_protocolos.confirmar_resultado_graduacao(v_reg, p_exame, g.graduacao, p_evidencia, v_uid);
      v_conf := v_conf + 1;
    end if;
  end loop;

  v_apl := fikarj_protocolos.aplicar_graduacoes(v_hoje);

  return json_build_object(
    'confirmados', v_conf,
    'aplicados', v_apl,
    'em_revisao', (select count(*) from fikarj_protocolos.graduacoes_programadas where exame = p_exame and estado = 'revisao')
  );
end;
$function$;

revoke all on function public.exames_programados_listar() from public, anon;
revoke all on function public.exames_confirmar_aprovados(date, integer[], text) from public, anon;
grant execute on function public.exames_programados_listar() to authenticated;
grant execute on function public.exames_confirmar_aprovados(date, integer[], text) to authenticated;
