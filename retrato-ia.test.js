'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {habilitado,promptRetrato,reservar,gerar,MODELO,LIMITE_DIARIO}=require('./retrato-ia');
const foto='UklGRkwAAABXRUJQVlA4IEAAAABwAwCdASogACAAPm00lkekIyIhKAgAgA2JZQDKLoB+AABBlBAA/vCbQ//ILlhdcjX/8gP+QH/ID/+PfYwoMAAA';
const admin={id:4,papel:'admin'};
const config={MESA_RETRATO_IA_ATIVO:'true',MESA_RETRATO_IA_ADMIN_ID:'4',MESA_RETRATO_IA_OPENAI_KEY:'mock'};
test('o piloto exige chave, a ativação e o ID de um administrador exato',()=>{
 assert.equal(habilitado(admin,{}),false);
 assert.equal(habilitado(null,config),false);
 assert.equal(habilitado({...admin,id:5},config),false);
 assert.equal(habilitado({...admin,papel:'usuario'},config),false);
 assert.equal(habilitado(admin,{...config,MESA_RETRATO_IA_OPENAI_KEY:' '}),false);
 assert.equal(habilitado(admin,config),true);
});
test('somente descrição limitada e estilo permitido entram no prompt',()=>{
 assert.equal(promptRetrato({descricao:'x'.repeat(421),estilo:'ilustrado'}),null);
 assert.equal(promptRetrato({descricao:'',estilo:'ilustrado'}),null);
 assert.equal(promptRetrato({descricao:'Guardiã',estilo:'__proto__'}),null);
 const p=promptRetrato({descricao:'  Guardiã  ',estilo:'tinta',notas:'NÃO ENVIAR',id:9});
 assert.match(p,/desenho em tinta/);assert.match(p,/Guardiã$/);assert.doesNotMatch(p,/NÃO ENVIAR/);
});
test('limita a cota no UPDATE atômico do banco',async()=>{
 await reservar(async(sql,args)=>{assert.match(sql,/ON CONFLICT.+WHERE/);assert.match(args[0],/^retrato-ia:4:\d{4}-\d{2}-\d{2}$/);assert.equal(args[1],LIMITE_DIARIO);return {rowCount:1};},admin);
 assert.equal(await reservar(async()=>({rowCount:0}),admin),false);
});
test('gera prévia WebP por API oficial sem seguir redirects, sem copiar URLs',async()=>{
 const out=await gerar('test prompt','mock',async(url,r)=>{
  assert.equal(url,'https://api.openai.com/v1/images/generations');assert.equal(r.redirect,'error');
  assert.equal(r.headers.Authorization,'Bearer mock');
  assert.deepEqual(JSON.parse(r.body),{model:MODELO,prompt:'test prompt',n:1,size:'1024x1024',quality:'low',output_format:'webp',output_compression:65,moderation:'auto'});
  return Response.json({data:[{b64_json:foto}]});
 });
 assert.equal(out,foto);
 await assert.rejects(gerar('x','mock',async()=>Response.json({data:[{url:'https://example.com/image.webp'}]})),{status:502});
 await assert.rejects(gerar('x','mock',async()=>new Response('x'.repeat(560000))),{status:502});
 await assert.rejects(gerar('x','mock',async()=>new Response('x',{status:429})),{status:503});
});
