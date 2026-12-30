import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { calcularLote } from '../ranking-publicacao.js';
import { calcularAssociacoes } from '../ranking-associacoes.js';
const admin=fs.readFileSync(new URL('../admin.html',import.meta.url),'utf8');
const fn=admin.match(/function classificarComEmpateRanking\(lista, campo, sufixo = ''\) \{[\s\S]*?\n    \}/)[0];
const ctx=vm.createContext({});vm.runInContext(fn,ctx);
test('ordena por pontos exatos, ouro, prata, bronze; empate integral divide posição',()=>{
 const mk=(nome,p,g,s,b)=>({nome,ranking_pontos:p,ranking_ouro:g,ranking_prata:s,ranking_bronze:b});
 const l=[mk('W',51,4,0,1),mk('M',51.5,1,3,1),mk('B',50,4,0,0),mk('D',50,3,2,0),mk('A',50,3,0,0),mk('Z',50,3,0,0)];
 const out=ctx.classificarComEmpateRanking(l,'pos');
 assert.deepEqual(Array.from(out,x=>[x.nome,x.pos]),[['M',1],['W',2],['B',3],['D',4],['A',5],['Z',5]]);
 assert.ok(admin.includes("classificarComEmpateRanking(brutos.filter(p => p.associacao === as), 'ranking_pos_assoc_geral')"));
 assert.ok(admin.includes("classificarComEmpateRanking(itens60, 'ranking_pos_60', '_60')"));
});
test('atleta bloqueado 2026 não volta ao ranking individual; coletivo preserva regra de anuidade',()=>{
 const atletas=[{registro:11,nome:'ATLETA ATIVO',associacao:'AAA',anuidade:'2027'},{registro:12,nome:'ATLETA BLOQUEADO',associacao:'AAA',anuidade:'2027',ranking_bloqueado_2026:true}];
 const rs=atletas.map(a=>({ev:'cq',atl:a.nome,eq:'AAA',or_:'AAA',modalidade:'Kata',colocacao:1,pontos:10}));
 assert.deepEqual(calcularLote(rs,atletas).cadastro.map(x=>x.Registro),[11]);
 assert.equal(calcularAssociacoes(rs,atletas,[{sigla:'AAA'}])[0].total,20);
  assert.equal(calcularAssociacoes(rs,[atletas[0],{...atletas[1],anuidade:'Inativo'}],[{sigla:'AAA'}])[0].total,10);
 assert.ok(admin.includes('!ativo(at) || at.ranking_bloqueado_2026'));
});
