'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {rotas,validar,podeVer}=require('./campanha-mestre');
const id='0b40acf0-2f63-4358-a6eb-0f70cdbb0e11';
const p={revisao:0,notas:'Cena secreta',encontro:{rodada:1,atual:id,combatentes:[{id,nome:'Sentinela',iniciativa:18,pv:12,condicoes:'Atordoado'}]}};
test('valida iniciativa, PV, notas, ordem atual e IDs exclusivos',()=>{
 assert.deepEqual(validar(p),p);
 assert.equal(validar({...p,notas:'\0'}),null);
 assert.equal(validar({...p,encontro:{...p.encontro,combatentes:[]}}),null);
 assert.equal(validar({...p,encontro:{...p.encontro,combatentes:[...p.encontro.combatentes,...p.encontro.combatentes]}}),null);
});
test('apenas mestre humano ativo e não bloqueado lê a informação privada',()=>{
 const s={estado:'ativo',minha:true,modo_mestre:'humano'};
 assert.equal(podeVer(s,false),true);
 for(const outro of [{...s,minha:false},{...s,modo_mestre:'ia'},{...s,estado:'convidado'}])assert.equal(podeVer(outro,false),false);
 assert.equal(podeVer(s,true),false);
});
test('grava alterações sem sobrescrever uma revisão mais nova, e arquivo não aceita edição',async()=>{
 const s={id:'45',estado:'ativo',minha:true,modo_mestre:'humano',painel_mestre:{}};
 let escritas=0;
 const client={query:async(sql,params)=>{assert.match(sql,/WHERE id=\$1/);assert.equal(params[0],'45');s.painel_mestre=JSON.parse(params[1]);escritas++;}};
 const r=rotas((_req,_res,fn)=>fn(client,s,{},false)),res={set(){}};
 assert.deepEqual((await r.ler({},res)).dados.notas,'');
 assert.equal((await r.editar({body:p},res)).dados.revisao,1);
 assert.equal((await r.editar({body:p},res)).dados.codigo,'painel_conflito');
 assert.equal(escritas,1);
 s.encerrada=true;
 assert.equal((await r.editar({body:{...p,revisao:1}},res)).status,409);
 assert.equal((await r.ler({},res)).dados.notas,p.notas);
 s.minha=false;
 assert.equal((await r.ler({},res)).status,403);
});
