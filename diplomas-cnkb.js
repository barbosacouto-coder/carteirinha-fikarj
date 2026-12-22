// Seção "Diplomas CNKB" do painel: controla cada diploma de faixa preta pelas etapas
// registro na CNKB → alteração (se houver correção) → emissão / recebimento → entrega ao atleta.
// Dados em public.diplomas_cnkb (somente administrador lê e grava, por RLS).
const iniciadas = new WeakSet();

const ETAPAS = {
  registro: { rotulo: 'Registro na CNKB', status: { pendente: 'Pendente', solicitado: 'Solicitado', registrado: 'Registrado' } },
  alteracao: { rotulo: 'Alteração', status: { nao: 'Não precisa', solicitada: 'Solicitada', concluida: 'Concluída' } },
  emissao: { rotulo: 'Emissão do diploma', status: { aguardando: 'Aguardando', emitido: 'Emitido pela CNKB', recebido: 'Recebido na FIKARJ' } },
  entrega: { rotulo: 'Entrega ao atleta', status: { pendente: 'Pendente', entregue: 'Entregue' } },
};
const TIPOS = { exame: 'Exame de Dan', reconhecimento: 'Reconhecimento', registro: 'Registro', segunda_via: 'Segunda via' };

function el(tag, texto = '', classe = '') {
  const e = document.createElement(tag);
  if (texto !== '' && texto != null) e.textContent = texto;
  if (classe) e.className = classe;
  return e;
}
const dataBR = iso => (iso ? iso.split('-').reverse().join('/') : '—');
const hojeSP = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

// Etapa atual, do fim para o começo.
export function etapaAtual(d) {
  if (d.entrega_status === 'entregue') return { chave: 'entregue', texto: 'Entregue ao atleta', cor: 'bg-emerald-700 text-emerald-50' };
  if (d.emissao_status === 'recebido') return { chave: 'recebido', texto: 'Recebido · aguardando entrega', cor: 'bg-sky-700 text-sky-50' };
  if (d.alteracao_status === 'solicitada') return { chave: 'alteracao', texto: 'Em alteração na CNKB', cor: 'bg-red-700 text-red-50' };
  if (d.emissao_status === 'emitido') return { chave: 'emitido', texto: 'Emitido · a caminho', cor: 'bg-indigo-700 text-indigo-50' };
  if (d.registro_status === 'registrado') return { chave: 'registrado', texto: 'Registrado · aguardando diploma', cor: 'bg-amber-600 text-amber-50' };
  return { chave: 'registro', texto: d.registro_status === 'solicitado' ? 'Registro solicitado' : 'Aguardando registro', cor: 'bg-slate-600 text-slate-50' };
}

export function iniciarDiplomasCnkb(sb) {
  const painel = document.getElementById('presidencia-diplomas');
  if (!painel || iniciadas.has(painel)) return;
  iniciadas.add(painel);
  const q = s => painel.querySelector(`[data-dip="${s}"]`);
  const status = q('status'), lista = q('lista'), contadores = q('contadores');
  const fExame = q('f-exame'), fAssoc = q('f-assoc'), fEtapa = q('f-etapa'), fBusca = q('f-busca');
  let dados = [];
  const marcados = new Set();
  let ocupado = false;

  function opcoes(select, valores, todos) {
    const atual = select.value;
    select.replaceChildren(new Option(todos, ''));
    for (const [v, t] of valores) select.append(new Option(t, v));
    if ([...select.options].some(o => o.value === atual)) select.value = atual;
  }

  function filtrados() {
    const busca = fBusca.value.trim().toLowerCase();
    return dados.filter(d => (!fExame.value || d.data_exame === fExame.value)
      && (!fAssoc.value || d.associacao === fAssoc.value)
      && (!fEtapa.value || etapaAtual(d).chave === fEtapa.value)
      && (!busca || d.nome.toLowerCase().includes(busca) || String(d.registro_fikarj || '').includes(busca)));
  }

  function desenharContadores(linhas) {
    const conta = chave => linhas.filter(d => etapaAtual(d).chave === chave).length;
    const recebidos = linhas.filter(d => d.emissao_status === 'recebido' || d.entrega_status === 'entregue').length;
    const itens = [
      ['Total', linhas.length, 'text-white'],
      ['Aguardando registro', conta('registro'), 'text-slate-200'],
      ['Em alteração', conta('alteracao'), 'text-red-300'],
      ['Aguardando diploma', conta('registrado') + conta('emitido'), 'text-amber-300'],
      ['Recebidos da CNKB', recebidos, 'text-sky-300'],
      ['Entregues', conta('entregue'), 'text-emerald-300'],
      ['A entregar', conta('recebido'), 'text-sky-200'],
    ];
    contadores.replaceChildren(...itens.map(([r, n, c]) => {
      const b = el('div', '', 'rounded-xl border border-slate-700 bg-slate-800 p-3');
      b.append(el('strong', String(n), `block text-2xl ${c}`), el('span', r, 'text-xs text-slate-300'));
      return b;
    }));
  }

  function campoData(rotulo, valor) {
    const l = el('label', '', 'block');
    const i = document.createElement('input');
    i.type = 'date'; i.className = 'inp'; i.value = valor || '';
    l.append(el('span', rotulo, 'lbl'), i);
    return [l, i];
  }
  function campoSelect(rotulo, mapa, valor) {
    const l = el('label', '', 'block');
    const s = document.createElement('select');
    s.className = 'inp';
    for (const [v, t] of Object.entries(mapa)) s.append(new Option(t, v));
    s.value = valor;
    l.append(el('span', rotulo, 'lbl'), s);
    return [l, s];
  }
  function campoTexto(rotulo, valor, max, area = false) {
    const l = el('label', '', 'block');
    const i = document.createElement(area ? 'textarea' : 'input');
    i.className = 'inp'; i.maxLength = max; i.value = valor || '';
    if (area) i.rows = 2;
    l.append(el('span', rotulo, 'lbl'), i);
    return [l, i];
  }

  function editor(d, linhaTr) {
    const tr = el('tr', '', 'bg-slate-950');
    const td = el('td', '', 'p-3');
    td.colSpan = 7;
    const grade = el('div', '', 'grid gap-3 md:grid-cols-4');
    const campos = {};
    const bloco = titulo => { const b = el('fieldset', '', 'space-y-2 rounded-lg border border-slate-700 p-3'); b.append(el('legend', titulo, 'px-1 text-sm font-semibold text-sky-200')); grade.append(b); return b; };

    const bReg = bloco(ETAPAS.registro.rotulo);
    let l, i;
    [l, i] = campoSelect('Situação', ETAPAS.registro.status, d.registro_status); bReg.append(l); campos.registro_status = i;
    [l, i] = campoData('Data', d.registro_data); bReg.append(l); campos.registro_data = i;
    [l, i] = campoTexto('Nº CNKB', d.registro_cnkb, 40); bReg.append(l); campos.registro_cnkb = i;

    const bAlt = bloco(ETAPAS.alteracao.rotulo);
    [l, i] = campoSelect('Situação', ETAPAS.alteracao.status, d.alteracao_status); bAlt.append(l); campos.alteracao_status = i;
    [l, i] = campoData('Data', d.alteracao_data); bAlt.append(l); campos.alteracao_data = i;
    [l, i] = campoTexto('O que foi corrigido', d.alteracao_motivo, 1000, true); bAlt.append(l); campos.alteracao_motivo = i;

    const bEmi = bloco(ETAPAS.emissao.rotulo);
    [l, i] = campoSelect('Situação', ETAPAS.emissao.status, d.emissao_status); bEmi.append(l); campos.emissao_status = i;
    [l, i] = campoData('Emitido pela CNKB em', d.emissao_data); bEmi.append(l); campos.emissao_data = i;
    [l, i] = campoData('Recebido na FIKARJ em', d.recebido_data); bEmi.append(l); campos.recebido_data = i;

    const bEnt = bloco(ETAPAS.entrega.rotulo);
    [l, i] = campoSelect('Situação', ETAPAS.entrega.status, d.entrega_status); bEnt.append(l); campos.entrega_status = i;
    [l, i] = campoData('Entregue em', d.entrega_data); bEnt.append(l); campos.entrega_data = i;
    [l, i] = campoTexto('Entregue a (quem recebeu)', d.entregue_a, 200); bEnt.append(l); campos.entregue_a = i;

    const linha2 = el('div', '', 'mt-3 grid gap-3 md:grid-cols-4');
    [l, i] = campoSelect('Tipo', TIPOS, d.tipo); linha2.append(l); campos.tipo = i;
    [l, i] = campoData('Data do exame', d.data_exame); linha2.append(l); campos.data_exame = i;
    [l, i] = campoTexto('Graduação do diploma', d.graduacao, 60); linha2.append(l); campos.graduacao = i;
    const obsWrap = el('div', '', 'md:col-span-4');
    [l, i] = campoTexto('Observação', d.observacao, 2000, true); obsWrap.append(l); campos.observacao = i;
    linha2.append(obsWrap);

    // Ao escolher um status com data, sugere a data de hoje.
    const sugerir = (sel, dataInp, valores) => sel.addEventListener('change', () => { if (valores.includes(sel.value) && !dataInp.value) dataInp.value = hojeSP(); });
    sugerir(campos.registro_status, campos.registro_data, ['solicitado', 'registrado']);
    sugerir(campos.alteracao_status, campos.alteracao_data, ['solicitada', 'concluida']);
    sugerir(campos.emissao_status, campos.recebido_data, ['recebido']);
    sugerir(campos.entrega_status, campos.entrega_data, ['entregue']);

    const acoes = el('div', '', 'mt-3 flex flex-wrap items-center gap-2');
    const salvar = el('button', 'Salvar', 'rounded-lg bg-emerald-600 px-4 py-2 font-semibold text-white hover:bg-emerald-500 disabled:opacity-50');
    const fechar = el('button', 'Fechar', 'rounded-lg border border-slate-600 px-3 py-2 text-slate-200');
    const remover = el('button', 'Remover da lista', 'ml-auto rounded-lg border border-red-700 px-3 py-2 text-red-300 hover:bg-red-950');
    [salvar, fechar, remover].forEach(b => { b.type = 'button'; });
    const aviso = el('p', '', 'text-sm text-slate-300');
    aviso.setAttribute('role', 'status');
    acoes.append(salvar, fechar, aviso, remover);

    salvar.addEventListener('click', async () => {
      const v = Object.fromEntries(Object.entries(campos).map(([k, inp]) => [k, inp.value.trim() || null]));
      if (!v.graduacao) { aviso.textContent = 'Informe a graduação do diploma.'; return; }
      if (v.entrega_status === 'entregue' && v.emissao_status !== 'recebido') v.emissao_status = 'recebido';
      if (v.emissao_status === 'recebido' && v.registro_status === 'pendente') v.registro_status = 'registrado';
      salvar.disabled = true; aviso.textContent = 'Salvando…';
      const { error } = await sb.from('diplomas_cnkb').update(v).eq('id', d.id);
      salvar.disabled = false;
      if (error) { aviso.textContent = 'Não foi possível salvar: ' + error.message; return; }
      status.textContent = `${d.nome}: alterações salvas.`;
      await consultar(true);
    });
    fechar.addEventListener('click', () => { tr.remove(); linhaTr.dataset.aberto = ''; });
    remover.addEventListener('click', async () => {
      if (!confirm(`Remover o diploma de ${d.nome} (${d.graduacao}) desta lista? O cadastro do atleta não muda.`)) return;
      const { error } = await sb.from('diplomas_cnkb').delete().eq('id', d.id);
      if (error) { aviso.textContent = 'Não foi possível remover: ' + error.message; return; }
      status.textContent = `${d.nome} removido da lista de diplomas.`;
      await consultar(true);
    });

    td.append(grade, linha2, acoes);
    tr.append(td);
    return tr;
  }

  function desenhar() {
    const linhas = filtrados();
    desenharContadores(linhas);
    const t = el('table', '', 'w-full text-sm');
    const cab = el('tr', '', 'text-left text-slate-400');
    const todos = document.createElement('input');
    todos.type = 'checkbox'; todos.setAttribute('aria-label', 'Selecionar todos os exibidos');
    todos.checked = linhas.length > 0 && linhas.every(d => marcados.has(d.id));
    todos.addEventListener('change', () => { linhas.forEach(d => todos.checked ? marcados.add(d.id) : marcados.delete(d.id)); desenhar(); });
    const thSel = el('th', '', 'p-2'); thSel.append(todos);
    cab.append(thSel);
    ['Atleta', 'Graduação', 'Exame', 'Registro / alteração', 'Diploma / entrega', ''].forEach(c => cab.append(el('th', c, 'p-2')));
    const thead = el('thead'); thead.append(cab);
    const tbody = el('tbody', '', 'divide-y divide-slate-800');
    for (const d of linhas) {
      const tr = el('tr', '', 'align-top');
      const tdSel = el('td', '', 'p-2');
      const cb = document.createElement('input');
      cb.type = 'checkbox'; cb.checked = marcados.has(d.id); cb.setAttribute('aria-label', `Selecionar ${d.nome}`);
      cb.addEventListener('change', () => { cb.checked ? marcados.add(d.id) : marcados.delete(d.id); q('lote-qtd').textContent = `${marcados.size} selecionado(s)`; });
      tdSel.append(cb);
      const tdNome = el('td', '', 'p-2');
      tdNome.append(el('div', d.nome, 'font-semibold'), el('div', `${d.associacao || '—'} · reg. ${d.registro_fikarj ? String(d.registro_fikarj).padStart(4, '0') : '—'}${d.registro_cnkb ? ' · CNKB ' + d.registro_cnkb.replace(/^Nº\s*/, '') : ''}`, 'text-xs text-slate-400'));
      const etapa = etapaAtual(d);
      tdNome.append(el('span', etapa.texto, `mt-1 inline-block rounded px-2 py-0.5 text-xs font-semibold ${etapa.cor}`));
      const tdGrad = el('td', '', 'p-2');
      tdGrad.append(el('div', d.graduacao), el('div', TIPOS[d.tipo] || d.tipo, 'text-xs text-slate-400'));
      const reg = `${ETAPAS.registro.status[d.registro_status]}${d.registro_data ? ' em ' + dataBR(d.registro_data) : ''}`;
      const alt = d.alteracao_status === 'nao' ? '' : `Alteração ${ETAPAS.alteracao.status[d.alteracao_status].toLowerCase()}${d.alteracao_data ? ' em ' + dataBR(d.alteracao_data) : ''}`;
      const tdReg = el('td', '', 'p-2');
      tdReg.append(el('div', reg));
      if (alt) tdReg.append(el('div', alt, d.alteracao_status === 'solicitada' ? 'text-red-300' : 'text-slate-400'));
      const emi = d.emissao_status === 'recebido' ? `Recebido${d.recebido_data ? ' em ' + dataBR(d.recebido_data) : ''}`
        : d.emissao_status === 'emitido' ? `Emitido${d.emissao_data ? ' em ' + dataBR(d.emissao_data) : ''}` : 'Diploma não chegou';
      const ent = d.entrega_status === 'entregue' ? `Entregue${d.entrega_data ? ' em ' + dataBR(d.entrega_data) : ''}${d.entregue_a ? ' a ' + d.entregue_a : ''}` : 'Não entregue';
      const tdEmi = el('td', '', 'p-2');
      tdEmi.append(el('div', emi), el('div', ent, d.entrega_status === 'entregue' ? 'text-emerald-300' : 'text-slate-400'));
      const tdAcao = el('td', '', 'p-2 text-right');
      const editar = el('button', 'Editar', 'rounded-lg border border-slate-600 px-3 py-1 text-sky-200 hover:bg-slate-800');
      editar.type = 'button';
      editar.addEventListener('click', () => {
        if (tr.dataset.aberto) { tr.nextSibling?.remove(); tr.dataset.aberto = ''; return; }
        tr.dataset.aberto = '1';
        tr.after(editor(d, tr));
      });
      tdAcao.append(editar);
      if (d.observacao) tdNome.append(el('div', d.observacao, 'mt-1 max-w-md text-xs text-amber-200/80'));
      tr.append(tdSel, tdNome, tdGrad, el('td', dataBR(d.data_exame), 'p-2'), tdReg, tdEmi, tdAcao);
      tbody.append(tr);
    }
    t.append(thead, tbody);
    const caixa = el('div', '', 'overflow-x-auto');
    caixa.append(t);
    lista.replaceChildren(linhas.length ? caixa : el('p', 'Nenhum diploma com esses filtros.', 'text-sm text-slate-400'));
    q('lote-qtd').textContent = `${marcados.size} selecionado(s)`;
  }

  async function consultar(manterStatus = false) {
    if (ocupado) return;
    ocupado = true;
    if (!manterStatus) status.textContent = 'Consultando os diplomas…';
    try {
      const { data, error } = await sb.from('diplomas_cnkb').select('*').order('data_exame', { ascending: false }).order('associacao').order('nome');
      if (error) throw error;
      dados = data || [];
      for (const id of [...marcados]) if (!dados.some(d => d.id === id)) marcados.delete(id);
      const exames = [...new Set(dados.map(d => d.data_exame).filter(Boolean))].sort().reverse();
      opcoes(fExame, exames.map(e => [e, dataBR(e)]), 'Todos os exames');
      const assocs = [...new Set(dados.map(d => d.associacao).filter(Boolean))].sort();
      opcoes(fAssoc, assocs.map(a => [a, a]), 'Todas as associações');
      desenhar();
      if (!manterStatus) status.textContent = `${dados.length} diploma(s) no controle.`;
    } catch (e) {
      status.textContent = 'Não foi possível consultar os diplomas: ' + (e.message || e);
    } finally {
      ocupado = false;
    }
  }

  // Marcação em lote: aplica uma etapa aos selecionados.
  q('lote-aplicar').addEventListener('click', async () => {
    const acao = q('lote-acao').value;
    const data = q('lote-data').value || hojeSP();
    const ids = [...marcados];
    if (!ids.length) { status.textContent = 'Selecione ao menos um diploma na lista.'; return; }
    if (!acao) { status.textContent = 'Escolha o que marcar.'; return; }
    const mudancas = {
      registrado: { registro_status: 'registrado', registro_data: data },
      alteracao_concluida: { alteracao_status: 'concluida', alteracao_data: data },
      emitido: { emissao_status: 'emitido', emissao_data: data },
      recebido: { emissao_status: 'recebido', recebido_data: data },
      entregue: { entrega_status: 'entregue', entrega_data: data, emissao_status: 'recebido' },
    }[acao];
    const texto = q('lote-acao').selectedOptions[0].textContent;
    if (!confirm(`Marcar "${texto}" em ${dataBR(data)} para ${ids.length} diploma(s)?`)) return;
    const { error } = await sb.from('diplomas_cnkb').update(mudancas).in('id', ids);
    if (error) { status.textContent = 'Não foi possível marcar: ' + error.message; return; }
    status.textContent = `"${texto}" marcado em ${ids.length} diploma(s).`;
    marcados.clear();
    await consultar(true);
  });

  // Inclusão: todos os faixas pretas de um exame, ou um atleta por vez.
  q('incluir-exame').addEventListener('click', async () => {
    const exame = q('incluir-data').value;
    if (!exame) { status.textContent = 'Informe a data do exame no portal.'; return; }
    const { data: atl, error } = await sb.from('atletas').select('id, registro, nome, associacao, graduacao, data_exame, cnkb').eq('data_exame', exame).ilike('graduacao', '%DAN%');
    if (error) { status.textContent = 'Não foi possível consultar o cadastro: ' + error.message; return; }
    const novos = (atl || []).filter(a => !dados.some(d => d.atleta_id === a.id && d.graduacao === a.graduacao));
    if (!novos.length) { status.textContent = `Nenhum faixa preta novo com exame em ${dataBR(exame)} no cadastro do portal.`; return; }
    if (!confirm(`Incluir ${novos.length} diploma(s) do exame de ${dataBR(exame)}?\n\n${novos.map(a => `${a.nome} · ${a.graduacao}`).join('\n')}`)) return;
    const linhas = novos.map(a => ({ atleta_id: a.id, registro_fikarj: a.registro, nome: a.nome, associacao: a.associacao, graduacao: a.graduacao, tipo: 'exame', data_exame: a.data_exame, registro_cnkb: a.cnkb }));
    const { error: e2 } = await sb.from('diplomas_cnkb').insert(linhas);
    if (e2) { status.textContent = 'Não foi possível incluir: ' + e2.message; return; }
    status.textContent = `${novos.length} diploma(s) incluído(s).`;
    await consultar(true);
  });

  const busca = q('incluir-busca'), achados = q('incluir-achados');
  let tempo;
  busca.addEventListener('input', () => {
    clearTimeout(tempo);
    tempo = setTimeout(async () => {
      const termo = busca.value.trim();
      achados.replaceChildren();
      if (termo.length < 3) return;
      const { data } = await sb.from('atletas').select('id, registro, nome, associacao, graduacao, data_exame, cnkb').ilike('nome', `%${termo}%`).order('nome').limit(8);
      for (const a of data || []) {
        const b = el('button', `${a.nome} · ${a.associacao || '—'} · ${a.graduacao || '—'}`, 'block w-full rounded px-2 py-1 text-left text-sm hover:bg-slate-800');
        b.type = 'button';
        b.addEventListener('click', async () => {
          const grad = prompt('Graduação que vai no diploma:', a.graduacao || '');
          if (!grad) return;
          const tipo = (prompt('Tipo: exame, reconhecimento, registro ou segunda_via', 'exame') || 'exame').trim().toLowerCase();
          if (!TIPOS[tipo]) { status.textContent = 'Tipo inválido. Use exame, reconhecimento, registro ou segunda_via.'; return; }
          const { error } = await sb.from('diplomas_cnkb').insert({ atleta_id: a.id, registro_fikarj: a.registro, nome: a.nome, associacao: a.associacao, graduacao: grad.trim().toUpperCase(), tipo, data_exame: a.data_exame, registro_cnkb: a.cnkb });
          if (error) { status.textContent = error.code === '23505' ? `${a.nome} já tem diploma de ${grad} na lista.` : 'Não foi possível incluir: ' + error.message; return; }
          busca.value = ''; achados.replaceChildren();
          status.textContent = `${a.nome} incluído.`;
          await consultar(true);
        });
        achados.append(b);
      }
    }, 300);
  });

  q('csv').addEventListener('click', () => {
    const cab = ['Registro FIKARJ', 'Nome', 'Associação', 'Graduação', 'Tipo', 'Data do exame', 'Nº CNKB', 'Registro', 'Data registro', 'Alteração', 'Data alteração', 'O que foi corrigido', 'Emissão', 'Emitido em', 'Recebido em', 'Entrega', 'Entregue em', 'Entregue a', 'Etapa atual', 'Observação'];
    const linhas = filtrados().map(d => [d.registro_fikarj, d.nome, d.associacao, d.graduacao, TIPOS[d.tipo], dataBR(d.data_exame), d.registro_cnkb,
      ETAPAS.registro.status[d.registro_status], dataBR(d.registro_data), ETAPAS.alteracao.status[d.alteracao_status], dataBR(d.alteracao_data), d.alteracao_motivo,
      ETAPAS.emissao.status[d.emissao_status], dataBR(d.emissao_data), dataBR(d.recebido_data), ETAPAS.entrega.status[d.entrega_status], dataBR(d.entrega_data), d.entregue_a, etapaAtual(d).texto, d.observacao]);
    const esc = v => { const s = v == null || v === '—' ? '' : String(v); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const csv = '\ufeff' + [cab, ...linhas].map(l => l.map(esc).join(';')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `${hojeSP()} diplomas CNKB.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  [fExame, fAssoc, fEtapa].forEach(s => s.addEventListener('change', desenhar));
  fBusca.addEventListener('input', desenhar);
  q('atualizar').addEventListener('click', () => consultar());
  painel.addEventListener('toggle', () => { if (painel.open && !dados.length) consultar(); });
  if (painel.open) consultar();
}
