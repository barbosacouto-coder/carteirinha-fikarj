-- Inscrições em cursos, seminários e encontros pelo Portal FIKARJ.
-- A Presidência cadastra o evento no admin; o atleta se inscreve pela carteirinha
-- (CPF + nascimento) e o presidente inscreve os filiados da sua associação.
-- Só atletas ativos (anuidade 2026 ou 2027). Pagamento, quando houver, é pelo Pix
-- da FIKARJ e a Presidência marca como pago no admin.

create table if not exists public.portal_eventos (
  id bigint generated always as identity primary key,
  titulo text not null check (length(btrim(titulo)) between 3 and 150),
  tipo text not null default 'curso' check (tipo in ('curso', 'seminario', 'encontro', 'outro')),
  data date not null,
  horario text check (horario is null or length(horario) <= 60),
  local text check (local is null or length(local) <= 200),
  descricao text check (descricao is null or length(descricao) <= 2000),
  valor numeric(10,2) not null default 0 check (valor >= 0),
  inscricoes_ate date,
  vagas integer check (vagas is null or vagas > 0),
  publico text not null default 'todos' check (publico in ('todos', 'faixas_pretas')),
  aberto boolean not null default true,
  criado_em timestamptz not null default now()
);

create table if not exists public.portal_inscricoes (
  id bigint generated always as identity primary key,
  evento_id bigint not null references public.portal_eventos(id) on delete cascade,
  atleta_id bigint not null references public.atletas(id) on delete cascade,
  inscrito_por text not null check (inscrito_por in ('atleta', 'presidente', 'admin')),
  presidente_sigla text,
  pago boolean not null default false,
  criado_em timestamptz not null default now(),
  unique (evento_id, atleta_id)
);
create index if not exists portal_inscricoes_atleta_idx on public.portal_inscricoes (atleta_id);

alter table public.portal_eventos enable row level security;
alter table public.portal_inscricoes enable row level security;
drop policy if exists portal_eventos_admin on public.portal_eventos;
create policy portal_eventos_admin on public.portal_eventos for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists portal_inscricoes_admin on public.portal_inscricoes;
create policy portal_inscricoes_admin on public.portal_inscricoes for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
revoke all on public.portal_eventos, public.portal_inscricoes from anon;

-- Até quando aceita inscrição: a data marcada ou, sem data, até o dia do evento.
create or replace function public._portal_evento_prazo(e public.portal_eventos)
returns date language sql immutable set search_path to '' as $$
  select coalesce(e.inscricoes_ate, e.data)
$$;

-- Motivo para não aceitar a inscrição (null = pode inscrever).
create or replace function public._portal_evento_impedimento(p_evento bigint, p_atleta bigint)
returns text language plpgsql stable security definer set search_path to '' as $$
declare
  e public.portal_eventos;
  a record;
  v_ocupadas int;
begin
  select * into e from public.portal_eventos where id = p_evento;
  if not found then return 'Evento não encontrado.'; end if;
  if not e.aberto then return 'As inscrições deste evento estão fechadas.'; end if;
  if current_date > public._portal_evento_prazo(e) then return 'O prazo de inscrição terminou.'; end if;
  select anuidade, graduacao into a from public.atletas where id = p_atleta;
  if not found then return 'Atleta não encontrado.'; end if;
  if coalesce(btrim(a.anuidade), '') not in ('2026', '2027') then return 'A anuidade precisa estar em dia.'; end if;
  if e.publico = 'faixas_pretas' and coalesce(a.graduacao, '') !~* '(dan|^preta)' then return 'Evento só para faixas pretas.'; end if;
  if e.vagas is not null then
    select count(*) into v_ocupadas from public.portal_inscricoes where evento_id = e.id;
    if v_ocupadas >= e.vagas then return 'As vagas acabaram.'; end if;
  end if;
  return null;
end $$;

create or replace function public._portal_evento_json(e public.portal_eventos)
returns jsonb language sql stable security definer set search_path to '' as $$
  select jsonb_build_object(
    'id', e.id, 'titulo', e.titulo, 'tipo', e.tipo, 'data', e.data, 'horario', e.horario,
    'local', e.local, 'descricao', e.descricao, 'valor', e.valor,
    'inscricoes_ate', public._portal_evento_prazo(e), 'publico', e.publico,
    'aberto', e.aberto and current_date <= public._portal_evento_prazo(e),
    'vagas_restantes', case when e.vagas is null then null
      else greatest(e.vagas - (select count(*) from public.portal_inscricoes i where i.evento_id = e.id), 0) end)
$$;

-- Atleta: eventos que ainda vão acontecer, com a situação dele em cada um.
create or replace function public.portal_eventos_atleta(p_cpf text, p_nasc date)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_id bigint;
begin
  v_id := public._atleta_confere(p_cpf, p_nasc);
  if v_id is null then return null; end if;
  return jsonb_build_object(
    'pix_chave', '47669249000158', 'pix_tipo', 'CNPJ',
    'pix_recebedor', 'Federação Interestilos de Karate do Rio de Janeiro (FIKARJ)',
    'eventos', coalesce((
      select jsonb_agg(public._portal_evento_json(e) || jsonb_build_object(
               'inscrito', i.id is not null, 'pago', coalesce(i.pago, false),
               'impedimento', case when i.id is null then public._portal_evento_impedimento(e.id, v_id) end)
             order by e.data, e.id)
        from public.portal_eventos e
        left join public.portal_inscricoes i on i.evento_id = e.id and i.atleta_id = v_id
       where e.data >= current_date and (e.aberto or i.id is not null)), '[]'::jsonb));
end $$;

-- Atleta: inscreve (p_inscrever = true) ou cancela a própria inscrição.
create or replace function public.portal_evento_inscrever(p_cpf text, p_nasc date, p_evento bigint, p_inscrever boolean)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_id bigint;
  v_motivo text;
  i public.portal_inscricoes;
begin
  v_id := public._atleta_confere(p_cpf, p_nasc);
  if v_id is null then return jsonb_build_object('ok', false, 'erro', 'Não foi possível confirmar seus dados. Saia e entre de novo.'); end if;
  perform 1 from public.portal_eventos where id = p_evento for update;
  if p_inscrever then
    if exists (select 1 from public.portal_inscricoes where evento_id = p_evento and atleta_id = v_id) then
      return jsonb_build_object('ok', true);
    end if;
    v_motivo := public._portal_evento_impedimento(p_evento, v_id);
    if v_motivo is not null then return jsonb_build_object('ok', false, 'erro', v_motivo); end if;
    insert into public.portal_inscricoes (evento_id, atleta_id, inscrito_por) values (p_evento, v_id, 'atleta');
    return jsonb_build_object('ok', true);
  end if;
  select * into i from public.portal_inscricoes where evento_id = p_evento and atleta_id = v_id;
  if not found then return jsonb_build_object('ok', true); end if;
  if i.pago then return jsonb_build_object('ok', false, 'erro', 'A inscrição já está paga. Para cancelar, fale com a FIKARJ.'); end if;
  delete from public.portal_inscricoes where id = i.id;
  return jsonb_build_object('ok', true);
end $$;

-- Presidente: eventos abertos e filiados ativos da associação, com quem já está inscrito.
create or replace function public.presidente_eventos(p_cpf text, p_nasc date)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_sigla text;
begin
  v_sigla := public.presidente_confere(p_cpf, p_nasc);
  if v_sigla is null then return null; end if;
  return jsonb_build_object(
    'sigla', v_sigla,
    'eventos', coalesce((
      select jsonb_agg(public._portal_evento_json(e) order by e.data, e.id)
        from public.portal_eventos e
       where e.data >= current_date and e.aberto), '[]'::jsonb),
    'filiados', coalesce((
      select jsonb_agg(jsonb_build_object('registro', a.registro, 'nome', a.nome, 'graduacao', a.graduacao,
               'preta', coalesce(a.graduacao, '') ~* '(dan|^preta)') order by a.nome)
        from public.atletas a
       where a.associacao = v_sigla and a.registro is not null and btrim(coalesce(a.anuidade, '')) in ('2026', '2027')), '[]'::jsonb),
    'inscricoes', coalesce((
      select jsonb_agg(jsonb_build_object('evento_id', i.evento_id, 'registro', a.registro, 'pago', i.pago))
        from public.portal_inscricoes i
        join public.atletas a on a.id = i.atleta_id
        join public.portal_eventos e on e.id = i.evento_id
       where a.associacao = v_sigla and e.data >= current_date), '[]'::jsonb));
end $$;

-- Presidente: inscreve ou cancela filiados da própria associação num evento.
create or replace function public.presidente_evento_inscrever(p_cpf text, p_nasc date, p_evento bigint, p_registros integer[], p_inscrever boolean)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_sigla text;
  r integer;
  a record;
  v_motivo text;
  v_feitos int := 0;
  v_recusados jsonb := '[]'::jsonb;
begin
  v_sigla := public.presidente_confere(p_cpf, p_nasc);
  if v_sigla is null then return jsonb_build_object('ok', false, 'erro', 'Não foi possível confirmar seus dados. Saia e entre de novo.'); end if;
  if coalesce(array_length(p_registros, 1), 0) = 0 then return jsonb_build_object('ok', true, 'feitos', 0, 'recusados', '[]'::jsonb); end if;
  if array_length(p_registros, 1) > 300 then return jsonb_build_object('ok', false, 'erro', 'Escolha no máximo 300 filiados por vez.'); end if;
  perform 1 from public.portal_eventos where id = p_evento for update;
  foreach r in array p_registros loop
    select id, nome into a from public.atletas where registro = r and associacao = v_sigla;
    if not found then
      v_recusados := v_recusados || jsonb_build_object('registro', r, 'motivo', 'Não é filiado da sua associação.');
      continue;
    end if;
    if p_inscrever then
      if exists (select 1 from public.portal_inscricoes where evento_id = p_evento and atleta_id = a.id) then continue; end if;
      v_motivo := public._portal_evento_impedimento(p_evento, a.id);
      if v_motivo is not null then
        v_recusados := v_recusados || jsonb_build_object('registro', r, 'nome', a.nome, 'motivo', v_motivo);
        continue;
      end if;
      insert into public.portal_inscricoes (evento_id, atleta_id, inscrito_por, presidente_sigla) values (p_evento, a.id, 'presidente', v_sigla);
      v_feitos := v_feitos + 1;
    else
      if exists (select 1 from public.portal_inscricoes where evento_id = p_evento and atleta_id = a.id and pago) then
        v_recusados := v_recusados || jsonb_build_object('registro', r, 'nome', a.nome, 'motivo', 'Inscrição já paga. Para cancelar, fale com a FIKARJ.');
        continue;
      end if;
      delete from public.portal_inscricoes where evento_id = p_evento and atleta_id = a.id;
      if found then v_feitos := v_feitos + 1; end if;
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'feitos', v_feitos, 'recusados', v_recusados);
end $$;

revoke all on function public._portal_evento_prazo(public.portal_eventos) from public, anon, authenticated;
revoke all on function public._portal_evento_impedimento(bigint, bigint) from public, anon, authenticated;
revoke all on function public._portal_evento_json(public.portal_eventos) from public, anon, authenticated;
revoke all on function public.portal_eventos_atleta(text, date) from public;
revoke all on function public.portal_evento_inscrever(text, date, bigint, boolean) from public;
revoke all on function public.presidente_eventos(text, date) from public;
revoke all on function public.presidente_evento_inscrever(text, date, bigint, integer[], boolean) from public;
grant execute on function public.portal_eventos_atleta(text, date) to anon, authenticated;
grant execute on function public.portal_evento_inscrever(text, date, bigint, boolean) to anon, authenticated;
grant execute on function public.presidente_eventos(text, date) to anon, authenticated;
grant execute on function public.presidente_evento_inscrever(text, date, bigint, integer[], boolean) to anon, authenticated;
