// Aba "Autorização de imagem" do painel: mostra quem já respondeu o termo de uso de imagem na carteirinha,
// quem recusou e quem está pendente, por associação, e gera a relação em Excel e PDF.
// Só consulta. Vale sempre a resposta mais recente de cada atleta; o CPF do responsável não é buscado.
const iniciadas = new WeakSet();
const PAGINA = 1000; // limite de linhas por consulta do Supabase

export const SITUACOES = {
  autorizado: 'Autorizou',
  recusado: 'Não autorizou',
  pendente: 'Pendente',
  vencido: 'Vencida'
};
const CORES = {
  autorizado: 'text-emerald-300',
  recusado: 'text-red-300',
  pendente: 'text-amber-300',
  vencido: 'text-amber-300'
};

const hojeSP = (agora = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(agora);
const dataBR = iso => iso ? new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '';
const semAcento = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Regra da federação: até 31/01/2027 vale anuidade 2026 ou 2027; depois, somente 2027.
export function anuidadeEmDia(anuidade, agora = new Date()) {
  return (hojeSP(agora) <= '2027-01-31' ? /202[67]/ : /2027/).test(String(anuidade || ''));
}

// Resposta mais recente de cada atleta (empate na data: a de maior id).
export function ultimasRespostas(respostas) {
  const ultima = new Map();
  for (const r of respostas) {
    const o = ultima.get(r.atleta_id);
    const d = o ? new Date(r.respondido_em) - new Date(o.respondido_em) : 1;
    if (d > 0 || (d === 0 && r.id > o.id)) ultima.set(r.atleta_id, r);
  }
  return ultima;
}

export function situacaoImagem(resposta, agora = new Date()) {
  return !resposta ? 'pendente' : new Date(resposta.valido_ate) <= agora ? 'vencido' : resposta.autoriza ? 'autorizado' : 'recusado';
}

export function montarRelacao(atletas, respostas, agora = new Date()) {
  const ultima = ultimasRespostas(respostas);
  return atletas.map(a => {
    const r = ultima.get(a.id);
    const situacao = situacaoImagem(r, agora);
    return {
      registro: a.registro, nome: a.nome || '', associacao: a.associacao || 'Sem associação', graduacao: a.graduacao || '',
      anuidade: a.anuidade || '', emDia: anuidadeEmDia(a.anuidade, agora), situacao,
      respondidoEm: r?.respondido_em || null, validoAte: r?.valido_ate || null, responsavel: r?.responsavel_nome || ''
    };
  }).sort((x, y) => x.associacao.localeCompare(y.associacao, 'pt-BR') || x.nome.localeCompare(y.nome, 'pt-BR'));
}

export function resumir(linhas) {
  const grupos = new Map();
  for (const l of linhas) {
    if (!grupos.has(l.associacao)) grupos.set(l.associacao, { associacao: l.associacao, total: 0, autorizado: 0, recusado: 0, pendente: 0 });
    const g = grupos.get(l.associacao);
    g.total += 1;
    g[l.situacao === 'vencido' ? 'pendente' : l.situacao] += 1;
  }
  return [...grupos.values()];
}

export function filtrar(linhas, { associacao = '', situacao = '', busca = '', soEmDia = true } = {}) {
  const termo = semAcento(busca).trim();
  return linhas.filter(l => (!soEmDia || l.emDia) && (!associacao || l.associacao === associacao) &&
    (!situacao || (situacao === 'falta' ? l.situacao === 'pendente' || l.situacao === 'vencido' : l.situacao === situacao)) &&
    (!termo || semAcento(l.nome).includes(termo) || String(l.registro ?? '') === termo));
}

function el(tag, texto = '', classe = '') {
  const e = document.createElement(tag);
  if (texto !== '') e.textContent = texto;
  if (classe) e.className = classe;
  return e;
}

export function iniciarAutorizacoesImagem(sb) {
  const painel = document.getElementById('presidencia-imagem');
  if (!painel || iniciadas.has(painel)) return;
  iniciadas.add(painel);
  const q = nome => painel.querySelector(`[data-img="${nome}"]`);
  const status = q('status'), atualizar = q('atualizar'), excel = q('excel'), pdf = q('pdf');
  let relacao = [], nomes = {}, carregada = false, ocupada = false;

  async function buscarTudo(consulta) {
    const tudo = [];
    for (let i = 0; ; i += PAGINA) {
      const { data, error } = await consulta().range(i, i + PAGINA - 1);
      if (error || !Array.isArray(data)) throw new Error('consulta');
      tudo.push(...data);
      if (data.length < PAGINA) return tudo;
    }
  }

  const filtros = () => ({ associacao: q('associacao').value, situacao: q('situacao').value, busca: q('busca').value, soEmDia: q('anuidade').value === 'dia' });
  // O resumo acompanha só o filtro de anuidade: assim a comparação entre associações fica sempre completa.
  const base = () => filtrar(relacao, { soEmDia: filtros().soEmDia });

  function descricaoFiltro() {
    const f = filtros();
    return [f.associacao || 'Todas as associações', q('situacao').selectedOptions[0].textContent,
      f.soEmDia ? 'anuidade em dia' : 'inclui inativos', f.busca.trim() && `busca "${f.busca.trim()}"`].filter(Boolean).join(' · ');
  }

  function linhaTabela(celulas, tag = 'td') {
    const tr = el('tr');
    for (const c of celulas) {
      const td = el(tag, '', 'p-2');
      if (tag === 'th') td.scope = 'col';
      if (c instanceof Node) td.append(c); else td.textContent = c;
      tr.append(td);
    }
    return tr;
  }

  function tabela(cabecalho, linhas) {
    const t = el('table', '', 'w-full min-w-[34rem] text-left text-sm');
    const thead = el('thead', '', 'text-slate-400'), tbody = el('tbody', '', 'divide-y divide-slate-800');
    thead.append(linhaTabela(cabecalho, 'th'));
    tbody.append(...linhas);
    t.append(thead, tbody);
    return t;
  }

  function renderizar() {
    const todos = base(), resumo = resumir(todos);
    const soma = k => resumo.reduce((n, g) => n + g[k], 0);
    q('cartoes').replaceChildren(...[['Atletas', todos.length, 'text-sky-200'], ['Autorizaram', soma('autorizado'), CORES.autorizado],
      ['Não autorizaram', soma('recusado'), CORES.recusado], ['Pendentes', soma('pendente'), CORES.pendente]].map(([rotulo, n, cor]) => {
      const c = el('div', '', 'rounded-xl border border-slate-700 bg-slate-800 p-3');
      c.append(el('strong', String(n), `block text-2xl ${cor}`), el('span', rotulo, 'text-sm'));
      return c;
    }));
    q('resumo').replaceChildren(tabela(['Associação', 'Atletas', 'Autorizaram', 'Não autorizaram', 'Pendentes'], resumo.map(g => {
      const b = el('button', g.associacao, 'text-left font-semibold text-sky-300 underline');
      b.type = 'button';
      b.title = nomes[g.associacao] || g.associacao;
      b.setAttribute('aria-label', `Ver atletas de ${nomes[g.associacao] || g.associacao}`);
      b.addEventListener('click', () => { q('associacao').value = g.associacao; renderizar(); q('contagem').scrollIntoView({ block: 'center' }); });
      return linhaTabela([b, String(g.total), String(g.autorizado), String(g.recusado), String(g.pendente)]);
    })));
    const lista = filtrar(relacao, filtros());
    q('contagem').textContent = `${lista.length} atleta(s) · ${descricaoFiltro()}`;
    q('lista').replaceChildren(lista.length
      ? tabela(['Reg.', 'Atleta', 'Associação', 'Situação', 'Respondeu em', 'Válida até'], lista.map(l => linhaTabela([
        String(l.registro ?? ''), l.nome, l.associacao, el('span', SITUACOES[l.situacao], `font-semibold ${CORES[l.situacao]}`), dataBR(l.respondidoEm), dataBR(l.validoAte)])))
      : el('p', 'Nenhum atleta com esses filtros.', 'p-3 text-sm text-slate-300'));
    excel.disabled = pdf.disabled = !lista.length;
  }

  function gerarExcel() {
    const resumo = resumir(base()), lista = filtrar(relacao, filtros());
    const wb = XLSX.utils.book_new();
    const ws1 = XLSX.utils.json_to_sheet(lista.map(l => ({
      'Registro': l.registro ?? '', 'Atleta': l.nome, 'Associação': l.associacao, 'Graduação': l.graduacao, 'Anuidade': l.anuidade,
      'Situação': SITUACOES[l.situacao], 'Respondeu em': dataBR(l.respondidoEm), 'Válida até': dataBR(l.validoAte), 'Responsável (menor)': l.responsavel
    })));
    ws1['!cols'] = [10, 40, 16, 20, 12, 16, 14, 14, 36].map(wch => ({ wch }));
    ws1['!autofilter'] = { ref: ws1['!ref'] };
    const ws2 = XLSX.utils.json_to_sheet(resumo.map(g => ({
      'Sigla': g.associacao, 'Associação': nomes[g.associacao] || g.associacao, 'Atletas': g.total, 'Autorizaram': g.autorizado, 'Não autorizaram': g.recusado, 'Pendentes': g.pendente
    })));
    ws2['!cols'] = [14, 60, 10, 12, 16, 12].map(wch => ({ wch }));
    XLSX.utils.book_append_sheet(wb, ws1, 'Atletas');
    XLSX.utils.book_append_sheet(wb, ws2, 'Por associação');
    XLSX.writeFile(wb, `${hojeSP()}_autorizacao_imagem_fikarj.xlsx`);
  }

  function gerarPdf() {
    const lista = filtrar(relacao, filtros());
    const doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' });
    const colunas = [[14, 'Reg.', 14], [28, 'Atleta', 78], [108, 'Associação', 28], [138, 'Situação', 28], [168, 'Válida até', 28]];
    const cortar = (t, largura) => {
      let s = String(t ?? '');
      if (doc.getTextWidth(s) <= largura) return s;
      while (s && doc.getTextWidth(s + '...') > largura) s = s.slice(0, -1);
      return s + '...';
    };
    let y = 0;
    const cabecalho = () => {
      doc.setFont('helvetica', 'bold'); doc.setFontSize(9);
      colunas.forEach(([x, t]) => doc.text(t, x, y));
      doc.line(14, y + 1.5, 196, y + 1.5);
      doc.setFont('helvetica', 'normal'); y += 6;
    };
    doc.setFont('helvetica', 'bold'); doc.setFontSize(14);
    doc.text('FIKARJ - Autorização de uso de imagem', 14, 16);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
    const topo = doc.splitTextToSize(`${descricaoFiltro()} · ${lista.length} atleta(s) · gerado em ${dataBR(new Date())}`, 182);
    doc.text(topo, 14, 22);
    y = 24 + topo.length * 5;
    cabecalho();
    for (const l of lista) {
      if (y > 282) { doc.addPage(); y = 16; cabecalho(); }
      [l.registro, l.nome, l.associacao, SITUACOES[l.situacao], dataBR(l.validoAte)].forEach((t, i) => doc.text(cortar(t, colunas[i][2]), colunas[i][0], y));
      y += 5.5;
    }
    const paginas = doc.getNumberOfPages();
    for (let p = 1; p <= paginas; p++) { doc.setPage(p); doc.setFontSize(8); doc.text(`Página ${p} de ${paginas}`, 196, 291, { align: 'right' }); }
    doc.save(`${hojeSP()}_autorizacao_imagem_fikarj.pdf`);
  }

  async function consultar() {
    if (ocupada) return;
    ocupada = true;
    atualizar.disabled = true;
    status.textContent = 'Consultando as autorizações…';
    try {
      const [atletas, respostas, assocs] = await Promise.all([
        buscarTudo(() => sb.from('atletas').select('id,registro,nome,associacao,graduacao,anuidade').order('id')),
        buscarTudo(() => sb.from('autorizacoes_imagem').select('id,atleta_id,autoriza,responsavel_nome,respondido_em,valido_ate').order('id')),
        buscarTudo(() => sb.from('associacoes').select('sigla,nome').order('sigla'))
      ]);
      nomes = Object.fromEntries(assocs.map(a => [a.sigla, a.nome]));
      relacao = montarRelacao(atletas, respostas);
      const sel = q('associacao'), escolhida = sel.value;
      const siglas = [...new Set(relacao.map(l => l.associacao))];
      sel.replaceChildren(new Option('Todas', ''), ...siglas.map(s => new Option(s, s)));
      sel.value = siglas.includes(escolhida) ? escolhida : '';
      carregada = true;
      q('conteudo').classList.remove('hidden');
      renderizar();
      status.textContent = `Atualizado às ${new Date().toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' })}.`;
    } catch {
      status.textContent = carregada ? 'Falha ao atualizar. A tela mostra a última consulta.' : 'Autorizações indisponíveis. Tente atualizar novamente.';
    } finally {
      ocupada = false;
      atualizar.disabled = false;
    }
  }

  const baixar = gerar => () => {
    try { gerar(); } catch { status.textContent = 'Não foi possível gerar o arquivo. Recarregue a página e tente de novo.'; }
  };
  ['associacao', 'situacao', 'anuidade'].forEach(n => q(n).addEventListener('change', renderizar));
  q('busca').addEventListener('input', renderizar);
  atualizar.addEventListener('click', () => void consultar());
  excel.addEventListener('click', baixar(gerarExcel));
  pdf.addEventListener('click', baixar(gerarPdf));
  painel.addEventListener('toggle', () => { if (painel.open && !carregada) void consultar(); });
  if (painel.open) void consultar();
}
