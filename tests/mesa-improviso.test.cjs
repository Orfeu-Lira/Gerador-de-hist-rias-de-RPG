const test=require('node:test');
const assert=require('node:assert/strict');
const {sortear,outraVirada,ler}=require('../public/mesa-improviso.js');

test('Kit produz 300 combinações com textos únicos nas três ambientações',()=>{
 const combina=new Set();
 for(const mundo of ['fantasia','misterio','futuro'])for(const tipo of ['gancho','pista','encontro','npc']){
  for(let i=0;i<5;i++)for(let v=0;v<5;v++){
   const a=[(i+.1)/5,(v+.1)/5];
   const c=sortear(mundo,tipo,null,()=>a.shift());
   const l=ler(c);assert.ok(l.cabecalho&&l.ideia&&l.virada);combina.add(JSON.stringify(l));
  }
 }
 assert.equal(combina.size,300);
});
test('Novo sorteio não repete a primeira carta; trocar reviravolta preserva a proposta',()=>{
 for(const RNG of [()=>0,()=>.999999]){
  const c=sortear('fantasia','gancho',null,RNG);
  const n=sortear('fantasia','gancho',c,RNG),v=outraVirada(c,RNG);
  assert.notEqual(n.ideia,c.ideia);assert.notEqual(n.virada,c.virada);
  assert.notEqual(v.virada,c.virada);assert.equal(v.ideia,c.ideia);
  assert.equal(ler(v).ideia,ler(c).ideia);
 }
});
test('Registros inválidos não são interpretados como cartas',()=>{
 assert.equal(sortear('__proto__','gancho'),null);
 assert.equal(sortear('fantasia','constructor'),null);
 assert.equal(ler({mundo:'fantasia',tipo:'gancho',ideia:'1',virada:1}),null);
 assert.equal(ler({mundo:'fantasia',tipo:'gancho',ideia:1,virada:5}),null);
 assert.equal(outraVirada(null),null);
});
