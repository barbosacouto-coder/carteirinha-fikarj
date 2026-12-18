import test from 'node:test';
import assert from 'node:assert/strict';
import { calcularAssociacoes } from '../ranking-associacoes.js';

const associacoes = [{ sigla: 'AAA', nome: 'Alfa' }, { sigla: 'BBB', nome: 'Beta' }, { sigla: 'CCC', nome: 'Gama' }, { sigla: 'AFCDF', nome: 'Agregadora' }];
const atletas = [
  { registro: 1, nome: 'João Álvares', associacao: 'AAA', anuidade: '2026' },
  { registro: 2, nome: 'Maria Silva', associacao: 'BBB', anuidade: '2027' },
  { registro: 3, nome: 'Pedro Inativo', associacao: 'BBB', anuidade: '2025' },
];
const res = (extra) => ({ ev: 'cq', modalidade: 'Kumite', colocacao: 1, pontos: 10, st: null, ...extra });

test('só conta atleta com anuidade em dia na associação de origem', () => {
  const r = calcularAssociacoes([
    res({ atl: 'JOAO ALVARES', eq: 'AAA', or_: 'AAA' }),
    res({ atl: 'Pedro Inativo', eq: 'BBB', or_: 'BBB' }),
    res({ atl: 'Maria Silva', eq: 'AAA', or_: 'AAA' }),
  ], atletas, associacoes);
  assert.equal(r.find(l => l.sigla === 'AAA').total, 10);
  assert.equal(r.find(l => l.sigla === 'BBB').total, 0);
});

test('AFCDF credita a associação de origem e conta como pontos recebidos', () => {
  const r = calcularAssociacoes([res({ atl: 'Maria Silva', eq: 'AFCDF', or_: 'BBB', colocacao: 2, pontos: 6 })], atletas, associacoes);
  const b = r.find(l => l.sigla === 'BBB');
  assert.deepEqual([b.total, b.prata, b.recebidos, b.proprios, b.atletas], [6, 1, 6, 0, 1]);
});

test('Kata em equipe conta uma vez para a associação e sem cadastro individual', () => {
  const r = calcularAssociacoes([res({ atl: 'EQUIPE AAA 01 (A, B, C)', eq: 'AAA', or_: 'AAA', modalidade: 'Kata em equipe', st: 'A', colocacao: 3, pontos: 3 })], atletas, associacoes);
  const a = r.find(l => l.sigla === 'AAA');
  assert.deepEqual([a.total, a.bronze, a.resultados, a.atletas], [3, 1, 1, 0]);
});

test('resultado com status diferente de A é ignorado', () => {
  const r = calcularAssociacoes([res({ atl: 'EQUIPE AAA 01 (A)', eq: 'AAA', or_: 'AAA', modalidade: 'Kata em equipe', st: 'I' })], atletas, associacoes);
  assert.equal(r.find(l => l.sigla === 'AAA').total, 0);
});

test('desempate por ouro/prata/bronze e empate total divide a posição; todas aparecem', () => {
  const r = calcularAssociacoes([
    res({ atl: 'João Álvares', eq: 'AAA', or_: 'AAA', colocacao: 2, pontos: 6 }),
    res({ atl: 'Maria Silva', eq: 'BBB', or_: 'BBB', colocacao: 2, pontos: 6 }),
  ], atletas, associacoes);
  assert.equal(r.length, 4);
  assert.deepEqual(r.slice(0, 2).map(l => l.pos), [1, 1]);
  assert.deepEqual(r.slice(2).map(l => l.pos), [3, 3]);
});

test('KOBAYASHI e SEI creditam a associacao de origem, como o AFCDF', async () => {
  const { origemResultado } = await import('../ranking-publicacao.js');
  for (const eq of ['AFCDF', 'KOBAYASHI', 'SEI']) assert.equal(origemResultado({ ev: 'cq', eq, or_: 'AAA' }, []), 'AAA');
  assert.equal(origemResultado({ ev: 'cq', eq: 'BBB', or_: 'AAA' }, []), 'BBB');
});

test('categoria r9|62 pontua com peso de adulto', async () => {
  const { pontuarHistorico } = await import('../ranking-historico.js');
  const dados = { esquemas: { r9: { 1: 10 } }, pesos: { r9: { g: 1, a: 2 } }, k4: {}, catsExtra: [],
    resultados: [{ id: 1, ev: 'r9', ck: 'r9|62', col: 1, atl: 'X' }, { id: 2, ev: 'r9', ck: 'r9|1', col: 1, atl: 'Y' }] };
  const [a, b] = pontuarHistorico(dados);
  assert.equal(a.pontos, 20);
  assert.equal(b.pontos, 10);
});
