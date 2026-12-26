// Admin: atletas destaque dos Melhores do Ano indicados pelos presidentes no portal.
// Lista todas as associações com presidente cadastrado, indicadas ou não, e baixa a planilha.

const dataBR = iso => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '');
const hojeSP = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
const sexoTexto = s => (s === 'M' ? 'Masculino' : s === 'F' ? 'Feminino' : '');

// Contagem para o resumo (testável).
export function resumoDestaques(lista) {
  const indicadas = lista.filter(l => l.atleta).length;
  return { total: lista.length, indicadas, faltam: lista.length - indicadas };
}

// Linhas da planilha: indicadas primeiro, depois as que faltam, por sigla (testável).
export function linhasPlanilhaDestaques(lista) {
  return [...lista]
    .sort((a, b) => (a.atleta ? 0 : 1) - (b.atleta ? 0 : 1) || String(a.sigla).localeCompare(String(b.sigla), 'pt-BR'))
    .map(l => ({
      'Associação': l.sigla,
      'Nome da associação': l.associacao || '',
      'Presidente': l.presidente || '',
      'Situação': l.atleta ? 'Indicado' : 'Falta indicar',
      'Registro': l.registro ?? '',
      'Atleta destaque': l.atleta || '',
      'Graduação': l.graduacao || '',
      'Sexo': sexoTexto(l.sexo),
      'Pontos no ranking': l.atleta ? (l.pontos ?? 0) : '',
      'Motivo': l.motivo || '',
      'Indicado em': dataBR(l.atualizado_em),
    }));
}

function el(tag, texto, classe) {
  const e = document.createElement(tag);
  if (texto !== undefined && texto !== null && texto !== '') e.textContent = texto;
  if (classe) e.className = classe;
  return e;
}

export async function iniciarDestaquesAdmin(sb) {
  const sec = document.getElementById('presidencia-destaques');
  if (!sec) return;
  const $ = k => sec.querySelector(`[data-dst="${k}"]`);
  let dados = null;

  async function carregar() {
    $('status').textContent = 'Carregando as indicações…';
    const { data, error } = await sb.rpc('admin_destaques');
    if (error || !data) { $('status').textContent = 'Não foi possível carregar as indicações.'; return; }
    dados = data;
    desenhar();
  }

  function desenhar() {
    const lista = dados.associacoes || [];
    const r = resumoDestaques(lista);
    const aberto = hojeSP() <= String(dados.prazo);
    $('status').textContent = `${r.indicadas} de ${r.total} associações indicaram o atleta destaque · ${r.faltam} falta(m) · prazo ${dataBR(dados.prazo)}${aberto ? '' : ' (encerrado)'}.`;
    const corpo = $('corpo');
    corpo.replaceChildren(...[...lista]
      .sort((a, b) => (a.atleta ? 0 : 1) - (b.atleta ? 0 : 1) || String(a.sigla).localeCompare(String(b.sigla), 'pt-BR'))
      .map(l => {
        const tr = el('tr', '', l.atleta ? '' : 'text-slate-400');
        const td = (t, c) => { const x = el('td', t, 'p-2 align-top ' + (c || '')); tr.append(x); return x; };
        td(l.sigla, 'font-semibold text-white');
        td(l.presidente || '—');
        if (l.atleta) {
          const c = td('');
          c.append(el('span', l.atleta, 'font-semibold text-white'), el('span', [l.registro ? 'Reg. ' + String(l.registro).padStart(4, '0') : '', l.graduacao, sexoTexto(l.sexo), Number(l.pontos) > 0 ? l.pontos + ' pts' : ''].filter(Boolean).join(' · '), 'block text-xs text-slate-400'));
          td(l.motivo || '—', 'text-xs whitespace-pre-line');
          td(dataBR(l.atualizado_em), 'text-xs');
        } else {
          td('Falta indicar', 'text-amber-300');
          td('');
          td('');
        }
        return tr;
      }));
  }

  $('atualizar').addEventListener('click', carregar);
  $('baixar').addEventListener('click', () => {
    if (!dados || typeof XLSX === 'undefined') return;
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(linhasPlanilhaDestaques(dados.associacoes || []));
    ws['!cols'] = [8, 30, 30, 14, 9, 34, 16, 11, 10, 50, 12].map(w => ({ wch: w }));
    XLSX.utils.book_append_sheet(wb, ws, 'Atletas destaque');
    XLSX.writeFile(wb, `${hojeSP()}_atletas_destaque_melhores_do_ano_${dados.temporada}.xlsx`);
  });
  sec.addEventListener('toggle', () => { if (sec.open && !dados) carregar(); });
  if (sec.open) await carregar();
}
