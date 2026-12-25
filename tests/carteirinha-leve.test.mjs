import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ler = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('cartao.js fica leve: sem imagens embutidas', () => {
  const s = ler('cartao.js');
  assert.ok(!s.includes('base64,'), 'ainda tem imagem embutida');
  assert.ok(s.length < 60000, `cartao.js com ${s.length} caracteres`);
});

test('cada logomarca citada existe como arquivo', () => {
  const caminhos = [...new Set(ler('cartao.js').match(/assets\/logos\/[A-Z]+\.png/g))];
  assert.ok(caminhos.length >= 19);
  for (const c of caminhos) assert.ok(fs.statSync(new URL('../' + c, import.meta.url)).size > 1000, c);
});

test('portal do atleta não baixa o gerador de PDF ao abrir', () => {
  const s = ler('index.html');
  assert.ok(!s.includes('html2canvas.min.js') && !s.includes('jspdf.umd.min.js'));
  assert.match(ler('cartao.js'), /await carregarBibliotecasPDF\(\);[\s\S]*await carregarBibliotecasPDF\(\);/);
});
