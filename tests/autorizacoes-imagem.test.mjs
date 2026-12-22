import test from 'node:test';
import assert from 'node:assert/strict';
import { montarRelacao, resumir, filtrar, anuidadeEmDia } from '../autorizacoes-imagem.js';

const agora = new Date('2026-12-21T12:00:00Z');
const atletas = [
  { id: 1, registro: 10, nome: 'João', associacao: 'AFC', anuidade: '2027' },
  { id: 2, registro: 11, nome: 'Ana', associacao: 'AFC', anuidade: '2026' },
  { id: 3, registro: 12, nome: 'Bia', associacao: 'MFT', anuidade: '2027' },
  { id: 4, registro: 13, nome: 'Caio', associacao: 'MFT', anuidade: 'Inativo' },
  { id: 5, registro: 14, nome: 'Davi', associacao: 'MFT', anuidade: '2027' }
];
const r = (id, atleta_id, autoriza, respondido_em, valido_ate) => ({ id, atleta_id, autoriza, respondido_em, valido_ate });
const relacao = montarRelacao(atletas, [
  r(2, 1, false, '2026-12-20T10:00:00Z', '2027-12-20T10:00:00Z'),
  r(1, 1, true, '2026-12-19T10:00:00Z', '2027-12-19T10:00:00Z'),
  r(3, 2, true, '2026-12-19T10:00:00Z', '2027-12-19T10:00:00Z'),
  r(4, 3, true, '2025-12-01T10:00:00Z', '2026-12-01T10:00:00Z')
], agora);
const sit = n => relacao.find(l => l.nome === n).situacao;

test('vale a resposta mais recente, e autorizacao fora do prazo aparece como vencida', () => {
  assert.deepEqual(['João', 'Ana', 'Bia', 'Caio', 'Davi'].map(sit), ['recusado', 'autorizado', 'vencido', 'pendente', 'pendente']);
});
test('resumo soma vencidas como pendentes e fecha com o total', () => {
  assert.deepEqual(resumir(relacao), [
    { associacao: 'AFC', total: 2, autorizado: 1, recusado: 1, pendente: 0 },
    { associacao: 'MFT', total: 3, autorizado: 0, recusado: 0, pendente: 3 }
  ]);
});
test('filtros de anuidade, situacao e busca sem acento', () => {
  assert.equal(filtrar(relacao).length, 4);
  assert.deepEqual(filtrar(relacao, { situacao: 'falta', soEmDia: false }).map(l => l.nome), ['Bia', 'Caio', 'Davi']);
  assert.deepEqual(filtrar(relacao, { busca: 'joao' }).map(l => l.nome), ['João']);
});
test('anuidade em dia muda em 01/02/2027', () => {
  assert.equal(anuidadeEmDia('2026', new Date('2027-02-01T02:59:00Z')), true);
  assert.equal(anuidadeEmDia('2026', new Date('2027-02-01T03:01:00Z')), false);
  assert.equal(anuidadeEmDia('2027', new Date('2027-02-01T03:01:00Z')), true);
});
