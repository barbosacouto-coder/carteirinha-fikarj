-- Painel Mestre (27/12/2026), etapa 1: ficha única do atleta, só para o administrador (is_admin, com 2º fator).
-- Só acrescenta tabelas e funções; não altera dados existentes.
create table public.painel_nomes (
  nome_normalizado text primary key,
  atleta_id bigint references public.atletas(id) on delete cascade, -- nulo = não é filiado
  definido_em timestamptz not null default now()
);
create table public.painel_acessos (
  id bigint generated always as identity primary key,
  quem text not null,
  atleta_id bigint not null,
  quando timestamptz not null default now()
);
alter table public.painel_nomes enable row level security;
alter table public.painel_acessos enable row level security;
revoke all on public.painel_nomes, public.painel_acessos from anon, authenticated;

create function public.painel_norm(t text) returns text
language sql immutable set search_path to '' as $$
  select translate(lower(btrim(regexp_replace(coalesce(t, ''), '\s+', ' ', 'g'))),
    'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ', 'aaaaaeeeeiiiiooooouuuucnaaaaaeeeeiiiiooooouuuucn')
$$;

-- Uma linha por pessoa em cada resultado do histórico mais recente. "EQUIPE X (A, B, C)" conta para cada integrante.
create function public.painel_resultados()
returns table (nome text, nome_norm text, ev text, ck text, col int, equipe boolean, origem text, atleta_id bigint)
language sql stable security definer set search_path to '' as $$
  with h as (select dados from public.ranking_historico_fikarj order by criado_em desc limit 1),
  r as (select e, coalesce(e->>'atl', '') as atl from h, lateral jsonb_array_elements(h.dados->'resultados') e),
  p as (
    select e, btrim(m) as nome, atl ~* '^\s*equipe\M.*\(.*\)' as equipe
    from r, lateral unnest(case when atl ~* '^\s*equipe\M.*\(.*\)'
                                then string_to_array(substring(atl from '\((.*)\)'), ',')
                                else array[atl] end) m
  ),
  unicos as (select public.painel_norm(a.nome) n, min(a.id) id from public.atletas a group by 1 having count(*) = 1)
  select p.nome, public.painel_norm(p.nome), p.e->>'ev', p.e->>'ck', (p.e->>'col')::int, p.equipe, p.e->>'or_',
         case when n.nome_normalizado is not null then n.atleta_id else u.id end
  from p
  left join public.painel_nomes n on n.nome_normalizado = public.painel_norm(p.nome)
  left join unicos u on u.n = public.painel_norm(p.nome)
  where p.nome <> ''
$$;

create function public.painel_mestre_lista() returns json
language plpgsql stable security definer set search_path to '' as $$
begin
  if not public.is_admin() then raise exception 'sem_permissao'; end if;
  return coalesce((select json_agg(json_build_object('id', a.id, 'registro', a.registro, 'nome', a.nome,
    'associacao', a.associacao, 'graduacao', a.graduacao, 'anuidade', a.anuidade) order by a.nome)
    from public.atletas a), '[]'::json);
end $$;

create function public.painel_mestre_ficha(p_atleta bigint) returns json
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
        'pagamentos', coalesce((select json_agg(json_build_object('valor', p.valor, 'data', p.data_pagamento, 'forma', p.forma,
            'comprovante', p.comprovante_path, 'a_confirmar', p.valor_a_confirmar) order by p.data_pagamento)
          from public.pag_pagamentos p where p.cobranca_id = c.id), '[]'::json)) order by c.ano desc, c.criado_em desc)
      from public.pag_cobrancas c where c.atleta_id = a.id), '[]'::json),
    'documentos', json_build_object(
      'autorizacoes', coalesce((select json_agg(json_build_object('autoriza', i.autoriza, 'em', i.respondido_em,
          'ate', i.valido_ate, 'responsavel', i.responsavel_nome) order by i.respondido_em desc)
        from public.autorizacoes_imagem i where i.atleta_id = a.id), '[]'::json),
      'diplomas', coalesce((select json_agg(json_build_object('tipo', d.tipo, 'graduacao', d.graduacao,
          'registro', d.registro_status, 'emissao', d.emissao_status, 'entrega', d.entrega_status) order by d.criado_em)
        from public.diplomas_cnkb d where d.atleta_id = a.id), '[]'::json)));
end $$;

-- Nomes de resultados ainda sem atleta (ficam de fora os marcados como NÃO-FILIADA ou STI na origem).
create function public.painel_nomes_pendentes() returns json
language plpgsql stable security definer set search_path to '' as $$
begin
  if not public.is_admin() then raise exception 'sem_permissao'; end if;
  return coalesce((select json_agg(x order by x.origem, x.nome) from (
    select min(r.nome) as nome, min(r.origem) as origem, count(*) as resultados
    from public.painel_resultados() r
    where r.atleta_id is null and coalesce(r.origem, '') not in ('NÃO-FILIADA', 'STI')
      and not exists (select 1 from public.painel_nomes n where n.nome_normalizado = r.nome_norm)
    group by r.nome_norm) x), '[]'::json);
end $$;

create function public.painel_nome_definir(p_nome text, p_atleta bigint) returns void
language plpgsql security definer set search_path to '' as $$
begin
  if not public.is_admin() then raise exception 'sem_permissao'; end if;
  insert into public.painel_nomes (nome_normalizado, atleta_id) values (public.painel_norm(p_nome), p_atleta)
  on conflict (nome_normalizado) do update set atleta_id = excluded.atleta_id, definido_em = now();
end $$;

revoke all on function public.painel_resultados() from public, anon, authenticated;
revoke all on function public.painel_mestre_lista(), public.painel_mestre_ficha(bigint),
  public.painel_nomes_pendentes(), public.painel_nome_definir(text, bigint) from public, anon;
grant execute on function public.painel_mestre_lista(), public.painel_mestre_ficha(bigint),
  public.painel_nomes_pendentes(), public.painel_nome_definir(text, bigint) to authenticated;
