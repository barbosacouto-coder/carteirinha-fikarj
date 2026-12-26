-- Melhores do Ano: cada presidente de associação indica, pela Área do presidente do portal,
-- o atleta destaque da própria associação (uma indicação por associação e temporada,
-- editável até o prazo do edital). A Presidência vê a lista no admin.

create table if not exists public.portal_destaques (
  id bigserial primary key,
  temporada text not null,
  sigla text not null,
  atleta_id bigint not null references public.atletas(id) on delete cascade,
  motivo text check (motivo is null or char_length(motivo) <= 500),
  indicado_por bigint references public.atletas(id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (temporada, sigla)
);
create index if not exists portal_destaques_atleta_idx on public.portal_destaques (atleta_id);
create index if not exists portal_destaques_indicado_por_idx on public.portal_destaques (indicado_por);

alter table public.portal_destaques enable row level security;
drop policy if exists portal_destaques_admin on public.portal_destaques;
create policy portal_destaques_admin on public.portal_destaques for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
revoke all on public.portal_destaques from anon;

-- Temporada e prazo do edital dos Melhores do Ano 2026 (inscrições até 16/01/2027).
-- Para uma nova temporada, troque só esta função.
create or replace function public._destaque_config()
returns table (temporada text, prazo date)
language sql immutable set search_path to '' as $$
  select '2026'::text, date '2027-01-16'
$$;
revoke all on function public._destaque_config() from public, anon, authenticated;

-- O que o presidente vê: a indicação atual e os atletas da associação que pode escolher
-- (anuidade 2026 ou 2027 em dia, a mesma regra do ranking).
create or replace function public.presidente_destaque(p_cpf text, p_nasc date)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_sigla text;
  c record;
begin
  v_sigla := public.presidente_confere(p_cpf, p_nasc);
  if v_sigla is null then return null; end if;
  select * into c from public._destaque_config();
  return jsonb_build_object(
    'sigla', v_sigla,
    'nome_associacao', (select nome from public.associacoes where sigla = v_sigla),
    'temporada', c.temporada,
    'prazo', c.prazo,
    'aberto', (now() at time zone 'America/Sao_Paulo')::date <= c.prazo,
    'indicacao', (
      select jsonb_build_object('registro', a.registro, 'nome', a.nome, 'graduacao', a.graduacao,
               'motivo', d.motivo, 'atualizado_em', d.atualizado_em)
        from public.portal_destaques d join public.atletas a on a.id = d.atleta_id
       where d.temporada = c.temporada and d.sigla = v_sigla),
    'atletas', coalesce((
      select jsonb_agg(jsonb_build_object(
               'registro', a.registro, 'nome', a.nome, 'graduacao', a.graduacao, 'sexo', a.sexo,
               'pontos', coalesce(a.ranking_pontos, 0), 'pos_assoc', a.ranking_pos_assoc_geral,
               'ouro', coalesce(a.ranking_ouro, 0), 'prata', coalesce(a.ranking_prata, 0), 'bronze', coalesce(a.ranking_bronze, 0))
             order by coalesce(a.ranking_pontos, 0) desc, a.nome)
        from public.atletas a
       where a.associacao = v_sigla and a.registro is not null
         and btrim(coalesce(a.anuidade, '')) in ('2026', '2027')), '[]'::jsonb));
end $$;

-- Indica (ou troca) o destaque da associação. p_registro nulo retira a indicação.
create or replace function public.presidente_destaque_indicar(p_cpf text, p_nasc date, p_registro integer, p_motivo text default null)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_sigla text;
  c record;
  v_atleta bigint;
  v_presidente bigint;
  v_motivo text := nullif(btrim(coalesce(p_motivo, '')), '');
begin
  v_sigla := public.presidente_confere(p_cpf, p_nasc);
  if v_sigla is null then return jsonb_build_object('ok', false, 'erro', 'Não foi possível confirmar seus dados. Saia e entre de novo.'); end if;
  select * into c from public._destaque_config();
  if (now() at time zone 'America/Sao_Paulo')::date > c.prazo then
    return jsonb_build_object('ok', false, 'erro', 'O prazo para indicar o atleta destaque terminou em ' || to_char(c.prazo, 'DD/MM/YYYY') || '. Fale com a FIKARJ.');
  end if;
  if p_registro is null then
    delete from public.portal_destaques where temporada = c.temporada and sigla = v_sigla;
    return jsonb_build_object('ok', true, 'retirada', true);
  end if;
  if v_motivo is not null and char_length(v_motivo) > 500 then
    return jsonb_build_object('ok', false, 'erro', 'O motivo pode ter no máximo 500 caracteres.');
  end if;
  select a.id into v_atleta from public.atletas a
   where a.registro = p_registro and a.associacao = v_sigla
     and btrim(coalesce(a.anuidade, '')) in ('2026', '2027')
   limit 1;
  if v_atleta is null then
    return jsonb_build_object('ok', false, 'erro', 'Escolha um atleta da sua associação com a anuidade em dia.');
  end if;
  select a.id into v_presidente from public.atletas a
   where a.cpf = regexp_replace(coalesce(p_cpf, ''), '\D', '', 'g') and a.nascimento = p_nasc limit 1;
  insert into public.portal_destaques (temporada, sigla, atleta_id, motivo, indicado_por)
  values (c.temporada, v_sigla, v_atleta, v_motivo, v_presidente)
  on conflict (temporada, sigla) do update
     set atleta_id = excluded.atleta_id, motivo = excluded.motivo,
         indicado_por = excluded.indicado_por, atualizado_em = now();
  return jsonb_build_object('ok', true);
end $$;

-- Lista do admin: todas as associações com presidente, indicadas ou não.
create or replace function public.admin_destaques()
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare c record;
begin
  if not public.is_admin() then raise exception 'sem_permissao'; end if;
  select * into c from public._destaque_config();
  return jsonb_build_object(
    'temporada', c.temporada, 'prazo', c.prazo,
    'associacoes', coalesce((
      select jsonb_agg(jsonb_build_object(
               'sigla', p.sigla, 'associacao', s.nome, 'presidente', pa.nome,
               'registro', a.registro, 'atleta', a.nome, 'graduacao', a.graduacao, 'sexo', a.sexo,
               'pontos', a.ranking_pontos, 'pos_assoc', a.ranking_pos_assoc_geral, 'anuidade', a.anuidade,
               'motivo', d.motivo, 'indicado_por', ip.nome, 'atualizado_em', d.atualizado_em)
             order by p.sigla)
        from public.presidentes_associacao p
        left join public.associacoes s on s.sigla = p.sigla
        left join public.atletas pa on pa.registro = p.registro
        left join public.portal_destaques d on d.sigla = p.sigla and d.temporada = c.temporada
        left join public.atletas a on a.id = d.atleta_id
        left join public.atletas ip on ip.id = d.indicado_por), '[]'::jsonb));
end $$;

revoke all on function public.presidente_destaque(text, date) from public;
revoke all on function public.presidente_destaque_indicar(text, date, integer, text) from public;
revoke all on function public.admin_destaques() from public, anon;
grant execute on function public.presidente_destaque(text, date) to anon, authenticated;
grant execute on function public.presidente_destaque_indicar(text, date, integer, text) to anon, authenticated;
grant execute on function public.admin_destaques() to authenticated;
