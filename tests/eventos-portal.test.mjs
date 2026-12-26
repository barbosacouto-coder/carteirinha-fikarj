import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { lerFormularioEvento, resumoInscritos, situacaoPagamento } from '../eventos-portal-admin.js';

const require = createRequire(import.meta.url);
const ev = require('../eventos-inscricoes.js');

test('formulário do admin: campos obrigatórios e limpeza', () => {
  assert.equal(lerFormularioEvento({ titulo: 'ab', data: '2027-02-01' }).erro, 'Escreva o nome do evento.');
  assert.equal(lerFormularioEvento({ titulo: 'Curso de arbitragem', data: '' }).erro, 'Informe a data do evento.');
  assert.match(lerFormularioEvento({ titulo: 'Curso', data: '2027-02-01', inscricoes_ate: '2027-02-05' }).erro, /depois do evento/);
  assert.match(lerFormularioEvento({ titulo: 'Curso', data: '2027-02-01', vagas: '0' }).erro, /Vagas/);
  const r = lerFormularioEvento({ titulo: ' Seminário de Kata ', tipo: 'seminario', data: '2027-03-10', valor: '35,50', vagas: '40', publico: 'faixas_pretas', local: '' }, '2027-01-01');
  assert.deepEqual(r.evento, { titulo: 'Seminário de Kata', tipo: 'seminario', data: '2027-03-10', horario: null, local: null, descricao: null, valor: 35.5, inscricoes_ate: null, vagas: 40, publico: 'faixas_pretas' });
  assert.equal(r.aviso, '');
  assert.match(lerFormularioEvento({ titulo: 'Encontro', data: '2026-01-01' }, '2026-12-26').aviso, /já passou/);
});

test('resumo de inscritos e pagamentos', () => {
  assert.deepEqual(resumoInscritos([{ pago: true }, { pago: false, comprovante_path: 'x' }, { pago: true }, { pago: false, comprovante_path: 'y', comprovante_recusado: 'valor' }], 50),
    { total: 4, pagos: 2, aguardando: 1, aPagar: 2, recebido: 100 });
  assert.deepEqual(resumoInscritos([{ pago: false }], 0), { total: 1, pagos: 0, aguardando: 0, aPagar: 0, recebido: 0 });
  assert.equal(situacaoPagamento({ pago: false, comprovante_path: 'x' }, 50), 'Aguardando sua confirmação');
  assert.equal(situacaoPagamento({ pago: false, comprovante_path: 'x', comprovante_recusado: 'data errada' }, 50), 'Recusado: data errada');
  assert.equal(situacaoPagamento({ pago: true }, 50), 'Confirmado');
  assert.equal(situacaoPagamento({ pago: false }, 0), 'Gratuito');
});

test('o que o atleta vê em cada evento', () => {
  const base = { aberto: true, inscricoes_ate: '2027-02-01', valor: 50 };
  assert.equal(ev.situacaoEvento({ ...base, inscrito: false }).podeInscrever, true);
  const inscrito = ev.situacaoEvento({ ...base, inscrito: true, pago: false });
  assert.deepEqual([inscrito.podeCancelar, inscrito.mostrarPix, inscrito.enviarComprovante], [true, true, true]);
  const enviado = ev.situacaoEvento({ ...base, inscrito: true, pago: false, comprovante_enviado_em: '2026-12-26T10:00:00Z' });
  assert.deepEqual([enviado.podeCancelar, enviado.reenviar, enviado.texto], [false, true, 'Comprovante enviado em 26/12/2026 · aguardando a confirmação da FIKARJ']);
  const recusado = ev.situacaoEvento({ ...base, inscrito: true, pago: false, comprovante_enviado_em: '2026-12-26', comprovante_recusado: 'valor errado' });
  assert.match(recusado.texto, /não aceitou o comprovante: valor errado/);
  assert.equal(ev.situacaoEvento({ ...base, inscrito: true, pago: true }).podeCancelar, false);
  assert.equal(ev.situacaoEvento({ ...base, valor: 0, inscrito: true }).mostrarPix, false);
  const vetado = ev.situacaoEvento({ ...base, inscrito: false, impedimento: 'A anuidade precisa estar em dia.' });
  assert.deepEqual([vetado.podeInscrever, vetado.texto], [false, 'A anuidade precisa estar em dia.']);
});

test('arquivo do comprovante', () => {
  assert.equal(ev.validarArquivoComprovante(null), 'Escolha a foto ou o PDF do comprovante.');
  assert.match(ev.validarArquivoComprovante({ type: 'text/plain', size: 10 }), /JPG ou PNG/);
  assert.match(ev.validarArquivoComprovante({ type: 'application/pdf', size: 4 * 1024 * 1024 }), /3 MB/);
  assert.equal(ev.validarArquivoComprovante({ type: 'image/jpeg', size: 200000 }), null);
});

test('textos de apoio', () => {
  assert.equal(ev.dataBR('2027-03-10'), '10/03/2027');
  assert.equal(ev.chavePixFormatada('47669249000158'), '47.669.249/0001-58');
  assert.equal(ev.detalhes({ tipo: 'curso', data: '2027-03-10', horario: '9h', local: 'Quatis', valor: 0, publico: 'faixas_pretas', vagas_restantes: 5 }),
    'Curso · 10/03/2027 · 9h · Quatis · Gratuito · Só faixas pretas · 5 vaga(s)');
});

test('confirmação antes de excluir evento', async () => {
  const { textoConfirmarExclusao } = await import('../eventos-portal-admin.js');
  assert.match(textoConfirmarExclusao({ titulo: 'Curso' }, { total: 0 }), /Não dá para desfazer/);
  const t = textoConfirmarExclusao({ titulo: 'Curso' }, { total: 3, pagos: 1 });
  assert.match(t, /3 inscrito\(s\), 1 com pagamento confirmado/);
  assert.match(t, /devolução/);
});

test('competição: peso, altura, modalidade e idade', async () => {
  const { idadeNaData } = await import('../eventos-portal-admin.js');
  assert.deepEqual(ev.validarDadosCompeticao('42,55', '150', 'kata'), { peso: 42.6, altura: 150, modalidade: 'kata' });
  assert.match(ev.validarDadosCompeticao('42', '150', '').erro, /Kata, Kumite/);
  assert.match(ev.validarDadosCompeticao('5', '150', 'kumite').erro, /peso/);
  assert.match(ev.validarDadosCompeticao('60', '300', 'kata_kumite').erro, /altura/);
  assert.equal(idadeNaData('2015-03-10', '2027-03-09'), 11);
  assert.equal(idadeNaData('2015-03-10', '2027-03-10'), 12);
  assert.equal(idadeNaData(null, '2027-03-10'), null);
});

test('planilha de inscritos: aba geral e uma por associação', async () => {
  const { montarAbasInscritos } = await import('../eventos-portal-admin.js');
  const ev = { tipo: 'curso', valor: 0, data: '2027-03-10' };
  const l = (nome, associacao) => ({ inscrito_por: 'atleta', criado_em: '2027-01-02', a: { nome, associacao, registro: 1 } });
  const abas = montarAbasInscritos(ev, [l('Bia', 'MFT'), l('Ana', 'AFC'), l('Caio', 'MFT'), l('Davi', null), l('Eva', 'AB/CD')]);
  assert.deepEqual(abas.map(a => a.nome), ['Geral', 'Sem associação', 'AB CD', 'AFC', 'MFT']);
  assert.deepEqual(abas[0].linhas.map(x => x.Atleta), ['Davi', 'Eva', 'Ana', 'Bia', 'Caio']);
  assert.deepEqual(abas.find(a => a.nome === 'MFT').linhas.map(x => x.Atleta), ['Bia', 'Caio']);
  assert.deepEqual(montarAbasInscritos(ev, []).map(a => a.nome), ['Geral']);
});
