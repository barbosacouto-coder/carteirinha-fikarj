import test from 'node:test';
import assert from 'node:assert/strict';
import { montarRelatorio } from '../relatorio-anual.js';

const agora = new Date('2026-12-24T12:00:00');
const dados = {
  associacoes: [{ sigla: 'AFC', nome: 'Projeto AFC' }],
  atletas: [
    { id: 1, associacao: 'AFC', anuidade: '2027', graduacao: 'PRETA 1º DAN', sexo: 'M', nascimento: '1980-05-01', data_exame: '2026-03-01', foto_status: 'aprovada', ranking_pos: 1, ranking_pontos: 50, nome: 'JOÃO DA SILVA' },
    { id: 2, associacao: 'AFC', anuidade: '2026', graduacao: 'BRANCA 7º KYU', sexo: 'F', nascimento: '2015-01-01', data_exame: null, ranking_pos: 1, ranking_pontos: 40, nome: 'MARIA DE SOUZA' },
    { id: 3, associacao: 'AFC', anuidade: 'Inativo', graduacao: 'PRETA 3º DAN', sexo: 'M', nascimento: '1970-01-01' },
  ],
  rankingAssoc: [{ sigla: 'AFC', pos: 1, total: 90, ouro: 2, prata: 1, bronze: 0, atualizado_em: '2026-12-18' }],
  diplomas: [{ registro_status: 'registrado', emissao_status: 'recebido', entrega_status: 'entregue' }],
  autorizacoes: [{ atleta_id: 1 }, { atleta_id: 1 }, { atleta_id: 3 }],
};

test('filiados e graduações', () => {
  const r = montarRelatorio(dados, 2026, agora);
  assert.deepEqual([r.filiados.ativos, r.filiados.renovaram, r.filiados.inativos, r.filiados.menores, r.filiados.renovacaoPct], [2, 1, 1, 1, 50]);
  assert.deepEqual([r.graduacoes.kyu, r.graduacoes.dan, r.graduacoes.examesDanNoAno], [1, 1, 1]);
  assert.deepEqual(r.graduacoes.porDan, [['1º Dan', 1]]);
});

test('ranking com nomes em caixa normal e cadastro só de ativos', () => {
  const r = montarRelatorio(dados, 2026, agora);
  assert.equal(r.ranking.masculino[0].nome, 'João da Silva');
  assert.equal(r.ranking.feminino[0].nome, 'Maria de Souza');
  assert.equal(r.ranking.atualizado, '2026-12-18');
  assert.deepEqual(r.cadastro, { fotosAprovadas: 1, imagemRespondida: 1 });
  assert.equal(r.diplomas.entregues, 1);
});
