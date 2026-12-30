import { eventos } from './ranking-categorias.js?v=4';

export const chaveNome = texto => texto.normalize('NFD').replace(/\p{M}/gu, '').trim().replace(/\s+/g, ' ').toUpperCase();

// Kata em equipe: o resultado vem como um único registro, ex. "EQUIPE MFT 01 (FULANO, CICLANO, BELTRANO)".
// Mesma regra do Painel Integrado: cada nome entre parênteses é casado com o cadastro da associação
// pelo primeiro + último nome (sem acento); só credita quando há exatamente um cadastro correspondente.
// Cada integrante reconhecido recebe a colocação e os pontos da equipe no ranking individual.
export function integrantesEquipe(atl) {
  const grupo = /\(([^)]*)\)/.exec(atl || '');
  return grupo ? grupo[1].split(',').map(nome => nome.trim()).filter(Boolean) : [];
}

function casarIntegrante(fragmento, cadastrados) {
  const partes = chaveNome(fragmento).split(' ').filter(Boolean);
  if (!partes.length) return null;
  const [primeiro, ultimo] = [partes[0], partes[partes.length - 1]];
  const candidatos = cadastrados.filter(atleta => {
    const nome = chaveNome(atleta.nome || '').split(' ').filter(Boolean);
    return nome.length && nome[0] === primeiro && nome[nome.length - 1] === ultimo;
  });
  return candidatos.length === 1 ? candidatos[0] : null;
}

export function chaveAssociacao(sigla) {
  const chave = String(sigla ?? '').trim().toUpperCase();
  return chave === 'AKATZUKI' ? 'AKATSUKI' : chave === 'KGK' ? 'KGK' : chave;
}

// A equipe STI permanece no resultado oficial; o credito no ranking da final
// depende de vinculo unico, em dia, com GKDK ou KGK no cadastro vigente.
const EQUIPES_AGREGADORAS = ['AFCDF', 'KOBAYASHI', 'SEI'];

export function origemResultado(resultado, associacoesAtivas = []) {
  const equipe = chaveAssociacao(resultado.eq);
  // Mesma regra do Painel Integrado (AGREG): equipes agregadoras creditam a associacao de origem.
  if (EQUIPES_AGREGADORAS.includes(equipe)) return chaveAssociacao(resultado.or_);
  if (resultado.ev !== 'tca' || equipe !== 'STI') return equipe;
  const destinos = [...new Set(associacoesAtivas.map(chaveAssociacao))]
    .filter(sigla => sigla === 'GKDK' || sigla === 'KGK');
  return destinos.length === 1 ? destinos[0] : null;
}

function novoResumo(atleta) {
  return {
    Atleta: atleta.nome, Pontos: 0, Ouro: 0, Prata: 0, Bronze: 0, '4º': 0,
    Eventos: new Set(), Modalidades: new Set(),
  };
}

function somar(resumo, resultado) {
  const medalha = ['Ouro', 'Prata', 'Bronze', '4º'][resultado.colocacao - 1];
  if (medalha) resumo[medalha]++;
  resumo.Pontos += resultado.pontos;
  resumo.Eventos.add(eventos[resultado.ev].curto);
  resumo.Modalidades.add(resultado.modalidade);
}

function consolidar(resumos) {
  return Array.from(resumos.values(), resumo => ({
    ...resumo,
    Eventos: [...resumo.Eventos].join(', '),
    Modalidades: [...resumo.Modalidades].join(', '),
  }));
}

export function calcularLote(pontuados, atletas) {
  const cadastro = new Map();
  for (const atleta of atletas) {
    if (atleta.registro == null || atleta.ranking_bloqueado_2026 || !['2026', '2027'].includes(String(atleta.anuidade))) continue;
    const chave = chaveNome(atleta.nome);
    const candidatos = cadastro.get(chave) ?? [];
    candidatos.push(atleta);
    cadastro.set(chave, candidatos);
  }
  const emDia = atleta => atleta.registro != null && !atleta.ranking_bloqueado_2026 && ['2026', '2027'].includes(String(atleta.anuidade));
  const geral = new Map();
  const sessenta = new Map();
  for (const resultado of pontuados) {
    if (resultado.st && resultado.st !== 'A') continue;
    const inscritos = cadastro.get(chaveNome(resultado.atl)) ?? [];
    const origem = origemResultado(resultado, inscritos.map(a => a.associacao));
    if (!origem) continue;
    const evento = eventos[resultado.ev];
    if (!evento) throw new Error('Evento sem data cadastrada: ' + resultado.ev + '.');
    let creditados;
    if (resultado.modalidade === 'Kata em equipe') {
      // o casamento considera todo o cadastro da associação (como no painel); só pontua quem está em dia
      const daAssociacao = atletas.filter(a => a.registro != null && chaveAssociacao(a.associacao) === chaveAssociacao(origem));
      const casados = integrantesEquipe(resultado.atl).map(nome => casarIntegrante(nome, daAssociacao)).filter(Boolean);
      creditados = [...new Map(casados.map(a => [a.registro, a])).values()].filter(emDia);
    } else {
      const candidatos = inscritos.filter(a => chaveAssociacao(a.associacao) === origem);
      if (candidatos.length > 1) throw new Error('Há mais de um cadastro correspondente ao atleta ' + resultado.atl + '.');
      creditados = candidatos;
    }
    const limite60 = String(Number(evento.data.slice(0, 4)) - 60) + evento.data.slice(4);
    for (const atleta of creditados) {
      const nascimento = atleta.nascimento;
      for (const resumo of [geral, ...(nascimento && nascimento <= limite60 ? [sessenta] : [])]) {
        if (!resumo.has(atleta.registro)) resumo.set(atleta.registro, novoResumo(atleta));
        somar(resumo.get(atleta.registro), resultado);
      }
    }
  }
  return {
    atletas: consolidar(geral),
    cadastro: Array.from(geral.keys(), registro => ({
      Registro: registro, Nome: geral.get(registro).Atleta,
    })),
    sessenta: consolidar(sessenta),
  };
}
