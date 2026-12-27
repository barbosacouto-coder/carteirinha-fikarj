// Painel Mestre: ficha única do atleta (somente administrador). Os dados vêm de painel_mestre_ficha().
import categoriasBase, { eventos } from './ranking-categorias.js?v=4';

export const ABAS = [['resumo', 'Resumo'], ['competicoes', 'Competições'], ['cursos', 'Cursos'],
  ['atuacao', 'Atuação'], ['financeiro', 'Financeiro'], ['documentos', 'Documentos'], ['pessoal', 'Dados pessoais']];

export const normalizarNome = t => String(t ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const registroFmt = r => String(r ?? '').padStart(5, '0');
const dataFmt = d => /^\d{4}-\d{2}-\d{2}/.test(d ?? '') ? d.slice(0, 10).split('-').reverse().join('/') : esc(d || '—');
const reais = v => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const simNao = v => v ? 'Sim' : 'Não';

const VAZIO = '<p class="text-slate-400">Sem registro.</p>';
const titulo = t => `<h4 class="mt-4 mb-2 font-semibold text-sky-200">${esc(t)}</h4>`;
// Células já chegam prontas (escapadas por quem chama).
const tabela = (cabecalho, linhas) => linhas.length
  ? `<div class="overflow-x-auto"><table class="w-full text-left text-sm"><thead><tr>${cabecalho.map(c => `<th class="p-2 text-slate-400">${c}</th>`).join('')}</tr></thead><tbody>${
    linhas.map(l => `<tr class="border-t border-slate-700">${l.map(c => `<td class="p-2 align-top">${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
  : VAZIO;
const campos = pares => `<dl class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">${pares.map(([r, v]) =>
  `<div class="rounded-lg border border-slate-700 p-3"><dt class="text-xs text-slate-400">${r}</dt><dd class="font-semibold">${esc(v === null || v === undefined || v === '' ? 'Sem registro' : v)}</dd></div>`).join('')}</dl>`;
const arquivo = (bucket, caminho, rotulo) => caminho
  ? `<button type="button" class="text-sky-300 underline" data-bucket="${bucket}" data-arquivo="${esc(caminho)}">${rotulo}</button>` : '—';

export function linhasCompeticao(competicoes, categorias = categoriasBase) {
  const extras = Object.fromEntries((competicoes?.catsExtra ?? []).map(c => [c.k, [c.mod, c.amin]]));
  return (competicoes?.resultados ?? []).map(r => {
    const [modalidade = '—'] = categorias[r.ck] ?? extras[r.ck] ?? [];
    // Mesma regra do ranking: em alguns eventos o 4º no Kumite vale como 3º.
    const colocacao = r.col === 4 && competicoes.k4?.[r.ev] && modalidade === 'Kumite' ? 3 : r.col;
    return { evento: eventos[r.ev]?.curto ?? r.ev, data: eventos[r.ev]?.data ?? '', categoria: String(r.ck).split('|')[1] ?? '', modalidade, colocacao, equipe: r.equipe };
  }).sort((a, b) => b.data.localeCompare(a.data));
}

const ABA = {
  resumo({ resumo: r }) {
    const k = r.ranking ?? {};
    const posicao = p => p ? p + 'º' : null;
    return campos([['Associação', r.associacao_nome ? `${r.associacao} · ${r.associacao_nome}` : r.associacao],
      ['Graduação', r.graduacao], ['Anuidade FIKARJ', r.anuidade], ['Anuidade CNKB', r.anuidade_cnkb], ['Cargo', r.cargo],
      ['Presidente de', r.presidente_de || 'Não é presidente']])
      + titulo('Ranqueamento publicado' + (k.atualizado_em ? ' em ' + dataFmt(k.atualizado_em) : ''))
      + campos([['Geral (misto)', posicao(k.geral)], ['Geral (por sexo)', posicao(k.geral_misto)], ['Na associação (por sexo)', posicao(k.associacao)],
        ['Na associação (misto)', posicao(k.associacao_misto)], ['60 anos ou mais', posicao(k.sessenta)], ['Pontos', k.pontos],
        ['Ouro / Prata / Bronze / 4º', k.pontos == null ? null : [k.ouro, k.prata, k.bronze, k.quarto].map(n => n ?? 0).join(' / ')]]);
  },
  competicoes({ competicoes: c }) {
    return titulo('Colocações') + tabela(['Evento', 'Data', 'Modalidade', 'Categoria', 'Colocação'], linhasCompeticao(c).map(l =>
      [esc(l.evento), dataFmt(l.data), esc(l.modalidade) + (l.equipe && !/equipe/i.test(l.modalidade) ? ' (equipe)' : ''), esc(l.categoria), l.colocacao + 'º']))
      + titulo('Inscrições pelo Portal') + tabela(['Evento', 'Data', 'Modalidade', 'Pago'], (c.inscricoes ?? []).map(i =>
        [esc(i.titulo), dataFmt(i.data), esc(i.modalidade || '—'), simNao(i.pago)]));
  },
  cursos({ cursos }) {
    const alunos = cursos?.alunos ?? [];
    if (!alunos.length) return VAZIO;
    return alunos.map(a => titulo(`Curso de faixa ${a.faixa || ''}${a.em_exame ? ' · em exame' : ''}`)
      + '<p class="mb-1 text-sm text-slate-300">Avaliações</p>' + tabela(['Avaliação', 'Nota', 'Mínima'], (a.avaliacoes ?? []).map(v => [esc(v.titulo), esc(v.nota ?? '—'), esc(v.minima ?? '—')]))
      + '<p class="mt-3 mb-1 text-sm text-slate-300">Trabalhos</p>' + tabela(['Trabalho', 'Nota', 'Situação', 'Parecer'], (a.trabalhos ?? []).map(t =>
        [esc(t.titulo), esc(t.nota ?? '—'), esc(t.status || '—'), arquivo('curso-trabalhos', t.parecer, 'Abrir')]))
      + `<p class="mt-3 text-sm">Certificado: ${a.certificado ? esc(a.certificado.status) + (a.certificado.codigo ? ' · código ' + esc(a.certificado.codigo) : '') : 'sem registro'}</p>`).join('');
  },
  atuacao({ atuacao }) {
    const NOMES = { arbitro: 'Árbitro', mesario: 'Mesário' };
    return tabela(['Evento', 'Data', 'Função', 'Registro'], (atuacao ?? []).map(a => [esc(a.evento), dataFmt(a.data), esc(NOMES[a.funcao] ?? a.funcao), esc(a.registro || '—')]));
  },
  financeiro({ financeiro }) {
    return tabela(['Cobrança', 'Ano', 'Valor', 'Vencimento', 'Situação', 'Pagamentos'], (financeiro ?? []).map(c =>
      [esc(c.descricao || c.tipo) + (c.cancelada ? ' <span class="text-rose-300">(cancelada)</span>' : ''), esc(c.ano ?? '—'), reais(c.valor), dataFmt(c.vencimento), esc(c.situacao || '—') + (c.saldo > 0 && !c.cancelada ? `<br>falta ${reais(c.saldo)}` : ''),
        (c.pagamentos ?? []).map(p => `${reais(p.valor)} em ${dataFmt(p.data)}${p.a_confirmar ? ' (valor a confirmar)' : ''}${p.estornado ? ` <span class="text-rose-300">(estornado ${reais(p.estornado)})</span>` : ''} ${p.comprovante ? arquivo('comprovantes', p.comprovante, 'comprovante') : ''}`).join('<br>') || 'sem pagamento']));
  },
  documentos({ documentos: d }) {
    return titulo('Autorização de imagem') + tabela(['Autoriza', 'Respondido em', 'Válida até', 'Responsável'], (d.autorizacoes ?? []).map(a =>
      [simNao(a.autoriza), dataFmt(a.em), dataFmt(a.ate), esc(a.responsavel || '—')]))
      + titulo('Diplomas CNKB') + tabela(['Tipo', 'Graduação', 'Registro', 'Emissão', 'Entrega'], (d.diplomas ?? []).map(x =>
        [x.tipo, x.graduacao, x.registro, x.emissao, x.entrega].map(v => esc(v || '—'))));
  },
  pessoal({ pessoal: p }) {
    return campos([['CPF', p.cpf], ['Nascimento', p.nascimento ? dataFmt(p.nascimento) : null], ['Sexo', p.sexo], ['Estilo', p.estilo],
      ['Registro CNKB', p.cnkb], ['Data do exame', p.data_exame ? dataFmt(p.data_exame) : null]])
      + (p.foto ? `<p class="mt-3">${arquivo('fotos-atletas', p.foto, 'Ver foto')}</p>` : '');
  },
};

export function montarFicha(dados, aba = 'resumo') {
  const r = dados.resumo;
  return `<h3 class="text-xl font-bold">${esc(r.nome)}</h3><p class="mb-3 text-sm text-slate-300">Reg. ${registroFmt(r.registro)} · ${esc(r.associacao || 'sem associação')} · ${esc(r.graduacao || '')}</p>${ABA[aba](dados)}`;
}

export function filtrarAtletas(lista, texto, sigla) {
  const busca = normalizarNome(texto);
  return lista.filter(a => (!sigla || a.associacao === sigla)
    && (!busca || (/^\d+$/.test(busca) ? registroFmt(a.registro).includes(busca) : normalizarNome(a.nome).includes(busca))));
}

// Candidatos para um nome de resultado que não bate com o cadastro: quem contém todas as palavras.
export function sugerirAtletas(nome, lista) {
  const partes = normalizarNome(nome).split(' ').filter(p => p.length > 2);
  if (!partes.length) return [];
  return lista.filter(a => { const palavras = normalizarNome(a.nome).split(' '); return partes.every(p => palavras.includes(p)); });
}

export function iniciarPainelMestre(sb) {
  const raiz = document.getElementById('presidencia-mestre');
  const q = s => raiz.querySelector(`[data-mst="${s}"]`);
  const status = q('status'), busca = q('busca'), filtro = q('assoc'), lista = q('lista'), abas = q('abas'), ficha = q('ficha'), pendentes = q('pendentes');
  let atletas = [], dados = null, aba = 'resumo', pedido = 0;
  const rotulo = a => `${a.nome} · ${registroFmt(a.registro)} · ${a.associacao || 'sem associação'}`;
  const botao = (texto, classe, aoClicar) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = texto; b.className = classe;
    b.addEventListener('click', aoClicar);
    return b;
  };

  function listar() {
    const achados = filtrarAtletas(atletas, busca.value, filtro.value);
    lista.replaceChildren(...achados.slice(0, 50).map(a =>
      botao(rotulo(a), 'block w-full rounded px-2 py-2 text-left hover:bg-slate-700', () => abrir(a.id))));
    status.textContent = achados.length > 50 ? `${achados.length} atletas. Mostrando 50: digite mais para afinar.` : `${achados.length} atleta(s).`;
  }

  function desenhar() {
    abas.replaceChildren(...ABAS.map(([id, texto]) => botao(texto,
      `rounded-lg border px-3 py-2 text-sm ${id === aba ? 'border-sky-400 bg-sky-900' : 'border-slate-600'}`, () => { aba = id; desenhar(); })));
    ficha.innerHTML = montarFicha(dados, aba);
  }

  async function abrir(id) {
    const meu = ++pedido;
    dados = null; abas.replaceChildren(); ficha.textContent = 'Abrindo a ficha…';
    const { data, error } = await sb.rpc('painel_mestre_ficha', { p_atleta: id });
    if (meu !== pedido) return; // outro atleta foi clicado depois
    if (error || !data) { ficha.textContent = 'Não foi possível abrir a ficha.'; return; }
    dados = data; aba = 'resumo'; desenhar();
    ficha.scrollIntoView({ block: 'nearest' });
  }

  ficha.addEventListener('click', async e => {
    const alvo = e.target.closest('[data-arquivo]');
    if (!alvo) return;
    const janela = window.open('', '_blank');
    const { data, error } = await sb.storage.from(alvo.dataset.bucket).createSignedUrl(alvo.dataset.arquivo, 600);
    if (error || !data) { janela?.close(); status.textContent = 'Não foi possível abrir o arquivo.'; return; }
    if (janela) { janela.opener = null; janela.location = data.signedUrl; }
  });

  async function conferir() {
    const { data, error } = await sb.rpc('painel_nomes_pendentes');
    if (error) { pendentes.textContent = 'Não foi possível carregar os nomes a conferir.'; return; }
    q('total').textContent = data.length;
    pendentes.replaceChildren(...data.map(p => {
      const linha = document.createElement('div');
      linha.className = 'flex flex-wrap items-center gap-2 border-t border-slate-700 py-2';
      const nome = document.createElement('span');
      nome.textContent = `${p.nome} (${p.origem || 'sem associação'}) · ${p.resultados} resultado(s)`;
      const escolha = document.createElement('select');
      escolha.className = 'inp max-w-full';
      escolha.setAttribute('aria-label', 'Atleta correspondente a ' + p.nome);
      // Primeiro os parecidos, depois o restante da mesma associação.
      const parecidos = sugerirAtletas(p.nome, atletas);
      const outros = atletas.filter(a => a.associacao === p.origem && !parecidos.includes(a));
      escolha.append(new Option('Escolha o atleta…', ''), ...[...parecidos, ...outros].map(a => new Option(rotulo(a), a.id)));
      const gravar = async atleta => {
        const quem = atleta === null ? 'NÃO é filiado' : escolha.selectedOptions[0].textContent;
        if (!confirm(`Confirma? ${p.nome} (${p.origem || 'sem associação'}) → ${quem}`)) return;
        const r = await sb.rpc('painel_nome_definir', { p_nome: p.nome, p_origem: p.origem, p_atleta: atleta });
        if (r.error) { status.textContent = 'Não foi possível gravar.'; return; }
        await conferir();
      };
      linha.append(nome, escolha,
        botao('Ligar', 'rounded-lg bg-sky-600 px-3 py-1', () => escolha.value && gravar(Number(escolha.value))),
        botao('Não é filiado', 'rounded-lg border border-slate-600 px-3 py-1', () => gravar(null)));
      return linha;
    }));
    await decisoes();
  }

  async function decisoes() {
    const { data, error } = await sb.rpc('painel_nomes_decisoes');
    if (error) { q('decisoes').textContent = 'Não foi possível carregar as decisões.'; return; }
    q('decisoes').replaceChildren(...data.map(d => {
      const linha = document.createElement('div');
      linha.className = 'flex flex-wrap items-center gap-2 border-t border-slate-700 py-2';
      const texto = document.createElement('span');
      texto.textContent = `${d.nome} (${d.origem || 'sem associação'}) → ${d.atleta ? `${d.atleta} · ${registroFmt(d.registro)}` : 'não é filiado'}`;
      linha.append(texto, botao('Desfazer', 'rounded-lg border border-slate-600 px-3 py-1', async () => {
        const r = await sb.rpc('painel_nome_desfazer', { p_nome: d.nome, p_origem: d.origem });
        if (r.error) { status.textContent = 'Não foi possível desfazer.'; return; }
        await conferir();
      }));
      return linha;
    }));
  }

  busca.addEventListener('input', listar);
  filtro.addEventListener('change', listar);
  async function carregar() {
    status.textContent = 'Carregando…';
    const { data, error } = await sb.rpc('painel_mestre_lista');
    if (error) { status.textContent = 'Não foi possível carregar os atletas.'; return; }
    atletas = data;
    const atual = filtro.value;
    filtro.replaceChildren(new Option('Todas as associações', ''), ...[...new Set(atletas.map(a => a.associacao).filter(Boolean))].sort().map(s => new Option(s, s)));
    filtro.value = atual;
    listar();
    await conferir();
  }
  q('atualizar').addEventListener('click', carregar);
  return carregar();
}
