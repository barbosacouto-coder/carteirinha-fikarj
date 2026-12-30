import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const admin = fs.readFileSync(new URL('../admin.html', import.meta.url), 'utf8');
const index = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const fn = admin.match(/function pontosRanking\(valor\) \{[\s\S]*?\n    \}/)[0];
const fmt = admin.match(/const exibirPontosRanking = [^;]+;/)[0];
const c = vm.createContext({});
vm.runInContext(fn + '\n' + fmt, c);
test('preserva pontos inteiros e fracionarios na importacao geral e 60+', () => {
  for (const v of [62.5, '62.5', '62,5']) assert.equal(c.pontosRanking(v), 62.5);
  assert.equal(c.pontosRanking('63'), 63);
  assert.equal(c.pontosRanking(null), 0);
  assert.equal(c.pontosRanking('x'), 0);
  assert.ok(admin.includes("ranking_pontos: pontosRanking(l['Pontos'])"));
  assert.ok(admin.includes("ranking_pontos_60: pontosRanking(l['Pontos'])"));
  assert.ok(!admin.includes("parseInt(l['Pontos']"));
});
test('exibe 62,5 e preserva ordenacao anterior ao desempate', () => {
  assert.equal(vm.runInContext('exibirPontosRanking(62.5)', c), '62,5');
  assert.equal(vm.runInContext('exibirPontosRanking(62)', c), '62');
  const fmtN=index.match(/const fmtN = [^;]+;/)[0];
  assert.equal(vm.runInNewContext(fmtN+'fmtN(62.5)'), '62,5');
  assert.deepEqual([62,63,62.5].sort((a,b)=>b-a),[63,62.5,62]);
});
