-- Área do presidente na carteirinha (aplicada no Supabase em 28/11/2026).
-- Tabela presidentes_associacao (sigla -> registro do presidente), função ranking_presidente(cpf, nascimento)
-- que devolve o ranking geral da federação, o das associações e o detalhado da associação do presidente,
-- e a chave 'presidente_de' acrescentada ao retorno de login_atleta.
-- Responsáveis tirados do Painel Integrado (filiadas.resp) e confirmados pelo presidente da FIKARJ.
create table public.presidentes_associacao (
  sigla text primary key references public.associacoes(sigla) on update cascade on delete cascade,
  registro integer not null unique,
  criado_em timestamptz not null default now()
);
alter table public.presidentes_associacao enable row level security;
create policy "Diretoria gerencia presidentes" on public.presidentes_associacao for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
insert into public.presidentes_associacao (sigla, registro) values
 ('AFC',194),('AKATSUKI',630),('ASKAF',27),('AVKS',247),('CHKS',618),('FTDK',29),('GKDK',2),('GOJUKAN',128),
 ('GOSHIKAN',300),('KGKVLC',304),('LIONS',198),('MFT',253),('MINAMIHARA',314),('OSKW',242),('PECAMPEOES',277),('PETRVM',260),('PSKP',13);
-- ranking_presidente(p_cpf text, p_nasc date) returns json: confere CPF + nascimento do presidente (mesmo limite
-- de 5 tentativas/15 min do login), e devolve sigla, nome_associacao, atualizado_em, federacao[], associacoes[], minha[]
-- (sem CPF, nascimento ou anuidade). Ver definição no banco: select pg_get_functiondef('public.ranking_presidente(text,date)'::regprocedure);
-- grant execute to anon, authenticated.
-- login_atleta: acrescenta 'presidente_de', (select pa.sigla from public.presidentes_associacao pa where pa.registro = a.registro).
