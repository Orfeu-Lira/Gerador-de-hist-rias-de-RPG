'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),g=require('./grimorio');
const p={dados:{edicao:'2024',classe:'Mago',habilidades:[{nome:'Mísseis mágicos',tipo:'Magia'},{nome:'Armadura arcana',tipo:'Magia'},{nome:'Escudo',tipo:'Magia'},{nome:'Sono',tipo:'Magia'},{nome:'Mãos flamejantes',tipo:'Magia'},{nome:'Queda suave',tipo:'Magia'}]},aquisicoes_rpg:{}};
test('limite e preparação',()=>{const x=g.estado(p,{},1,'padrao');assert.equal(x.limite,4);assert.equal(x.conhecidas.length,6);assert.throws(()=>g.preparar(x,['m-shield']));const y=g.preparar(x,x.conhecidas.slice(0,4).map(m=>m.id));assert.equal(y.permissao,'fechada');assert.throws(()=>g.preparar(y,x.conhecidas.slice(1,5).map(m=>m.id)));});
test('descanso e recuperação',()=>{let x=g.estado(p,{},5,'padrao');x=g.preparar(x,x.conhecidas.map(m=>m.id));g.descanso(x,'curto');assert.equal(x.permissao,'uma');x.gastos[0]=4;g.descanso(x,'longo');assert.equal(x.gastos[0],0);assert.equal(x.permissao,'livre');});
test('conjuração',()=>{let x=g.estado(p,{},1,'padrao');assert.throws(()=>g.conjurar(x,'m-shield',1,100));x=g.preparar(x,x.conhecidas.slice(0,4).map(m=>m.id));const id=x.preparadas[0];assert.equal(g.conjurar(x,id,1,0).custo,0);x.gastos[0]=2;assert.throws(()=>g.conjurar(x,id,1,100));x.modo='mana';assert.equal(g.conjurar(x,id,1,1).custo,1);assert.throws(()=>g.conjurar(x,id,1,0));});
test('persistência e classe',()=>{let x=g.estado(p,{},3,'padrao');x=g.preparar(x,x.conhecidas.map(m=>m.id));x.gastos[0]=2;const y=g.estado(p,{grimorio:g.persistir(x)},3,'padrao');assert.equal(y.gastos[0],2);assert.equal(y.preparadas.length,6);assert.equal(g.estado({dados:{edicao:'2024',classe:'Guerreiro'}},{},3,'padrao'),null);});

test('as oito classes conjuradoras usam catálogos e limites por nível',()=>{
 const R=require('./public/mesa-5e');
 for(const classe of Object.keys(R.classes).filter(x=>R.classes[x].magia)){
  const x=g.estado({dados:{edicao:'2024',classe}},{},5,'padrao');
  assert.equal(x.limite,R.progressao(classe,5).preparadas);
  assert.equal(x.limiteTruques,R.progressao(classe,5).truques);
  assert.ok([...x.conhecidas,...x.truques].every(m=>m.classes.includes(classe)));
 }
});
test('Bruxo conjura no círculo do pacto, truque gratuito e recupera em descanso curto',()=>{
 let x=g.estado({dados:{edicao:'2024',classe:'Bruxo'}},{},5,'padrao');
 const fe=x.conhecidas.filter(m=>m.circulo===1).slice(0,x.limite),tr=x.truques[0];
 x=g.preparar(x,[...fe.map(m=>m.id),tr.id]);
 assert.throws(()=>g.conjurar(x,fe[0].id,1,100));
 assert.equal(g.conjurar(x,fe[0].id,3,0).circulo,3);
 assert.equal(g.conjurar(x,tr.id,0,0).custo,0);
 assert.throws(()=>g.conjurar(x,tr.id,3,0));
 x.gastos[2]=2;assert.throws(()=>g.conjurar(x,fe[0].id,3,0));g.descanso(x,'curto');assert.equal(x.gastos[2],0);
});
test('Clérigo e Bardo têm permissões de troca diferentes após descanso longo',()=>{
 for(const classe of ['Clérigo','Bardo']){
  let x=g.estado({dados:{edicao:'2024',classe}},{},1,'padrao');
  x=g.preparar(x,x.conhecidas.slice(0,x.limite).map(m=>m.id));
  g.descanso(x,'longo');assert.equal(x.permissao,classe==='Clérigo'?'livre':'fechada');
 }
});
