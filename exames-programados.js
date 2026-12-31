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
    ['Aprovado', 'Reg.', 'Atleta', 'Graduação atual', 'Resultado do exame', 'Observação'].forEach(c => cab.append(el('th', c, 'p-2')));
    const thead = el('thead'); thead.append(cab);
    const tbody = el('tbody', '', 'divide-y divide-slate-800');
    const marcas = [];
    for (const l of linhas) {
      const tr = el('tr');
      const td = el('td', '', 'p-2');
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.dataset.registro = l.registro;
      const obs = el('td', '', 'p-2 space-y-2');
      const revisao = l.estado === 'revisao';
      const igual = l.atual === l.nova;
      const valido = liberado && !l.confirmado && !revisao && l.cadastro_ok && !igual;
      if (valido) {
        cb.setAttribute('aria-label', 'Aprovado: ' + l.nome);
        td.append(cb);
        marcas.push(cb);
      } else td.append(el('span', revisao ? 'Revisão' : 'Pendente', 'text-amber-300'));
      if (l.documento) obs.append(el('p', 'Comprovante original: ' + l.documento, 'text-xs text-slate-300'));
      const conciliar = revisao && l.confirmado && l.data_atual === exame && !!l.atual;
      const editar = !revisao && !l.confirmado && l.cadastro_ok;
      if (revisao) obs.append(el('p', conciliar
        ? (igual ? 'Faixa e data já conferem.' : 'Resultado divergente. Confira a ata antes de manter a faixa atual.')
        : 'Confira a data e a confirmação no cadastro antes de encerrar.', igual && conciliar ? 'text-emerald-300' : 'text-amber-300'));
      else if (!l.cadastro_ok || l.confirmado) obs.append(el('p','Cadastro alterado ou resultado já confirmado. Confira o cadastro.', 'text-amber-300'));
      else if (igual) obs.append(el('p','Resultado igual à faixa atual. Confira o agendamento.', 'text-amber-300'));
      if (liberado && (conciliar || editar)) {
        const box = el('details');
        const titulo = editar ? 'Corrigir agendamento' : igual ? 'Encerrar revisão' : 'Corrigir resultado e manter cadastro';
        box.append(el('summary', titulo, 'cursor-pointer font-semibold text-emerald-300'));
        const escolha = el('select', '', 'inp');
        if (editar) {
          escolha.setAttribute('aria-label','Graduação correta de ' + l.nome);
          escolha.append(new Option('Selecione a graduação', ''));
          for (const faixa of l.opcoes || []) if (faixa !== l.atual && faixa !== l.nova) escolha.append(new Option(faixa, faixa));
          box.append(escolha);
        } else box.append(el('p','Manter ' + l.atual + ' em ' + dataBR(exame) + '. O histórico será preservado.'));
        const doc = el('input', '', 'inp');
        doc.placeholder = 'Ata ou documento comprobatório';
        doc.setAttribute('aria-label',doc.placeholder);
        doc.maxLength = 1000;
        const salvar = el('button','Confirmar decisão','rounded-lg bg-emerald-700 px-3 py-2 font-semibold disabled:opacity-50');
        salvar.type = 'button';
        const msg = el('p','','text-amber-300');
        msg.setAttribute('role','status');
        salvar.onclick = async () => {
          const resultado = editar ? escolha.value : l.atual;
          if (!resultado || doc.value.trim().length < 3) { msg.textContent = 'Confira a graduação e informe o documento.'; return; }
          if (!confirm([titulo, l.nome, dataBR(exame), 'Resultado: ' + resultado, 'A faixa do cadastro será preservada. Confirmar?'].join(' — '))) return;
          salvar.disabled = true;
          try {
            const {data,error} = await sb.rpc('exames_resolver',{p_linha:l,p_resultado:resultado,p_documento:doc.value.trim()});
            if (error) throw error;
            status.textContent = l.nome + ' — ' + data;
            await consultar(true);
          } catch (e) { msg.textContent = e.message || 'Atualize a lista antes de tentar novamente.'; salvar.disabled = false; }
        };
        box.append(doc,salvar,msg);
        obs.append(box);
      }
      const atual = el('td', l.atual || '—', 'p-2');
      atual.append(el('div',dataBR(l.data_atual),'text-xs text-slate-400'));
      tr.append(td,el('td',String(l.registro).padStart(4,'0'),'p-2'),el('td',l.nome,'p-2'),atual,el('td',l.nova,'p-2 font-semibold'),obs);
      tbody.append(tr);
    }
    t.append(thead, tbody);
    tabela.append(t);
    caixa.append(tabela);

    if (!marcas.length) return caixa;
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
      const { data, error } = await sb.rpc('exames_painel');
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
      if (!manterStatus) status.textContent = grupos.size ? `${(data || []).length} atleta(s) para confirmar ou revisar em ${grupos.size} exame(s).` : 'Nenhum exame para confirmar ou revisar.';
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
