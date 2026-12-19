begin;
create table curso_notificacoes_internas.tcc_popup_portal_visto (
  aluno_id uuid primary key,
  visto_em timestamptz not null default statement_timestamp()
);
alter table curso_notificacoes_internas.tcc_popup_portal_visto enable row level security;
revoke all on curso_notificacoes_internas.tcc_popup_portal_visto from public, anon, authenticated;

create function public.portal_login_atleta_com_tcc(p_cpf text, p_nasc date)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_atleta json; v_curso uuid; v_disponivel boolean := false; v_exibir boolean := false;
begin
  -- Usa o login oficial e o mesmo limite de tentativas, sem autenticação paralela.
  v_atleta := public.login_atleta(p_cpf, p_nasc);
  if v_atleta is null or pg_catalog.json_typeof(v_atleta) is distinct from 'object'
     or nullif(v_atleta->>'registro','') is null then return null; end if;
  begin
    select p.id into strict v_curso
    from public.curso_perfis p
    where p.ativo and regexp_replace(p.cpf, '[^0-9]', '', 'g') =
          regexp_replace(p_cpf, '[^0-9]', '', 'g');
    v_disponivel := exists (
      select 1 from public.curso_submissoes s
      join public.curso_tarefas t on t.id=s.tarefa_id
      where s.aluno_id=v_curso and t.so_exame and t.publicado and t.titulo ilike 'TCC%'
        and s.nota is not null and exists (
          select 1 from storage.objects o where o.bucket_id='curso-trabalhos' and o.name=s.parecer_pdf_path)
    );
    if v_disponivel then
      insert into curso_notificacoes_internas.tcc_popup_portal_visto(aluno_id)
      values (v_curso) on conflict do nothing;
      v_exibir := found;
    end if;
  exception when no_data_found or too_many_rows then
    v_disponivel := false; v_exibir := false;
  when others then
    raise warning 'Aviso de TCC indisponível no portal: %', SQLSTATE;
    v_disponivel := false; v_exibir := false;
  end;
  return v_atleta::jsonb || jsonb_build_object('tcc_disponivel',v_disponivel,'tcc_exibir',v_exibir);
end;
$$;
revoke all on function public.portal_login_atleta_com_tcc(text,date) from public, anon, authenticated;
grant execute on function public.portal_login_atleta_com_tcc(text,date) to anon, authenticated;
notify pgrst, 'reload schema';
commit;
