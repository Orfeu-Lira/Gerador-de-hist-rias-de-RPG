'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {dadosIniciais,validar,estado,operar,rotas}=require('./campanha-pistas');
const brasao='774e9696-df5d-4b7c-a7d0-045301e3f777',npc='774e9696-df5d-4b7c-a7d0-045301e3f778',teoria='774e9696-df5d-4b7c-a7d0-045301e3f779';
const carta=(id,titulo,tipo='pista')=>({acao:'criar',id,titulo,tipo,texto:'Descrição'});
const passo=(q,d,mestre=true,u=1,apelido='lyra')=>operar(q,validar(d),mestre,u,apelido);
test('valida o formato e os limites sem aceitar estado forjado ou autoria externa',()=>{
 assert.equal(validar(carta('fake','Brasão')),null);
 assert.equal(validar({...carta(brasao,'Brasão'),texto:'x'.repeat(501)}),null);
 assert.equal(validar({acao:'teoria',id:brasao,teoria,texto:'Hipótese',alvo:brasao}),null);
 assert.ok(!Object.hasOwn(validar({...carta(brasao,'Brasão'),estado:'aberta',autor:7}),'estado'));
});
test('rascunhos não vazam pela resposta do jogador ou pelo número da revisão',()=>{
 const antes=dadosIniciais(),q=passo(antes,carta(brasao,'O brasão secreto')).quadro;
 assert.deepEqual(estado(q,false,false,2),estado(antes,false,false,2));
 assert.equal(estado(q,true,false,1).cartas[0].titulo,'O brasão secreto');
 assert.equal(passo(q,{acao:'teoria',id:brasao,teoria,texto:'Vazou?',alvo:null},false,2).status,404);
 assert.equal(passo(q,{acao:'revelar',id:brasao,revisao:0},false,2).status,403);
 assert.equal(passo(q,{acao:'revelar',id:brasao,revisao:1}).status,409);
});
test('jogador liga pistas publicadas, autoria permanece privada e gravação é idempotente',()=>{
 let q=passo(dadosIniciais(),carta(brasao,'Brasão')).quadro;
 q=passo(q,carta(npc,'Capitã do porto','npc')).quadro;
 q=passo(q,{acao:'revelar',id:brasao,revisao:0}).quadro;
 const t={acao:'teoria',id:brasao,teoria,texto:'A capitã conhece o brasão.',alvo:npc};
 assert.equal(passo(q,t,false,2).status,404);
 q=passo(q,{acao:'revelar',id:npc,revisao:0}).quadro;
 q=passo(q,t,false,2).quadro;
 assert.equal(passo(q,t,false,2).quadro,q);
 assert.equal(passo(q,{...t,texto:'Outra coisa'},false,7).status,409);
 const visivel=estado(q,false,false,2).cartas.find(c=>c.id===brasao).teorias[0];
 assert.deepEqual(visivel,{id:teoria,texto:t.texto,alvo:npc,apelido:'lyra',minha:true});
 assert.equal(estado(q,true,false,1).cartas.find(c=>c.id===brasao).teorias[0].minha,false);
 assert.equal(passo(q,{acao:'apagar-teoria',id:brasao,teoria},true,1).status,403);
 assert.equal(passo(q,{acao:'apagar-teoria',id:brasao,teoria},false,2).quadro.cartas.find(c=>c.id===brasao).teorias.length,0);
 const res=passo(q,{acao:'resolver',id:brasao,revisao:1}).quadro;
 assert.equal(res.cartas.find(c=>c.id===brasao).estado,'resolvida');
 assert.equal(passo(res,{acao:'descartar',id:brasao,revisao:2}).status,409);
 assert.equal(passo(res,{acao:'reabrir',id:brasao,revisao:2}).quadro.cartas.find(c=>c.id===brasao).estado,'aberta');
});
test('rotas não consultam dados para convidados, bloqueados ou modo IA; arquivo só lê',async()=>{
 const fixture=(s={},bloq=false)=>{
  const queries=[],headers={};
  const client={query:async(sql,p)=>{queries.push([sql,p]);return {rows:[]};}};
  const res={set:(k,v)=>headers[k]=v};
  const r=rotas((_req,_res,f)=>f(client,{id:'42',estado:'ativo',minha:true,modo_mestre:'humano',...s},{id:1},bloq));
  const req={body:carta(brasao,'Brasão')};return {r,req,res,queries,headers};
 };
 for(const f of [fixture({estado:'convidado'}),fixture({},true),fixture({modo_mestre:'ia'})]){
  assert.equal((await f.r.ler(f.req,f.res)).status,403);
  assert.equal((await f.r.escrever(f.req,f.res)).status,403);assert.equal(f.queries.length,0);
 }
 const f=fixture({encerrada:true});
 assert.equal((await f.r.escrever(f.req,f.res)).status,409);
 assert.equal((await f.r.ler(f.req,f.res)).dados.arquivada,true);
 assert.equal(f.queries.length,1);assert.equal(f.headers['Cache-Control'],'private, no-store');
 const ok=fixture();
 assert.equal((await ok.r.escrever(ok.req,ok.res)).dados.cartas[0].estado,'rascunho');
 assert.match(ok.queries[1][0],/INSERT INTO public.mesa_campanha_quadro_pistas/);
 assert.equal(ok.queries[1][1][0],'42');
});
