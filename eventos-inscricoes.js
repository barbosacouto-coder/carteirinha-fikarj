// Inscrições em cursos, seminários e encontros no portal do atleta (index.html).
// O atleta se inscreve pela carteirinha; o presidente inscreve os filiados da associação.
// O banco confere CPF + nascimento em cada chamada (funções portal_eventos_atleta,
// portal_evento_inscrever, presidente_eventos e presidente_evento_inscrever).
(function () {
  const TIPOS = { curso: 'Curso', seminario: 'Seminário', encontro: 'Encontro', outro: 'Evento' };
  const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

  function dataBR(iso) {
    const p = String(iso || '').slice(0, 10).split('-');
    return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : '';
  }

  function chavePixFormatada(chave) {
    const d = String(chave || '').replace(/\D/g, '');
    return d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : d;
  }

  // O que mostrar para o atleta em cada evento.
  function situacaoEvento(ev) {
    const pago = Number(ev.valor) > 0;
    if (ev.inscrito) {
      if (ev.pago) return { texto: pago ? 'Inscrição confirmada · pagamento conferido pela FIKARJ' : 'Inscrito', cor: 'text-green-400', podeInscrever: false, podeCancelar: false, mostrarPix: false, enviarComprovante: false };
      if (!pago) return { texto: 'Inscrito', cor: 'text-green-400', podeInscrever: false, podeCancelar: !!ev.aberto, mostrarPix: false, enviarComprovante: false };
      if (ev.comprovante_recusado) return { texto: 'A FIKARJ não aceitou o comprovante: ' + ev.comprovante_recusado + '. Envie outro.', cor: 'text-red-400', podeInscrever: false, podeCancelar: !!ev.aberto, mostrarPix: true, enviarComprovante: true };
      if (ev.comprovante_enviado_em) return { texto: 'Comprovante enviado em ' + dataBR(ev.comprovante_enviado_em) + ' · aguardando a confirmação da FIKARJ', cor: 'text-amber-300', podeInscrever: false, podeCancelar: false, mostrarPix: false, enviarComprovante: true, reenviar: true };
      return { texto: 'Inscrito · falta enviar o comprovante do Pix', cor: 'text-amber-300', podeInscrever: false, podeCancelar: !!ev.aberto, mostrarPix: true, enviarComprovante: true };
    }
    if (ev.impedimento) return { texto: ev.impedimento, cor: 'text-gray-400', podeInscrever: false, podeCancelar: false, mostrarPix: false };
    return { texto: 'Inscrições abertas até ' + dataBR(ev.inscricoes_ate), cor: 'text-sky-300', podeInscrever: true, podeCancelar: false, mostrarPix: false };
  }

  function detalhes(ev) {
    const partes = [TIPOS[ev.tipo] || 'Evento', dataBR(ev.data) + (ev.horario ? ' · ' + ev.horario : '')];
    if (ev.local) partes.push(ev.local);
    partes.push(Number(ev.valor) > 0 ? moeda.format(Number(ev.valor)) : 'Gratuito');
    if (ev.publico === 'faixas_pretas') partes.push('Só faixas pretas');
    if (ev.vagas_restantes !== null && ev.vagas_restantes !== undefined) partes.push(ev.vagas_restantes + ' vaga(s)');
    return partes.join(' · ');
  }

  function el(tag, texto, classe) {
    const e = document.createElement(tag);
    if (texto) e.textContent = texto;
    if (classe) e.className = classe;
    return e;
  }

  // ---------- atleta ----------
  const atleta = { sb: null, cpf: null, nasc: null, dados: null, pedido: 0 };

  function limparAtleta() {
    atleta.cpf = null; atleta.nasc = null; atleta.dados = null; atleta.pedido++;
    const box = document.getElementById('eventosBox');
    if (box) box.classList.add('hidden');
    const pres = document.getElementById('presEventos');
    if (pres) { pres.classList.add('hidden'); pres.replaceChildren(); }
    presidente.dados = null;
  }

  async function carregarAtleta(sb, cpf, nasc) {
    atleta.sb = sb; atleta.cpf = cpf; atleta.nasc = nasc;
    const pedido = ++atleta.pedido;
    const { data, error } = await sb.rpc('portal_eventos_atleta', { p_cpf: cpf, p_nasc: nasc });
    if (pedido !== atleta.pedido) return;
    const box = document.getElementById('eventosBox');
    if (error || !data || !Array.isArray(data.eventos) || !data.eventos.length) { box.classList.add('hidden'); return; }
    atleta.dados = data;
    desenharAtleta();
    box.classList.remove('hidden');
  }

  function desenharAtleta() {
    const lista = document.getElementById('eventosLista');
    const d = atleta.dados;
    lista.replaceChildren(...d.eventos.map(ev => {
      const s = situacaoEvento(ev);
      const card = el('div', '', 'rounded-lg border border-gray-800 bg-gray-950/60 p-3 text-left');
      card.append(el('p', ev.titulo, 'font-bold text-white'), el('p', detalhes(ev), 'text-xs text-gray-300 mt-1'));
      if (ev.descricao) card.append(el('p', ev.descricao, 'text-xs text-gray-400 mt-1 whitespace-pre-line'));
      card.append(el('p', s.texto, 'text-xs font-semibold mt-2 ' + s.cor));
      if (s.mostrarPix) {
        card.append(el('p', 'Pague ' + moeda.format(Number(ev.valor)) + ' pelo Pix da FIKARJ (CNPJ ' + chavePixFormatada(d.pix_chave) + ') e envie aqui a foto ou o PDF do comprovante. A FIKARJ confere e confirma a sua inscrição.', 'text-xs text-amber-100 mt-1'));
      }
      const msg = el('p', '', 'text-xs mt-1 min-h-[1rem]');
      if (s.enviarComprovante) {
        card.append(campoComprovante(s.reenviar ? 'Enviar outro comprovante' : 'Enviar comprovante', async arquivo => {
          const r = await enviarComprovante({ cpf: atleta.cpf, nascimento: atleta.nasc, evento_id: ev.id }, arquivo);
          if (r.ok) await carregarAtleta(atleta.sb, atleta.cpf, atleta.nasc);
          return r;
        }, msg));
      }
      if (s.podeInscrever || s.podeCancelar) {
        const btn = el('button', s.podeInscrever ? 'Quero me inscrever' : 'Cancelar minha inscrição',
          s.podeInscrever ? 'mt-2 rounded-lg bg-sky-600 hover:bg-sky-700 px-3 py-2 text-xs font-bold text-white' : 'mt-2 rounded-lg border border-gray-600 px-3 py-2 text-xs text-gray-200 hover:bg-gray-800');
        btn.type = 'button';
        btn.addEventListener('click', () => inscreverAtleta(ev, s.podeInscrever, btn, msg));
        card.append(btn);
      }
      card.append(msg);
      return card;
    }));
  }

  async function inscreverAtleta(ev, inscrever, btn, msg) {
    if (!inscrever && !confirm('Cancelar sua inscrição em "' + ev.titulo + '"?')) return;
    btn.disabled = true; msg.textContent = inscrever ? 'Inscrevendo…' : 'Cancelando…'; msg.className = 'text-xs mt-1 min-h-[1rem] text-sky-300';
    const { data, error } = await atleta.sb.rpc('portal_evento_inscrever', { p_cpf: atleta.cpf, p_nasc: atleta.nasc, p_evento: ev.id, p_inscrever: inscrever });
    btn.disabled = false;
    if (error || !data || !data.ok) {
      msg.textContent = (data && data.erro) || (error && /muitas_tentativas/.test(error.message) ? 'Muitas tentativas. Aguarde 15 minutos.' : 'Não foi possível concluir agora. Tente de novo.');
      msg.className = 'text-xs mt-1 min-h-[1rem] text-red-400';
      return;
    }
    await carregarAtleta(atleta.sb, atleta.cpf, atleta.nasc);
  }

  // ---------- comprovante do Pix ----------
  const ERROS_COMPROVANTE = {
    formato_invalido: 'Envie uma foto (JPG ou PNG) ou um PDF.',
    arquivo_invalido: 'Não foi possível ler o arquivo. Tire outra foto ou envie o PDF do banco.',
    arquivo_muito_grande: 'Arquivo muito grande. O limite é 3 MB.',
    muitas_tentativas: 'Muitas tentativas. Aguarde 15 minutos e tente de novo.',
    nao_encontrado: 'Não foi possível confirmar seus dados. Saia e entre de novo.',
    sem_inscricao: 'Faça a inscrição antes de enviar o comprovante.',
    evento_sem_valor: 'Este evento é gratuito: não precisa de comprovante.',
  };

  function validarArquivoComprovante(arquivo) {
    if (!arquivo) return 'Escolha a foto ou o PDF do comprovante.';
    if (!['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(arquivo.type)) return ERROS_COMPROVANTE.formato_invalido;
    if (arquivo.size > 3 * 1024 * 1024) return ERROS_COMPROVANTE.arquivo_muito_grande;
    return null;
  }

  async function enviarComprovante(dados, arquivo) {
    const problema = validarArquivoComprovante(arquivo);
    if (problema) return { ok: false, erro: problema };
    try {
      const b64 = await new Promise((ok, falha) => {
        const r = new FileReader();
        r.onload = () => ok(String(r.result).split(',')[1]);
        r.onerror = falha;
        r.readAsDataURL(arquivo);
      });
      const resp = await fetch(SUPABASE_URL + '/functions/v1/evento-comprovante', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + SUPABASE_KEY, 'apikey': SUPABASE_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...dados, mime: arquivo.type, arquivo_base64: b64 }),
      });
      const out = await resp.json().catch(() => ({}));
      if (!resp.ok) return { ok: false, erro: ERROS_COMPROVANTE[out.error] || 'Não foi possível enviar agora. Tente de novo.' };
      return { ok: true, inscricoes: out.inscricoes || 1 };
    } catch (e) {
      return { ok: false, erro: 'Erro ao enviar. Verifique a internet e tente de novo.' };
    }
  }

  function campoComprovante(rotulo, aoEnviar, msg) {
    const caixa = el('div', '', 'mt-2 flex flex-wrap items-center gap-2');
    const input = document.createElement('input');
    input.type = 'file'; input.accept = 'image/jpeg,image/png,image/webp,application/pdf';
    input.className = 'text-xs text-gray-300 max-w-full';
    input.setAttribute('aria-label', 'Comprovante do Pix');
    const btn = el('button', rotulo, 'rounded-lg bg-amber-600 hover:bg-amber-500 px-3 py-2 text-xs font-bold text-black');
    btn.type = 'button';
    btn.addEventListener('click', async () => {
      btn.disabled = true; msg.textContent = 'Enviando o comprovante…'; msg.className = 'text-xs mt-1 min-h-[1rem] text-sky-300 whitespace-pre-line';
      const r = await aoEnviar(input.files[0]);
      btn.disabled = false;
      if (!r.ok) { msg.textContent = r.erro; msg.className = 'text-xs mt-1 min-h-[1rem] text-red-400 whitespace-pre-line'; }
    });
    caixa.append(input, btn);
    return caixa;
  }

  // ---------- presidente ----------
  const presidente = { dados: null, evento: null };

  async function abrirPresidente(sb, cpf, nasc) {
    const box = document.getElementById('presEventos');
    if (!box) return;
    if (!box.classList.contains('hidden') && presidente.dados) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    box.replaceChildren(el('p', 'Carregando eventos…', 'text-xs text-gray-300'));
    const { data, error } = await sb.rpc('presidente_eventos', { p_cpf: cpf, p_nasc: nasc });
    if (error || !data) { box.replaceChildren(el('p', 'Não foi possível carregar os eventos agora. Tente de novo.', 'text-xs text-red-400')); return; }
    presidente.dados = data;
    if (!data.eventos.length) { box.replaceChildren(el('p', 'Nenhum curso, seminário ou encontro com inscrições abertas no momento.', 'text-xs text-gray-300')); return; }
    if (!data.eventos.some(e => e.id === presidente.evento)) presidente.evento = data.eventos[0].id;
    desenharPresidente(sb, cpf, nasc);
  }

  function desenharPresidente(sb, cpf, nasc, aviso) {
    const box = document.getElementById('presEventos');
    const d = presidente.dados;
    const ev = d.eventos.find(e => e.id === presidente.evento);
    const inscritos = new Map(d.inscricoes.filter(i => i.evento_id === ev.id).map(i => [i.registro, i]));

    const seletor = el('select', '', 'w-full rounded-lg bg-gray-950 border border-gray-700 p-2 text-xs text-white');
    seletor.setAttribute('aria-label', 'Evento');
    for (const e of d.eventos) seletor.append(new Option(e.titulo + ' · ' + dataBR(e.data), String(e.id), false, e.id === ev.id));
    seletor.addEventListener('change', () => { presidente.evento = Number(seletor.value); desenharPresidente(sb, cpf, nasc); });

    const tabela = el('div', '', 'max-h-80 overflow-auto rounded-lg border border-gray-800 mt-2');
    const linhas = d.filiados.map(f => {
      const ja = inscritos.get(f.registro);
      const lin = el('label', '', 'flex items-center gap-2 border-b border-gray-800 p-2 text-xs text-gray-200');
      const cx = document.createElement('input');
      cx.type = 'checkbox'; cx.value = String(f.registro);
      const vetado = ev.publico === 'faixas_pretas' && !f.preta;
      cx.disabled = vetado || (ja && ja.pago);
      cx.checked = !!ja;
      lin.append(cx, el('span', f.nome, 'flex-1'), el('span', f.graduacao || '', 'text-gray-400'));
      if (ja) {
        const [rot, cor] = ja.pago ? ['Confirmado', 'text-green-400'] : Number(ev.valor) <= 0 ? ['Inscrito', 'text-sky-300']
          : ja.recusado ? ['Comprovante recusado', 'text-red-400'] : ja.comprovante ? ['Comprovante enviado', 'text-amber-300'] : ['Falta comprovante', 'text-amber-300'];
        lin.append(el('span', rot, cor + ' font-semibold'));
        if (ja.recusado) lin.title = 'Motivo: ' + ja.recusado;
      }
      else if (vetado) lin.append(el('span', 'Só faixas pretas', 'text-gray-500'));
      return lin;
    });
    tabela.append(...(linhas.length ? linhas : [el('p', 'Nenhum filiado ativo na associação.', 'p-2 text-xs text-gray-400')]));

    const msg = el('p', aviso || '', 'text-xs mt-2 min-h-[1rem] text-sky-300 whitespace-pre-line');
    const salvar = el('button', 'Salvar inscrições', 'mt-2 rounded-lg bg-sky-600 hover:bg-sky-700 px-3 py-2 text-xs font-bold text-white');
    salvar.type = 'button';
    salvar.addEventListener('click', async () => {
      const marcados = new Set([...tabela.querySelectorAll('input:checked')].map(c => Number(c.value)));
      const novos = [...marcados].filter(r => !inscritos.has(r));
      const sair = [...inscritos.keys()].filter(r => !marcados.has(r) && !inscritos.get(r).pago);
      if (!novos.length && !sair.length) { msg.textContent = 'Nada mudou.'; return; }
      if (sair.length && !confirm('Cancelar a inscrição de ' + sair.length + ' filiado(s)?')) return;
      salvar.disabled = true; msg.textContent = 'Salvando…'; msg.className = 'text-xs mt-2 min-h-[1rem] text-sky-300 whitespace-pre-line';
      const recusados = [];
      let feitos = 0, falhou = false;
      for (const [lista, inscrever] of [[novos, true], [sair, false]]) {
        if (!lista.length) continue;
        const { data, error } = await sb.rpc('presidente_evento_inscrever', { p_cpf: cpf, p_nasc: nasc, p_evento: ev.id, p_registros: lista, p_inscrever: inscrever });
        if (error || !data || !data.ok) { falhou = true; recusados.push((data && data.erro) || 'Não foi possível salvar agora.'); continue; }
        feitos += data.feitos;
        for (const r of data.recusados || []) recusados.push((r.nome || ('Registro ' + r.registro)) + ': ' + r.motivo);
      }
      salvar.disabled = false;
      const { data: novo } = await sb.rpc('presidente_eventos', { p_cpf: cpf, p_nasc: nasc });
      if (novo) presidente.dados = novo;
      if (!presidente.dados.eventos.some(e => e.id === presidente.evento)) { abrirPresidente(sb, cpf, nasc); return; }
      const texto = (falhou ? '' : feitos + ' alteração(ões) salva(s).') + (recusados.length ? '\nNão entraram: ' + recusados.join('; ') : '');
      desenharPresidente(sb, cpf, nasc, texto.trim());
    });

    // Um Pix para vários filiados: o comprovante vale para os inscritos marcados que ainda não estão confirmados.
    const pixBox = el('div', '', 'mt-3 rounded-lg border border-amber-700 bg-amber-950/40 p-3 text-left');
    if (Number(ev.valor) > 0) {
      const msgPix = el('p', '', 'text-xs mt-1 min-h-[1rem] whitespace-pre-line');
      pixBox.append(
        el('p', 'Comprovante do Pix', 'text-xs font-bold text-amber-100'),
        el('p', 'Pague ' + moeda.format(Number(ev.valor)) + ' por filiado pelo Pix da FIKARJ (CNPJ ' + chavePixFormatada(d.pix_chave) + '). Deixe marcados os inscritos que esse Pix cobre e envie a foto ou o PDF. A FIKARJ confere e confirma.', 'text-xs text-amber-100 mt-1'),
        campoComprovante('Enviar comprovante', async arquivo => {
          const regs = [...tabela.querySelectorAll('input:checked')].map(c => Number(c.value)).filter(r => inscritos.has(r) && !inscritos.get(r).pago);
          if (!regs.length) return { ok: false, erro: 'Marque os filiados já inscritos que esse Pix cobre. Se forem novos, toque em Salvar inscrições antes.' };
          const r = await enviarComprovante({ cpf, nascimento: nasc, evento_id: ev.id, registros: regs }, arquivo);
          if (r.ok) {
            const { data: novo } = await sb.rpc('presidente_eventos', { p_cpf: cpf, p_nasc: nasc });
            if (novo) presidente.dados = novo;
            desenharPresidente(sb, cpf, nasc, 'Comprovante enviado para ' + r.inscricoes + ' inscrição(ões). A FIKARJ vai conferir.');
          }
          return r;
        }, msgPix),
        msgPix);
    }

    const cab = el('div', '', 'text-left');
    cab.append(el('p', 'Inscrever filiados da ' + d.sigla + ' em cursos, seminários e encontros', 'text-sky-300 text-xs uppercase tracking-wider mb-2'), seletor,
      el('p', detalhes(ev) + ' · inscrições até ' + dataBR(ev.inscricoes_ate), 'text-xs text-gray-300 mt-2'));
    if (ev.descricao) cab.append(el('p', ev.descricao, 'text-xs text-gray-400 mt-1 whitespace-pre-line'));
    cab.append(el('p', 'Marque quem vai participar e toque em Salvar. Só aparecem filiados com anuidade em dia.' + (Number(ev.valor) > 0 ? ' O pagamento é pelo Pix da FIKARJ.' : ''), 'text-xs text-gray-400 mt-1'));
    box.replaceChildren(cab, tabela, salvar, msg, ...(Number(ev.valor) > 0 ? [pixBox] : []));
  }

  const api = { situacaoEvento, detalhes, dataBR, chavePixFormatada, validarArquivoComprovante, carregarAtleta, limparAtleta, abrirPresidente };
  if (typeof window !== 'undefined') window.FikarjEventos = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
