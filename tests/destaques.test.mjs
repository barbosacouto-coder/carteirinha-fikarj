import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resumoDestaques, linhasPlanilhaDestaques } from '../destaques-admin.js';

const require = createRequire(import.meta.url);
const dst = require('../destaque-presidente.js');

test('situação mostrada ao presidente', () => {
  assert.match(dst.situacaoDestaque({ prazo: '2027-01-16', aberto: true, indicacao: null }).texto, /Falta indicar.*16\/01\/2027/);
  assert.match(dst.situacaoDestaque({ prazo: '2027-01-16', aberto: true, indicacao: { nome: 'ANA', atualizado_em: '2026-12-26T14:00:00Z' } }).texto, /registrada em 26\/12\/2026: ANA\. Você pode trocar até 16\/01\/2027/);
  assert.match(dst.situacaoDestaque({ prazo: '2027-01-16', aberto: false, indicacao: { nome: 'ANA' } }).texto, /prazo terminou/);
  assert.equal(dst.situacaoDestaque({ prazo: '2027-01-16', aberto: false, indicacao: null }).cor, 'text-red-400');
});

test('validação da indicação', () => {
  assert.match(dst.validarIndicacao('', '').erro, /Escolha o atleta/);
  assert.match(dst.validarIndicacao('12', 'x'.repeat(501)).erro, /500/);
  assert.deepEqual(dst.validarIndicacao('12', '  campeão  '), { registro: 12, motivo: 'campeão' });
  assert.deepEqual(dst.validarIndicacao(7, ''), { registro: 7, motivo: null });
});

test('rótulo do atleta na lista', () => {
  assert.equal(dst.rotuloAtleta({ nome: 'ANA', graduacao: '1º Kyu', pontos: 56, pos_assoc: 1 }), 'ANA · 1º Kyu · 56 pts no ranking (1º na associação)');
  assert.equal(dst.rotuloAtleta({ nome: 'BIA', graduacao: '', pontos: 0 }), 'BIA');
});

test('admin: resumo e planilha', () => {
  const lista = [
    { sigla: 'GKDK', presidente: 'P1' },
    { sigla: 'FTDK', presidente: 'P2', atleta: 'NICOLAS', registro: 310, graduacao: 'Preta', sexo: 'M', pontos: 56, motivo: 'Campeão', atualizado_em: '2026-12-26T14:00:00Z' },
    { sigla: 'AFC', presidente: 'P3' },
  ];
  assert.deepEqual(resumoDestaques(lista), { total: 3, indicadas: 1, faltam: 2 });
  const linhas = linhasPlanilhaDestaques(lista);
  assert.deepEqual(linhas.map(l => l['Associação']), ['FTDK', 'AFC', 'GKDK']);
  assert.equal(linhas[0]['Situação'], 'Indicado');
  assert.equal(linhas[0]['Sexo'], 'Masculino');
  assert.equal(linhas[0]['Indicado em'], '26/12/2026');
  assert.equal(linhas[1]['Situação'], 'Falta indicar');
  assert.equal(linhas[1]['Pontos no ranking'], '');
});
