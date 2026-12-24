// Seção "Renovação 2027 por associação" da Visão da Presidência.
// Para cada associação filiada mostra quantos atletas já renovaram 2027, quantos faltam renovar,
// quantos não responderam a autorização de imagem e quantos estão sem foto aprovada,
// e abre o WhatsApp do presidente com a lista de nomes pronta. Só consulta: nada é gravado,
// e o envio é sempre um clique de quem usa o painel (o WhatsApp abre e a pessoa toca em enviar).
import { ultimasRespostas, situacaoImagem } from './autorizacoes-imagem.js?v=2';

const iniciadas = new WeakSet();
const PAGINA = 1000; // limite de linhas por consulta do Supabase

const hojeSP = (agora = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(agora);

const MINUSCULAS = new Set(['da', 'de', 'do', 'das', 'dos', 'e']);
export function nomeProprio(nome) {
  return String(nome || '').trim().toLowerCase().split(/\s+/).filter(Boolean)
    .map((p, i) => (i > 0 && MINUSCULAS.has(p) ? p : p.charAt(0).toUpperCase() + p.slice(1))).join(' ');
}

export function telefoneValido(tel) {
  const t = String(tel || '');
  return /^55\d{10,11}$/.test(t) ? t : '';
}

const porNome = (a, b) => a.localeCompare(b, 'pt-BR');

// Monta uma linha por associação. Só entram atletas ativos (anuidade 2026 ou 2027).
export function montarRenovacao(atletas, respostas, contatos = [], nomesAssoc = {}, agora = new Date()) {
  const ultima = ultimasRespostas(respostas);
  const contatoPor = new Map(contatos.map(c => [c.sigla, c]));
  const grupos = new Map();
  for (const a of atletas) {
    const anuidade = String(a.anuidade ?? '').trim();
    if (anuidade !== '2026' && anuidade !== '2027') continue;
    const sigla = a.associacao || 'Sem associação';
    if (!grupos.has(sigla)) {
      const c = contatoPor.get(sigla);
      grupos.set(sigla, {
        sigla,
        associacao: c?.associacao || nomesAssoc[sigla] || sigla,
        presidente: c?.presidente || '',
        telefone: telefoneValido(c?.telefone),
        total: 0, emDia: 0,
        faltaRenovar: [], faltaImagem: [], semFoto: [], atletasPendentes: []
      });
    }
    const g = grupos.get(sigla);
    const nome = nomeProprio(a.nome) || `Registro ${a.registro ?? ''}`.trim();
    const situacao = situacaoImagem(ultima.get(a.id), agora);
    const p = {
      nome, registro: a.registro ?? '',
      renovar: anuidade !== '2027',
      imagem: situacao === 'pendente' || situacao === 'vencido',
      foto: a.foto_status !== 'aprovada' || !a.foto_url
    };
    g.total += 1;
    if (p.renovar) g.faltaRenovar.push(nome); else g.emDia += 1;
    if (p.imagem) g.faltaImagem.push(nome);
    if (p.foto) g.semFoto.push(nome);
    if (p.renovar || p.imagem || p.foto) g.atletasPendentes.push(p);
  }
  const linhas = [...grupos.values()];
  for (const g of linhas) {
    g.faltaRenovar.sort(porNome); g.faltaImagem.sort(porNome); g.semFoto.sort(porNome);
    g.atletasPendentes.sort((x, y) => porNome(x.nome, y.nome));
    g.pendencias = g.faltaRenovar.length + g.faltaImagem.length + g.semFoto.length;
  }
  return linhas.sort((x, y) => y.pendencias - x.pendencias || porNome(x.associacao, y.associacao));
}

// Mensagem ao presidente: só nomes dos atletas (nunca CPF, nascimento ou contato).
export function montarMensagemRenovacao(g) {
  const primeiro = nomeProprio(g.presidente).split(' ')[0] || 'presidente';
  const partes = [
    `Olá, ${primeiro}! Tudo bem? Aqui é da FIKARJ.`,
    `Passando para ajudar na renovação 2027 dos atletas da ${g.associacao}. Segue o que ainda falta:`
  ];
  const bloco = (titulo, nomes) => {
    if (nomes.length) partes.push(`${titulo} (${nomes.length}):\n${nomes.map(n => `- ${n}`).join('\n')}`);
  };
  bloco('Falta renovar a anuidade 2027', g.faltaRenovar);
  bloco('Falta responder a autorização de uso de imagem na carteirinha', g.faltaImagem);
  bloco('Falta enviar a foto da carteirinha (ou a foto ainda não foi aprovada)', g.semFoto);
  partes.push('Pode nos ajudar a avisar esses atletas? Qualquer dúvida, estamos à disposição. Obrigado e Oss!');
  return partes.join('\n\n');
}

export function linkWhatsAppRenovacao(g) {
  const tel = telefoneValido(g.telefone);
  return tel ? `https://wa.me/${tel}?text=${encodeURIComponent(montarMensagemRenovacao(g))}` : '';
}

function el(tag, texto = '', classe = '') {
  const e = document.createElement(tag);
  if (texto !== '') e.textContent = texto;
  if (classe) e.className = classe;
  return e;
}

export function iniciarRenovacaoAssociacoes(sb) {
  const painel = document.getElementById('presidencia-renovacao');
  if (!painel || iniciadas.has(painel)) return;
  iniciadas.add(painel);
  const q = nome => painel.querySelector(`[data-ren="${nome}"]`);
  const status = q('status'), atualizar = q('atualizar'), excel = q('excel');
  let linhas = [], carregada = false, ocupada = false;

  async function buscarTudo(consulta) {
    const tudo = [];
    for (let i = 0; ; i += PAGINA) {
      const { data, error } = await consulta().range(i, i + PAGINA - 1);
      if (error || !Array.isArray(data)) throw new Error('consulta');
      tudo.push(...data);
      if (data.length < PAGINA) return tudo;
    }
  }

  function celula(conteudo, classe = 'p-2') {
    const td = el('td', '', classe);
    if (conteudo instanceof Node) td.append(conteudo); else td.textContent = conteudo;
    return td;
  }

  function numero(n, corAlerta) {
    return el('span', String(n), n > 0 ? `font-semibold ${corAlerta}` : 'text-slate-400');
  }

  function acaoWhatsApp(g) {
    if (!g.pendencias) return el('span', 'Tudo em dia', 'text-sm text-emerald-300');
    const link = linkWhatsAppRenovacao(g);
    if (!link) return el('span', 'sem telefone cadastrado', 'text-sm text-slate-400');
    const a = el('a', 'WhatsApp do presidente', 'inline-block whitespace-nowrap rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-500');
    a.href = link;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.setAttribute('aria-label', `Abrir WhatsApp do presidente da ${g.associacao} com a mensagem pronta`);
    a.addEventListener('click', () => { status.textContent = `WhatsApp aberto para ${g.sigla}. Confira a mensagem e toque em enviar na conversa.`; });
    return a;
  }

  function renderizar() {
    const soma = k => linhas.reduce((n, g) => n + (Array.isArray(g[k]) ? g[k].length : g[k]), 0);
    q('cartoes').replaceChildren(...[
      ['Atletas ativos', soma('total'), 'text-sky-200'],
      ['Anuidade 2027 em dia', soma('emDia'), 'text-emerald-300'],
      ['Faltam renovar 2027', soma('faltaRenovar'), 'text-amber-300'],
      ['Sem autorização de imagem', soma('faltaImagem'), 'text-amber-300'],
      ['Sem foto aprovada', soma('semFoto'), 'text-amber-300']
    ].map(([rotulo, n, cor]) => {
      const c = el('div', '', 'rounded-xl border border-slate-700 bg-slate-800 p-3');
      c.append(el('strong', String(n), `block text-2xl ${cor}`), el('span', rotulo, 'text-sm'));
      return c;
    }));

    const t = el('table', '', 'w-full min-w-[48rem] text-left text-sm');
    const thead = el('thead', '', 'text-slate-400'), tbody = el('tbody', '', 'divide-y divide-slate-800');
    const cab = el('tr');
    for (const titulo of ['Associação', 'Atletas', '2027 em dia', 'Faltam renovar', 'Sem autorização de imagem', 'Sem foto aprovada', 'Aviso ao presidente']) {
      const th = el('th', titulo, 'p-2');
      th.scope = 'col';
      cab.append(th);
    }
    thead.append(cab);
    for (const g of linhas) {
      const tr = el('tr');
      const nome = el('div');
      nome.append(el('strong', g.sigla, 'block'), el('span', g.associacao === g.sigla ? '' : g.associacao, 'block text-xs text-slate-300'));
      if (g.presidente) nome.append(el('span', `Presidente: ${nomeProprio(g.presidente)}`, 'block text-xs text-slate-400'));
      tr.append(celula(nome), celula(String(g.total)), celula(numero(g.emDia, 'text-emerald-300')),
        celula(numero(g.faltaRenovar.length, 'text-amber-300')), celula(numero(g.faltaImagem.length, 'text-amber-300')),
        celula(numero(g.semFoto.length, 'text-amber-300')), celula(acaoWhatsApp(g)));
      tbody.append(tr);
    }
    t.append(thead, tbody);
    q('tabela').replaceChildren(linhas.length ? t : el('p', 'Nenhum atleta ativo encontrado.', 'p-3 text-sm text-slate-300'));
    excel.disabled = !linhas.length;
  }

  function gerarExcel() {
    const wb = XLSX.utils.book_new();
    const ws1 = XLSX.utils.json_to_sheet(linhas.map(g => ({
      'Sigla': g.sigla, 'Associação': g.associacao, 'Presidente': nomeProprio(g.presidente), 'Atletas ativos': g.total,
      '2027 em dia': g.emDia, 'Faltam renovar 2027': g.faltaRenovar.length,
      'Sem autorização de imagem': g.faltaImagem.length, 'Sem foto aprovada': g.semFoto.length
    })));
    ws1['!cols'] = [14, 50, 32, 14, 12, 18, 24, 18].map(wch => ({ wch }));
    ws1['!autofilter'] = { ref: ws1['!ref'] };
    const pendentes = [];
    for (const g of linhas) {
      for (const p of g.atletasPendentes) {
        pendentes.push({
          'Sigla': g.sigla, 'Registro': p.registro, 'Atleta': p.nome,
          'Falta renovar 2027': p.renovar ? 'Sim' : '',
          'Falta autorização de imagem': p.imagem ? 'Sim' : '',
          'Falta foto aprovada': p.foto ? 'Sim' : ''
        });
      }
    }
    const ws2 = XLSX.utils.json_to_sheet(pendentes.length ? pendentes : [{ 'Sigla': '', 'Atleta': 'Nenhuma pendência' }]);
    ws2['!cols'] = [14, 10, 40, 18, 26, 20].map(wch => ({ wch }));
    ws2['!autofilter'] = { ref: ws2['!ref'] };
    XLSX.utils.book_append_sheet(wb, ws1, 'Por associação');
    XLSX.utils.book_append_sheet(wb, ws2, 'Atletas com pendência');
    XLSX.writeFile(wb, `${hojeSP()}_renovacao_2027_por_associacao.xlsx`);
  }

  async function consultar() {
    if (ocupada) return;
    ocupada = true;
    atualizar.disabled = true;
    status.textContent = 'Consultando atletas, autorizações e presidentes…';
    try {
      const [atletas, respostas, assocs, contatos] = await Promise.all([
        buscarTudo(() => sb.from('atletas').select('id,registro,nome,associacao,anuidade,foto_url,foto_status').in('anuidade', ['2026', '2027']).order('id')),
        buscarTudo(() => sb.from('autorizacoes_imagem').select('id,atleta_id,autoriza,respondido_em,valido_ate').order('id')),
        buscarTudo(() => sb.from('associacoes').select('sigla,nome').order('sigla')),
        sb.rpc('presidentes_contatos_listar').then(({ data, error }) => {
          if (error || !Array.isArray(data)) throw new Error('presidentes');
          return data;
        })
      ]);
      const nomes = Object.fromEntries(assocs.map(a => [a.sigla, a.nome]));
      linhas = montarRenovacao(atletas, respostas, contatos, nomes);
      carregada = true;
      q('conteudo').classList.remove('hidden');
      renderizar();
      status.textContent = `Atualizado às ${new Date().toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' })}. Associações com mais pendências aparecem primeiro.`;
    } catch {
      status.textContent = carregada ? 'Falha ao atualizar. A tela mostra a última consulta.' : 'Não foi possível consultar a renovação. Tente atualizar novamente.';
    } finally {
      ocupada = false;
      atualizar.disabled = false;
    }
  }

  atualizar.addEventListener('click', () => void consultar());
  excel.addEventListener('click', () => {
    try { gerarExcel(); } catch { status.textContent = 'Não foi possível gerar a planilha. Recarregue a página e tente de novo.'; }
  });
  painel.addEventListener('toggle', () => { if (painel.open && !carregada) void consultar(); });
  if (painel.open) void consultar();
}
