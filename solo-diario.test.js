'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {estado,aplicar,validar}=require('./solo-diario');

test('diários de campanhas antigas começam vazios',()=>{
 assert.deepEqual(estado(null),{notas:'',revisaoNotas:0,objetivos:[],cenas:[]});
});
test('salva notas sem editar a entrada e rejeita edição concorrente',()=>{
 const d=estado();
 const salvo=aplicar(d,{tipo:'notas',texto:'Investigar o mapa.',revisao:0});
 assert.equal(d.notas,'');assert.equal(salvo.notas,'Investigar o mapa.');assert.equal(salvo.revisaoNotas,1);
 assert.throws(()=>aplicar(salvo,{tipo:'notas',texto:'Sobrescrever',revisao:0}),e=>e.codigo==='notas_conflito'&&e.diario.notas===salvo.notas);
 assert.equal(aplicar(salvo,{tipo:'notas',texto:salvo.notas,revisao:0}).revisaoNotas,1);
});
test('cria objetivos, evita repetição, conclui e remove, sem mudar as notas',()=>{
 let d=aplicar(estado(),{tipo:'notas',texto:'Pista',revisao:0});
 d=aplicar(d,{tipo:'objetivo-novo',texto:'  Encontrar a chave  '});
 d=aplicar(d,{tipo:'objetivo-novo',texto:'Encontrar a chave'});
 assert.equal(d.objetivos.length,1);
 const {id}=d.objetivos[0];
 d=aplicar(d,{tipo:'objetivo-marcar',id,feito:true});assert.equal(d.objetivos[0].feito,true);
 d=aplicar(d,{tipo:'objetivo-remover',id});assert.equal(d.objetivos.length,0);assert.equal(d.notas,'Pista');
 assert.throws(()=>aplicar(d,{tipo:'objetivo-marcar',id,feito:true}),e=>e.codigo==='diario_atualizado');
});
test('permite a cena inicial e não duplica marcações',()=>{
 let d=aplicar(null,{tipo:'cena',numero:0,salvar:true});
 d=aplicar(d,{tipo:'cena',numero:0,salvar:true});
 assert.deepEqual(d.cenas,[0]);
 assert.deepEqual(aplicar(d,{tipo:'cena',numero:0,salvar:false}).cenas,[]);
 assert.throws(()=>validar({tipo:'cena',numero:-1,salvar:true}),{status:400});
});
test('não aceita texto acima do limite, objetivos vazios ou operação desconhecida',()=>{
 assert.throws(()=>validar({tipo:'notas',texto:'x'.repeat(3001),revisao:0}),{status:400});
 assert.throws(()=>validar({tipo:'objetivo-novo',texto:' '}),{status:400});
 assert.throws(()=>validar({tipo:'copiar',texto:'Veja meu diário'}),{status:400});
});
