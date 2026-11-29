-- Área do presidente na carteirinha: dados da PRÓPRIA associação (29/11/2026).
-- O presidente (lista public.presidentes_associacao, a mesma da aba Presidentes do admin)
-- confirma CPF + nascimento (mesmo limite de 5 tentativas/15 min do login) e recebe:
--   filiados[]  -> registro, nome, graduação e situação da anuidade de cada filiado da associação
--   curso[]     -> andamento no Curso de Formação de Faixas Pretas dos alunos da associação
--   curso_totais-> totais publicados (aulas obrigatórias, avaliações, tarefas)
-- Nunca devolve CPF, nascimento, telefone, endereço ou foto.
create or replace function public.presidente_painel_associacao(p_cpf text, p_nasc date)
returns json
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
   where a.cpf = v_cpf and a.nascimento = p_nasc;
  if v_sigla is null then insert into public.login_tentativas (cpf) values (v_cpf); return null; end if;

  return json_build_object(
    'sigla', v_sigla,
    'nome_associacao', (select nome from public.associacoes where sigla = v_sigla),
    'filiados', coalesce((
      select json_agg(json_build_object(
               'registro', a.registro, 'nome', a.nome, 'graduacao', a.graduacao, 'anuidade', a.anuidade,
               'situacao', case when a.anuidade = '2027' then 'em_dia_2027'
                                when a.anuidade = '2026' then 'renovar_2027'
                                else 'inativo' end)
             order by a.nome)
        from public.atletas a
       where a.associacao = v_sigla and a.registro is not null), '[]'::json),
    'curso_totais', json_build_object(
      'aulas', (select count(*) from public.curso_aulas where publicado and obrigatoria),
      'avaliacoes', (select count(*) from public.curso_avaliacoes where publicado),
      'tarefas', (select count(*) from public.curso_tarefas where publicado)),
    'curso', coalesce((
      select json_agg(json_build_object(
               'nome', c.nome_completo, 'faixa', c.faixa,
               'aulas', (select count(distinct pr.aula_id) from public.curso_progresso pr
                           join public.curso_aulas au on au.id = pr.aula_id and au.publicado and au.obrigatoria
                          where pr.aluno_id = c.id and pr.assistida),
               'avaliacoes', (select count(*) from public.curso_avaliacoes av
                               where av.publicado and exists (
                                 select 1 from public.curso_notas n
                                  where n.aluno_id = c.id and n.avaliacao_id = av.id and n.nota >= av.nota_minima_aprovacao)),
               'tarefas', (select count(distinct s.tarefa_id) from public.curso_submissoes s
                             join public.curso_tarefas t on t.id = s.tarefa_id and t.publicado
                            where s.aluno_id = c.id and s.status = 'aprovado'),
               'tarefas_enviadas', (select count(distinct s.tarefa_id) from public.curso_submissoes s
                                      join public.curso_tarefas t on t.id = s.tarefa_id and t.publicado
                                     where s.aluno_id = c.id),
               'concluido', exists (select 1 from public.curso_certificados ce where ce.aluno_id = c.id and ce.status = 'concluido'))
             order by c.nome_completo)
        from public.curso_perfis c
       where c.associacao = v_sigla and c.role = 'aluno' and c.ativo), '[]'::json)
  );
end;
$function$;

revoke all on function public.presidente_painel_associacao(text, date) from public;
grant execute on function public.presidente_painel_associacao(text, date) to anon, authenticated;
