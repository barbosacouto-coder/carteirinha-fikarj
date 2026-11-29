// Aba "Presidentes" do painel: contatos dos presidentes das associacoes filiadas (lista oficial de 14/10/2026)
// e abertura do WhatsApp com a mensagem pronta. O WhatsApp nao permite envio automatico gratuito:
// cada clique abre a conversa com o texto preenchido e o envio e confirmado por quem usa o painel.
const iniciadas = new WeakSet();
const CHAVE_MSG = 'fikarj-presidentes-mensagem';
const CHAVE_ABERTOS = 'fikarj-presidentes-abertos';

function guardar(chave, valor) {
  try { localStorage.setItem(chave, valor); } catch { /* armazenamento indisponivel: segue so na tela */ }
}
function ler(chave) {
  try { return localStorage.getItem(chave) || ''; } catch { return ''; }
}

function texto(tag, valor, classe = '') {
  const el = document.createElement(tag);
  el.textContent = valor;
  el.className = classe;
  return el;
}

const MINUSCULAS = new Set(['da', 'de', 'do', 'das', 'dos', 'e']);
function nomeProprio(nome) {
  return (nome || '').toLowerCase().split(/\s+/).filter(Boolean)
    .map((p, i) => (i > 0 && MINUSCULAS.has(p) ? p : p.charAt(0).toUpperCase() + p.slice(1))).join(' ');
}

export function normalizarTelefone(valor) {
  const d = String(valor || '').replace(/\D/g, '');
  if (/^\d{10,11}$/.test(d)) return '55' + d;
  return /^55\d{10,11}$/.test(d) ? d : '';
}

function formatarTelefone(tel) {
  const m = /^55(\d{2})(\d{4,5})(\d{4})$/.exec(tel || '');
  return m ? `+55 (${m[1]}) ${m[2]}-${m[3]}` : '';
}

export function montarMensagem(modelo, contato) {
  const nome = nomeProprio(contato.presidente);
  const primeiro = nome.split(' ')[0] || 'presidente';
  return modelo
    .replaceAll('{nome}', primeiro)
    .replaceAll('{nome_completo}', nome)
    .replaceAll('{associacao}', contato.associacao || contato.sigla);
}

export function linkWhatsApp(tel, mensagem) {
  return `https://wa.me/${tel}?text=${encodeURIComponent(mensagem)}`;
}

export function iniciarPresidentesContatos(sb) {
  const painel = document.getElementById('presidencia-presidentes');
  if (!painel || iniciadas.has(painel)) return;
  iniciadas.add(painel);

  const status = painel.querySelector('[data-pres="status"]');
  const lista = painel.querySelector('[data-pres="lista"]');
  const modelo = painel.querySelector('[data-pres="mensagem"]');
  const atualizar = painel.querySelector('[data-pres="atualizar"]');
  const fila = painel.querySelector('[data-pres="fila"]');
  const filaInfo = painel.querySelector('[data-pres="fila-info"]');
  const filaProx = painel.querySelector('[data-pres="fila-proximo"]');
  const filaParar = painel.querySelector('[data-pres="fila-parar"]');
  const limpar = painel.querySelector('[data-pres="limpar"]');
  let contatos = [];
  let carregada = false;
  let ocupada = false;
  let abertos = {};
  let fila_ = null; // { indices: [...], pos: n }

  try { abertos = JSON.parse(ler(CHAVE_ABERTOS) || '{}') || {}; } catch { abertos = {}; }
  modelo.value = ler(CHAVE_MSG);

  const mensagemPronta = () => modelo.value.trim().length >= 10;
  const comTelefone = c => Boolean(c.telefone);

  function quando(iso) {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  }

  function abrirWhatsApp(contato) {
    if (!comTelefone(contato) || !mensagemPronta()) return false;
    const janela = window.open(linkWhatsApp(contato.telefone, montarMensagem(modelo.value.trim(), contato)), '_blank', 'noopener,noreferrer');
    if (!janela) {
      status.textContent = 'O navegador bloqueou a nova aba. Permita pop-ups para este site e clique de novo.';
      return false;
    }
    abertos[contato.sigla] = new Date().toISOString();
    guardar(CHAVE_ABERTOS, JSON.stringify(abertos));
    return true;
  }

  function renderizarFila() {
    fila.classList.toggle('hidden', !fila_);
    if (!fila_) return;
    const restantes = fila_.indices.length - fila_.pos;
    if (restantes <= 0) {
      filaInfo.textContent = 'Fila concluída: o WhatsApp foi aberto para todos os presidentes com telefone.';
      filaProx.disabled = true;
      return;
    }
    const proximo = contatos[fila_.indices[fila_.pos]];
    filaInfo.textContent = `Próximo (${fila_.pos + 1} de ${fila_.indices.length}): ${nomeProprio(proximo.presidente)} · ${proximo.sigla}`;
    filaProx.disabled = !mensagemPronta();
  }

  function renderizar() {
    lista.replaceChildren();
    if (!contatos.length) {
      if (carregada) lista.append(texto('p', 'Nenhum presidente na lista oficial.', 'text-sm text-slate-300'));
      return;
    }
    for (const c of contatos) {
      const cartao = texto('li', '', 'rounded-xl border border-slate-700 p-3');
      cartao.append(
        texto('h3', (c.associacao || '').includes(`(${c.sigla})`) ? c.associacao : `${c.associacao} (${c.sigla})`, 'font-semibold break-words'),
        texto('p', `Presidente: ${nomeProprio(c.presidente) || 'não localizado no cadastro'}`, 'text-sm text-slate-300 break-words')
      );
      const campos = texto('div', '', 'mt-2 grid gap-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto]');
      const labelTel = texto('label', '', 'block');
      labelTel.append(texto('span', 'WhatsApp (com DDD)', 'lbl'));
      const tel = document.createElement('input');
      tel.className = 'inp';
      tel.type = 'tel';
      tel.inputMode = 'tel';
      tel.autocomplete = 'off';
      tel.placeholder = '(24) 99999-9999';
      tel.value = formatarTelefone(c.telefone) || '';
      tel.setAttribute('aria-label', `WhatsApp de ${c.sigla}`);
      labelTel.append(tel);
      const labelMail = texto('label', '', 'block');
      labelMail.append(texto('span', 'E-mail (opcional)', 'lbl'));
      const mail = document.createElement('input');
      mail.className = 'inp';
      mail.type = 'email';
      mail.autocomplete = 'off';
      mail.maxLength = 160;
      mail.value = c.email || '';
      mail.setAttribute('aria-label', `E-mail de ${c.sigla}`);
      labelMail.append(mail);

      const salvar = texto('button', 'Salvar', 'self-end rounded-lg border border-sky-400 px-3 py-2 text-sky-200 hover:bg-sky-900 disabled:opacity-50');
      salvar.type = 'button';
      const abrir = texto('button', 'Abrir WhatsApp', 'self-end rounded-lg bg-emerald-600 px-3 py-2 font-semibold text-white hover:bg-emerald-500 disabled:opacity-50');
      abrir.type = 'button';
      abrir.disabled = !comTelefone(c) || !mensagemPronta();
      abrir.dataset.sigla = c.sigla;
      abrir.setAttribute('aria-label', `Abrir WhatsApp de ${c.sigla}`);
      const aviso = texto('p', abertos[c.sigla] ? `WhatsApp aberto em ${quando(abertos[c.sigla])}` : '', 'mt-1 text-xs text-slate-300');
      aviso.dataset.aviso = c.sigla;

      salvar.addEventListener('click', async () => {
        const normal = normalizarTelefone(tel.value);
        if (tel.value.trim() && !normal) {
          aviso.textContent = 'Telefone inválido. Use DDD e número, por exemplo (24) 99999-9999.';
          tel.focus();
          return;
        }
        salvar.disabled = true;
        aviso.textContent = 'Salvando…';
        try {
          const { error } = await sb.rpc('presidentes_contatos_salvar', { p_sigla: c.sigla, p_telefone: normal || null, p_email: mail.value.trim() || null });
          if (error) throw error;
          c.telefone = normal || null;
          c.email = mail.value.trim() || null;
          tel.value = formatarTelefone(c.telefone);
          abrir.disabled = !comTelefone(c) || !mensagemPronta();
          aviso.textContent = 'Contato salvo.';
          renderizarFila();
        } catch {
          aviso.textContent = 'Não foi possível salvar. Confira o e-mail e o telefone e tente de novo.';
        } finally {
          salvar.disabled = false;
        }
      });
      abrir.addEventListener('click', () => {
        if (abrirWhatsApp(c)) aviso.textContent = `WhatsApp aberto em ${quando(abertos[c.sigla])}. Toque em enviar na conversa.`;
      });
      campos.append(labelTel, labelMail, salvar, abrir);
      cartao.append(campos, aviso);
      lista.append(cartao);
    }
  }

  function atualizarBotoes() {
    for (const botao of lista.querySelectorAll('button[data-sigla]')) {
      const c = contatos.find(x => x.sigla === botao.dataset.sigla);
      botao.disabled = !c || !comTelefone(c) || !mensagemPronta();
    }
    renderizarFila();
  }

  async function consultar(aviso) {
    if (ocupada) return;
    ocupada = true;
    atualizar.disabled = true;
    status.textContent = 'Consultando os presidentes…';
    try {
      const { data, error } = await sb.rpc('presidentes_contatos_listar');
      if (error || !Array.isArray(data)) throw new Error();
      contatos = data;
      carregada = true;
      renderizar();
      const com = contatos.filter(comTelefone).length;
      status.textContent = aviso || `${contatos.length} presidente(s) da lista oficial de 14/10 · ${com} com WhatsApp cadastrado.`;
    } catch {
      status.textContent = carregada ? 'Falha ao atualizar. A lista mostra a última consulta.' : 'Presidentes indisponíveis. Tente atualizar novamente.';
    } finally {
      ocupada = false;
      atualizar.disabled = false;
    }
  }

  modelo.addEventListener('input', () => {
    guardar(CHAVE_MSG, modelo.value);
    atualizarBotoes();
  });
  atualizar.addEventListener('click', () => void consultar());
  limpar.addEventListener('click', () => {
    abertos = {};
    guardar(CHAVE_ABERTOS, '{}');
    for (const el of lista.querySelectorAll('[data-aviso]')) el.textContent = '';
  });
  painel.querySelector('[data-pres="fila-iniciar"]').addEventListener('click', () => {
    const indices = contatos.map((c, i) => (comTelefone(c) ? i : -1)).filter(i => i >= 0);
    if (!indices.length) { status.textContent = 'Cadastre ao menos um telefone antes de iniciar a fila.'; return; }
    if (!mensagemPronta()) { status.textContent = 'Escreva a mensagem antes de iniciar a fila.'; modelo.focus(); return; }
    fila_ = { indices, pos: 0 };
    renderizarFila();
  });
  filaProx.addEventListener('click', () => {
    if (!fila_ || fila_.pos >= fila_.indices.length) return;
    const c = contatos[fila_.indices[fila_.pos]];
    if (abrirWhatsApp(c)) {
      const marca = lista.querySelector(`[data-aviso="${CSS.escape(c.sigla)}"]`);
      if (marca) marca.textContent = `WhatsApp aberto em ${quando(abertos[c.sigla])}. Toque em enviar na conversa.`;
      fila_.pos += 1;
      renderizarFila();
    }
  });
  filaParar.addEventListener('click', () => { fila_ = null; renderizarFila(); });

  painel.addEventListener('toggle', () => {
    if (painel.open && !carregada && !ocupada) void consultar();
  });
  if (painel.open) void consultar();
}
