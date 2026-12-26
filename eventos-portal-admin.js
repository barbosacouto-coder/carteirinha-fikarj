// Admin: cursos, seminários e encontros com inscrição pelo portal.
// A Presidência cadastra o evento; atletas e presidentes se inscrevem no portal do atleta.
// Aqui se vê quem se inscreveu, marca o pagamento, encerra as inscrições e baixa a lista.

const TIPOS = { curso: 'Curso', seminario: 'Seminário', encontro: 'Encontro', competicao: 'Competição', outro: 'Outro' };
const MODALIDADES = { kata: 'Kata', kumite: 'Kumite', kata_kumite: 'Kata e Kumite' };

// Idade completa na data do evento (categorias por idade).
export function idadeNaData(nascimento, data) {
  const [a, m, d] = String(nascimento || '').slice(0, 10).split('-').map(Number);
  const [ea, em, ed] = String(data || '').slice(0, 10).split('-').map(Number);
  if (!a || !ea) return null;
  return ea - a - (em < m || (em === m && ed < d) ? 1 : 0);
}
const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const dataBR = iso => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '');
const hojeSP = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
const INSCRITO_POR = { atleta: 'O próprio atleta', presidente: 'Presidente', admin: 'Federação' };

// Uma linha da planilha de inscritos (testável).
export function linhaPlanilhaInscrito(ev, l) {
  const competicao = ev.tipo === 'competicao';
  return {
    'Registro': l.a.registro ?? '', 'Atleta': l.a.nome || '', 'Associação': l.a.associacao || '', 'Graduação': l.a.graduacao || '',
    ...(competicao ? {
      'Estilo': l.a.estilo || '', 'Sexo': l.a.sexo === 'M' ? 'Masculino' : l.a.sexo === 'F' ? 'Feminino' : '',
      'Nascimento': dataBR(l.a.nascimento), 'Idade no dia': idadeNaData(l.a.nascimento, ev.data) ?? '',
      'Modalidade': MODALIDADES[l.modalidade] || '', 'Peso (kg)': l.peso ?? '', 'Altura (cm)': l.altura ?? '',
    } : {}),
    'Inscrito por': INSCRITO_POR[l.inscrito_por] || l.inscrito_por, ...(Number(ev.valor) > 0 ? { 'Pagamento': situacaoPagamento(l, ev.valor) } : {}),
    'Inscrito em': dataBR(l.criado_em),
  };
}

// Abas da planilha: "Geral" com todos e uma aba por associação (testável).
export function montarAbasInscritos(ev, linhas) {
  const ordem = (x, y) => String(x.a.associacao || '').localeCompare(String(y.a.associacao || ''), 'pt-BR') || String(x.a.nome || '').localeCompare(String(y.a.nome || ''), 'pt-BR');
  const todas = [...linhas].sort(ordem);
  const abas = [{ nome: 'Geral', linhas: todas.map(l => linhaPlanilhaInscrito(ev, l)) }];
  const usados = new Set(['geral']);
  const grupos = new Map();
  for (const l of todas) {
    const sigla = String(l.a.associacao || '').trim() || 'Sem associação';
    if (!grupos.has(sigla)) grupos.set(sigla, []);
    grupos.get(sigla).push(l);
  }
  for (const [sigla, lista] of grupos) {
    // Nome de aba no Excel: até 31 caracteres, sem : \ / ? * [ ] e sem repetir.
    const base = sigla.replace(/[:\\/?*\[\]]/g, ' ').trim().slice(0, 31) || 'Associação';
    let nome = base, n = 2;
    while (usados.has(nome.toLowerCase())) nome = (base.slice(0, 27) + ' (' + n++ + ')');
    usados.add(nome.toLowerCase());
    abas.push({ nome, linhas: lista.map(l => linhaPlanilhaInscrito(ev, l)) });
  }
  if (!todas.length) abas[0].linhas = [{ 'Atleta': 'Ninguém inscrito' }];
  return abas;
}

// Valida e normaliza o formulário (testável).
export function lerFormularioEvento(campos, hoje = hojeSP()) {
  const texto = k => String(campos[k] ?? '').trim();
  const titulo = texto('titulo');
  if (titulo.length < 3) return { erro: 'Escreva o nome do evento.' };
  const data = texto('data');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return { erro: 'Informe a data do evento.' };
  const ate = texto('inscricoes_ate') || null;
  if (ate && ate > data) return { erro: 'O fim das inscrições não pode ser depois do evento.' };
  const valor = texto('valor') ? Number(texto('valor').replace(',', '.')) : 0;
  if (!Number.isFinite(valor) || valor < 0) return { erro: 'Valor inválido.' };
  const vagas = texto('vagas') ? Number(texto('vagas')) : null;
  if (vagas !== null && (!Number.isInteger(vagas) || vagas < 1)) return { erro: 'Vagas deve ser um número inteiro, ou fique em branco.' };
  const tipo = TIPOS[texto('tipo')] ? texto('tipo') : 'curso';
  return {
    evento: {
      titulo, tipo, data,
      horario: texto('horario') || null,
      local: texto('local') || null,
      descricao: texto('descricao') || null,
      valor: Math.round(valor * 100) / 100,
      inscricoes_ate: ate,
      vagas,
      publico: texto('publico') === 'faixas_pretas' ? 'faixas_pretas' : 'todos',
    },
    aviso: data < hoje ? 'A data do evento já passou: ele não aparece para os atletas.' : '',
  };
}

// Texto da confirmação antes de excluir um evento (testável).
export function textoConfirmarExclusao(e, c = {}) {
  const total = c.total || 0, pagos = c.pagos || 0;
  if (!total) return `Excluir o evento "${e.titulo}"? Não dá para desfazer.`;
  return `Excluir o evento "${e.titulo}"?\n\nEle tem ${total} inscrito(s)` + (pagos ? `, ${pagos} com pagamento confirmado` : '') +
    '. As inscrições e os comprovantes desse evento também serão apagados, e não dá para desfazer.' +
    (pagos ? ' Se alguém já pagou, combine a devolução antes.' : '');
}

export function resumoInscritos(inscricoes, valor) {
  const pagos = inscricoes.filter(i => i.pago).length;
  const aguardando = Number(valor) > 0 ? inscricoes.filter(i => !i.pago && i.comprovante_path && !i.comprovante_recusado).length : 0;
  return { total: inscricoes.length, pagos, aguardando, aPagar: Number(valor) > 0 ? inscricoes.length - pagos : 0, recebido: pagos * (Number(valor) || 0) };
}

// Situação do pagamento de uma inscrição, para a coluna do admin.
export function situacaoPagamento(i, valor) {
  if (!(Number(valor) > 0)) return 'Gratuito';
  if (i.pago) return 'Confirmado';
  if (i.comprovante_path && i.comprovante_recusado) return 'Recusado: ' + i.comprovante_recusado;
  if (i.comprovante_path) return 'Aguardando sua confirmação';
  return 'Sem comprovante';
}

function el(tag, texto = '', classe = '') {
  const e = document.createElement(tag);
  if (texto !== '') e.textContent = texto;
  if (classe) e.className = classe;
  return e;
}

export function iniciarEventosPortal(sb) {
  const painel = document.getElementById('presidencia-eventos-portal');
  if (!painel || painel.dataset.iniciado) return;
  painel.dataset.iniciado = '1';
  const q = n => painel.querySelector(`[data-evp="${n}"]`);
  const form = q('form'), status = q('status'), lista = q('lista'), detalhe = q('detalhe');
  let eventos = [], contagem = new Map(), editando = null, aberto = null, carregado = false;

  async function carregar() {
    status.textContent = 'Consultando eventos…';
    const [ev, ins] = await Promise.all([
      sb.from('portal_eventos').select('*').order('data', { ascending: false }).order('id', { ascending: false }),
      sb.from('portal_inscricoes').select('evento_id,pago,comprovante_path,comprovante_recusado'),
    ]);
    if (ev.error || ins.error) { status.textContent = 'Não foi possível consultar os eventos. Tente de novo.'; return; }
    eventos = ev.data || [];
    contagem = new Map();
    for (const i of ins.data || []) {
      const c = contagem.get(i.evento_id) || { total: 0, pagos: 0, aguardando: 0 };
      c.total++; if (i.pago) c.pagos++; else if (i.comprovante_path && !i.comprovante_recusado) c.aguardando++;
      contagem.set(i.evento_id, c);
    }
    carregado = true;
    status.textContent = eventos.length ? '' : 'Nenhum evento cadastrado ainda.';
    desenharLista();
    if (aberto && eventos.some(e => e.id === aberto)) await abrirInscritos(aberto); else { aberto = null; detalhe.replaceChildren(); }
  }

  function desenharLista() {
    const hoje = hojeSP();
    lista.replaceChildren(...eventos.map(e => {
      const c = contagem.get(e.id) || { total: 0, pagos: 0, aguardando: 0 };
      const prazo = e.inscricoes_ate || e.data;
      const situacao = e.data < hoje ? 'Já aconteceu' : !e.aberto ? 'Inscrições encerradas' : prazo < hoje ? 'Prazo terminou' : 'Inscrições abertas';
      const card = el('div', '', 'rounded-xl border border-slate-700 bg-slate-800 p-3');
      card.append(
        el('p', e.titulo, 'font-semibold'),
        el('p', [TIPOS[e.tipo], dataBR(e.data) + (e.horario ? ' · ' + e.horario : ''), e.local, Number(e.valor) > 0 ? moeda.format(Number(e.valor)) : 'Gratuito',
          e.publico === 'faixas_pretas' ? 'Só faixas pretas' : null, e.vagas ? e.vagas + ' vagas' : null].filter(Boolean).join(' · '), 'text-xs text-slate-300'),
        el('p', `${situacao} · inscrições até ${dataBR(prazo)} · ${c.total} inscrito(s)` + (Number(e.valor) > 0 ? ` · ${c.pagos} confirmado(s)` : ''), 'text-xs text-sky-200 mt-1'));
      if (c.aguardando) card.append(el('p', `${c.aguardando} comprovante(s) esperando a sua confirmação`, 'text-xs font-semibold text-amber-300 mt-1'));
      const botoes = el('div', '', 'mt-2 flex flex-wrap gap-2');
      const botao = (rotulo, acao, classe) => {
        const b = el('button', rotulo, classe || 'rounded-lg border border-slate-600 px-3 py-1 text-xs text-slate-100 hover:bg-slate-700');
        b.type = 'button'; b.addEventListener('click', acao); botoes.append(b);
      };
      botao('Ver inscritos', () => abrirInscritos(e.id), 'rounded-lg bg-sky-700 px-3 py-1 text-xs font-semibold text-white hover:bg-sky-600');
      botao('Editar', () => editar(e));
      botao(e.aberto ? 'Encerrar inscrições' : 'Reabrir inscrições', () => alternarAberto(e));
      botao('Excluir evento', () => excluir(e, c), 'rounded-lg border border-red-700 px-3 py-1 text-xs text-red-200 hover:bg-red-950');
      card.append(botoes);
      return card;
    }));
  }

  function editar(e) {
    editando = e.id;
    for (const k of ['titulo', 'tipo', 'data', 'horario', 'local', 'valor', 'inscricoes_ate', 'vagas', 'publico', 'descricao']) {
      if (form.elements[k]) form.elements[k].value = e[k] ?? '';
    }
    q('salvar').textContent = 'Salvar alterações';
    q('cancelarEdicao').classList.remove('hidden');
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function limparFormulario() {
    editando = null; form.reset();
    q('salvar').textContent = 'Cadastrar evento';
    q('cancelarEdicao').classList.add('hidden');
  }

  async function alternarAberto(e) {
    const { error } = await sb.from('portal_eventos').update({ aberto: !e.aberto }).eq('id', e.id);
    status.textContent = error ? 'Não foi possível mudar as inscrições.' : (e.aberto ? 'Inscrições encerradas.' : 'Inscrições reabertas.');
    await carregar();
  }

  // Exclui o evento, as inscrições dele e os comprovantes guardados. Não dá para desfazer.
  async function excluir(e, c) {
    if (!confirm(textoConfirmarExclusao(e, c))) return;
    status.textContent = 'Excluindo…';
    const pasta = `eventos/${e.id}`;
    const { data: arquivos } = await sb.storage.from('comprovantes').list(pasta, { limit: 1000 });
    const { error } = await sb.from('portal_eventos').delete().eq('id', e.id);
    if (error) { status.textContent = 'Não foi possível excluir o evento.'; return; }
    let aviso = '';
    if (arquivos && arquivos.length) {
      const { error: eArq } = await sb.storage.from('comprovantes').remove(arquivos.map(a => `${pasta}/${a.name}`));
      if (eArq) aviso = ' Os comprovantes desse evento continuam guardados na pasta fechada.';
    }
    if (aberto === e.id) { aberto = null; detalhe.replaceChildren(); }
    if (editando === e.id) limparFormulario();
    await carregar();
    status.textContent = `Evento "${e.titulo}" excluído.` + aviso;
  }

  async function abrirInscritos(id) {
    aberto = id;
    const ev = eventos.find(e => e.id === id);
    detalhe.replaceChildren(el('p', 'Consultando inscritos…', 'text-sm text-slate-300'));
    const { data, error } = await sb.from('portal_inscricoes')
      .select('id,pago,inscrito_por,criado_em,comprovante_path,comprovante_enviado_em,comprovante_recusado,peso,altura,modalidade,atletas(registro,nome,associacao,graduacao,estilo,sexo,nascimento)')
      .eq('evento_id', id).order('criado_em');
    if (error) { detalhe.replaceChildren(el('p', 'Não foi possível consultar os inscritos.', 'text-sm text-red-300')); return; }
    const linhas = (data || []).map(i => ({ ...i, a: i.atletas || {} }))
      .sort((x, y) => String(x.a.associacao).localeCompare(String(y.a.associacao), 'pt-BR') || String(x.a.nome).localeCompare(String(y.a.nome), 'pt-BR'));
    const r = resumoInscritos(linhas, ev.valor);
    const topo = el('div', '', 'flex flex-wrap items-center justify-between gap-2');
    topo.append(el('h3', `Inscritos · ${ev.titulo}`, 'font-semibold'));
    const excel = el('button', 'Baixar lista (Excel)', 'rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-600 disabled:opacity-50');
    excel.type = 'button'; excel.disabled = !linhas.length;
    excel.addEventListener('click', () => baixarExcel(ev, linhas));
    topo.append(excel);
    const resumo = el('p', `${r.total} inscrito(s)` + (Number(ev.valor) > 0 ? ` · ${r.pagos} confirmado(s) · ${r.aguardando} esperando sua confirmação · ${r.aPagar} sem pagamento confirmado · recebido ${moeda.format(r.recebido)}` : ''), 'text-sm text-slate-300');
    const tabela = el('table', '', 'w-full min-w-[40rem] text-left text-sm');
    const cab = el('tr', '', 'text-slate-400');
    const competicao = ev.tipo === 'competicao';
    for (const t of ['Atleta', 'Associação', 'Graduação', ...(competicao ? ['Modalidade', 'Peso', 'Altura'] : []), 'Inscrito por', ...(Number(ev.valor) > 0 ? ['Comprovante', 'Confirmado'] : []), '']) { const th = el('th', t, 'p-2'); th.scope = 'col'; cab.append(th); }
    const corpo = el('tbody', '', 'divide-y divide-slate-800');
    for (const l of linhas) {
      const tr = el('tr');
      tr.append(el('td', l.a.nome || '', 'p-2'), el('td', l.a.associacao || '', 'p-2'), el('td', l.a.graduacao || '', 'p-2'));
      if (competicao) tr.append(el('td', MODALIDADES[l.modalidade] || '—', 'p-2'), el('td', l.peso != null ? l.peso + ' kg' : '—', 'p-2'), el('td', l.altura != null ? l.altura + ' cm' : '—', 'p-2'));
      tr.append(el('td', INSCRITO_POR[l.inscrito_por] || l.inscrito_por, 'p-2'));
      if (Number(ev.valor) > 0) {
        const tdC = el('td', '', 'p-2 text-xs');
        tdC.append(el('span', situacaoPagamento(l, ev.valor), l.pago ? 'block text-emerald-300' : l.comprovante_recusado ? 'block text-red-300' : l.comprovante_path ? 'block text-amber-300' : 'block text-slate-400'));
        if (l.comprovante_path) {
          const ver = el('button', 'Ver comprovante' + (l.comprovante_enviado_em ? ' (' + dataBR(l.comprovante_enviado_em) + ')' : ''), 'mt-1 text-sky-300 underline');
          ver.type = 'button';
          ver.addEventListener('click', async () => {
            const janela = window.open('', '_blank');
            const { data: link, error: eL } = await sb.storage.from('comprovantes').createSignedUrl(l.comprovante_path, 600);
            if (eL || !link?.signedUrl) { if (janela) janela.close(); status.textContent = 'Não foi possível abrir o comprovante.'; return; }
            if (janela) janela.location.href = link.signedUrl; else window.location.href = link.signedUrl;
          });
          tdC.append(ver);
          if (!l.pago && !l.comprovante_recusado) {
            const recusar = el('button', 'Recusar', 'mt-1 ml-2 text-red-300 underline');
            recusar.type = 'button';
            recusar.addEventListener('click', async () => {
              const motivo = (prompt('Por que o comprovante não foi aceito? O atleta vai ler este motivo.', 'valor ou data não conferem') || '').trim().slice(0, 200);
              if (!motivo) return;
              const { error: eR } = await sb.from('portal_inscricoes').update({ comprovante_recusado: motivo }).eq('id', l.id);
              if (eR) { status.textContent = 'Não foi possível recusar.'; return; }
              await carregar();
            });
            tdC.append(recusar);
          }
        }
        tr.append(tdC);
        const td = el('td', '', 'p-2'); const cx = document.createElement('input');
        cx.type = 'checkbox'; cx.checked = !!l.pago; cx.setAttribute('aria-label', `Confirmar pagamento de ${l.a.nome}`);
        cx.addEventListener('change', async () => {
          cx.disabled = true;
          const { error: e2 } = await sb.from('portal_inscricoes').update(cx.checked ? { pago: true, comprovante_recusado: null } : { pago: false }).eq('id', l.id);
          cx.disabled = false;
          if (e2) { cx.checked = !cx.checked; status.textContent = 'Não foi possível marcar o pagamento.'; return; }
          await carregar();
        });
        td.append(cx); tr.append(td);
      }
      const tdR = el('td', '', 'p-2'); const rem = el('button', 'Remover', 'text-xs text-red-300 underline');
      rem.type = 'button';
      rem.addEventListener('click', async () => {
        if (!confirm(`Remover a inscrição de ${l.a.nome}?`)) return;
        const { error: e3 } = await sb.from('portal_inscricoes').delete().eq('id', l.id);
        if (e3) { status.textContent = 'Não foi possível remover.'; return; }
        await carregar();
      });
      tdR.append(rem); tr.append(tdR);
      corpo.append(tr);
    }
    const thead = el('thead'); thead.append(cab); tabela.append(thead, corpo);
    const caixa = el('div', '', 'overflow-x-auto rounded-xl border border-slate-700');
    caixa.append(linhas.length ? tabela : el('p', 'Ninguém se inscreveu ainda.', 'p-3 text-sm text-slate-300'));
    detalhe.replaceChildren(topo, resumo, caixa);
  }

  function baixarExcel(ev, linhas) {
    try {
      const wb = XLSX.utils.book_new();
      for (const aba of montarAbasInscritos(ev, linhas)) {
        const ws = XLSX.utils.json_to_sheet(aba.linhas);
        ws['!autofilter'] = { ref: ws['!ref'] };
        XLSX.utils.book_append_sheet(wb, ws, aba.nome);
      }
      const nome = ev.titulo.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w]+/g, '_').slice(0, 40);
      XLSX.writeFile(wb, `${hojeSP()}_inscritos_${nome}.xlsx`);
    } catch {
      status.textContent = 'Não foi possível gerar a planilha. Recarregue a página e tente de novo.';
    }
  }

  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    const campos = Object.fromEntries(new FormData(form).entries());
    const r = lerFormularioEvento(campos);
    if (r.erro) { status.textContent = r.erro; return; }
    q('salvar').disabled = true;
    const consulta = editando
      ? sb.from('portal_eventos').update(r.evento).eq('id', editando)
      : sb.from('portal_eventos').insert(r.evento);
    const { error } = await consulta;
    q('salvar').disabled = false;
    if (error) { status.textContent = 'Não foi possível salvar o evento. Confira os campos e tente de novo.'; return; }
    const msg = (editando ? 'Evento atualizado.' : 'Evento cadastrado. Ele já aparece para os atletas e presidentes no portal.') + (r.aviso ? ' ' + r.aviso : '');
    limparFormulario();
    await carregar();
    status.textContent = msg;
  });
  q('cancelarEdicao').addEventListener('click', limparFormulario);
  q('atualizar').addEventListener('click', () => void carregar());
  painel.addEventListener('toggle', () => { if (painel.open && !carregado) void carregar(); });
  if (painel.open) void carregar();
}
