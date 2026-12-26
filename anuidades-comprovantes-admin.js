// Comprovantes de anuidade 2027 enviados pela carteirinha (FIKARJ e CNKB).
// A Presidência abre o comprovante, confere e confirma: o banco lança o pagamento no
// Financeiro e marca a anuidade em dia (pag_anuidade_envio_confirmar). Ou recusa com o motivo.
// Não mostra CPF nem contatos.

const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const NOMES = { anuidade_fikarj: 'FIKARJ', anuidade_cnkb: 'CNKB' };
const dataBR = iso => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '');
const diaSP = iso => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(iso));

// Ordem e textos da lista (função pura, testada).
export function organizarEnvios(envios = []) {
  const pendentes = envios.filter(e => e.status === 'pendente')
    .sort((a, b) => String(a.enviado_em).localeCompare(String(b.enviado_em)));
  const conferidos = envios.filter(e => e.status !== 'pendente')
    .sort((a, b) => String(b.revisado_em || b.enviado_em).localeCompare(String(a.revisado_em || a.enviado_em)))
    .slice(0, 30);
  const total = pendentes.reduce((n, e) => n + (Number(e.valor) || 0), 0);
  return { pendentes, conferidos, total };
}

export function descreverEnvio(e) {
  const a = e.atletas || {};
  return {
    titulo: `${String(a.registro ?? '').padStart(4, '0')} · ${a.nome || 'Atleta'}`,
    detalhe: [a.associacao || 'Sem associação', a.graduacao || '', `Anuidade ${NOMES[e.tipo] || ''} 2027`, moeda.format(Number(e.valor) || 0)]
      .filter(Boolean).join(' · '),
    enviado: 'Enviado em ' + dataBR(diaSP(e.enviado_em)),
    situacao: e.status === 'confirmado' ? 'Confirmado e lançado no Financeiro'
      : e.status === 'recusado' ? 'Recusado' + (e.motivo ? ': ' + e.motivo : '') : 'Aguardando conferência',
  };
}

function el(tag, texto = '', classe = '') {
  const e = document.createElement(tag);
  if (texto) e.textContent = texto;
  if (classe) e.className = classe;
  return e;
}

export function iniciarComprovantesAnuidade(sb) {
  const painel = document.getElementById('presidencia-anuidade-comprovantes');
  if (!painel || painel.dataset.iniciado) return;
  painel.dataset.iniciado = '1';
  const q = nome => painel.querySelector(`[data-anc="${nome}"]`);
  const status = q('status');
  let carregado = false, ocupada = false;

  function botao(texto, classe) {
    const b = el('button', texto, classe);
    b.type = 'button';
    return b;
  }

  function cartao(e, pendente) {
    const d = descreverEnvio(e);
    const c = el('div', '', 'rounded-xl border border-slate-700 bg-slate-950/60 p-3 space-y-2');
    c.append(el('p', d.titulo, 'font-semibold'), el('p', d.detalhe, 'text-sm text-slate-300'),
      el('p', d.enviado + ' · ' + d.situacao, 'text-xs ' + (e.status === 'recusado' ? 'text-red-300' : e.status === 'confirmado' ? 'text-emerald-300' : 'text-amber-200')));
    const msg = el('p', '', 'text-xs text-slate-300 min-h-[1rem]');
    const acoes = el('div', '', 'flex flex-wrap items-end gap-2');
    const ver = botao('Ver comprovante', 'rounded-lg border border-slate-600 px-3 py-2 text-sm text-sky-200');
    ver.addEventListener('click', async () => {
      const janela = window.open('', '_blank');
      const { data, error } = await sb.storage.from('comprovantes').createSignedUrl(e.comprovante_path, 600);
      if (error || !data?.signedUrl) { if (janela) janela.close(); msg.textContent = 'Não foi possível abrir o comprovante.'; return; }
      if (janela) janela.location.href = data.signedUrl; else window.location.href = data.signedUrl;
    });
    acoes.append(ver);
    if (pendente) {
      const rot = el('label', '', 'text-xs text-slate-300');
      rot.append(el('span', 'Data do pagamento', 'block'));
      const data = document.createElement('input');
      data.type = 'date';
      data.className = 'inp';
      data.value = diaSP(e.enviado_em);
      data.min = '2026-12-01';
      data.max = diaSP(new Date().toISOString());
      rot.append(data);
      const confirmar = botao('Confirmar pagamento', 'rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-600 disabled:opacity-50');
      const recusar = botao('Recusar', 'rounded-lg border border-red-700 px-3 py-2 text-sm text-red-200 disabled:opacity-50');
      confirmar.addEventListener('click', async () => {
        if (ocupada) return;
        if (!window.confirm(`Confirmar ${moeda.format(Number(e.valor))} da anuidade ${NOMES[e.tipo]} 2027 de ${e.atletas?.nome || 'atleta'}? O pagamento será lançado no Financeiro.`)) return;
        ocupada = true; confirmar.disabled = true; recusar.disabled = true;
        msg.textContent = 'Lançando no Financeiro…';
        const { error } = await sb.rpc('pag_anuidade_envio_confirmar', { p_envio: e.id, p_data: data.value || null });
        ocupada = false;
        if (error) { msg.textContent = error.message || 'Não foi possível confirmar.'; confirmar.disabled = false; recusar.disabled = false; return; }
        void consultar();
      });
      recusar.addEventListener('click', async () => {
        if (ocupada) return;
        const motivo = window.prompt('Motivo da recusa (o atleta vê esta frase na carteirinha):', 'Comprovante ilegível');
        if (motivo === null) return;
        ocupada = true; confirmar.disabled = true; recusar.disabled = true;
        const { error } = await sb.rpc('pag_anuidade_envio_recusar', { p_envio: e.id, p_motivo: motivo });
        ocupada = false;
        if (error) { msg.textContent = error.message || 'Não foi possível recusar.'; confirmar.disabled = false; recusar.disabled = false; return; }
        void consultar();
      });
      acoes.append(rot, confirmar, recusar);
    }
    c.append(acoes, msg);
    return c;
  }

  async function consultar() {
    if (ocupada) return;
    ocupada = true;
    status.textContent = 'Consultando os comprovantes…';
    try {
      const { data, error } = await sb.from('portal_anuidade_envios')
        .select('id,tipo,valor,comprovante_path,enviado_em,status,motivo,revisado_em,atletas(nome,registro,associacao,graduacao)')
        .order('enviado_em', { ascending: false }).limit(500);
      if (error) throw error;
      const r = organizarEnvios(data || []);
      q('pendentes').replaceChildren(...(r.pendentes.length ? r.pendentes.map(e => cartao(e, true)) : [el('p', 'Nenhum comprovante aguardando conferência.', 'text-sm text-slate-400')]));
      q('conferidos').replaceChildren(...r.conferidos.map(e => cartao(e, false)));
      q('conferidosTitulo').classList.toggle('hidden', !r.conferidos.length);
      status.textContent = r.pendentes.length
        ? `${r.pendentes.length} comprovante(s) aguardando, somando ${moeda.format(r.total)}.`
        : 'Tudo conferido.';
      carregado = true;
    } catch {
      status.textContent = 'Não foi possível consultar os comprovantes. Tente atualizar.';
    } finally {
      ocupada = false;
    }
  }

  q('atualizar').addEventListener('click', () => void consultar());
  painel.addEventListener('toggle', () => { if (painel.open && !carregado) void consultar(); });
  if (painel.open) void consultar();
}
