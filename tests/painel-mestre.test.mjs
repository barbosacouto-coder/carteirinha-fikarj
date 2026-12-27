import test from 'node:test';
import assert from 'node:assert/strict';
import { montarFicha, linhasCompeticao, filtrarAtletas, sugerirAtletas, ABAS } from '../painel-mestre.js';

const vazia = {
  resumo: { registro: 7, nome: 'ATLETA EXEMPLO', associacao: 'XYZ', graduacao: '1º Dan', anuidade: '2027', ranking: {} },
  pessoal: {}, competicoes: { resultados: [], k4: {}, inscricoes: [] },
  cursos: { alunos: [] }, atuacao: [], financeiro: [], documentos: { autorizacoes: [], diplomas: [] },
};

test('ficha sem registros abre e diz "sem registro" em cada aba vazia', () => {
  assert.deepEqual(ABAS.map(a => a[0]), ['resumo', 'competicoes', 'cursos', 'atuacao', 'financeiro', 'documentos', 'pessoal']);
  for (const aba of ['competicoes', 'cursos', 'atuacao', 'financeiro', 'documentos']) {
    assert.match(montarFicha(vazia, aba), /sem registro/i, aba);
  }
  assert.match(montarFicha(vazia, 'resumo'), /ATLETA EXEMPLO/);
  assert.match(montarFicha(vazia, 'resumo'), /Reg\. 00007/);
});

test('texto vindo do banco é escapado', () => {
  const f = { ...vazia, resumo: { ...vazia.resumo, nome: '<img src=x onerror=a()>' } };
  assert.doesNotMatch(montarFicha(f, 'resumo'), /<img src=x/);
});

test('resultado mostra evento, modalidade, equipe e a regra do 4º no Kumite', () => {
  const [kata, kumite] = linhasCompeticao({
    k4: { cq: true },
    resultados: [
      { ev: 'cq', ck: 'cq|6', col: 2, equipe: true },
      { ev: 'cq', ck: 'cq|999', col: 4, equipe: false },
    ],
  }, { 'cq|6': ['Kata', 8], 'cq|999': ['Kumite', 18] });
  assert.deepEqual([kata.evento, kata.modalidade, kata.colocacao, kata.equipe], ['Copa Quatis', 'Kata', 2, true]);
  assert.equal(kumite.colocacao, 3);
});

test('busca ignora acento e filtra por associação', () => {
  const lista = [{ id: 1, registro: 1, nome: 'José da Silva', associacao: 'A' }, { id: 2, registro: 22, nome: 'Maria', associacao: 'B' }];
  assert.deepEqual(filtrarAtletas(lista, 'jose', '').map(a => a.id), [1]);
  assert.deepEqual(filtrarAtletas(lista, '22', '').map(a => a.id), [2]);
  assert.deepEqual(filtrarAtletas(lista, '', 'B').map(a => a.id), [2]);
});

test('sugestão de nome só propõe quem contém todas as palavras', () => {
  const lista = [{ id: 1, nome: 'FULANO BELTRANO DE TAL CÔRTES', associacao: 'AAA' }, { id: 2, nome: 'FULANO LIMA', associacao: 'X' }];
  assert.deepEqual(sugerirAtletas('fulano cortes', lista).map(a => a.id), [1]);
  assert.deepEqual(sugerirAtletas('joana', lista), []);
});

test('posições do ranking seguem o mesmo sentido da carteirinha', () => {
  const html = montarFicha({ ...vazia, resumo: { ...vazia.resumo, ranking: { geral: 40, geral_misto: 12 } } }, 'resumo');
  assert.match(html, /Geral \(misto\)<\/dt><dd[^>]*>40º/);
  assert.match(html, /Geral \(por sexo\)<\/dt><dd[^>]*>12º/);
});

test('estorno aparece no financeiro e data estranha é escapada', () => {
  const html = montarFicha({ ...vazia, financeiro: [{ descricao: 'Anuidade', valor: 200, vencimento: '<b>', pagamentos: [{ valor: 200, estornado: 200 }] }] }, 'financeiro');
  assert.match(html, /estornado/);
  assert.doesNotMatch(html, /<b>/);
});

test('atuação mostra organizador e de onde vem o registro', () => {
  const html = montarFicha({ resumo: { nome: 'Pessoa Teste' }, atuacao: [
    { evento: 'Etapa A', data: '2026-12-06', funcao: 'Organizador', registro: 'Só na escala (presença não confirmada)' },
    { evento: 'Etapa B', data: '2026-09-06', funcao: 'arbitro', registro: 'Lançado no portal' }] }, 'atuacao');
  assert.match(html, /Organizador/);
  assert.match(html, /presença não confirmada/);
  assert.match(html, /Árbitro/);
});
