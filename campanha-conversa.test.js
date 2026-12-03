'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {CURSOR,mensagem,podeAcessar}=require('./campanha-conversa');

test('chat aceita texto limitado e uma chave UUID própria para cada envio',()=>{
 const chave='01d17f44-3cf3-4fae-ad93-49a87eb45d21';
 assert.deepEqual(mensagem({chave,texto:'  pausa de cinco minutos  '}),{chave,texto:'pausa de cinco minutos'});
 for(const body of [null,{}, {chave,texto:'   '},{chave,texto:'x'.repeat(1201)},{chave:'curto',texto:'oi'}])assert.equal(mensagem(body),null);
 assert.equal(CURSOR.test('0'),true);assert.equal(CURSOR.test('123'),true);
 for(const cursor of ['03','-1','5.1','9'.repeat(20)])assert.equal(CURSOR.test(cursor),false);
});
test('chat é restrito aos participantes ativos e respeita bloqueios da mesa',()=>{
 assert.equal(podeAcessar({estado:'ativo'},false),true);
 assert.equal(podeAcessar({estado:'ativo'},true),false);
 assert.equal(podeAcessar({estado:'convidado'},false),false);
});
