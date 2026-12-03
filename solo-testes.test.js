'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {corrigirTeste, verificarTesteSalvo} = require('./solo-testes');
const dice = require('./public/dice-rules');

const ficha = {dados:{edicao:'2024',atributos:{for:15,des:8,con:10,int:12,sab:14,car:13}}};
const pedido = {nome:'Teste de Força',tipo:'teste',dado:20,quantidade:1,modificador:20,dificuldade:14,explicacao:'Some 20.'};

test('testes puros usam o modificador da ficha e alteram o resultado real',()=>{
  const corrigido = corrigirTeste(pedido,ficha);
  assert.equal(corrigido.modificador,2);
  assert.doesNotMatch(corrigido.explicacao,/Some 20/);
  assert.equal(pedido.modificador,20);
  const resultado = dice.rolar({tipo:'teste',lados:20,quantidade:1,modificador:corrigido.modificador,alvo:14},()=>10);
  assert.equal(resultado.total,12);
  assert.equal(resultado.passou,false);
  assert.equal(corrigirTeste({...pedido,nome:'Destreza'},ficha).modificador,-1);
  assert.equal(corrigirTeste({...pedido,nome:'teste de atributo Inteligência'},ficha).modificador,1);
});

test('não presume proficiência, dano, ataques ou regras de outros sistemas',()=>{
  for(const t of [
    {...pedido,nome:'Furtividade'},
    {...pedido,nome:'Teste de resistência de Força'},
    {...pedido,nome:'Força com bônus mágico'},
    {...pedido,tipo:'ataque'},
    {...pedido,tipo:'dano'},
    {...pedido,quantidade:2},
    {...pedido,dado:12}
  ]) assert.strictEqual(corrigirTeste(t,ficha),t);
  assert.strictEqual(corrigirTeste(pedido,null),pedido);
  assert.strictEqual(corrigirTeste(pedido,{dados:{edicao:'narrativo'}}),pedido);
  assert.strictEqual(corrigirTeste(pedido,{dados:{edicao:'2024',atributos:{for:'15'}}}),pedido);
  assert.equal(corrigirTeste(null,ficha),null);
});

test('testes puros cobrem seis atributos, sinais negativos e limites válidos',()=>{
  const casos = [
    ['Força', 'for', 1, -5], ['Destreza', 'des', 8, -1],
    ['Constituição', 'con', 10, 0], ['Inteligência', 'int', 11, 0],
    ['Sabedoria', 'sab', 15, 2], ['Carisma', 'car', 30, 10]
  ];
  for (const [nome, chave, valor, esperado] of casos) {
    const personagem = {dados:{edicao:'2024', atributos:{[chave]:valor}}};
    assert.equal(corrigirTeste({...pedido, nome:' TESTE   DE '+nome.toUpperCase()+' '}, personagem).modificador, esperado);
  }
  for (const valor of [0,31,NaN,10.5,'15',null]) {
    const personagem = {dados:{edicao:'2024', atributos:{for:valor}}};
    assert.strictEqual(corrigirTeste(pedido, personagem), pedido);
  }
});

test('perícias e resistência não viram proficiência a partir de habilidades livres',()=>{
  const personagem = {dados:{...ficha.dados, nivel:5, habilidades:[{tipo:'Perícia',nome:'Furtividade',proficiencia:200}]}};
  for (const nome of ['Furtividade', 'Teste de Furtividade', 'Teste de Destreza (Furtividade)', 'Teste de resistência de Destreza']) {
    const teste = {...pedido, nome};
    assert.strictEqual(corrigirTeste(teste, personagem), teste);
  }
});

test('teste salvo exige confirmação do modificador atual e nunca aceita número obsoleto',()=>{
  const salvo = {...pedido, modificador:2};
  const fichaNova = {dados:{...ficha.dados, atributos:{...ficha.dados.atributos, for:18}}};
  const pendente = verificarTesteSalvo(salvo, fichaNova);
  assert.equal(pendente.teste.modificador, 4);
  assert.equal(pendente.mudou, true);
  assert.equal(pendente.exigeConfirmacao, true);
  assert.equal(verificarTesteSalvo(salvo, fichaNova, 2).exigeConfirmacao, true);
  assert.equal(verificarTesteSalvo(salvo, fichaNova, '4').exigeConfirmacao, true);
  assert.equal(verificarTesteSalvo(salvo, fichaNova, 4).exigeConfirmacao, false);
  assert.equal(salvo.modificador, 2);
  const fichaMudouDeNovo = {dados:{...fichaNova.dados, atributos:{...fichaNova.dados.atributos, for:20}}};
  assert.equal(verificarTesteSalvo(salvo, fichaMudouDeNovo, 4).exigeConfirmacao, true);
  assert.equal(verificarTesteSalvo(salvo, ficha, undefined).exigeConfirmacao, false);
  const pericia = {...salvo, nome:'Furtividade'};
  assert.strictEqual(verificarTesteSalvo(pericia, fichaNova).teste, pericia);
});

test('narrador valida e corrige o teste antes de entregá-lo à campanha',async()=>{
  const {narrarSolo} = require('./ia');
  const anterior = process.env.GEMINI_API_KEY, fetchAnterior = global.fetch;
  process.env.GEMINI_API_KEY = 'teste-local';
  global.fetch = async()=>({ok:true,json:async()=>({candidates:[{content:{parts:[{text:JSON.stringify({narracao:'Uma porta pesada bloqueia sua passagem. O que você faz?',resumo:'Porta fechada.',teste:pedido})}]}}]})});
  try {
    const r = await narrarSolo({genero:'D&D clássico',tom:'Aventureiro',premissa:'Uma porta',resumo:'',historico:[],acao:'Empurrar',tipo:'acao',inicio:false,personagem:ficha});
    assert.equal(r.teste.modificador,2);
    assert.equal(r.teste.nome,'Teste de Força');
  } finally {
    global.fetch = fetchAnterior;
    if(anterior === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = anterior;
  }
});
