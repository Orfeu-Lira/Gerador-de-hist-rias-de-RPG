'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const {parseExpressao,item,registrar,ler,limitar}=require('../public/mesa-extras-jogador');
test('cartões iniciais são lembretes editáveis, sem rolagem pré-configurada',()=>{
 const inicial=ler(null);
 assert.deepEqual(inicial.cartoes.map(v=>v.nome),['Atacar','Conjurar','Usar item']);
 assert(inicial.cartoes.every(v=>!v.dados&&v.detalhe));
 assert.deepEqual(ler({cartoes:[]}).cartoes,[]);
 assert.deepEqual(item('cartoes',{nome:' Adaga ',detalhe:'Alcance',dados:' d20 + 5 '}),{nome:'Adaga',detalhe:'Alcance',dados:'1d20+5'});
 assert.throws(()=>item('cartoes',{nome:'  ',dados:''}));
});
test('favoritas aceitam o mesmo conjunto de dados do Mesa e limites do motor',()=>{
 const d=parseExpressao(' 2D6 + d4 - 2 ');
 assert.equal(d.expressao,'2d6+1d4-2');
 assert.equal(d.op.quantidade,2);
 assert.equal(d.op.extraLados,4);
 assert.equal(d.op.modificador,-2);
 for(const x of ['0d6','21d6','d2','d100+301','d6-d4','d4;alert(1)','1d6+1d8+1d4','1d6++2','  '])assert.throws(()=>parseExpressao(x));
 assert.throws(()=>item('favoritas',{nome:'Básica'}));
});
test('cada ação explícita registra a rolagem, separa dados, extras, bônus e origem',()=>{
 const total=registrar({nome:'Adaga',dados:'2d6+1d4-12'},'cartoes',0,faces=>faces===6?3:2);
 assert.deepEqual(total,{nome:'Adaga',origem:'cartoes',tempo:0,expressao:'2d6+1d4-12',total:-4,dados:[3,3],extras:[2],bonus:-12});
 assert.equal(registrar({nome:'Percepção',dados:'d20+3'},'favoritas',777,()=>9).total,12);
 const carregado=ler({historico:[total,{...total,total:200},{...total,tempo:-1},{nome:'inválido'}]});
 assert.deepEqual(carregado.historico,[total]);
});
test('contadores não passam de zero ou do teto e armazenamento corrompido é descartado',()=>{
 assert.deepEqual(item('contadores',{nome:'Inspiração',atual:0,max:1}),{nome:'Inspiração',atual:0,max:1});
 assert.equal(limitar(-1,3),0);
 assert.equal(limitar(4,3),3);
 for(const valores of [{max:0,atual:0},{max:2,atual:3},{max:3.5,atual:0},{max:1000,atual:3}])assert.throws(()=>item('contadores',{nome:'Inspiração',...valores}));
 assert.deepEqual(ler({contadores:[null,{nome:'x',atual:4,max:2},{nome:'válido',atual:0,max:2}]}).contadores,[{nome:'válido',atual:0,max:2}]);
});
test('limita a coleção e o histórico na própria leitura',()=>{
 const f={nome:'Ataque',dados:'d20+3'};
 const h=registrar(f,'favoritas',0,()=>5);
 const s=ler({favoritas:Array(26).fill(f),historico:Array(32).fill(h)});
 assert.equal(s.favoritas.length,24);assert.equal(s.historico.length,30);
});
