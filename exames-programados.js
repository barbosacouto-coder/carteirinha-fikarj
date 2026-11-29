// Aba "Exames programados" do painel: confirma os aprovados de cada exame de faixa e aplica a nova graduação.
// O cadastro central agenda a troca; ela só acontece depois que a Presidência confirma o resultado
// (atletas aprovados + documento que comprova). Quem não for marcado continua agendado, sem troca.
const iniciadas = new WeakSet();

function el(tag, texto = '', classe = '') {
  const e = document.createElement(tag);
  if (texto) e.textContent = texto;
  if (classe) e.className = classe;
  return e;
}
const dataBR = iso => (iso || '').split('-').reverse().join('/');
const hojeSP = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

export function iniciarExamesProgramados(sb) {
  const painel = document.getElementById('presidencia-exames');
  if (!painel || iniciadas.has(painel)) return;
  iniciadas.add(painel);
  const status = painel.querySelector('[data-exames="status"]');
  const lista = painel.querySelector('[data-exames="lista"]');
  const atualizar = painel.querySelector('[data-exames="atualizar"]');
  let ocupado = false;

  function grupoExame(exame, assoc, linhas) {
    const hoje = hojeSP();
    const liberado = exame <= hoje;
    const caixa = el('section', '', 'rounded-xl border border-slate-700 p-3 space-y-3');
    caixa.append(el('h3', `Exame de ${dataBR(exame)} · ${assoc} · ${linhas.length} atleta(s)`, 'font-semibold'));
    if (!liberado) caixa.append(el('p', 'A confirmação abre a partir do dia do exame.', 'text-sm text-amber-300'));

    const tabela = el('div', '', 'overflow-x-auto');
    const t = el('table', '', 'w-full text-sm');
    const cab = el('tr', '', 'text-left text-slate-400');
    ['Aprovado', 'Reg.', 'Atleta', 'Graduação atual', 'Nova graduação', 'Observação'].forEach(c => cab.append(el('th', c, 'p-2')));
    const thead = el('thead'); thead.append(cab);
    const tbody = el('tbody', '', 'divide-y divide-slate-800');
    const marcas = [];
    for (const l of linhas) {
      const tr = el('tr');
      const td = el('td', '', 'p-2');
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.dataset.registro = l.registro;
      const avisos = [];
      if (l.anterior === l.nova) avisos.push('Nova graduação igual à atual: confira a planilha.');
      if (!l.cadastro_ok) avisos.push('A graduação do cadastro mudou depois do agendamento: não será aplicada.');
      if (l.estado === 'revisao') avisos.push('Em revisão: confirmado, mas o cadastro não bateu.');
      cb.checked = liberado && avisos.length === 0;
      cb.disabled = !liberado || l.estado !== 'pendente' || l.confirmado;
      cb.setAttribute('aria-label', `Aprovado: ${l.nome}`);
      td.append(cb);
      marcas.push(cb);
      tr.append(td, el('td', String(l.registro).padStart(4, '0'), 'p-2'), el('td', l.nome, 'p-2'), el('td', l.anterior || '—', 'p-2 text-slate-300'),
        el('td', l.nova, 'p-2 font-semibold'), el('td', avisos.join(' '), 'p-2 text-amber-300'));
      tbody.append(tr);
    }
    t.append(thead, tbody);
    tabela.append(t);
    caixa.append(tabela);

    const evid = document.createElement('input');
    evid.className = 'inp';
    evid.maxLength = 1000;
    evid.placeholder = `Ex.: Ata do exame de faixa da ${assoc} de ${dataBR(exame)}`;
    const labEvid = el('label', '', 'block');
    labEvid.append(el('span', 'Documento que comprova o resultado', 'lbl'), evid);
    const confirmar = el('button', 'Confirmar aprovados e trocar a faixa', 'rounded-lg bg-emerald-600 px-4 py-2 font-semibold text-white hover:bg-emerald-500 disabled:opacity-50');
    confirmar.type = 'button';
    confirmar.disabled = !liberado;
    const aviso = el('p', '', 'text-sm text-slate-300');
    aviso.setAttribute('role', 'status');
    confirmar.addEventListener('click', async () => {
      const registros = marcas.filter(c => c.checked && !c.disabled).map(c => Number(c.dataset.registro));
      if (!registros.length) { aviso.textContent = 'Marque ao menos um atleta aprovado.'; return; }
      if (evid.value.trim().length < 3) { aviso.textContent = 'Informe o documento que comprova o resultado.'; evid.focus(); return; }
      if (!confirm(`Confirmar ${registros.length} aprovado(s) no exame de ${dataBR(exame)} (${assoc}) e trocar a faixa agora? Essa ação fica registrada em seu nome.`)) return;
      confirmar.disabled = true;
      aviso.textContent = 'Confirmando…';
      const { data, error } = await sb.rpc('exames_confirmar_aprovados', { p_exame: exame, p_registros: registros, p_evidencia: evid.value.trim() });
      if (error) {
        aviso.textContent = 'Não foi possível confirmar: ' + error.message;
        confirmar.disabled = false;
        return;
      }
      status.textContent = `${data.confirmados} resultado(s) confirmado(s) e ${data.aplicados} faixa(s) trocada(s)` +
        (data.em_revisao ? `; ${data.em_revisao} ficou(aram) em revisão porque o cadastro mudou.` : '.');
      await consultar(true);
    });
    caixa.append(labEvid, confirmar, aviso);
    return caixa;
  }

  async function consultar(manterStatus = false) {
    if (ocupado) return;
    ocupado = true;
    atualizar.disabled = true;
    if (!manterStatus) status.textContent = 'Consultando os exames programados…';
    try {
      const { data, error } = await sb.rpc('exames_programados_listar');
      if (error) throw error;
      lista.replaceChildren();
      const grupos = new Map();
      for (const l of data || []) {
        const chave = l.exame + '|' + (l.associacao || '');
        if (!grupos.has(chave)) grupos.set(chave, []);
        grupos.get(chave).push(l);
      }
      for (const [chave, linhas] of grupos) {
        const [exame, assoc] = chave.split('|');
        lista.append(grupoExame(exame, assoc || 'sem associação', linhas));
      }
      if (!manterStatus) status.textContent = grupos.size ? `${(data || []).length} atleta(s) aguardando confirmação em ${grupos.size} exame(s).` : 'Nenhum exame aguardando confirmação.';
    } catch {
      status.textContent = 'Não foi possível consultar os exames programados.';
    } finally {
      ocupado = false;
      atualizar.disabled = false;
    }
  }

  atualizar.addEventListener('click', () => consultar());
  painel.addEventListener('toggle', () => { if (painel.open && !lista.childElementCount) consultar(); });
  if (painel.open) consultar();
}
