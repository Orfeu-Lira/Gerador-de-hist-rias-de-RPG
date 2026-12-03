'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {lerMensagens,registrarTurno}=require('./solo-historico');

test('guarda a rolagem confirmada separada do novo pedido do Mestre',async()=>{
 const rolagem={nome:'Escalar muro',dado:20,valores:[14],total:17,modificador:3,passou:true};
 const teste={dado:8,quantidade:1,modificador:0};
 let recebido;
 const client={query:(sql,params)=>{recebido={sql,params};return {rowCount:2};}};
 assert.equal((await registrarTurno(client,10,8,{acao:'texto técnico',narracao:'Narração',tipo:'rolagem',teste,rolagem})).rowCount,2);
 assert.match(recebido.sql,/\$7::jsonb/);
 assert.deepEqual(recebido.params,[10,8,'texto técnico','Narração',JSON.stringify(teste),'acao',JSON.stringify({rolagem})]);
});
test('não grava meta de rolagem em ação ou ajuste comum',async()=>{
 let parametros;
 const client={query:(_sql,params)=>{parametros=params;return {rowCount:2};}};
 for(const tipo of ['acao','ajuste']){
  await registrarTurno(client,1,4,{acao:'Minha ação',narracao:'Narração',tipo,rolagem:{total:18}});
  assert.equal(parametros[5],tipo);
  assert.equal(parametros[6],null);
 }
});
test('consulta histórico pelo identificador e projeta pedido e resultado por papel',async()=>{
 const resultado={rows:[{papel:'jogador',rolagem:{total:17}},{papel:'mestre',teste:{dado:20}}]};
 const lido=await lerMensagens((sql,params)=>{
  assert.deepEqual(params,[11]);
  assert.match(sql,/WHERE campanha_id=\$1/);
  assert.match(sql,/CASE WHEN papel='mestre' THEN teste END AS teste/);
  assert.match(sql,/CASE WHEN papel='jogador' THEN teste->'rolagem' END AS rolagem/);
  return resultado;
 },11);
 assert.deepEqual(lido,resultado);
});
