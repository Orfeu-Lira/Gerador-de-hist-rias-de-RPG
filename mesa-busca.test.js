'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {entrada,sql}=require('./mesa-busca');
test('valida categoria e termo após trim; sinais são texto e nunca mudam a consulta',()=>{
 assert.deepEqual(entrada({q:'  Cripta  '}),{q:'Cripta',tipo:'tudo'});
 assert.deepEqual(entrada({q:'100%_alcance',tipo:'ficha'}),{q:'100%_alcance',tipo:'ficha'});
 for(const d of [null,{q:' '},{q:'a'},{q:'a'.repeat(101)},{q:'abc',tipo:['solo']},{q:'abc',tipo:'admin'},{q:'a\u0000bc'}])assert.equal(entrada(d),null);
 assert.match(sql,/strpos\(normal,termo\)>0/);
});
test('busca limita exposição ao título e a registros da conta ou mesa ativa acessível',()=>{
 assert.match(sql,/m.usuario_id=\$1 AND m.estado='ativo'/);
 assert.match(sql,/peer.estado='ativo'/);
 for(const a of ['s','p','a'])assert(sql.includes(a+'.usuario_id=$1'));
 assert(sql.includes('SELECT tipo,id::text,titulo,encerrada FROM ordenados'));
 assert(!sql.includes('mesa_mensagens'));
});
