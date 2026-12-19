import { resumirRelatorio } from './ranking-relatorios.js?v=3';
import categoriasBase, { eventos } from './ranking-categorias.js?v=4';

export function conferirHistorico(backup) {
  const resultados = backup?.P?.resultados;
  if (!Array.isArray(resultados) || !resultados.length) {
    throw new Error('O arquivo deve conter o histórico de resultados do Painel Integrado.');
  }
  const ids = new Set();
  const eventos = new Map();
  for (const resultado of resultados) {
    const { id, ev, ck, atl, col } = resultado ?? {};
    if (!Number.isSafeInteger(id) || id < 1 || typeof ev !== 'string' || !ev.trim()
        || typeof ck !== 'string' || !ck.startsWith(ev + '|')
        || !Number.isInteger(col) || col < 1 || typeof atl !== 'string' || !atl.trim()) {
      throw new Error('O arquivo tem um resultado com identificação, categoria ou colocação inválida.');
    }
    if (ids.has(id)) throw new Error('O arquivo tem identificadores de resultados repetidos.');
    ids.add(id);
    eventos.set(ev, (eventos.get(ev) ?? 0) + 1);
  }
  return { resultados: ids.size, eventos };
}

export function pontuarHistorico(dados) {
  conferirHistorico({ P: dados });
  const categorias = new Map(Object.entries(categoriasBase));
  for (const categoria of dados.catsExtra ?? []) {
    if (!categorias.has(categoria.k)) categorias.set(categoria.k, [categoria.mod, categoria.amin]);
  }
  return dados.resultados.map(resultado => {
    const categoria = categorias.get(resultado.ck);
    if (!categoria) throw new Error('Categoria sem modalidade cadastrada: ' + resultado.ck);
    const [modalidade, idadeMinima] = categoria;
    const colocacao = resultado.col === 4 && dados.k4?.[resultado.ev] && modalidade === 'Kumite'
      ? 3
      : resultado.col;
    const base = dados.esquemas?.[resultado.ev]?.[colocacao];
    // Categoria 062 do 9o SEMEL Resende (PCD 16-99) tem peso de adulto por decisao da diretoria (como no Painel Integrado).
    const adulto = (idadeMinima != null && idadeMinima >= 18) || resultado.ck === 'r9|62';
    const peso = dados.pesos?.[resultado.ev]?.[adulto ? 'a' : 'g'] ?? 1;
    if (!Number.isFinite(base) || !Number.isFinite(peso)) {
      throw new Error('Pontuação inválida no evento ' + resultado.ev + '.');
    }
    return { ...resultado, modalidade, colocacao, pontos: base * peso };
  });
}

export function iniciarHistoricoRanking(sb, revisarPublicacao, obterAtletas) {
  const arquivo = document.getElementById('historicoRankingArquivo');
  const status = document.getElementById('historicoRankingStatus');
  const salvar = document.getElementById('salvarHistoricoRanking');
  const consultar = document.getElementById('consultarHistoricoRanking');
  const busca = document.getElementById('historicoRankingAtleta');
  const pontuacao = document.getElementById('historicoRankingPontuacao');
  const central = document.getElementById('centralRelatoriosRanking');
  const eventoRelatorio = document.getElementById('relatorioRankingEvento');
  const grupoRelatorio = document.getElementById('relatorioRankingGrupo');
  const totalRelatorio = document.getElementById('relatorioRankingTotal');
  const linhasRelatorio = document.getElementById('relatorioRankingLinhas');
  function atualizarRelatorio() {
    const grupos = resumirRelatorio(pontuados, grupoRelatorio.value, eventoRelatorio.value || undefined);
    const total = grupos.reduce((soma, grupo) => soma + grupo.resultados, 0);
    totalRelatorio.textContent = total + ' resultado(s) em ' + grupos.length + ' grupo(s).';
    linhasRelatorio.replaceChildren(...grupos.map(grupo => {
      const linha = document.createElement('tr');
      linha.className = 'border-t border-gray-700';
      const titulo = grupoRelatorio.value === 'evento' ? eventos[grupo.chave]?.curto ?? grupo.chave : grupo.chave;
      const celulas = [titulo, grupo.resultados, grupo.ouro, grupo.prata, grupo.bronze, grupo.quarto, grupo.pontos];
      for (const valor of celulas) {
        const celula = document.createElement('td');
        celula.className = 'p-2';
        celula.textContent = valor;
        linha.append(celula);
      }
      return linha;
    }));
  }
  document.getElementById('baixarRelatorioRanking').addEventListener('click', () => {
    const tabela = linhasRelatorio.closest('table');
    const texto = Array.from(tabela.rows, linha => Array.from(linha.cells, celula => {
      const valor = celula.textContent;
      const seguro = /^[=+@-]/.test(valor) ? "'" + valor : valor;
      return '"' + seguro.replaceAll('"', '""') + '"';
    }).join(';')).join('\r\n');
    const endereco = URL.createObjectURL(new Blob(['\uFEFF', texto], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = endereco;
    link.download = 'Relatorio_FIKARJ_' + grupoRelatorio.value + '.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(endereco), 1000);
  });
  eventoRelatorio.addEventListener('change', atualizarRelatorio);
  grupoRelatorio.addEventListener('change', atualizarRelatorio);
  const formulario = document.getElementById('lancarResultadoHistorico');
  const prever = document.getElementById('preverPublicacaoHistorico');
  const publicar = document.getElementById('publicarRankingUmClique');
  let dados;
  let ocupado = false;
  const opcoes = Object.entries(categoriasBase).map(([codigo, [modalidade]]) => {
    const [evento, categoria] = codigo.split('|');
    return new Option(`${eventos[evento]?.curto ?? evento} · ${categoria} · ${modalidade}`, codigo);
  });
  formulario.elements.categoria.replaceChildren(...opcoes);

  formulario.addEventListener('submit', event => {
    event.preventDefault();
    if (!dados || ocupado) return;
    try {
      const ck = formulario.elements.categoria.value;
      const col = Number(formulario.elements.colocacao.value);
      const registro = Number(formulario.elements.registro.value);
      const atleta = obterAtletas().find(a => a.registro === registro);
      if (!atleta?.associacao) throw new Error('Matrícula com associação não encontrada.');
      if (dados.resultados.some(r => r.ck === ck && (r.col === col || normalizar(r.atl) === normalizar(atleta.nome)))) {
        throw new Error('A posição ou o atleta já consta nessa categoria.');
      }
      const id = Math.max(...dados.resultados.map(r => r.id)) + 1;
      const resultado = { id, ev: ck.split('|')[0], ck, col, atl: atleta.nome, eq: atleta.associacao, or_: atleta.associacao };
      const rascunho = { ...dados, resultados: [...dados.resultados, resultado] };
      mostrar({ P: rascunho }, 'Resultado no rascunho. Clique em Guardar histórico para salvar.');
      dados = rascunho;
      salvar.disabled = false;
      prever.disabled = true;
      formulario.reset();
    } catch (erro) {
      status.textContent = erro.message;
    }
  });

  prever.addEventListener('click', async () => {
    prever.disabled = true;
    try {
      await revisarPublicacao(pontuados);
    } catch (erro) {
      status.textContent = erro.message;
    } finally {
      prever.disabled = false;
    }
  });
  let pontuados = [];

  const normalizar = texto => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  function mostrarPontuacao() {
    const termo = normalizar(busca.value.trim());
    if (!termo) {
      pontuacao.textContent = '';
      return;
    }
    const encontrados = pontuados.filter(r => normalizar(r.atl).includes(termo));
    pontuacao.textContent = encontrados.length
      ? encontrados.map(r => `${r.atl} · ${r.ck} · ${r.colocacao}º · ${r.pontos} pontos`).join('\n')
      : 'Nenhum resultado encontrado.';
  }
  busca.addEventListener('input', mostrarPontuacao);

  function mostrar(backup, mensagem) {
    const resumo = conferirHistorico(backup);
    pontuados = pontuarHistorico(backup.P);
    const eventoAnterior = eventoRelatorio.value;
    eventoRelatorio.replaceChildren(new Option('Todos os eventos', ''), ...Array.from(resumo.eventos.keys(), codigo =>
      new Option(eventos[codigo]?.curto ?? codigo, codigo)));
    if (resumo.eventos.has(eventoAnterior)) eventoRelatorio.value = eventoAnterior;
    atualizarRelatorio();
    central.hidden = false;
    busca.disabled = false;
    formulario.hidden = false;
    mostrarPontuacao();
    status.textContent = [
      `${resumo.resultados} resultados em ${resumo.eventos.size} eventos.`,
      mensagem,
    ].join('\n');
  }

  arquivo.addEventListener('change', async () => {
    const selecionado = arquivo.files[0];
    dados = undefined;
    formulario.hidden = true;
    prever.disabled = true;
    publicar.disabled = true;
    pontuados = [];
    central.hidden = true;
    busca.disabled = true;
    pontuacao.textContent = '';
    salvar.disabled = true;
    status.textContent = '';
    if (!selecionado) return;
    try {
      const backup = JSON.parse((await selecionado.text()).replace(/^\uFEFF/, ''));
      if (arquivo.files[0] !== selecionado) return;
      mostrar(backup, 'Arquivo conferido. Você pode guardar esta versão no Portal.');
      const { resultados, esquemas, pesos, k4, catsExtra } = backup.P;
      dados = { resultados, esquemas, pesos, k4, catsExtra };
      salvar.disabled = false;
      publicar.disabled = false;
    } catch (erro) {
      if (arquivo.files[0] === selecionado) {
        status.textContent = erro instanceof SyntaxError ? 'O arquivo não contém JSON válido.' : erro.message;
      }
    }
  });

  async function guardar() {
    if (!dados) return false;
    let guardou = false;
    ocupado = true;
    arquivo.disabled = salvar.disabled = consultar.disabled = prever.disabled = publicar.disabled = true;
    try {
      const { error } = await sb.from('ranking_historico_fikarj').insert({ dados });
      if (error?.code === '23505') {
        mostrar({ P: dados }, 'Esta versão já está guardada no Portal.');
      } else if (error) {
        throw error;
      } else {
        mostrar({ P: dados }, 'Histórico guardado. O ranking publicado permanece com a versão atual.');
      }
      prever.disabled = false;
      guardou = true;
    } catch {
      status.textContent = 'O Portal não conseguiu guardar o histórico. Você pode tentar novamente.';
    } finally {
      ocupado = false;
      arquivo.disabled = salvar.disabled = consultar.disabled = publicar.disabled = false;
    }
    return guardou;
  }
  salvar.addEventListener('click', guardar);

  // Um clique: guarda o histórico (se ainda não estiver guardado), recalcula e abre a revisão final.
  // A publicação só acontece depois que a Presidência confirma na tela de revisão.
  publicar.addEventListener('click', async () => {
    if (!dados || ocupado) return;
    if (!await guardar()) return;
    publicar.disabled = prever.disabled = true;
    try {
      await revisarPublicacao(pontuados, true);
    } catch (erro) {
      status.textContent = erro.message;
    } finally {
      publicar.disabled = prever.disabled = false;
    }
  });

  consultar.addEventListener('click', async () => {
    ocupado = true;
    arquivo.disabled = salvar.disabled = consultar.disabled = prever.disabled = publicar.disabled = true;
    try {
      const { data, error } = await sb.from('ranking_historico_fikarj')
        .select('dados').order('criado_em', { ascending: false }).limit(1).maybeSingle();
      if (error) throw error;
      if (data) {
        mostrar({ P: data.dados }, 'Último histórico guardado no Portal.');
        dados = data.dados;
        prever.disabled = false;
      }
      else status.textContent = 'Ainda não há histórico guardado.';
    } catch {
      status.textContent = 'O Portal não conseguiu consultar o histórico.';
    } finally {
      ocupado = false;
      arquivo.disabled = consultar.disabled = false;
      publicar.disabled = !dados;
    }
  });
}
