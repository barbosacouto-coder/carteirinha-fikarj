// Anuidade 2027 na carteirinha (index.html): mostra se a anuidade FIKARJ (e a CNKB, para
// faixas pretas) está em dia e, se não estiver, o valor da graduação, a chave Pix e o envio
// do comprovante. O banco calcula o valor (portal_anuidade_2027) e a função
// anuidade-comprovante confere CPF + nascimento de novo antes de guardar o arquivo.
(function () {
  const NOMES = { anuidade_fikarj: 'FIKARJ', anuidade_cnkb: 'CNKB' };
  const ENTIDADE = { anuidade_fikarj: 'fikarj', anuidade_cnkb: 'cnkb' };
  const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const ERROS = {
    formato_invalido: 'Envie uma foto (JPG, PNG ou WEBP) ou um PDF.',
    arquivo_muito_grande: 'O arquivo passa de 3 MB. Tire um print ou envie um PDF menor.',
    arquivo_invalido: 'Não foi possível ler esse arquivo. Tente outra foto ou PDF.',
    muitas_tentativas: 'Muitas tentativas. Aguarde 15 minutos e tente de novo.',
    nao_encontrado: 'Não foi possível confirmar seus dados. Saia e entre de novo.',
    ja_em_dia: 'Esta anuidade já está em dia. Atualize a página.',
    nao_se_aplica: 'A anuidade CNKB é só para faixas pretas.',
    sem_valor: 'Procure a FIKARJ para saber o valor da sua graduação.',
  };

  function dataBR(iso) {
    const p = String(iso || '').slice(0, 10).split('-');
    return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : '';
  }

  // O que mostrar para uma anuidade (função pura, testada).
  function situacaoAnuidade(item, categoria) {
    if (!item) return null;
    const nome = 'Anuidade ' + NOMES[item.tipo] + ' 2027';
    if (item.em_dia) return { nome, emDia: true, texto: nome + ' em dia.', cor: 'text-green-300', enviar: false };
    const valor = Number(item.valor) > 0
      ? 'Valor para ' + (categoria || 'a sua graduação') + ': ' + moeda.format(Number(item.valor))
      : 'Procure a FIKARJ para saber o valor da sua graduação.';
    const env = item.envio;
    if (env && env.status === 'pendente') {
      return { nome, emDia: false, valor, enviar: true, reenviar: true, cor: 'text-amber-200',
        texto: 'Comprovante enviado em ' + dataBR(env.enviado_em) + '. Aguardando a conferência da FIKARJ.' };
    }
    if (env && env.status === 'recusado') {
      return { nome, emDia: false, valor, enviar: Number(item.valor) > 0, cor: 'text-red-300',
        texto: 'A FIKARJ não aceitou o comprovante' + (env.motivo ? ': ' + env.motivo : '') + '. Envie outro.' };
    }
    return { nome, emDia: false, valor, enviar: Number(item.valor) > 0, cor: 'text-amber-200',
      texto: 'Depois de pagar o Pix, envie o comprovante aqui.' };
  }

  function validarArquivo(arquivo) {
    if (!arquivo) return 'Escolha a foto ou o PDF do comprovante.';
    if (!['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(arquivo.type)) return ERROS.formato_invalido;
    if (arquivo.size > 3 * 1024 * 1024) return ERROS.arquivo_muito_grande;
    return null;
  }

  function el(tag, texto, classe) {
    const e = document.createElement(tag);
    if (texto) e.textContent = texto;
    if (classe) e.className = classe;
    return e;
  }

  async function enviar(entidade, arquivo) {
    const problema = validarArquivo(arquivo);
    if (problema) return { ok: false, erro: problema };
    try {
      const b64 = await new Promise((ok, falha) => {
        const r = new FileReader();
        r.onload = () => ok(String(r.result).split(',')[1]);
        r.onerror = falha;
        r.readAsDataURL(arquivo);
      });
      const resp = await fetch(SUPABASE_URL + '/functions/v1/anuidade-comprovante', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + SUPABASE_KEY, 'apikey': SUPABASE_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ cpf: cpfAtual, nascimento: nascAtual, entidade, mime: arquivo.type, arquivo_base64: b64 }),
      });
      const out = await resp.json().catch(() => ({}));
      if (!resp.ok) return { ok: false, erro: ERROS[out.error] || 'Não foi possível enviar agora. Tente de novo.' };
      return { ok: true };
    } catch (e) {
      return { ok: false, erro: 'Erro ao enviar. Verifique a internet e tente de novo.' };
    }
  }

  function limpar() {
    const box = document.getElementById('anuidadeBox');
    if (box) { box.classList.add('hidden'); box.replaceChildren(); }
  }

  async function carregar() {
    const box = document.getElementById('anuidadeBox');
    if (!box) return;
    limpar();
    const { data, error } = await sb.rpc('portal_anuidade_2027', { p_cpf: cpfAtual, p_nasc: nascAtual });
    if (error || !data) return;
    const itens = [data.fikarj, data.cnkb].map(i => situacaoAnuidade(i, data.categoria)).filter(Boolean);
    if (!itens.length) return;
    const tudoEmDia = itens.every(i => i.emDia);
    box.className = 'w-full max-w-xl rounded-xl p-4 text-sm mb-6 border ' +
      (tudoEmDia ? 'bg-green-950/60 border-green-700 text-green-100 text-center' : 'bg-amber-950/50 border-amber-700 text-amber-50');
    if (tudoEmDia) {
      box.append(el('p', '🥋 Parabéns! ' + (itens.length > 1 ? 'Suas anuidades FIKARJ e CNKB 2027 estão em dia.' : 'Sua anuidade FIKARJ 2027 está em dia.'), 'font-bold text-base'));
      return;
    }
    itens.forEach((s, i) => {
      const parte = el('div', '', i ? 'mt-4 pt-4 border-t border-amber-800/60' : '');
      if (s.emDia) {
        parte.append(el('p', '✅ ' + s.texto, 'font-semibold text-green-300'));
        box.append(parte);
        return;
      }
      parte.append(el('p', s.nome + ' em aberto', 'font-bold text-base mb-1'), el('p', s.valor, 'mb-1'));
      const tipo = i === 0 ? 'anuidade_fikarj' : 'anuidade_cnkb';
      const item = i === 0 ? data.fikarj : data.cnkb;
      if (item && item.desconto_motivo) parte.append(el('p', item.desconto_motivo + '.', 'text-xs text-amber-200 mb-1'));
      const aviso = el('p', s.texto, 'text-xs mt-1 ' + s.cor);
      parte.append(aviso);
      if (s.enviar) {
        const linha = el('div', '', 'mt-2 flex flex-wrap items-center gap-2');
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/jpeg,image/png,image/webp,application/pdf';
        input.className = 'text-xs text-gray-300 max-w-full';
        input.setAttribute('aria-label', 'Comprovante do Pix da ' + s.nome);
        const btn = el('button', s.reenviar ? 'Trocar comprovante' : 'Enviar comprovante', 'rounded-lg bg-amber-600 hover:bg-amber-500 px-3 py-2 text-xs font-bold text-black');
        btn.type = 'button';
        btn.addEventListener('click', async () => {
          btn.disabled = true;
          aviso.textContent = 'Enviando o comprovante…';
          aviso.className = 'text-xs mt-1 text-sky-300';
          const r = await enviar(ENTIDADE[tipo], input.files[0]);
          btn.disabled = false;
          if (!r.ok) { aviso.textContent = r.erro; aviso.className = 'text-xs mt-1 text-red-300'; return; }
          carregar();
        });
        linha.append(input, btn);
        parte.append(linha);
      }
      box.append(parte);
    });
    const chave = String(data.pix_chave || '');
    const pix = el('div', '', 'mt-4 pt-3 border-t border-amber-800/60');
    pix.append(el('p', 'Pague por Pix para a chave da federação' + (itens.length > 1 ? ' (a FIKARJ repassa a anuidade CNKB à Confederação):' : ':'), 'text-xs text-amber-200'));
    const linhaPix = el('div', '', 'flex flex-wrap items-center gap-2 mt-1');
    const codigo = el('code', chave.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5'), 'bg-black/40 rounded px-2 py-1 text-base font-bold tracking-wide');
    const copiar = el('button', 'Copiar chave', 'rounded-lg bg-amber-600 hover:bg-amber-500 text-black font-semibold px-3 py-1');
    copiar.type = 'button';
    copiar.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(chave); copiar.textContent = 'Chave copiada!'; }
      catch { copiar.textContent = 'Copie a chave acima'; }
      setTimeout(() => { copiar.textContent = 'Copiar chave'; }, 2500);
    });
    linhaPix.append(codigo, copiar);
    pix.append(linhaPix, el('p', 'Chave CNPJ · ' + (data.pix_recebedor || ''), 'text-xs text-amber-200 mt-1'));
    box.append(pix);
    box.classList.remove('hidden');
  }

  const api = { situacaoAnuidade, validarArquivo, carregar, limpar };
  if (typeof window !== 'undefined') window.FikarjAnuidade = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
