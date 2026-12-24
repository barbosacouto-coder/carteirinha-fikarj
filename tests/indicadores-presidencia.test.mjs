import test from 'node:test';
import assert from 'node:assert/strict';
import { montarIndicadores } from '../indicadores-presidencia.js';

const agora = new Date('2026-12-24T15:00:00Z');
const base = {
  associacoes: [{ sigla: 'AFC', nome: 'Projeto Forma-se um Campeão' }, { sigla: 'MFT', nome: 'MFT' }],
  atletas: [
    { associacao: 'AFC', anuidade: '2027', graduacao: '1º DAN', sexo: 'M' },
    { associacao: 'AFC', anuidade: '2026', graduacao: '3º KYU', sexo: 'F' },
    { associacao: 'MFT', anuidade: '2027', graduacao: '2º Dan', sexo: 'F' },
    { associacao: 'MFT', anuidade: '2027', graduacao: '5º KYU', sexo: 'M' },
    { associacao: 'MFT', anuidade: '2026', graduacao: '6º KYU', sexo: 'M' },
    { associacao: 'MFT', anuidade: 'Inativo', graduacao: '1º DAN', sexo: 'M' },
  ],
  exames: [
    { exame: '2027-01-30', confirmado: false }, { exame: '2027-01-30', confirmado: false },
    { exame: '2027-03-10', confirmado: false }, { exame: '2026-12-20', confirmado: false },
    { exame: '2026-12-01', confirmado: true },
  ],
  diplomas: [
    { registro_status: 'pendente', emissao_status: 'aguardando', entrega_status: 'pendente' },
    { registro_status: 'registrado', emissao_status: 'aguardando', entrega_status: 'pendente' },
    { registro_status: 'registrado', emissao_status: 'recebido', entrega_status: 'pendente' },
    { registro_status: 'registrado', emissao_status: 'recebido', entrega_status: 'entregue' },
  ],
};

test('totais da federação ignoram inativos', () => {
  const r = montarIndicadores(base, agora);
  assert.equal(r.total.ativos, 5);
  assert.equal(r.total.em2027, 3);
  assert.equal(r.total.em2026, 2);
  assert.equal(r.total.inativos, 1);
  assert.equal(r.total.faixasPretas, 2);
  assert.equal(r.total.renovacaoPct, 60);
  assert.deepEqual([r.total.masculino, r.total.feminino], [3, 2]);
});

test('linhas por associação ordenadas por ativos', () => {
  const r = montarIndicadores(base, agora);
  assert.deepEqual(r.linhas.map(l => l.sigla), ['MFT', 'AFC']);
  assert.equal(r.linhas[0].renovacaoPct, 67);
  assert.equal(r.linhas[1].nome, 'Projeto Forma-se um Campeão');
});

test('exames: próximo, futuros e aguardando confirmação', () => {
  const r = montarIndicadores(base, agora);
  assert.equal(r.exames.proximaData, '2027-01-30');
  assert.equal(r.exames.atletasProximo, 2);
  assert.equal(r.exames.agendadosFuturos, 3);
  assert.equal(r.exames.aguardandoConfirmacao, 1);
});

test('diplomas por etapa', () => {
  const r = montarIndicadores(base, agora);
  assert.deepEqual(r.diplomas, { aguardandoRegistro: 1, aguardandoDiploma: 1, aguardandoEntrega: 1, entregues: 1, total: 4 });
});
