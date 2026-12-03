'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {inicial,validar,operar,estado,rotas}=require('./campanha-zonas');
const zona='774e9696-df5d-4b7c-a7d0-045301e3f777',zona2='774e9696-df5d-4b7c-a7d0-045301e3f778',npc='774e9696-df5d-4b7c-a7d0-045301e3f779';
const membros=[{usuario_id:'110011',apelido:'orfeu',nome:null},{usuario_id:'220022',apelido:'lyra',nome:'Sentinela'}];
const fazer=(q,d,host=true,u='110011')=>operar(q,validar(d),membros,host,u);
const portao={acao:'nova-zona',id:zona,nome:'Portão'};
const mover=(id,to,especie='jogador')=>({acao:'mover',id,zona:to,especie});
test('valida somente tipos, destinos e nomes permitidos',()=>{
 assert.equal(validar({...portao,nome:'x'.repeat(46)}),null);
 assert.equal(validar({...portao,nome:'\0'}),null);
 assert.equal(validar(mover('lyra','/fora')),null);
 assert.equal(validar({acao:'nova-peca',id:npc,nome:'Guardião',tipo:'jogador'}),null);
 assert.deepEqual(validar({...portao,mestre:true,particular:'segredo'}),portao);
});
test('jogador só move a própria peça e apenas para zonas válidas',()=>{
 const q=fazer(inicial(),portao).mapa;
 assert.equal(fazer(q,portao,false,'220022').status,403);
 assert.equal(fazer(q,mover('orfeu',zona),false,'220022').status,403);
 assert.equal(fazer(q,mover(npc,zona,'peca'),false,'220022').status,403);
 assert.equal(fazer(q,mover('lyra',zona2),false,'220022').status,404);
 const p=fazer(q,mover('lyra',zona),false,'220022').mapa;
 assert.equal(p.posicoes['220022'],zona);
 assert.ok(!JSON.stringify(estado(p,membros,false,false,'220022')).includes('220022'));
 assert.equal(estado(p,membros,false,false,'220022').pecas.find(x=>x.minha).nome,'Sentinela');
 assert.equal(fazer(p,mover('lyra',null),false,'220022').mapa.posicoes['220022'],undefined);
});
test('mestre cria, renomeia, coloca peças e remove só zonas desocupadas',()=>{
 const q0=fazer(inicial(),portao).mapa;
 assert.equal(fazer(q0,portao).mapa,q0);
 assert.equal(fazer(q0,{...portao,id:zona2,nome:'portão'}).status,409);
 const nova={acao:'nova-peca',id:npc,nome:'Guardião',tipo:'npc'};
 const q1=fazer(q0,nova).mapa;
 assert.equal(fazer(q1,nova).mapa,q1);
 const q2=fazer(q1,mover(npc,zona,'peca')).mapa;
 assert.equal(fazer(q2,{acao:'tirar-zona',id:zona}).status,409);
 const q3=fazer(q2,{acao:'renomear-zona',id:zona,nome:'Portão Norte'}).mapa;
 assert.equal(q3.zonas[0].nome,'Portão Norte');
 assert.equal(q3.pecas[0].zona,zona);
 const q4=fazer(q3,{acao:'tirar-peca',id:npc}).mapa;
 assert.equal(fazer(q4,{acao:'tirar-zona',id:zona}).mapa.zonas.length,0);
});
test('rotas preservam a privacidade do mapa em arquivo, para convidados e ao bloquear',async()=>{
 const fixture=(s={},bloqueado=false)=>{
  const q=[],headers={};
  const client={query:async(sql,args)=>{q.push([sql,args]);return {rows:sql.includes('JOIN public.mesa_perfis')?membros:[]};}};
  const res={set:(k,v)=>headers[k]=v};
  const r=rotas((_req,_res,f)=>f(client,{id:'50',estado:'ativo',minha:true,modo_mestre:'humano',...s},{id:'110011'},bloqueado));
  return {r,res,q,headers,req:{body:portao}};
 };
 for(const f of [fixture({},true),fixture({estado:'convidado'}),fixture({modo_mestre:'ia'})]){
  assert.equal((await f.r.ler(f.req,f.res)).status,403);
  assert.equal((await f.r.escrever(f.req,f.res)).status,403);
  assert.equal(f.q.length,0);
 }
 const a=fixture({encerrada:true});
 assert.equal((await a.r.escrever(a.req,a.res)).status,409);
 assert.equal((await a.r.ler(a.req,a.res)).dados.arquivada,true);
 assert.equal(a.headers['Cache-Control'],'private, no-store');
 const f=fixture();
 assert.equal((await f.r.escrever(f.req,f.res)).dados.zonas[0].nome,'Portão');
 assert.match(f.q[2][0],/INSERT INTO public.mesa_campanha_mapa_zonas/);
 assert.equal(f.q[2][1][0],'50');
});
