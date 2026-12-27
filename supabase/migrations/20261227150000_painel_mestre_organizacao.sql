-- Organizador, direção e apoio de evento na ficha (27/12/2026). Tabela própria: pag_atuacoes alimenta
-- o desconto de anuidade e só aceita árbitro e mesário, por isso não é alterada. Os dados (nomes)
-- ficam só no banco, nunca neste repositório público.
create table public.painel_atuacoes (
  evento_id bigint not null references public.pag_eventos(id) on delete cascade,
  atleta_id bigint not null references public.atletas(id) on delete cascade,
  funcao text not null,
  registro text not null,
  fonte text not null default '',
  primary key (evento_id, atleta_id, funcao)
);
alter table public.painel_atuacoes enable row level security;
revoke all on public.painel_atuacoes from anon, authenticated;

create or replace function public.painel_mestre_ficha(p_atleta bigint) returns json
language plpgsql security definer set search_path to '' as $$
declare a public.atletas; v_cpf text;
begin
  if not public.is_admin() then raise exception 'sem_permissao'; end if;
  select * into a from public.atletas where id = p_atleta;
  if not found then return null; end if;
  v_cpf := regexp_replace(coalesce(a.cpf, ''), '\D', '', 'g');
  insert into public.painel_acessos (quem, atleta_id) values (coalesce(auth.jwt() ->> 'email', '?'), a.id);
  return json_build_object(
    'resumo', json_build_object('registro', a.registro, 'nome', a.nome, 'associacao', a.associacao,
      'associacao_nome', (select s.nome from public.associacoes s where s.sigla = a.associacao),
      'graduacao', a.graduacao, 'anuidade', a.anuidade, 'anuidade_cnkb', a.anuidade_cnkb, 'cargo', a.cargo,
      'presidente_de', (select p.sigla from public.presidentes_associacao p where p.registro = a.registro limit 1),
      'ranking', json_build_object('atualizado_em', a.ranking_atualizado_em, 'geral', a.ranking_pos_geral,
        'geral_misto', a.ranking_pos, 'associacao', a.ranking_pos_assoc, 'associacao_misto', a.ranking_pos_assoc_geral,
        'sessenta', a.ranking_pos_60, 'pontos', a.ranking_pontos, 'ouro', a.ranking_ouro, 'prata', a.ranking_prata,
        'bronze', a.ranking_bronze, 'quarto', a.ranking_quarto)),
    'pessoal', json_build_object('cpf', a.cpf, 'nascimento', a.nascimento, 'sexo', a.sexo, 'estilo', a.estilo,
      'cnkb', a.cnkb, 'data_exame', a.data_exame, 'foto', a.foto_url),
    'competicoes', json_build_object(
      'k4', coalesce((select h.dados->'k4' from public.ranking_historico_fikarj h order by h.criado_em desc limit 1), '{}'::jsonb),
      'catsExtra', coalesce((select h.dados->'catsExtra' from public.ranking_historico_fikarj h order by h.criado_em desc limit 1), '[]'::jsonb),
      'resultados', coalesce((select json_agg(json_build_object('ev', r.ev, 'ck', r.ck, 'col', r.col, 'equipe', r.equipe))
        from public.painel_resultados() r where r.atleta_id = a.id), '[]'::json),
      'inscricoes', coalesce((select json_agg(json_build_object('titulo', e.titulo, 'data', e.data, 'tipo', e.tipo,
          'modalidade', i.modalidade, 'pago', i.pago) order by e.data)
        from public.portal_inscricoes i join public.portal_eventos e on e.id = i.evento_id where i.atleta_id = a.id), '[]'::json)),
    'cursos', json_build_object('alunos', coalesce((select json_agg(json_build_object(
        'faixa', c.faixa, 'ativo', c.ativo, 'em_exame', c.em_exame,
        'avaliacoes', coalesce((select json_agg(json_build_object('titulo', v.titulo, 'nota', n.nota, 'minima', v.nota_minima_aprovacao) order by v.titulo)
          from public.curso_notas n join public.curso_avaliacoes v on v.id = n.avaliacao_id where n.aluno_id = c.id), '[]'::json),
        'trabalhos', coalesce((select json_agg(json_build_object('titulo', t.titulo, 'nota', s.nota, 'status', s.status,
            'parecer', s.parecer_pdf_path) order by s.enviado_em)
          from public.curso_submissoes s join public.curso_tarefas t on t.id = s.tarefa_id where s.aluno_id = c.id), '[]'::json),
        'certificado', (select json_build_object('status', ce.status, 'codigo', ce.codigo_verificacao, 'emitido_em', ce.emitido_em)
          from public.curso_certificados ce where ce.aluno_id = c.id order by ce.criado_em desc limit 1)))
      from public.curso_perfis c
      where v_cpf <> '' and regexp_replace(coalesce(c.cpf, ''), '\D', '', 'g') = v_cpf), '[]'::json)),
    'atuacao', coalesce((select json_agg(json_build_object('evento', e.nome, 'data', e.data, 'funcao', t.funcao, 'registro', t.registro) order by e.data, t.funcao)
      from (select evento_id, funcao, 'Lançado no portal'::text as registro from public.pag_atuacoes where atleta_id = a.id
            union all
            select evento_id, funcao, registro from public.painel_atuacoes where atleta_id = a.id) t
      join public.pag_eventos e on e.id = t.evento_id), '[]'::json),
    'financeiro', coalesce((select json_agg(json_build_object('descricao', c.descricao, 'tipo', c.tipo, 'ano', c.ano,
        'valor', c.valor_final, 'vencimento', c.vencimento, 'cancelada', c.cancelada,
        'situacao', (select v.status from public.pag_v_cobrancas v where v.id = c.id),
        'saldo', (select v.saldo from public.pag_v_cobrancas v where v.id = c.id),
        'pagamentos', coalesce((select json_agg(json_build_object('valor', p.valor, 'data', p.data_pagamento, 'forma', p.forma,
            'comprovante', p.comprovante_path, 'a_confirmar', p.valor_a_confirmar,
            'estornado', (select sum(x.valor) from public.pag_estornos x where x.pagamento_id = p.id and x.status = 'aprovado')) order by p.data_pagamento)
          from public.pag_pagamentos p where p.cobranca_id = c.id), '[]'::json)) order by c.ano desc, c.criado_em desc)
      from public.pag_cobrancas c where c.atleta_id = a.id), '[]'::json),
    'documentos', json_build_object(
      'autorizacoes', coalesce((select json_agg(json_build_object('autoriza', i.autoriza, 'em', (i.respondido_em at time zone 'America/Sao_Paulo')::date,
          'ate', (i.valido_ate at time zone 'America/Sao_Paulo')::date, 'responsavel', i.responsavel_nome) order by i.respondido_em desc)
        from public.autorizacoes_imagem i where i.atleta_id = a.id), '[]'::json),
      'diplomas', coalesce((select json_agg(json_build_object('tipo', d.tipo, 'graduacao', d.graduacao,
          'registro', d.registro_status, 'emissao', d.emissao_status, 'entrega', d.entrega_status) order by d.criado_em)
        from public.diplomas_cnkb d where d.atleta_id = a.id), '[]'::json)));
end $$;
