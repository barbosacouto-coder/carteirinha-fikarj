// Controle de anuidades FIKARJ 2027 na Visão da Presidência.
// Quem já renovou, quem falta, quanto falta receber pela tabela de valores
// e quantas renovações ainda não têm o pagamento lançado no Financeiro.
// Só consulta o banco: nada é gravado. Não mostra nem exporta CPF ou contatos.

const ANO = 2027;
const PAGINA = 1000;
const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const CATEGORIA = { preta: 'Faixa preta (Dan)', '1kyu': '1º Kyu', kyu_10_2: '10º ao 2º Kyu' };

const hojeSP = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
const dataBR = iso => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '');
const ativo = a => ['2026', '2027'].includes(String(a.anuidade ?? '').trim());
const nomeProprio = nome => String(nome || '').toLowerCase().replace(/(^|\s)(\S)/g, (_, e, c) => e + c.toUpperCase())
  .replace(/ (Da|De|Do|Das|Dos|E) /g, s => s.toLowerCase());

// Preço da anuidade para a categoria na data: a faixa de valor vigente; depois da última, vale a última.
export function precoNaData(tabela, tipo, categoria, dia) {
  const faixas = tabela.filter(t => t.tipo === tipo && t.categoria === categoria && Number(t.ano) === ANO)
    .sort((x, y) => String(x.valido_ate || '9999').localeCompare(String(y.valido_ate || '9999')));
  if (!faixas.length) return null;
  const vigente = faixas.find(t => !t.valido_ate || String(t.valido_ate) >= dia) || faixas[faixas.length - 1];
  return Number(vigente.valor);
}

// Data em que o preço da anuidade FIKARJ sobe, se ainda não subiu (fim do valor promocional).
export function fimDoDesconto(tabela, dia) {
  const datas = [...new Set(tabela.filter(t => t.tipo === 'anuidade_fikarj' && Number(t.ano) === ANO && t.valido_ate)
    .map(t => String(t.valido_ate)))].sort();
  return datas.length > 1 && datas[0] >= dia ? datas[0] : null;
}

// Cálculo puro (testável).
export function montarControle({ atletas = [], cobrancas = [], tabela = [], associacoes = [] }, dia = hojeSP()) {
  const nomes = Object.fromEntries(associacoes.map(a => [a.sigla, a.nome]));
  const porAtleta = new Map(cobrancas.map(c => [c.atleta_id, c]));
  const desconto = fimDoDesconto(tabela, dia);
  const diaDepois = desconto ? new Date(Date.parse(`${desconto}T12:00:00Z`) + 86400000).toISOString().slice(0, 10) : dia;

  const pessoas = atletas.filter(ativo).map(a => {
    const c = porAtleta.get(a.id) || {};
    const categoria = c.categoria || null;
    const lancado = c.status_fikarj === 'pago';
    const renovou = String(a.anuidade).trim() === String(ANO) || lancado;
    return {
      id: a.id,
      nome: nomeProprio(a.nome),
      sigla: a.associacao || 'Sem associação',
      graduacao: a.graduacao || '',
      categoria,
      renovou,
      lancado,
      valorLancado: lancado ? Number(c.valor_fikarj) || 0 : 0,
      precoAgora: categoria ? precoNaData(tabela, 'anuidade_fikarj', categoria, dia) : null,
      precoDepois: categoria ? precoNaData(tabela, 'anuidade_fikarj', categoria, diaDepois) : null,
      preta: categoria === 'preta',
      cnkbEmDia: String(a.anuidade_cnkb ?? '').trim() === String(ANO) || c.status_cnkb === 'pago',
    };
  });

  const soma = (lista, campo) => lista.reduce((n, p) => n + (Number(p[campo]) || 0), 0);
  const faltam = pessoas.filter(p => !p.renovou);
  const total = {
    ativos: pessoas.length,
    renovaram: pessoas.length - faltam.length,
    faltam: faltam.length,
    renovacaoPct: pessoas.length ? Math.round(((pessoas.length - faltam.length) / pessoas.length) * 100) : 0,
    aReceberAgora: soma(faltam, 'precoAgora'),
    aReceberDepois: soma(faltam, 'precoDepois'),
    lancadoFinanceiro: soma(pessoas, 'valorLancado'),
    pagamentosLancados: pessoas.filter(p => p.lancado).length,
    renovadosSemLancamento: pessoas.filter(p => p.renovou && !p.lancado).length,
    pretas: pessoas.filter(p => p.preta).length,
    faltaCnkb: pessoas.filter(p => p.preta && !p.cnkbEmDia).length,
    semCategoria: pessoas.filter(p => !p.categoria).length,
  };

  const grupos = new Map();
  for (const p of pessoas) {
    if (!grupos.has(p.sigla)) grupos.set(p.sigla, { sigla: p.sigla, nome: nomes[p.sigla] || p.sigla, pessoas: [] });
    grupos.get(p.sigla).pessoas.push(p);
  }
  const porAssociacao = [...grupos.values()].map(g => {
    const f = g.pessoas.filter(p => !p.renovou);
    return {
      sigla: g.sigla,
      nome: g.nome,
      ativos: g.pessoas.length,
      renovaram: g.pessoas.length - f.length,
      faltam: f.length,
      aReceberAgora: soma(f, 'precoAgora'),
      semLancamento: g.pessoas.filter(p => p.renovou && !p.lancado).length,
      faltaCnkb: g.pessoas.filter(p => p.preta && !p.cnkbEmDia).length,
    };
  }).sort((x, y) => y.faltam - x.faltam || y.ativos - x.ativos || x.sigla.localeCompare(y.sigla, 'pt-BR'));

  const ordem = (x, y) => x.sigla.localeCompare(y.sigla, 'pt-BR') || x.nome.localeCompare(y.nome, 'pt-BR');
  return {
    dia, desconto, total, porAssociacao,
    faltam: faltam.sort(ordem),
    semLancamento: pessoas.filter(p => p.renovou && !p.lancado).sort(ordem),
  };
}

function el(tag, texto = '', classe = '') {
  const e = document.createElement(tag);
  if (texto) e.textContent = texto;
  if (classe) e.className = classe;
  return e;
}

export function iniciarControleAnuidades(sb) {
  const painel = document.getElementById('presidencia-anuidades-controle');
  if (!painel || painel.dataset.iniciado) return;
  painel.dataset.iniciado = '1';
  const q = nome => painel.querySelector(`[data-anu="${nome}"]`);
  const status = q('status'), atualizar = q('atualizar'), excel = q('excel'), filtro = q('filtro');
  let dados = null, ocupada = false;

  async function buscarTudo(consulta) {
    const tudo = [];
    for (let i = 0; ; i += PAGINA) {
      const { data, error } = await consulta().range(i, i + PAGINA - 1);
      if (error || !Array.isArray(data)) throw new Error('consulta');
      tudo.push(...data);
      if (data.length < PAGINA) return tudo;
    }
  }

  function cartao(rotulo, valor, cor, detalhe = '') {
    const c = el('div', '', 'rounded-xl border border-slate-700 bg-slate-800 p-3');
    c.append(el('strong', String(valor), `block text-2xl ${cor}`), el('span', rotulo, 'block text-sm'));
    if (detalhe) c.append(el('span', detalhe, 'block text-xs text-slate-400'));
    return c;
  }

  function tabela(cabecalho, linhas, minimo = '40rem') {
    const t = el('table', '', `w-full min-w-[${minimo}] text-left text-sm`);
    const thead = el('thead', '', 'text-slate-400'), tbody = el('tbody', '', 'divide-y divide-slate-800');
    const tr = el('tr');
    for (const titulo of cabecalho) { const th = el('th', titulo, 'p-2'); th.scope = 'col'; tr.append(th); }
    thead.append(tr);
    for (const linha of linhas) {
      const r = el('tr');
      for (const [texto, classe] of linha) r.append(el('td', String(texto), `p-2 ${classe || ''}`));
      tbody.append(r);
    }
    t.append(thead, tbody);
    return t;
  }

  const destaque = (n, cor) => [n, n > 0 ? `font-semibold ${cor}` : 'text-slate-400'];

  function renderizar() {
    const { total: t, desconto } = dados;
    q('aviso').textContent = desconto
      ? `O valor com desconto vale até ${dataBR(desconto)}. Depois dessa data, o que falta receber sobe de ${moeda.format(t.aReceberAgora)} para ${moeda.format(t.aReceberDepois)}.`
      : 'Valores da Tabela Oficial de Custas 2027: faixa preta R$ 150, 1º Kyu R$ 75 e 10º ao 2º Kyu R$ 55, a pagar até 28/02/2027.';
    q('cartoes').replaceChildren(
      cartao('Atletas ativos', t.ativos, 'text-sky-200'),
      cartao('Já renovaram 2027', `${t.renovaram} (${t.renovacaoPct}%)`, 'text-emerald-300'),
      cartao('Faltam renovar', t.faltam, 'text-amber-300'),
      cartao('Falta receber', moeda.format(t.aReceberAgora), 'text-amber-300', desconto ? `com desconto até ${dataBR(desconto)}` : 'pela tabela atual'),
      cartao('Lançado no Financeiro', moeda.format(t.lancadoFinanceiro), 'text-sky-200', `${t.pagamentosLancados} pagamentos`),
      cartao('Renovados sem pagamento lançado', t.renovadosSemLancamento, 'text-amber-300', 'conferir no Financeiro'),
    );
    q('cnkb').textContent = t.pretas
      ? `Anuidade CNKB: ${t.pretas - t.faltaCnkb} das ${t.pretas} faixas pretas ativas estão com 2027 no cadastro; faltam ${t.faltaCnkb}.`
      : '';
    q('tabela').replaceChildren(tabela(
      ['Associação', 'Ativos', 'Renovaram', 'Faltam', 'Falta receber', 'Sem pagamento lançado', 'CNKB falta'],
      dados.porAssociacao.map(g => [[g.sigla, 'font-semibold'], [g.ativos], destaque(g.renovaram, 'text-emerald-300'),
        destaque(g.faltam, 'text-amber-300'), [g.aReceberAgora ? moeda.format(g.aReceberAgora) : '—'],
        destaque(g.semLancamento, 'text-amber-300'), destaque(g.faltaCnkb, 'text-amber-300')]),
    ));
    const siglas = dados.porAssociacao.map(g => g.sigla).sort((x, y) => x.localeCompare(y, 'pt-BR'));
    const escolhida = filtro.value;
    filtro.replaceChildren(new Option('Todas as associações', ''), ...siglas.map(s => new Option(s, s)));
    filtro.value = siglas.includes(escolhida) ? escolhida : '';
    renderizarLista();
    excel.disabled = false;
  }

  function renderizarLista() {
    const sigla = filtro.value;
    const lista = dados.faltam.filter(p => !sigla || p.sigla === sigla);
    q('lista').replaceChildren(lista.length
      ? tabela(['Atleta', 'Associação', 'Graduação', dados.desconto ? `Valor até ${dataBR(dados.desconto)}` : 'Valor', ...(dados.desconto ? ['Valor depois'] : [])],
        lista.map(p => [[p.nome], [p.sigla], [p.graduacao], [p.precoAgora != null ? moeda.format(p.precoAgora) : '—'],
          ...(dados.desconto ? [[p.precoDepois != null ? moeda.format(p.precoDepois) : '—']] : [])]))
      : el('p', 'Ninguém faltando renovar aqui.', 'p-3 text-sm text-emerald-300'));
  }

  function gerarExcel() {
    const valor = n => (n == null ? '' : n);
    const wb = XLSX.utils.book_new();
    const ws1 = XLSX.utils.json_to_sheet(dados.porAssociacao.map(g => ({
      'Sigla': g.sigla, 'Associação': g.nome, 'Ativos': g.ativos, 'Renovaram 2027': g.renovaram, 'Faltam': g.faltam,
      'Falta receber (R$)': g.aReceberAgora, 'Renovados sem pagamento lançado': g.semLancamento, 'Faixas pretas sem CNKB 2027': g.faltaCnkb,
    })));
    const ws2 = XLSX.utils.json_to_sheet(dados.faltam.length ? dados.faltam.map(p => ({
      'Associação': p.sigla, 'Atleta': p.nome, 'Graduação': p.graduacao, 'Categoria': CATEGORIA[p.categoria] || '',
      'Valor agora (R$)': valor(p.precoAgora), 'Valor depois do desconto (R$)': valor(p.precoDepois),
    })) : [{ 'Associação': '', 'Atleta': 'Ninguém faltando' }]);
    const ws3 = XLSX.utils.json_to_sheet(dados.semLancamento.length ? dados.semLancamento.map(p => ({
      'Associação': p.sigla, 'Atleta': p.nome, 'Graduação': p.graduacao, 'Categoria': CATEGORIA[p.categoria] || '',
    })) : [{ 'Associação': '', 'Atleta': 'Todos lançados' }]);
    for (const ws of [ws1, ws2, ws3]) ws['!autofilter'] = { ref: ws['!ref'] };
    XLSX.utils.book_append_sheet(wb, ws1, 'Por associação');
    XLSX.utils.book_append_sheet(wb, ws2, 'Faltam renovar');
    XLSX.utils.book_append_sheet(wb, ws3, 'Sem pagamento lançado');
    XLSX.writeFile(wb, `${hojeSP()}_controle_anuidades_${ANO}.xlsx`);
  }

  async function consultar() {
    if (ocupada) return;
    ocupada = true;
    atualizar.disabled = true;
    status.textContent = 'Consultando atletas, pagamentos e tabela de valores…';
    try {
      const [atletas, cobrancas, tabelaValores, associacoes] = await Promise.all([
        buscarTudo(() => sb.from('atletas').select('id,nome,associacao,anuidade,anuidade_cnkb,graduacao').in('anuidade', ['2026', '2027']).order('id')),
        buscarTudo(() => sb.from('pag_v_anuidades_2027').select('atleta_id,categoria,status_fikarj,valor_fikarj,status_cnkb').order('atleta_id')),
        sb.rpc('pag_tabela_anuidade_2027').then(({ data, error }) => { if (error) throw error; return data || []; }),
        buscarTudo(() => sb.from('associacoes').select('sigla,nome').order('sigla')),
      ]);
      dados = montarControle({ atletas, cobrancas, tabela: tabelaValores, associacoes });
      q('conteudo').classList.remove('hidden');
      renderizar();
      status.textContent = `Atualizado às ${new Date().toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' })}.`;
    } catch {
      status.textContent = dados ? 'Falha ao atualizar. A tela mostra a última consulta.' : 'Não foi possível consultar as anuidades. Tente atualizar de novo.';
    } finally {
      ocupada = false;
      atualizar.disabled = false;
    }
  }

  atualizar.addEventListener('click', () => void consultar());
  filtro.addEventListener('change', () => { if (dados) renderizarLista(); });
  excel.addEventListener('click', () => {
    try { gerarExcel(); } catch { status.textContent = 'Não foi possível gerar a planilha. Recarregue a página e tente de novo.'; }
  });
  painel.addEventListener('toggle', () => { if (painel.open && !dados) void consultar(); });
  if (painel.open) void consultar();
}
