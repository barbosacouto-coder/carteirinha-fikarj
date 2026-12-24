// Indicadores da federação na Visão da Presidência: filiados por associação, renovação 2026 x 2027,
// exames de faixa agendados e diplomas CNKB pendentes, tudo numa tela só. Só consulta: nada é gravado.

const iniciadas = new WeakSet();
const fmt = new Intl.NumberFormat('pt-BR');
const hojeSP = (agora = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(agora);
const dataBR = iso => (iso || '').split('-').reverse().join('/');
const pct = (parte, todo) => (todo > 0 ? Math.round((parte / todo) * 100) : 0);

function el(tag, texto = '', classe = '') {
  const e = document.createElement(tag);
  if (texto !== '') e.textContent = texto;
  if (classe) e.className = classe;
  return e;
}

// Cálculo puro (testável): devolve os totais da federação e uma linha por associação.
export function montarIndicadores({ atletas = [], exames = [], diplomas = [], associacoes = [] }, agora = new Date()) {
  const hoje = hojeSP(agora);
  const nomeAssoc = Object.fromEntries(associacoes.map(a => [a.sigla, a.nome]));
  const porAssoc = new Map();
  const total = { em2027: 0, em2026: 0, inativos: 0, faixasPretas: 0, masculino: 0, feminino: 0 };

  for (const a of atletas) {
    const anuidade = String(a.anuidade ?? '').trim();
    if (anuidade !== '2026' && anuidade !== '2027') { total.inativos++; continue; }
    const sigla = a.associacao || 'Sem associação';
    if (!porAssoc.has(sigla)) porAssoc.set(sigla, { sigla, nome: nomeAssoc[sigla] || sigla, ativos: 0, em2027: 0, em2026: 0, faixasPretas: 0 });
    const g = porAssoc.get(sigla);
    g.ativos++;
    if (anuidade === '2027') { g.em2027++; total.em2027++; } else { g.em2026++; total.em2026++; }
    if (/dan/i.test(String(a.graduacao || ''))) { g.faixasPretas++; total.faixasPretas++; }
    if (a.sexo === 'M') total.masculino++; else if (a.sexo === 'F') total.feminino++;
  }
  total.ativos = total.em2027 + total.em2026;
  total.renovacaoPct = pct(total.em2027, total.ativos);

  const linhas = [...porAssoc.values()]
    .map(g => ({ ...g, renovacaoPct: pct(g.em2027, g.ativos) }))
    .sort((x, y) => y.ativos - x.ativos || x.sigla.localeCompare(y.sigla, 'pt-BR'));

  const futuros = exames.filter(e => e.exame >= hoje);
  const datasFuturas = [...new Set(futuros.map(e => e.exame))].sort();
  const exameInfo = {
    proximaData: datasFuturas[0] || null,
    atletasProximo: datasFuturas[0] ? futuros.filter(e => e.exame === datasFuturas[0]).length : 0,
    agendadosFuturos: futuros.length,
    aguardandoConfirmacao: exames.filter(e => e.exame < hoje && !e.confirmado).length,
  };

  const diplomaInfo = { aguardandoRegistro: 0, aguardandoDiploma: 0, aguardandoEntrega: 0, entregues: 0 };
  for (const d of diplomas) {
    if (d.entrega_status === 'entregue') diplomaInfo.entregues++;
    else if (d.emissao_status === 'recebido') diplomaInfo.aguardandoEntrega++;
    else if (d.registro_status === 'registrado') diplomaInfo.aguardandoDiploma++;
    else diplomaInfo.aguardandoRegistro++;
  }
  diplomaInfo.total = diplomas.length;

  return { total, linhas, exames: exameInfo, diplomas: diplomaInfo };
}

function cartao(numero, titulo, detalhe, cor = 'text-sky-200') {
  const c = el('div', '', 'rounded-xl border border-slate-700 bg-slate-800 p-3');
  c.append(el('strong', numero, `block text-2xl ${cor}`), el('span', titulo, 'block text-sm font-semibold'));
  if (detalhe) c.append(el('span', detalhe, 'block text-xs text-slate-300'));
  return c;
}

function desenhar(painel, r) {
  const cartoes = painel.querySelector('[data-ind="cartoes"]');
  const tabela = painel.querySelector('[data-ind="tabela"]');
  cartoes.replaceChildren(
    cartao(fmt.format(r.total.ativos), 'Filiados ativos', `${fmt.format(r.total.masculino)} masculino · ${fmt.format(r.total.feminino)} feminino · ${fmt.format(r.total.inativos)} inativos`),
    cartao(`${r.total.renovacaoPct}%`, 'Renovaram 2027', `${fmt.format(r.total.em2027)} em dia · ${fmt.format(r.total.em2026)} ainda em 2026`, r.total.renovacaoPct >= 70 ? 'text-emerald-300' : 'text-amber-300'),
    cartao(fmt.format(r.total.faixasPretas), 'Faixas pretas ativos', 'Graduação Dan, anuidade 2026 ou 2027'),
    cartao(r.exames.proximaData ? dataBR(r.exames.proximaData) : '—', 'Próximo exame de faixa',
      r.exames.proximaData ? `${fmt.format(r.exames.atletasProximo)} atleta(s) · ${fmt.format(r.exames.aguardandoConfirmacao)} aguardando confirmação` : `${fmt.format(r.exames.aguardandoConfirmacao)} aguardando confirmação`),
    cartao(fmt.format(r.diplomas.total - r.diplomas.entregues), 'Diplomas CNKB pendentes',
      `${r.diplomas.aguardandoRegistro} a registrar · ${r.diplomas.aguardandoDiploma} a caminho · ${r.diplomas.aguardandoEntrega} para entregar · ${r.diplomas.entregues} entregues`),
  );

  const t = el('table', '', 'w-full text-sm');
  const cab = el('tr', '', 'text-left text-slate-400');
  ['Associação', 'Ativos', 'Renovaram 2027', 'Ainda em 2026', 'Renovação', 'Faixas pretas'].forEach(c => cab.append(el('th', c, 'p-2')));
  const thead = el('thead'); thead.append(cab);
  const tbody = el('tbody', '', 'divide-y divide-slate-800');
  for (const g of r.linhas) {
    const tr = el('tr');
    const nome = el('td', '', 'p-2');
    nome.append(el('span', g.sigla, 'font-semibold'), el('span', g.nome !== g.sigla ? ` · ${g.nome}` : '', 'text-slate-400'));
    const barra = el('td', '', 'p-2');
    const fundo = el('div', '', 'h-2 w-24 rounded bg-slate-700');
    const cheio = el('div', '', `h-2 rounded ${g.renovacaoPct >= 70 ? 'bg-emerald-500' : g.renovacaoPct > 0 ? 'bg-amber-400' : 'bg-red-500'}`);
    cheio.style.width = `${g.renovacaoPct}%`;
    fundo.append(cheio);
    barra.append(fundo, el('span', `${g.renovacaoPct}%`, 'text-xs text-slate-300'));
    tr.append(nome, el('td', fmt.format(g.ativos), 'p-2'), el('td', fmt.format(g.em2027), 'p-2'), el('td', fmt.format(g.em2026), 'p-2'), barra, el('td', fmt.format(g.faixasPretas), 'p-2'));
    tbody.append(tr);
  }
  t.append(thead, tbody);
  tabela.replaceChildren(t);
}

async function buscarTodos(consulta) {
  const linhas = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await consulta().range(de, de + 999);
    if (error) throw error;
    linhas.push(...(data || []));
    if (!data || data.length < 1000) return linhas;
  }
}

export function iniciarIndicadoresPresidencia(sb) {
  const painel = document.getElementById('presidencia-indicadores');
  if (!painel || iniciadas.has(painel)) return;
  iniciadas.add(painel);
  const status = painel.querySelector('[data-ind="status"]');
  const botao = painel.querySelector('[data-ind="atualizar"]');
  let ocupado = false;

  async function carregar() {
    if (ocupado) return;
    ocupado = true; if (botao) botao.disabled = true;
    status.textContent = 'Consultando…';
    try {
      const [atletas, associacoes, exames, diplomas] = await Promise.all([
        buscarTodos(() => sb.from('atletas').select('associacao,anuidade,graduacao,sexo').order('id')),
        sb.from('associacoes').select('sigla,nome').then(({ data, error }) => { if (error) throw error; return data || []; }),
        sb.rpc('exames_programados_listar').then(({ data, error }) => (error ? [] : data || [])),
        sb.from('diplomas_cnkb').select('registro_status,emissao_status,entrega_status').then(({ data, error }) => (error ? [] : data || [])),
      ]);
      desenhar(painel, montarIndicadores({ atletas, associacoes, exames, diplomas }));
      painel.querySelector('[data-ind="conteudo"]').classList.remove('hidden');
      status.textContent = `Atualizado em ${new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }).format(new Date())}.`;
    } catch {
      status.textContent = 'Não foi possível consultar os indicadores. Tente de novo.';
    } finally {
      ocupado = false; if (botao) botao.disabled = false;
    }
  }

  let carregado = false;
  const primeira = () => { if (!carregado && painel.open) { carregado = true; carregar(); } };
  botao?.addEventListener('click', () => { carregado = true; carregar(); });
  painel.addEventListener('toggle', primeira);
  primeira();
}
