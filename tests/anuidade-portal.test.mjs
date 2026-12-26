import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { organizarEnvios, descreverEnvio } from '../anuidades-comprovantes-admin.js';
import { montarControle } from '../anuidades-controle.js';

const require = createRequire(import.meta.url);
const an = require('../anuidade-portal.js');

test('carteirinha: situação de cada anuidade', () => {
  assert.equal(an.situacaoAnuidade(null), null);
  const emDia = an.situacaoAnuidade({ tipo: 'anuidade_cnkb', em_dia: true });
  assert.equal(emDia.emDia, true);
  assert.match(emDia.texto, /CNKB 2027 em dia/);
  const aberto = an.situacaoAnuidade({ tipo: 'anuidade_fikarj', em_dia: false, valor: 75, envio: null }, '1º Kyu');
  assert.equal(aberto.enviar, true);
  assert.match(aberto.valor, /1º Kyu: R\$\s?75,00/);
  const pend = an.situacaoAnuidade({ tipo: 'anuidade_fikarj', em_dia: false, valor: 55, envio: { status: 'pendente', enviado_em: '2026-12-26T10:00:00Z' } }, '10º ao 2º Kyu');
  assert.equal(pend.reenviar, true);
  assert.match(pend.texto, /26\/12\/2026.*Aguardando/);
  const rec = an.situacaoAnuidade({ tipo: 'anuidade_cnkb', em_dia: false, valor: 200, envio: { status: 'recusado', motivo: 'valor errado' } }, 'Faixa preta');
  assert.match(rec.texto, /não aceitou.*valor errado/);
  assert.equal(rec.enviar, true);
  assert.equal(an.situacaoAnuidade({ tipo: 'anuidade_fikarj', em_dia: false, valor: null }).enviar, false);
  assert.equal(an.validarArquivo(null), 'Escolha a foto ou o PDF do comprovante.');
  assert.match(an.validarArquivo({ type: 'text/plain', size: 10 }), /JPG/);
  assert.match(an.validarArquivo({ type: 'application/pdf', size: 4 * 1024 * 1024 }), /3 MB/);
  assert.equal(an.validarArquivo({ type: 'image/png', size: 1000 }), null);
});

test('admin: pendentes primeiro, mais antigos primeiro, e total', () => {
  const r = organizarEnvios([
    { id: 1, status: 'pendente', valor: 150, enviado_em: '2026-12-26T12:00:00Z' },
    { id: 2, status: 'pendente', valor: 200, enviado_em: '2026-12-25T12:00:00Z' },
    { id: 3, status: 'confirmado', valor: 55, enviado_em: '2026-12-20T12:00:00Z', revisado_em: '2026-12-21T12:00:00Z' },
  ]);
  assert.deepEqual(r.pendentes.map(e => e.id), [2, 1]);
  assert.equal(r.total, 350);
  assert.deepEqual(r.conferidos.map(e => e.id), [3]);
  const d = descreverEnvio({ tipo: 'anuidade_cnkb', valor: 200, status: 'recusado', motivo: 'ilegível', enviado_em: '2026-12-26T01:59:00Z',
    atletas: { registro: 7, nome: 'ANA', associacao: 'AFC', graduacao: 'PRETA 1º DAN' } });
  assert.equal(d.titulo, '0007 · ANA');
  assert.match(d.detalhe, /AFC · PRETA 1º DAN · Anuidade CNKB 2027 · R\$\s?200,00/);
  assert.equal(d.enviado, 'Enviado em 25/12/2026');
  assert.equal(d.situacao, 'Recusado: ilegível');
});

test('controle: pagamento lançado conta como renovado, CNKB pago conta em dia', () => {
  const tabela = [
    { ano: 2027, tipo: 'anuidade_fikarj', categoria: 'preta', valor: 150, valido_ate: '2027-02-28' },
    { ano: 2027, tipo: 'anuidade_fikarj', categoria: '1kyu', valor: 75, valido_ate: '2027-02-28' },
    { ano: 2027, tipo: 'anuidade_fikarj', categoria: 'kyu_10_2', valor: 55, valido_ate: '2027-02-28' },
    { ano: 2027, tipo: 'anuidade_cnkb', categoria: 'preta', valor: 200, valido_ate: '2027-01-15' },
  ];
  const r = montarControle({
    atletas: [
      { id: 1, nome: 'A', associacao: 'X', anuidade: '2026', graduacao: 'PRETA 1º DAN' },
      { id: 2, nome: 'B', associacao: 'X', anuidade: '2026', graduacao: 'MARROM 1º KYU' },
      { id: 3, nome: 'C', associacao: 'X', anuidade: '2026', graduacao: 'BRANCA 7º KYU' },
    ],
    cobrancas: [
      { atleta_id: 1, categoria: 'preta', status_fikarj: 'pago', valor_fikarj: 150, status_cnkb: 'pago' },
      { atleta_id: 2, categoria: '1kyu', status_fikarj: 'pendente' },
      { atleta_id: 3, categoria: 'kyu_10_2', status_fikarj: 'pendente' },
    ],
    tabela,
  }, '2026-12-26');
  assert.equal(r.desconto, null);
  assert.deepEqual([r.total.renovaram, r.total.faltam, r.total.aReceberAgora, r.total.faltaCnkb], [1, 2, 130, 0]);
});
