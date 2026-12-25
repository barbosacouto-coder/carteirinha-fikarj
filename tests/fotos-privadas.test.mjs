import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function carregarConfig() {
  const ctx = vm.createContext({});
  vm.runInContext(fs.readFileSync(new URL('../config.js', import.meta.url), 'utf8') + '\nthis.definir = definirResolverFoto; this.obter = obterUrlFoto;', ctx);
  return ctx;
}

test('sem resolvedor não monta endereço público', async () => {
  const c = carregarConfig();
  assert.equal(await c.obter('abc.jpg'), null);
  assert.equal(await c.obter(''), null);
});

test('usa o link temporário e guarda por um tempo', async () => {
  const c = carregarConfig();
  let chamadas = 0;
  c.definir(async caminho => { chamadas++; return 'https://exemplo/assinado/' + caminho; });
  assert.equal(await c.obter('abc.jpg'), 'https://exemplo/assinado/abc.jpg');
  assert.equal(await c.obter('abc.jpg'), 'https://exemplo/assinado/abc.jpg');
  assert.equal(chamadas, 1);
});

test('erro no resolvedor vira foto ausente', async () => {
  const c = carregarConfig();
  c.definir(async () => { throw new Error('falhou'); });
  assert.equal(await c.obter('x.png'), null);
});

test('nenhuma página usa mais o endereço público das fotos', () => {
  for (const f of ['admin.html', 'index.html', 'cartao.js', 'config.js']) {
    assert.ok(!fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8').includes('/object/public/fotos-atletas'), f);
  }
});
