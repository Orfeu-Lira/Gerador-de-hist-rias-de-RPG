'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createECDH,randomBytes}=require('node:crypto');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const {criar,endpointSeguro,inscricao,credenciais}=require('./mesa-push');
const origem='https://historiasrpg.vercel.app';
const endpoint='https://fcm.googleapis.com/fcm/send/chave-teste';
const ecdh=createECDH('prime256v1');ecdh.generateKeys();
const keys={p256dh:ecdh.getPublicKey().toString('base64url'),auth:randomBytes(16).toString('base64url')};
const secret='teste-local-segredo-fixo-que-nao-e-de-producao';
test('aceita inscrições dos provedores conhecidos e rejeita destinos ou chaves inválidos',()=>{
 for(const url of [endpoint,'https://updates.push.services.mozilla.com/wpush/v2/teste','https://web.push.apple.com/token','https://wns2.notify.windows.com/chave'])
  assert.deepEqual(inscricao({endpoint:url,keys}),{endpoint:url,...keys});
 for(const url of [endpoint.replace('https:','http:'),'https://127.0.0.1/xyz','https://169.254.169.254/xyz',
  'https://fcm.googleapis.com.test.invalid/x','https://fcm.googleapis.com@exemplo.test/x',
  'https://fcm.googleapis.com:8443/fcm/send/x',endpoint+'#x',endpoint+'\n','https://foo.bar.notify.windows.com/x'])
  assert.equal(endpointSeguro(url),null,url);
 for(const p256dh of ['x',Buffer.concat([Buffer.from([4]),Buffer.alloc(64,255)]).toString('base64url')])
  assert.equal(inscricao({endpoint,keys:{...keys,p256dh}}),null);
 assert.equal(inscricao({endpoint,keys:{...keys,auth:'a'.repeat(22)}}),null);
});
test('as chaves são estáveis e geram uma requisição Web Push criptografada',async()=>{
 const webPush=await import('web-push');
 const vapidDetails=credenciais(secret,origem);
 assert.deepEqual(credenciais(secret,origem),vapidDetails);
 assert.notEqual(credenciais(secret+'x',origem).publicKey,vapidDetails.publicKey);
 const request=webPush.generateRequestDetails({endpoint,keys},JSON.stringify({tipo:'teste'}),{vapidDetails,TTL:60,topic:'mesa-avisos'});
 assert.equal(request.endpoint,endpoint);
 assert.match(request.headers.Authorization,/^vapid /i);
 assert.equal(request.headers['Content-Encoding'],'aes128gcm');
 assert(!request.body.includes('teste'));
});
test('envia só a categoria; remove apenas a inscrição expirada; outros erros não retiram inscrição',async()=>{
 const row={endpoint,...keys,sessao_id:'sessao-a',atualizada_em:'data'};
 const calls=[];
 let resultado,agendada,erro;
 const push=criar({secret,origem,agendar:p=>{agendada=p;},atual:()=>null,
  query:async(sql,args)=>{calls.push({sql,args});return {rows:sql.startsWith('UPDATE')?[row]:[]};},
  enviar:async(sub,payload,options)=>{
   assert.deepEqual(sub,{endpoint,keys});
   resultado={payload,options};
   if(erro)throw {statusCode:erro};
  }
 });
 push.avisar({usuario:42,tipo:'mensagem',texto:'dado privado'});
 await agendada;
 assert.deepEqual(JSON.parse(resultado.payload),{tipo:'mensagem'});
 assert.equal(calls[0].args[0],42);
 assert.match(calls[0].sql,/s.expira_em>\$2/);
 assert.equal(resultado.options.timeout,3500);
 assert.equal(resultado.options.TTL,900);
 erro=503;
 assert.deepEqual(await push.disparar(42,'ficha'),{tentativas:1,aceitos:0});
 assert.equal(calls.length,2);
 erro=410;
 assert.deepEqual(await push.disparar(42,'teste',endpoint),{tentativas:1,aceitos:0});
 assert.deepEqual(calls.at(-1).args,[endpoint,'sessao-a','data']);
});
test('o worker só usa textos locais e abre o sino sem recarregar a janela existente',async()=>{
 const on={},shown=[],opened=[],posts=[];
 let janelas=[];
 const self={addEventListener:(name,fn)=>{on[name]=fn;},location:{origin:origem},
  registration:{showNotification:async(...args)=>shown.push(args)},
  clients:{matchAll:async()=>janelas,openWindow:async url=>opened.push(url)}};
 vm.runInNewContext(readFileSync('public/sw.js','utf8'),{self,URL});
 let waiting;
 const waitUntil=p=>{waiting=p;};
 on.push({data:{json:()=>({tipo:'mensagem',nome:'nome privado',url:'https://example.com/'})},waitUntil});
 await waiting;
 assert.equal(shown[0][0],'Mesa');
 assert.equal(shown[0][1].body,'Você recebeu uma nova mensagem.');
 assert.equal(shown[0][1].data,undefined);
 on.push({data:{json:()=>({tipo:'__proto__'})},waitUntil});await waiting;
 assert.equal(shown[1][1].body,'Você tem um novo aviso no Mesa.');
 let fechadas=0;
 const click={notification:{close:()=>fechadas++},waitUntil};
 on.notificationclick(click);await waiting;
 assert.deepEqual(opened,[origem+'/?aviso=push']);
 janelas=[{url:origem+'/?tela=solo',focus:async()=>{},postMessage:m=>posts.push(m.tipo)}];
 on.notificationclick(click);await waiting;
 assert.deepEqual(posts,['mesa-abrir-notificacoes']);
 assert.equal(opened.length,1);
 assert.equal(fechadas,2);
});
