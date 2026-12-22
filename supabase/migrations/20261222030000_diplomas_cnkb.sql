-- Controle dos diplomas CNKB (22/12/2026).
-- Um registro por diploma de faixa preta: registro na CNKB, alteração (quando há correção),
-- emissão/recebimento do diploma e entrega ao atleta. Só administradores leem e escrevem.

create table if not exists public.diplomas_cnkb (
  id bigint generated always as identity primary key,
  atleta_id bigint references public.atletas(id) on delete set null,
  registro_fikarj integer,
  nome text not null check (length(nome) between 3 and 200),
  associacao text check (length(associacao) <= 60),
  graduacao text not null check (length(graduacao) between 3 and 60),
  tipo text not null default 'exame' check (tipo in ('exame','reconhecimento','registro','segunda_via')),
  data_exame date,
  registro_cnkb text check (length(registro_cnkb) <= 40),
  registro_status text not null default 'pendente' check (registro_status in ('pendente','solicitado','registrado')),
  registro_data date,
  alteracao_status text not null default 'nao' check (alteracao_status in ('nao','solicitada','concluida')),
  alteracao_data date,
  alteracao_motivo text check (length(alteracao_motivo) <= 1000),
  emissao_status text not null default 'aguardando' check (emissao_status in ('aguardando','emitido','recebido')),
  emissao_data date,
  recebido_data date,
  entrega_status text not null default 'pendente' check (entrega_status in ('pendente','entregue')),
  entrega_data date,
  entregue_a text check (length(entregue_a) <= 200),
  observacao text check (length(observacao) <= 2000),
  criado_em timestamptz not null default now(),
  criado_por uuid default auth.uid(),
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid default auth.uid()
);

comment on table public.diplomas_cnkb is 'Controle dos diplomas CNKB: registro, alteração, emissão/recebimento e entrega ao atleta. Somente administrador.';

create unique index if not exists diplomas_cnkb_atleta_grad_uk
  on public.diplomas_cnkb (atleta_id, graduacao) where atleta_id is not null and tipo <> 'segunda_via';
create index if not exists diplomas_cnkb_exame_idx on public.diplomas_cnkb (data_exame);

create or replace function public.diplomas_cnkb_carimbo()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.atualizado_em := now();
  new.atualizado_por := auth.uid();
  return new;
end $$;

drop trigger if exists diplomas_cnkb_carimbo on public.diplomas_cnkb;
create trigger diplomas_cnkb_carimbo before update on public.diplomas_cnkb
  for each row execute function public.diplomas_cnkb_carimbo();

alter table public.diplomas_cnkb enable row level security;
revoke all on public.diplomas_cnkb from anon;
grant select, insert, update, delete on public.diplomas_cnkb to authenticated;

drop policy if exists "Diretoria le diplomas" on public.diplomas_cnkb;
drop policy if exists "Diretoria inclui diplomas" on public.diplomas_cnkb;
drop policy if exists "Diretoria altera diplomas" on public.diplomas_cnkb;
drop policy if exists "Diretoria remove diplomas" on public.diplomas_cnkb;
create policy "Diretoria le diplomas" on public.diplomas_cnkb for select to authenticated using ((select public.is_admin()));
create policy "Diretoria inclui diplomas" on public.diplomas_cnkb for insert to authenticated with check ((select public.is_admin()));
create policy "Diretoria altera diplomas" on public.diplomas_cnkb for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "Diretoria remove diplomas" on public.diplomas_cnkb for delete to authenticated using ((select public.is_admin()));
