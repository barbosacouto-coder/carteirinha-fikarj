// Relatório anual da FIKARJ em PDF, gerado com um clique no admin (Visão da Presidência).
// Junta filiados, renovação, graduações, associações, exames, diplomas CNKB e ranking do ano.
// Só consulta o banco: nada é gravado. Não leva CPF, nascimento nem contatos ao PDF.

const fmt = new Intl.NumberFormat('pt-BR');
const pct = (parte, todo) => (todo > 0 ? Math.round((parte / todo) * 100) : 0);
const dataBR = d => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short' }).format(d);

function idadeEm(nascimento, ref) {
  if (!nascimento) return null;
  const [a, m, d] = String(nascimento).split('-').map(Number);
  if (!a) return null;
  let idade = ref.getFullYear() - a;
  if (ref.getMonth() + 1 < m || (ref.getMonth() + 1 === m && ref.getDate() < d)) idade--;
  return idade;
}

const titulo = nome => String(nome || '').toLowerCase().replace(/(^|\s)(\S)/g, (_, e, c) => e + c.toUpperCase())
  .replace(/ (Da|De|Do|Das|Dos|E) /g, s => s.toLowerCase());

// Cálculo puro (testável).
export function montarRelatorio({ atletas = [], associacoes = [], rankingAssoc = [], diplomas = [], autorizacoes = [] }, ano, agora = new Date()) {
  const nomeAssoc = Object.fromEntries(associacoes.map(a => [a.sigla, a.nome]));
  const ativos = atletas.filter(a => ['2026', '2027'].includes(String(a.anuidade ?? '').trim()));
  const ehDan = a => /dan/i.test(String(a.graduacao || ''));
  const filiados = {
    ativos: ativos.length,
    renovaram: ativos.filter(a => String(a.anuidade).trim() === '2027').length,
    inativos: atletas.length - ativos.length,
    masculino: ativos.filter(a => a.sexo === 'M').length,
    feminino: ativos.filter(a => a.sexo === 'F').length,
    menores: ativos.filter(a => { const i = idadeEm(a.nascimento, agora); return i !== null && i < 18; }).length,
    associacoes: new Set(ativos.map(a => a.associacao).filter(Boolean)).size,
  };
  filiados.aindaAnterior = filiados.ativos - filiados.renovaram;
  filiados.renovacaoPct = pct(filiados.renovaram, filiados.ativos);
  filiados.adultos = filiados.ativos - filiados.menores;

  const dans = {};
  for (const a of ativos.filter(ehDan)) {
    const m = String(a.graduacao).match(/(\d+)\s*º?\s*dan/i);
    const k = m ? `${m[1]}º Dan` : 'Dan';
    dans[k] = (dans[k] || 0) + 1;
  }
  const graduacoes = {
    kyu: ativos.filter(a => !ehDan(a)).length,
    dan: ativos.filter(ehDan).length,
    porDan: Object.entries(dans).sort((x, y) => parseInt(x[0], 10) - parseInt(y[0], 10)),
    examesDanNoAno: ativos.filter(a => ehDan(a) && String(a.data_exame || '').startsWith(String(ano))).length,
  };

  const grupos = new Map();
  for (const a of ativos) {
    const s = a.associacao || 'Sem associação';
    if (!grupos.has(s)) grupos.set(s, { sigla: s, nome: nomeAssoc[s] || s, ativos: 0, renovaram: 0, dan: 0 });
    const g = grupos.get(s);
    g.ativos++; if (String(a.anuidade).trim() === '2027') g.renovaram++; if (ehDan(a)) g.dan++;
  }
  const porAssociacao = [...grupos.values()].map(g => ({ ...g, renovacaoPct: pct(g.renovaram, g.ativos) }))
    .sort((x, y) => y.ativos - x.ativos || x.sigla.localeCompare(y.sigla, 'pt-BR'));

  const diplomasInfo = { total: diplomas.length, aRegistrar: 0, aCaminho: 0, paraEntregar: 0, entregues: 0 };
  for (const d of diplomas) {
    if (d.entrega_status === 'entregue') diplomasInfo.entregues++;
    else if (d.emissao_status === 'recebido') diplomasInfo.paraEntregar++;
    else if (d.registro_status === 'registrado') diplomasInfo.aCaminho++;
    else diplomasInfo.aRegistrar++;
  }

  const ranqueados = atletas.filter(a => Number.isFinite(Number(a.ranking_pos)) && a.ranking_pos !== null && Number(a.ranking_pontos) > 0);
  const topSexo = sexo => ranqueados.filter(a => a.sexo === sexo).sort((x, y) => Number(x.ranking_pos) - Number(y.ranking_pos)).slice(0, 5)
    .map(a => ({ pos: Number(a.ranking_pos), nome: titulo(a.nome), associacao: a.associacao, pontos: Number(a.ranking_pontos) }));
  const ranking = {
    associacoes: [...rankingAssoc].sort((x, y) => x.pos - y.pos).slice(0, 5)
      .map(r => ({ pos: r.pos, sigla: r.sigla, total: Number(r.total), ouro: r.ouro, prata: r.prata, bronze: r.bronze })),
    feminino: topSexo('F'),
    masculino: topSexo('M'),
    atualizado: rankingAssoc.map(r => r.atualizado_em).filter(Boolean).sort().pop() || null,
  };

  const idsAtivos = new Set(ativos.map(a => a.id));
  const respondeu = new Set(autorizacoes.filter(r => idsAtivos.has(r.atleta_id)).map(r => r.atleta_id));
  const cadastro = {
    fotosAprovadas: ativos.filter(a => a.foto_status === 'aprovada').length,
    imagemRespondida: respondeu.size,
  };

  return { ano, geradoEm: agora, filiados, graduacoes, porAssociacao, diplomas: diplomasInfo, ranking, cadastro };
}

// Desenha o PDF. Recebe a classe jsPDF (no navegador: window.jspdf.jsPDF).
export function gerarPdf(rel, JsPDF) {
  const doc = new JsPDF({ unit: 'mm', format: 'a4' });
  const M = 16, L = 210 - 2 * M;
  let y = 0;
  const azul = [0, 120, 190];
  const novaPagina = () => { doc.addPage(); y = 18; };
  const garantir = h => { if (y + h > 282) novaPagina(); };
  const texto = (t, tam = 10, estilo = 'normal', cor = [30, 30, 30]) => {
    doc.setFont('helvetica', estilo); doc.setFontSize(tam); doc.setTextColor(...cor);
    const linhas = doc.splitTextToSize(String(t), L);
    garantir(linhas.length * tam * 0.42 + 1);
    doc.text(linhas, M, y); y += linhas.length * tam * 0.42 + 1.5;
  };
  const secao = t => { garantir(14); y += 4; doc.setFillColor(...azul); doc.rect(M, y - 4.5, L, 7, 'F'); doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(255, 255, 255); doc.text(t, M + 2, y); y += 7; };
  const tabela = (cab, linhas, larguras) => {
    const alt = 6;
    const desenharCab = () => { doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(30, 30, 30); doc.setFillColor(225, 235, 245); doc.rect(M, y - 4, L, alt, 'F'); let x = M + 1; cab.forEach((c, i) => { doc.text(String(c), x, y); x += larguras[i]; }); y += alt; };
    garantir(alt * 2); desenharCab();
    doc.setFont('helvetica', 'normal');
    linhas.forEach((ln, n) => {
      if (y + alt > 282) { novaPagina(); desenharCab(); doc.setFont('helvetica', 'normal'); }
      if (n % 2) { doc.setFillColor(246, 248, 250); doc.rect(M, y - 4, L, alt, 'F'); }
      let x = M + 1; doc.setFontSize(9); doc.setTextColor(30, 30, 30);
      ln.forEach((c, i) => { const s = doc.splitTextToSize(String(c ?? ''), larguras[i] - 2)[0] || ''; doc.text(s, x, y); x += larguras[i]; });
      y += alt;
    });
    y += 3;
  };
  const f = rel.filiados;

  // Cabeçalho
  doc.setFillColor(0, 175, 239); doc.rect(0, 0, 70, 4, 'F'); doc.setFillColor(0, 156, 55); doc.rect(70, 0, 70, 4, 'F'); doc.setFillColor(188, 0, 45); doc.rect(140, 0, 70, 4, 'F');
  y = 20;
  texto(`Relatório Anual ${rel.ano}`, 22, 'bold', azul);
  texto('FIKARJ - Federação Interestilos de Karate do Rio de Janeiro', 12, 'bold');
  texto(`Gerado em ${dataBR(rel.geradoEm)} pelo Portal FIKARJ. Os números refletem o cadastro nesse dia.`, 9, 'normal', [90, 90, 90]);

  secao('1. Filiados');
  tabela(['Indicador', 'Total'], [
    ['Filiados ativos (anuidade 2026 ou 2027)', fmt.format(f.ativos)],
    ['Já renovaram para 2027', `${fmt.format(f.renovaram)} (${f.renovacaoPct}%)`],
    ['Ainda com anuidade 2026', fmt.format(f.aindaAnterior)],
    ['Inativos no cadastro', fmt.format(f.inativos)],
    ['Masculino / Feminino', `${fmt.format(f.masculino)} / ${fmt.format(f.feminino)}`],
    ['Menores de 18 anos / Adultos', `${fmt.format(f.menores)} / ${fmt.format(f.adultos)}`],
    ['Associações com filiados ativos', fmt.format(f.associacoes)],
  ], [130, 48]);

  secao('2. Graduações');
  tabela(['Indicador', 'Total'], [
    ['Faixas coloridas (Kyu)', fmt.format(rel.graduacoes.kyu)],
    ['Faixas pretas (Dan)', fmt.format(rel.graduacoes.dan)],
    ...rel.graduacoes.porDan.map(([k, v]) => [`   ${k}`, fmt.format(v)]),
    [`Faixas pretas com exame em ${rel.ano}`, fmt.format(rel.graduacoes.examesDanNoAno)],
  ], [130, 48]);

  secao('3. Associações');
  tabela(['Sigla', 'Associação', 'Ativos', 'Dan', 'Renov. 2027'],
    rel.porAssociacao.map(g => [g.sigla, g.nome, fmt.format(g.ativos), fmt.format(g.dan), `${g.renovacaoPct}%`]),
    [26, 92, 20, 16, 24]);

  secao('4. Diplomas CNKB');
  tabela(['Etapa', 'Total'], [
    ['Aguardando registro na CNKB', fmt.format(rel.diplomas.aRegistrar)],
    ['Registrados, diploma a caminho', fmt.format(rel.diplomas.aCaminho)],
    ['Recebidos, aguardando entrega', fmt.format(rel.diplomas.paraEntregar)],
    ['Entregues ao atleta', fmt.format(rel.diplomas.entregues)],
    ['Total controlado', fmt.format(rel.diplomas.total)],
  ], [130, 48]);

  secao('5. Ranking');
  if (rel.ranking.atualizado) texto(`Ranking publicado no portal, atualizado em ${rel.ranking.atualizado.split('-').reverse().join('/')}.`, 9, 'normal', [90, 90, 90]);
  if (rel.ranking.associacoes.length) {
    texto('Associações', 10, 'bold');
    tabela(['Pos.', 'Sigla', 'Pontos', 'Ouro', 'Prata', 'Bronze'], rel.ranking.associacoes.map(r => [`${r.pos}º`, r.sigla, fmt.format(r.total), r.ouro, r.prata, r.bronze]), [16, 50, 30, 26, 26, 30]);
  }
  for (const [rotulo, lista] of [['Atletas - feminino', rel.ranking.feminino], ['Atletas - masculino', rel.ranking.masculino]]) {
    if (!lista.length) continue;
    texto(rotulo, 10, 'bold');
    tabela(['Pos.', 'Atleta', 'Associação', 'Pontos'], lista.map(a => [`${a.pos}º`, a.nome, a.associacao, fmt.format(a.pontos)]), [16, 100, 40, 22]);
  }

  secao('6. Cadastro');
  tabela(['Indicador', 'Total'], [
    ['Filiados ativos com foto aprovada na carteirinha', `${fmt.format(rel.cadastro.fotosAprovadas)} de ${fmt.format(f.ativos)}`],
    ['Responderam a autorização de uso de imagem', `${fmt.format(rel.cadastro.imagemRespondida)} de ${fmt.format(f.ativos)}`],
  ], [130, 48]);

  const paginas = doc.getNumberOfPages();
  for (let p = 1; p <= paginas; p++) {
    doc.setPage(p); doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(120, 120, 120);
    doc.text(`FIKARJ - Relatório Anual ${rel.ano} · página ${p} de ${paginas}`, M, 290);
  }
  return doc;
}

async function buscarTodos(consulta) {
  const linhas = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await consulta().range(de, de + 999);
    if (error) throw error;
    linhas.push(...(data || []));
    if (!data || data.length < 1000) return linhas;
  }
}

// Liga o botão do admin.
export function iniciarRelatorioAnual(sb) {
  const botao = document.getElementById('gerarRelatorioAnual');
  const status = document.getElementById('statusRelatorioAnual');
  if (!botao || botao.dataset.iniciado) return;
  botao.dataset.iniciado = '1';
  botao.addEventListener('click', async () => {
    const JsPDF = window.jspdf && window.jspdf.jsPDF;
    if (!JsPDF) { status.textContent = 'O gerador de PDF não carregou. Recarregue a página.'; return; }
    botao.disabled = true; status.textContent = 'Montando o relatório…';
    try {
      const ano = new Date().getFullYear();
      const [atletas, associacoes, rankingAssoc, diplomas, autorizacoes] = await Promise.all([
        buscarTodos(() => sb.from('atletas').select('id,nome,associacao,anuidade,graduacao,sexo,nascimento,data_exame,foto_status,ranking_pos,ranking_pontos').order('id')),
        sb.from('associacoes').select('sigla,nome').then(({ data, error }) => { if (error) throw error; return data || []; }),
        sb.from('ranking_associacoes_publicado').select('sigla,pos,total,ouro,prata,bronze,atualizado_em').then(({ data }) => data || []),
        sb.from('diplomas_cnkb').select('registro_status,emissao_status,entrega_status').then(({ data }) => data || []),
        buscarTodos(() => sb.from('autorizacoes_imagem').select('atleta_id').order('id')).catch(() => []),
      ]);
      const rel = montarRelatorio({ atletas, associacoes, rankingAssoc, diplomas, autorizacoes }, ano);
      const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
      gerarPdf(rel, JsPDF).save(`${hoje} Relatorio anual FIKARJ ${ano}.pdf`);
      status.textContent = 'Relatório gerado. O PDF foi baixado no seu aparelho.';
    } catch {
      status.textContent = 'Não foi possível gerar o relatório agora. Tente de novo.';
    } finally {
      botao.disabled = false;
    }
  });
}
