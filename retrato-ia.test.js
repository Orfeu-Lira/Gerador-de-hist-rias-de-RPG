'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {habilitado,promptRetrato,reservar,gerar,gerarConfigurado,provedor,MODELO,MODELO_GATEWAY,LIMITE_DIARIO}=require('./retrato-ia');
const foto='UklGRkwAAABXRUJQVlA4IEAAAABwAwCdASogACAAPm00lkekIyIhKAgAgA2JZQDKLoB+AABBlBAA/vCbQ//ILlhdcjX/8gP+QH/ID/+PfYwoMAAA';
const admin={id:4,papel:'admin'};
const config={MESA_RETRATO_IA_ATIVO:'true',MESA_RETRATO_IA_ADMIN_ID:'4',MESA_RETRATO_IA_OPENAI_KEY:'mock'};
test('o piloto exige chave, a ativação e o ID de um administrador exato',async()=>{
 assert.equal(await habilitado(admin,{}),false);
 assert.equal(await habilitado(null,config),false);
 assert.equal(await habilitado({...admin,id:5},config),false);
 assert.equal(await habilitado({...admin,papel:'usuario'},config),false);
 assert.equal(await habilitado(admin,{...config,MESA_RETRATO_IA_OPENAI_KEY:' '}),false);
 assert.equal(await habilitado(admin,config),true);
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

const gatewayEnv={MESA_RETRATO_IA_ATIVO:'true',MESA_RETRATO_IA_ADMIN_ID:'4',MESA_RETRATO_IA_PROVIDER:'vercel'};
test('o Gateway é ativado explicitamente e o OIDC só é consultado para o administrador permitido',async()=>{
 assert.equal(provedor({}),'openai');
 assert.equal(provedor({MESA_RETRATO_IA_PROVIDER:'outro'}),null);
 assert.equal(await habilitado({...admin,id:5},gatewayEnv,async()=>assert.fail('Não deve tentar OIDC')),false);
 assert.equal(await habilitado(admin,gatewayEnv,async()=>{throw Error('sem contexto') ;}),false);
 assert.equal(await habilitado(admin,gatewayEnv,async()=>''),false);
 assert.equal(await habilitado(admin,gatewayEnv,async()=>'oidc-mock'),true);
});
test('usa SDK Gateway de verdade com fetch simulado, OIDC explícito e WebP',async()=>{
 let calls=0;
 const imagem=await gerarConfigurado('retrato de elfa',{env:gatewayEnv,lerOidc:async()=>'oidc-mock',fetchProvider:async(url,r)=>{
  calls++;
  assert.equal(url,'https://ai-gateway.vercel.sh/v4/ai/image-model');
  assert.equal(r.redirect,'error');
  const h=new Headers(r.headers);
  assert.equal(h.get('authorization'),'Bearer oidc-mock');
  assert.equal(h.get('ai-gateway-auth-method'),'oidc');
  assert.equal(h.get('ai-model-id'),MODELO_GATEWAY);
  assert.deepEqual(JSON.parse(r.body),{prompt:'retrato de elfa',n:1,size:'1024x1024',providerOptions:{
   gateway:{only:['openai']},openai:{quality:'low',output_format:'webp',output_compression:65,moderation:'auto'}
  }});
  return Response.json({images:[foto]});
 }});
 assert.equal(imagem,foto);
 assert.equal(calls,1);
});
test('erros do Gateway não repetem chamadas e nunca seguem URLs retornadas',async()=>{
 const executar=fetchProvider=>gerarConfigurado('test',{env:gatewayEnv,lerOidc:async()=>'oidc-mock',fetchProvider});
 let calls=0;
 await assert.rejects(executar(async()=>{calls++;return Response.json({error:{message:'insufficient credits'}},{status:402});}),{status:402,message:'O Vercel AI Gateway está sem créditos para este modelo.'});
 assert.equal(calls,1);
 calls=0;
 await assert.rejects(executar(async()=>{calls++;return Response.json({error:{message:'indisponível'}},{status:503});}),{status:503});
 assert.equal(calls,1);
 await assert.rejects(executar(async()=>Response.json({images:['https://example.com/avatar.webp']})),{status:503});
 await assert.rejects(executar(async()=>Response.json({images:['x'.repeat(560000)]})),{status:503});
 await assert.rejects(gerarConfigurado('test',{env:gatewayEnv,lerOidc:async()=>null,fetchProvider:async()=>assert.fail('não deve chamar a rede')}),{status:503});
});

test('verificação de saldo usa GET e não autoriza geração com saldo zero ou inválido',async()=>{
 const {verificarSaldo}=require('./retrato-ia');
 const env=gatewayEnv;
 const fazer=valor=>verificarSaldo({env,lerOidc:async()=>'oidc-mock',fetchProvider:async(url,init)=>{
  assert.equal(url,'https://ai-gateway.vercel.sh/v1/credits');
  assert.equal(init.method,'GET');assert.equal(init.redirect,'error');
  assert.equal(init.headers.Authorization,'Bearer oidc-mock');
  return Response.json({balance:valor});
 }});
 await fazer('0.50');
 await assert.rejects(fazer('0.00'),{status:402});
 await assert.rejects(fazer('saldo desconhecido'),{status:503});
 await verificarSaldo({env:config,fetchProvider:async()=>assert.fail('modo direto não consulta a Vercel')});
});
