import test from 'node:test';
import assert from 'node:assert/strict';
import { montarRenovacao, montarMensagemRenovacao, linkWhatsAppRenovacao, telefoneValido } from '../renovacao-associacoes.js';

const agora = new Date('2026-12-24T12:00:00Z');
const foto = { foto_status: 'aprovada', foto_url: 'abc.jpg' };
const atletas = [
  { id: 1, registro: 10, nome: 'JOÃO DA SILVA', associacao: 'AFC', anuidade: '2027', ...foto },
  { id: 2, registro: 11, nome: 'ana souza', associacao: 'AFC', anuidade: '2026', foto_status: 'pendente', foto_url: 'x.jpg' },
  { id: 3, registro: 12, nome: 'BIA LIMA', associacao: 'MFT', anuidade: '2027', ...foto },
  { id: 4, registro: 13, nome: 'CAIO INATIVO', associacao: 'MFT', anuidade: 'Inativo', foto_status: null, foto_url: null },
  { id: 5, registro: 14, nome: 'DAVI ROCHA', associacao: 'MFT', anuidade: '2026', foto_status: 'aprovada', foto_url: null },
  { id: 6, registro: 15, nome: 'EVA COSTA', associacao: 'MFT', anuidade: '2027', foto_status: null, foto_url: null },
  { id: 7, registro: 16, nome: 'FABIO TUDO OK', associacao: 'PSKP', anuidade: '2027', ...foto }
];
const r = (id, atleta_id, autoriza, respondido_em, valido_ate) => ({ id, atleta_id, autoriza, respondido_em, valido_ate });
const respostas = [
  r(1, 1, true, '2026-12-19T10:00:00Z', '2027-12-19T10:00:00Z'),
  r(2, 3, false, '2026-12-19T10:00:00Z', '2027-12-19T10:00:00Z'), // recusou: respondeu, não é pendente
  r(3, 5, true, '2025-12-01T10:00:00Z', '2026-12-01T10:00:00Z'), // vencida: conta como pendente
  r(4, 7, true, '2026-12-20T10:00:00Z', '2027-12-20T10:00:00Z')
];
const contatos = [
  { sigla: 'AFC', associacao: 'Associação Fluminense de Karatê', presidente: 'ALBANO LAMEIRAS DA PAZ', telefone: '5524999998888' },
  { sigla: 'MFT', associacao: 'Mestre Faixa Treino', presidente: 'MARIA SANTOS', telefone: null },
  { sigla: 'PSKP', associacao: 'PSKP Karatê', presidente: 'PEDRO', telefone: '5521988887777' }
];
const linhas = montarRenovacao(atletas, respostas, contatos, {}, agora);
const por = s => linhas.find(l => l.sigla === s);

test('conta só atletas ativos e calcula renovação, imagem e foto por associação', () => {
  assert.deepEqual(linhas.map(l => [l.sigla, l.total, l.emDia, l.faltaRenovar.length, l.faltaImagem.length, l.semFoto.length]), [
    ['MFT', 3, 2, 1, 2, 2],
    ['AFC', 2, 1, 1, 1, 1],
    ['PSKP', 1, 1, 0, 0, 0]
  ]);
  assert.deepEqual(por('MFT').faltaRenovar, ['Davi Rocha']);
  assert.deepEqual(por('MFT').faltaImagem, ['Davi Rocha', 'Eva Costa']);
  assert.deepEqual(por('MFT').semFoto, ['Davi Rocha', 'Eva Costa']);
  assert.ok(!linhas.some(l => [...l.faltaRenovar, ...l.faltaImagem, ...l.semFoto].includes('Caio Inativo')));
});

test('ordena pelas associações com mais pendências primeiro', () => {
  assert.deepEqual(linhas.map(l => l.pendencias), [5, 3, 0]);
});

test('mensagem tem o primeiro nome, a associação e só os nomes que faltam', () => {
  const msg = montarMensagemRenovacao(por('AFC'));
  assert.match(msg, /^Olá, Albano!/);
  assert.match(msg, /Associação Fluminense de Karatê/);
  assert.match(msg, /Falta renovar a anuidade 2027 \(1\):\n- Ana Souza/);
  assert.match(msg, /autorização de uso de imagem na carteirinha \(1\):\n- Ana Souza/);
  assert.match(msg, /foto da carteirinha.*\(1\):\n- Ana Souza/);
  assert.ok(!msg.includes('João'));
  assert.ok(!/\d{3}\.?\d{3}\.?\d{3}-?\d{2}/.test(msg), 'sem CPF');
});

test('mensagem omite blocos vazios', () => {
  const msg = montarMensagemRenovacao({ ...por('AFC'), faltaImagem: [], semFoto: [] });
  assert.ok(msg.includes('Falta renovar'));
  assert.ok(!msg.includes('autorização de uso de imagem'));
  assert.ok(!msg.includes('foto da carteirinha'));
});

test('link do WhatsApp usa o telefone do presidente e codifica a mensagem', () => {
  const g = por('AFC');
  assert.equal(linkWhatsAppRenovacao(g), `https://wa.me/5524999998888?text=${encodeURIComponent(montarMensagemRenovacao(g))}`);
  assert.equal(linkWhatsAppRenovacao(por('MFT')), '', 'sem telefone, sem link');
  assert.equal(telefoneValido('24999998888'), '');
  assert.equal(telefoneValido('5524999998888'), '5524999998888');
});
