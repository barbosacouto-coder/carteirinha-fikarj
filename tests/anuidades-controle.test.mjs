import test from 'node:test';
import assert from 'node:assert/strict';
import { montarControle, precoNaData, fimDoDesconto } from '../anuidades-controle.js';

const tabela = [
  { ano: 2027, tipo: 'anuidade_fikarj', categoria: 'preta', valor: 150, valido_ate: '2026-12-31' },
  { ano: 2027, tipo: 'anuidade_fikarj', categoria: 'preta', valor: 170, valido_ate: '2027-02-28' },
  { ano: 2027, tipo: 'anuidade_fikarj', categoria: 'kyu_10_2', valor: 55, valido_ate: '2026-12-31' },
  { ano: 2027, tipo: 'anuidade_fikarj', categoria: 'kyu_10_2', valor: 70, valido_ate: '2027-02-28' },
];

test('preço vigente e fim do desconto', () => {
  assert.equal(precoNaData(tabela, 'anuidade_fikarj', 'preta', '2026-12-25'), 150);
  assert.equal(precoNaData(tabela, 'anuidade_fikarj', 'preta', '2027-01-01'), 170);
  assert.equal(precoNaData(tabela, 'anuidade_fikarj', 'preta', '2027-06-01'), 170);
  assert.equal(fimDoDesconto(tabela, '2026-12-25'), '2026-12-31');
  assert.equal(fimDoDesconto(tabela, '2027-01-02'), null);
});

test('quem pagou, quem falta e quanto falta receber', () => {
  const r = montarControle({
    associacoes: [{ sigla: 'AFC', nome: 'Projeto AFC' }],
    atletas: [
      { id: 1, nome: 'ANA DA SILVA', associacao: 'AFC', anuidade: '2027', anuidade_cnkb: '2027', graduacao: 'PRETA 1º DAN' },
      { id: 2, nome: 'BRUNO', associacao: 'AFC', anuidade: '2027', graduacao: 'BRANCA 7º KYU' },
      { id: 3, nome: 'CARLA', associacao: 'AFC', anuidade: '2026', anuidade_cnkb: '2026', graduacao: 'PRETA 2º DAN' },
      { id: 4, nome: 'DIEGO', associacao: 'AFC', anuidade: '2026', graduacao: 'VERDE 3º KYU' },
      { id: 5, nome: 'EVA', associacao: 'AFC', anuidade: 'Inativo', graduacao: 'BRANCA 7º KYU' },
    ],
    cobrancas: [
      { atleta_id: 1, categoria: 'preta', status_fikarj: 'pago', valor_fikarj: 150 },
      { atleta_id: 2, categoria: 'kyu_10_2', status_fikarj: 'pendente' },
      { atleta_id: 3, categoria: 'preta', status_fikarj: 'pendente' },
      { atleta_id: 4, categoria: 'kyu_10_2', status_fikarj: 'pendente' },
    ],
    tabela,
  }, '2026-12-25');
  assert.deepEqual(
    [r.total.ativos, r.total.renovaram, r.total.faltam, r.total.aReceberAgora, r.total.aReceberDepois, r.total.lancadoFinanceiro, r.total.renovadosSemLancamento, r.total.faltaCnkb],
    [4, 2, 2, 205, 240, 150, 1, 1]);
  assert.equal(r.desconto, '2026-12-31');
  assert.deepEqual(r.faltam.map(p => p.nome), ['Carla', 'Diego']);
  assert.equal(r.semLancamento[0].nome, 'Bruno');
  assert.deepEqual(r.porAssociacao[0], { sigla: 'AFC', nome: 'Projeto AFC', ativos: 4, renovaram: 2, faltam: 2, aReceberAgora: 205, semLancamento: 1, faltaCnkb: 1 });
});
