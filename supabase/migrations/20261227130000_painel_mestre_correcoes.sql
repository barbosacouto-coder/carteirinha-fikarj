-- Correções da revisão independente (27/12/2026). Só mexe no que a própria etapa 1 criou.
drop function public.painel_resultados();
drop function public.painel_nome_definir(text, bigint);
alter table public.painel_nomes add column origem text not null default '';
alter table public.painel_nomes drop constraint painel_nomes_pkey;
alter table public.painel_nomes add primary key (nome_normalizado, origem);

create function public.painel_chave_assoc(t text) returns text language sql immutable set search_path to '' as $$
  select case upper(btrim(coalesce(t, ''))) when 'AKATZUKI' then 'AKATSUKI' else upper(btrim(coalesce(t, ''))) end
$$;

-- Mesma regra do ranking publicado: nome e associação precisam bater; integrante de equipe casa por
-- primeiro + último nome dentro da associação; resultado inativo (st) não conta.
create function public.painel_resultados()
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
  q as (select p.*, public.painel_norm(p.nome) as n from p where p.nome <> ''),
  a as (select id, public.painel_norm(nome) as n, public.painel_chave_assoc(associacao) as assoc from public.atletas)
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
    'atuacao', coalesce((select json_agg(json_build_object('evento', e.nome, 'data', e.data, 'funcao', t.funcao) order by e.data)
      from public.pag_atuacoes t join public.pag_eventos e on e.id = t.evento_id where t.atleta_id = a.id), '[]'::json),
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

create or replace function public.painel_nomes_pendentes() returns json
language plpgsql stable security definer set search_path to '' as $$
begin
  if not public.is_admin() then raise exception 'sem_permissao'; end if;
  return coalesce((select json_agg(x order by x.origem, x.nome) from (
    select min(r.nome) as nome, r.origem, count(*) as resultados
    from public.painel_resultados() r
    where r.atleta_id is null
      -- quem não é filiado só aparece se o nome existir no cadastro
      and (r.origem <> 'NÃO-FILIADA' and (r.origem = 'STI' or exists (select 1 from public.associacoes s where public.painel_chave_assoc(s.sigla) = r.origem))
           or exists (select 1 from public.atletas a where public.painel_norm(a.nome) = r.nome_norm))
      and not exists (select 1 from public.painel_nomes n where n.nome_normalizado = r.nome_norm and n.origem = r.origem)
    group by r.nome_norm, r.origem) x), '[]'::json);
end $$;

create function public.painel_nome_definir(p_nome text, p_origem text, p_atleta bigint) returns void
language plpgsql security definer set search_path to '' as $$
begin
  if not public.is_admin() then raise exception 'sem_permissao'; end if;
  insert into public.painel_nomes (nome_normalizado, origem, atleta_id) values (public.painel_norm(p_nome), coalesce(p_origem, ''), p_atleta)
  on conflict (nome_normalizado, origem) do update set atleta_id = excluded.atleta_id, definido_em = now();
end $$;

create function public.painel_nomes_decisoes() returns json
language plpgsql stable security definer set search_path to '' as $$
begin
  if not public.is_admin() then raise exception 'sem_permissao'; end if;
  return coalesce((select json_agg(json_build_object('nome', n.nome_normalizado, 'origem', n.origem, 'atleta', a.nome, 'registro', a.registro) order by n.definido_em desc)
    from public.painel_nomes n left join public.atletas a on a.id = n.atleta_id), '[]'::json);
end $$;

create function public.painel_nome_desfazer(p_nome text, p_origem text) returns void
language plpgsql security definer set search_path to '' as $$
begin
  if not public.is_admin() then raise exception 'sem_permissao'; end if;
  delete from public.painel_nomes where nome_normalizado = p_nome and origem = p_origem;
end $$;

revoke all on function public.painel_resultados(), public.painel_chave_assoc(text) from public, anon, authenticated;
revoke all on function public.painel_nome_definir(text, text, bigint), public.painel_nomes_decisoes(),
  public.painel_nome_desfazer(text, text) from public, anon;
grant execute on function public.painel_nome_definir(text, text, bigint), public.painel_nomes_decisoes(),
  public.painel_nome_desfazer(text, text) to authenticated;
