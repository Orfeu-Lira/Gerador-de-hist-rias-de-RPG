'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {normalizar,tempoSessao,tempoIntervalo,alterarSessao,alterarIntervalo,formatar,ordenar,novoId} =
 require('../public/mesa-extras-ritmo.js');

test('relógio acumula só tempo ativo, continua depois de recarregar e volta a zero', () => {
 const comeco = 50000;
 let s = alterarSessao(normalizar(null).sessao,'iniciar',comeco);
 assert.equal(tempoSessao(normalizar({sessao:s},comeco+4110).sessao,comeco+4110),4110);
 s = alterarSessao(s,'pausar',comeco+4200);
 assert.equal(tempoSessao(s,comeco+9500),4200);
 s = alterarSessao(s,'iniciar',comeco+11000);
 assert.equal(tempoSessao(s,comeco+11500),4700);
 assert.equal(formatar(tempoSessao(s,comeco+11500)), '00:00:04');
 assert.deepEqual(alterarSessao(s,'zerar',comeco+11500),{tempo:0,inicio:null});
});

test('temporizador aceita duração, pausa, retoma e expira no horário real', () => {
 const agora = 17000000;
 let i = alterarIntervalo(normalizar(null).intervalo,'preparar',agora,3);
 assert.equal(tempoIntervalo(i,agora+360000),180000);
 assert.equal(alterarIntervalo(i,'preparar',agora,0),i);
 i = alterarIntervalo(i,'iniciar',agora);
 assert.equal(tempoIntervalo(i,agora+10),179990);
 assert.equal(formatar(tempoIntervalo(i,agora+10),true),'00:03:00');
 i = alterarIntervalo(i,'pausar',agora+60000);
 assert.equal(tempoIntervalo(i,agora+200000),120000);
 i = alterarIntervalo(i,'iniciar',agora+220000);
 i = normalizar({intervalo:i},agora+550000).intervalo;
 assert.equal(tempoIntervalo(i,agora+550000),0);
 i = alterarIntervalo(i,'terminar',agora+550000);
 assert.deepEqual(i,{minutos:3,fim:null,restante:0});
 i = alterarIntervalo(i,'iniciar',agora+555000);
 assert.equal(tempoIntervalo(i,agora+555000),180000);
 assert.equal(alterarIntervalo(i,'reiniciar',agora+556000).fim,null);
});

test('restaura marcações seguras e normaliza pauta, IDs e textos', () => {
 const s = normalizar({
  sessao:{tempo:-1,inicio:60000},intervalo:{minutos:100,restante:-1,fim:800000},
  checklist:{resumo:true,recompensas:'sim',desconhecida:true},
  pauta:[{id:1,texto:' Marcadores    da   cripta '},{id:1,texto:'duplicado'},{id:2,texto:'   '},
   {id:4,texto:'x'.repeat(150),feito:true}, {id: 0,texto:'inválido'}]
 },50000);
 assert.deepEqual(s.sessao,{tempo:0,inicio:null});
 assert.deepEqual(s.intervalo,{minutos:5,fim:null,restante:300000});
 assert.equal(s.checklist.resumo,true);
 assert.equal(s.checklist.recompensas,false);
 assert.equal(Object.keys(s.checklist).length,6);
 assert.equal(s.pauta.length,2);
 assert.equal(s.pauta[0].texto,'Marcadores da cripta');
 assert.equal(s.pauta[1].texto.length,120);
 assert.equal(s.pauta[1].feito,true);
 assert.equal(novoId(s.pauta),2);
});

test('pauta move itens uma posição sem alterar estado, e protege limites', () => {
 const itens = [{id:1,feito:true},{id:4,feito:false},{id:7,feito:true}];
 assert.equal(ordenar(itens,1,-1),itens);
 assert.equal(ordenar(itens,7,1),itens);
 assert.equal(ordenar(itens,4,-4),itens);
 assert.equal(ordenar(itens,5,1),itens);
 assert.deepEqual(ordenar(itens,4,-1).map(i=>[i.id,i.feito]), [[4,false],[1,true],[7,true]]);
 assert.deepEqual(ordenar(itens,1,1).map(i=>i.id),[4,1,7]);
 assert.deepEqual(itens.map(i=>i.id),[1,4,7]);
 assert.equal(formatar(3599999),'00:59:59');
 assert.equal(formatar(3599999,true),'01:00:00');
});
