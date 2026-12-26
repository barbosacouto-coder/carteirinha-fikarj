// Melhores do Ano: o presidente indica o atleta destaque da própria associação
// pela Área do presidente (index.html). O banco confere CPF + nascimento em cada chamada
// (funções presidente_destaque e presidente_destaque_indicar) e aceita só atletas
// da associação dele com anuidade em dia, até o prazo do edital.
(function () {
  const LIMITE_MOTIVO = 500;

  function dataBR(iso) {
    const p = String(iso || '').slice(0, 10).split('-');
    return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : '';
  }

  // Texto de situação mostrado ao presidente (testável).
  function situacaoDestaque(d) {
    if (!d) return { texto: '', cor: '' };
    const prazo = dataBR(d.prazo);
    if (d.indicacao) {
      const quando = d.indicacao.atualizado_em ? ' em ' + dataBR(d.indicacao.atualizado_em) : '';
      return d.aberto
        ? { texto: 'Indicação registrada' + quando + ': ' + d.indicacao.nome + '. Você pode trocar até ' + prazo + '.', cor: 'text-green-400' }
        : { texto: 'Indicação registrada: ' + d.indicacao.nome + '. O prazo terminou em ' + prazo + '.', cor: 'text-green-400' };
    }
    return d.aberto
      ? { texto: 'Falta indicar o atleta destaque da associação. Prazo: ' + prazo + '.', cor: 'text-amber-300' }
      : { texto: 'O prazo para indicar terminou em ' + prazo + ' e a associação não indicou atleta.', cor: 'text-red-400' };
  }

  // Confere a escolha antes de enviar (o banco confere de novo).
  function validarIndicacao(registro, motivo) {
    const r = Number(registro);
    if (!Number.isInteger(r) || r <= 0) return { erro: 'Escolha o atleta destaque na lista.' };
    const m = String(motivo ?? '').trim();
    if (m.length > LIMITE_MOTIVO) return { erro: 'O motivo pode ter no máximo ' + LIMITE_MOTIVO + ' caracteres.' };
    return { registro: r, motivo: m || null };
  }

  // Rótulo de cada atleta na lista de escolha (testável).
  function rotuloAtleta(a) {
    const partes = [a.nome];
    if (a.graduacao) partes.push(a.graduacao);
    if (Number(a.pontos) > 0) partes.push(a.pontos + ' pts no ranking' + (a.pos_assoc ? ' (' + a.pos_assoc + 'º na associação)' : ''));
    return partes.join(' · ');
  }

  function el(tag, texto, classe) {
    const e = document.createElement(tag);
    if (texto) e.textContent = texto;
    if (classe) e.className = classe;
    return e;
  }

  const estado = { dados: null };

  function limpar() {
    estado.dados = null;
    const box = typeof document !== 'undefined' && document.getElementById('presDestaque');
    if (box) { box.classList.add('hidden'); box.replaceChildren(); }
  }

  async function abrir(sb, cpf, nasc) {
    const box = document.getElementById('presDestaque');
    if (!box) return;
    if (!box.classList.contains('hidden') && estado.dados) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    box.replaceChildren(el('p', 'Carregando…', 'text-xs text-gray-300'));
    const { data, error } = await sb.rpc('presidente_destaque', { p_cpf: cpf, p_nasc: nasc });
    if (error || !data) {
      box.replaceChildren(el('p', error && /muitas_tentativas/.test(error.message) ? 'Muitas tentativas. Aguarde 15 minutos.' : 'Não foi possível carregar agora. Tente de novo.', 'text-xs text-red-400'));
      return;
    }
    estado.dados = data;
    desenhar(sb, cpf, nasc);
  }

  function desenhar(sb, cpf, nasc, aviso) {
    const box = document.getElementById('presDestaque');
    const d = estado.dados;
    const s = situacaoDestaque(d);
    const cab = el('div', '', 'text-left');
    cab.append(
      el('p', 'Melhores do Ano ' + d.temporada + ' · atleta destaque da ' + d.sigla, 'text-sky-300 text-xs uppercase tracking-wider mb-1'),
      el('p', 'Indique um atleta da sua associação para receber o diploma de destaque na solenidade dos Melhores do Ano. É uma indicação por associação, e você pode trocar até ' + dataBR(d.prazo) + '.', 'text-xs text-gray-300'),
      el('p', s.texto, 'text-xs font-semibold mt-2 ' + s.cor));
    if (d.indicacao && d.indicacao.motivo) cab.append(el('p', 'Motivo: ' + d.indicacao.motivo, 'text-xs text-gray-400 mt-1 whitespace-pre-line'));
    const msg = el('p', aviso || '', 'text-xs mt-2 min-h-[1rem] text-sky-300 whitespace-pre-line');
    if (!d.aberto) { box.replaceChildren(cab, msg); return; }
    if (!d.atletas.length) { box.replaceChildren(cab, el('p', 'Nenhum atleta da associação com a anuidade em dia no cadastro da federação.', 'text-xs text-gray-400 mt-2')); return; }

    const classe = 'w-full rounded-lg bg-gray-950 border border-gray-700 p-2 text-xs text-white';
    const seletor = el('select', '', classe);
    seletor.setAttribute('aria-label', 'Atleta destaque');
    seletor.append(new Option('Escolha o atleta', ''), ...d.atletas.map(a => new Option(rotuloAtleta(a), String(a.registro), false, !!d.indicacao && d.indicacao.registro === a.registro)));
    const motivo = el('textarea', '', classe);
    motivo.rows = 3; motivo.maxLength = LIMITE_MOTIVO;
    motivo.placeholder = 'Por que este atleta é o destaque (opcional). Ex.: resultados, dedicação, exemplo para os colegas.';
    motivo.setAttribute('aria-label', 'Motivo da indicação');
    motivo.value = d.indicacao?.motivo || '';
    const campo = (rotulo, entrada) => { const l = el('label', '', 'block mt-2 text-[11px] text-gray-300'); l.append(el('span', rotulo, 'block mb-1'), entrada); return l; };

    const salvar = el('button', d.indicacao ? 'Salvar alteração' : 'Indicar atleta destaque', 'mt-2 mr-2 rounded-lg bg-sky-600 hover:bg-sky-700 px-3 py-2 text-xs font-bold text-white');
    salvar.type = 'button';
    salvar.addEventListener('click', async () => {
      const v = validarIndicacao(seletor.value, motivo.value);
      if (v.erro) { msg.textContent = v.erro; msg.className = 'text-xs mt-2 min-h-[1rem] text-red-400'; return; }
      await enviar(sb, cpf, nasc, v.registro, v.motivo, salvar, msg, 'Indicação salva. A FIKARJ já vê o atleta destaque da sua associação.');
    });
    const botoes = [salvar];
    if (d.indicacao) {
      const retirar = el('button', 'Retirar indicação', 'mt-2 rounded-lg border border-gray-600 px-3 py-2 text-xs text-gray-200 hover:bg-gray-800');
      retirar.type = 'button';
      retirar.addEventListener('click', async () => {
        if (!confirm('Retirar a indicação de ' + d.indicacao.nome + '?')) return;
        await enviar(sb, cpf, nasc, null, null, retirar, msg, 'Indicação retirada. Indique outro atleta até ' + dataBR(d.prazo) + '.');
      });
      botoes.push(retirar);
    }
    box.replaceChildren(cab, campo('Atleta destaque (atletas da associação com anuidade em dia, por pontos no ranking)', seletor), campo('Motivo da indicação', motivo), ...botoes, msg);
  }

  async function enviar(sb, cpf, nasc, registro, motivo, btn, msg, sucesso) {
    btn.disabled = true; msg.textContent = 'Salvando…'; msg.className = 'text-xs mt-2 min-h-[1rem] text-sky-300';
    const { data, error } = await sb.rpc('presidente_destaque_indicar', { p_cpf: cpf, p_nasc: nasc, p_registro: registro, p_motivo: motivo });
    btn.disabled = false;
    if (error || !data || !data.ok) {
      msg.textContent = (data && data.erro) || (error && /muitas_tentativas/.test(error.message) ? 'Muitas tentativas. Aguarde 15 minutos.' : 'Não foi possível salvar agora. Tente de novo.');
      msg.className = 'text-xs mt-2 min-h-[1rem] text-red-400';
      return;
    }
    const { data: novo } = await sb.rpc('presidente_destaque', { p_cpf: cpf, p_nasc: nasc });
    if (novo) estado.dados = novo;
    desenhar(sb, cpf, nasc, sucesso);
  }

  const api = { situacaoDestaque, validarIndicacao, rotuloAtleta, abrir, limpar };
  if (typeof window !== 'undefined') window.FikarjDestaque = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
