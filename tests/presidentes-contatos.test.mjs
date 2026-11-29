import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizarTelefone, montarMensagem, linkWhatsApp } from '../presidentes-contatos.js';

test('normaliza telefones brasileiros para o formato internacional', () => {
  assert.equal(normalizarTelefone('(24) 99999-8888'), '5524999998888');
  assert.equal(normalizarTelefone('+55 24 3333-4444'), '552433334444');
  assert.equal(normalizarTelefone('5524999998888'), '5524999998888');
  assert.equal(normalizarTelefone('12345'), '');
  assert.equal(normalizarTelefone(''), '');
});

test('monta a mensagem com o primeiro nome e a associacao', () => {
  const c = { sigla: 'PETRVM', associacao: 'Associação Pé na Trilha', presidente: 'ALBANO LAMEIRAS DA PAZ' };
  assert.equal(montarMensagem('Olá, {nome}! Associação: {associacao}. {nome_completo}', c),
    'Olá, Albano! Associação: Associação Pé na Trilha. Albano Lameiras da Paz');
});

test('link do WhatsApp codifica a mensagem', () => {
  assert.equal(linkWhatsApp('5524999998888', 'Olá & tudo bem?'), 'https://wa.me/5524999998888?text=Ol%C3%A1%20%26%20tudo%20bem%3F');
});
