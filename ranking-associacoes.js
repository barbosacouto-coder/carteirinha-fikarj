import { chaveNome, chaveAssociacao, origemResultado } from './ranking-publicacao.js?v=6';

// Ranking das associações: mesma regra do Painel Integrado, modo "Com anuidade" (rankRows('ativos')).
// - cada resultado vai para a associação de origem do atleta (AFCDF credita a associação de origem);
// - só conta resultado de atleta com anuidade em dia (2026/2027) cadastrado na associação de origem; o bloqueio de elegibilidade 2026 exclui também a pontuação coletiva individual.
// - Kata em equipe conta uma vez para a associação (não uma vez por integrante, como no ranking individual);
// - pontos = soma dos pontos de cada resultado; desempate por ouros, pratas e bronzes; empate total divide a posição;
// - todas as associações filiadas aparecem, mesmo sem pontos.
export function calcularAssociacoes(pontuados, atletas, associacoes) {
  const emDia = atleta => atleta.registro != null && !atleta.ranking_bloqueado_2026 && ['2026', '2027'].includes(String(atleta.anuidade));
  const cadastro = new Map();
  for (const atleta of atletas) {
    if (!emDia(atleta)) continue;
    const chave = chaveNome(atleta.nome);
    cadastro.set(chave, [...(cadastro.get(chave) ?? []), chaveAssociacao(atleta.associacao)]);
  }
  const linhas = new Map(associacoes.map(a => [chaveAssociacao(a.sigla), {
    sigla: a.sigla, nome: a.nome ?? a.sigla, pos: 0, ouro: 0, prata: 0, bronze: 0, quarto: 0,
    resultados: 0, atletas: 0, proprios: 0, recebidos: 0, total: 0,
  }]));
  const nomes = new Map([...linhas.keys()].map(sigla => [sigla, new Set()]));
  for (const resultado of pontuados) {
    if (resultado.st && resultado.st !== 'A') continue;
    const origem = origemResultado(resultado, cadastro.get(chaveNome(resultado.atl)) ?? []);
    const linha = linhas.get(origem);
    if (!linha) continue;
    const equipe = resultado.modalidade === 'Kata em equipe';
    if (!equipe && !(cadastro.get(chaveNome(resultado.atl)) ?? []).includes(origem)) continue;
    const campo = ['ouro', 'prata', 'bronze', 'quarto'][resultado.colocacao - 1];
    if (campo) linha[campo]++;
    linha.resultados++;
    linha.total += resultado.pontos;
    if (origem === chaveAssociacao(resultado.eq)) linha.proprios += resultado.pontos;
    else linha.recebidos += resultado.pontos;
    if (!equipe) nomes.get(origem).add(chaveNome(resultado.atl));
  }
  const lista = [...linhas.entries()].map(([sigla, linha]) => ({ ...linha, atletas: nomes.get(sigla).size }));
  const comparar = (a, b) => b.total - a.total || b.ouro - a.ouro || b.prata - a.prata || b.bronze - a.bronze;
  lista.sort((a, b) => comparar(a, b) || a.sigla.localeCompare(b.sigla, 'pt-BR'));
  lista.forEach((linha, i) => { linha.pos = i && comparar(linha, lista[i - 1]) === 0 ? lista[i - 1].pos : i + 1; });
  return lista;
}
