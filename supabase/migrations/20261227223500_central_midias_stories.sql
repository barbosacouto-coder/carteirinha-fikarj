-- Stores only aggregate Stories results; no names, images or credentials.
create table public.central_midias_stories_execucoes (
  data date not null,
  execucao text not null check (execucao ~ '^[0-9]{1,20}$'),
  tentativa integer not null check (tentativa between 1 and 100),
  previstos integer check (previstos between 0 and 1000),
  instagram integer not null check (instagram between 0 and 1000),
  facebook integer not null check (facebook between 0 and 1000),
  estado text not null check (estado in ('sem_cartoes','publicado','parcial','falhou')),
  erro text check (erro in ('consulta_portal','permissao_meta','execucao')),
  registrado_em timestamptz not null default now(),
  primary key(execucao,tentativa),
  check ((previstos is null and instagram=0 and facebook=0 and estado='falhou') or
    (previstos is not null and instagram<=previstos and facebook<=previstos)),
  check ((estado='sem_cartoes' and previstos=0 and erro is null) or
         (estado='publicado' and previstos>0 and instagram=previstos and facebook=previstos and erro is null) or
         (estado='parcial' and previstos>0 and (instagram>0 or facebook>0) and erro is not null) or
         (estado='falhou' and erro is not null))
);
alter table public.central_midias_stories_execucoes enable row level security;
revoke all on public.central_midias_stories_execucoes from public,anon,authenticated,service_role;
grant select on public.central_midias_stories_execucoes to authenticated;
grant insert,select on public.central_midias_stories_execucoes to service_role;
create policy stories_admin_aal2 on public.central_midias_stories_execucoes
  for select to authenticated using ((select public.is_admin()));
create function public.central_midias_stories_registrar(p_data date,p_execucao text,p_tentativa integer,
  p_previstos integer,p_instagram integer,p_facebook integer,p_estado text,p_erro text)
returns void language sql security invoker set search_path='' as $$
  insert into public.central_midias_stories_execucoes(data,execucao,tentativa,previstos,instagram,facebook,estado,erro)
  values(p_data,p_execucao,p_tentativa,p_previstos,p_instagram,p_facebook,p_estado,p_erro)
  on conflict(execucao,tentativa) do nothing;
$$;
revoke all on function public.central_midias_stories_registrar(date,text,integer,integer,integer,integer,text,text)
  from public,anon,authenticated,service_role;
grant execute on function public.central_midias_stories_registrar(date,text,integer,integer,integer,integer,text,text) to service_role;

-- Admin-only pause/enable; inactive by default during staged rollout.
create table public.central_midias_stories_config (
  id integer primary key check (id=1),
  habilitado boolean not null default false
);
insert into public.central_midias_stories_config(id,habilitado) values(1,false);
alter table public.central_midias_stories_config enable row level security;
revoke all on public.central_midias_stories_config from public,anon,authenticated,service_role;
grant select on public.central_midias_stories_config to authenticated,service_role;
grant update(habilitado) on public.central_midias_stories_config to authenticated;
create policy stories_config_admin_read on public.central_midias_stories_config for select to authenticated
  using ((select public.is_admin()));
create policy stories_config_admin_update on public.central_midias_stories_config for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create function public.central_midias_stories_worker_config()
returns boolean language sql stable security invoker set search_path='' as $$
  select coalesce((select habilitado from public.central_midias_stories_config where id=1),false);
$$;
revoke all on function public.central_midias_stories_worker_config() from public,anon,authenticated,service_role;
grant execute on function public.central_midias_stories_worker_config() to service_role;
