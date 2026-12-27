-- Rodar dentro de uma transação com rollback, depois da migração.
set local statement_timeout = '100s';
do $$
declare v_email text; v_id bigint; v_nome text; v_origem text; f json; neg int := 0;
begin
  select email into v_email from public.admins limit 1;
  select atleta_id into v_id from public.painel_resultados() where atleta_id is not null limit 1;
  assert public.painel_norm('  José  da SILVA ') = 'jose da silva', 'normalizacao';
  perform set_config('request.jwt.claims', '{}', true);
  begin perform public.painel_mestre_ficha(v_id); exception when others then neg := neg + 1; end;
  perform set_config('request.jwt.claims', '{"email":"intruso@example.com","aal":"aal2"}', true);
  begin perform public.painel_mestre_ficha(v_id); exception when others then neg := neg + 1; end;
  perform set_config('request.jwt.claims', json_build_object('email', v_email, 'aal', 'aal1')::text, true);
  begin perform public.painel_mestre_lista(); exception when others then neg := neg + 1; end;
  begin perform public.painel_nome_definir('x', 'AAA', v_id); exception when others then neg := neg + 1; end;
  begin perform public.painel_nomes_pendentes(); exception when others then neg := neg + 1; end;
  assert neg = 5, 'acesso indevido liberado';
  perform set_config('request.jwt.claims', json_build_object('email', v_email, 'aal', 'aal2')::text, true);
  f := public.painel_mestre_ficha(v_id);
  assert (select count(*) from json_object_keys(f)) = 7, 'sete blocos';
  assert (select count(*) from public.painel_acessos where atleta_id = v_id) = 1, 'acesso registrado';
  assert not has_function_privilege('anon', 'public.painel_mestre_ficha(bigint)', 'execute'), 'anon';
  assert not has_function_privilege('authenticated', 'public.painel_resultados()', 'execute'), 'interna';
  -- nome ligado à mão (nome + associação) conta para o atleta, e dá para desfazer
  select nome, origem into v_nome, v_origem from public.painel_resultados() where atleta_id is null limit 1;
  perform public.painel_nome_definir(v_nome, v_origem, v_id);
  assert json_array_length(public.painel_mestre_ficha(v_id)->'competicoes'->'resultados') > json_array_length(f->'competicoes'->'resultados'), 'ligacao';
  perform public.painel_nome_desfazer(public.painel_norm(v_nome), v_origem);
  assert json_array_length(public.painel_mestre_ficha(v_id)->'competicoes'->'resultados') = json_array_length(f->'competicoes'->'resultados'), 'desfazer';
  -- associação diferente não liga; homônimo na mesma associação não é adivinhado
  assert not exists (select 1 from public.painel_resultados() r join public.atletas a on a.id = r.atleta_id
    where not r.equipe and r.origem <> 'STI' and public.painel_chave_assoc(a.associacao) <> r.origem), 'associacao';
  insert into public.atletas (registro, nome, cpf, associacao) select 999991, nome, '00000000000', associacao from public.atletas where id = v_id;
  assert not exists (select 1 from public.painel_resultados() r where r.atleta_id = v_id and not r.equipe), 'homonimo';
  -- organização do evento aparece na atuação e a tabela não fica aberta
  assert not has_table_privilege('anon', 'public.painel_atuacoes', 'select'), 'tabela anon';
  assert not has_table_privilege('authenticated', 'public.painel_atuacoes', 'select'), 'tabela authenticated';
  insert into public.painel_atuacoes (evento_id, atleta_id, funcao, registro)
    select id, v_id, 'Teste de função', 'teste' from public.pag_eventos order by id limit 1;
  assert public.painel_mestre_ficha(v_id)::text like '%Teste de fun%', 'organizacao';
  -- todo atleta abre ficha
  for v_id in select id from public.atletas where registro <> 999991 loop
    assert public.painel_mestre_ficha(v_id) is not null;
  end loop;
end $$;
