'use strict';
const {createHmac,createECDH,ECDH}=require('node:crypto');
// Web Push v4 é ESM. Carregar apenas no envio, sem afetar a inicialização da API.
const enviarWebPush=async(...args)=>(await import('web-push')).sendNotification(...args);
const {waitUntil}=require('@vercel/functions');

// Apenas provedores de navegadores conhecidos. Não aceitar IPs, redirecionamentos
// (web-push usa https.request diretamente), destinos arbitrários nem portas extras.
function endpointSeguro(value){
 if(typeof value!=='string'||value.length>1400||/[\s\\]/.test(value))return null;
 let u;
 try{u=new URL(value);}catch{return null;}
 if(u.protocol!=='https:'||u.port||u.username||u.password||u.hash||u.href!==value||u.pathname==='/')return null;
 const h=u.hostname;
 return ['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com'].includes(h)
  || /^[a-z0-9-]+\.notify\.windows\.com$/.test(h) ? u.href : null;
}
function chave(value,bytes){
 if(typeof value!=='string'||!/^[A-Za-z0-9_-]+$/.test(value))return false;
 const buf=Buffer.from(value,'base64url');
 return buf.length===bytes&&buf.toString('base64url')===value;
}
function inscricao(body){
 const endpoint=endpointSeguro(body?.endpoint), p256dh=body?.keys?.p256dh, auth=body?.keys?.auth;
 if(!endpoint||!chave(p256dh,65)||!chave(auth,16))return null;
 try{
  const b=Buffer.from(p256dh,'base64url');
  if(b[0]!==4)return null;
  ECDH.convertKey(b,'prime256v1');
 }catch{return null;}
 return {endpoint,p256dh,auth};
}
// Chave estável, isolada da assinatura de cookies por um rótulo dedicado.
// A troca do segredo de sessão força um novo opt-in, assim como um novo login.
function credenciais(secret,subject){
 const ecdh=createECDH('prime256v1');
 for(let i=0;i<16;i++){
  const priv=createHmac('sha256',secret).update('mesa-web-push-v1:'+subject+':'+i).digest();
  try{
   ecdh.setPrivateKey(priv);
   return {subject,publicKey:ecdh.getPublicKey().toString('base64url'),privateKey:priv.toString('base64url')};
  }catch(e){if(e.code!=='ERR_CRYPTO_INVALID_KEYTYPE'&&e.code!=='ERR_CRYPTO_INVALID_KEYLEN')throw e;}
 }
 throw Error('Não foi possível preparar a chave Web Push.');
}
const textos=Object.freeze({
 mensagem:'Você recebeu uma nova mensagem.',
 solicitacao:'Você recebeu uma solicitação de amizade.',
 amizade:'Uma solicitação de amizade foi aceita.',
 convite:'Você recebeu um convite de campanha.',
 ficha:'Uma ficha foi compartilhada com você.',
 conta:'Você tem um novo aviso da conta.',
 teste:'As notificações do Mesa estão funcionando neste aparelho.'
});
function criar({query,pool,atual,secret,origem,habilitado=true,enviar=enviarWebPush,agendar=waitUntil}){
 const vapor=habilitado?credenciais(secret,origem||'https://historiasrpg.vercel.app'):null;
 const base='/api/notificacoes/push';
 async function disparar(usuario,tipo,unico=null){
  if(!vapor||!Object.hasOwn(textos,tipo))return {tentativas:0,aceitos:0};
  const {rows}=await query(`UPDATE public.mesa_push_inscricoes p SET ultimo_push_em=now()
   FROM public.sessoes s,public.usuarios u WHERE p.usuario_id=$1 AND u.id=p.usuario_id
   AND (u.bloqueado_ate IS NULL OR u.bloqueado_ate<=now())
   AND s.sid=p.sessao_id AND s.sessao->>'userId'=p.usuario_id::text AND s.expira_em>$2
   AND ($3::text IS NULL OR p.endpoint=$3)
   AND (p.ultimo_push_em IS NULL OR p.ultimo_push_em<now()-interval '12 seconds')
   RETURNING p.endpoint,p.p256dh,p.auth,p.sessao_id,p.atualizada_em::text`,[usuario,Date.now(),unico]);
  const resultados=await Promise.all(rows.map(async p=>{
   const sub=inscricao({endpoint:p.endpoint,keys:{p256dh:p.p256dh,auth:p.auth}});
   if(!sub)return false;
   try{
    await enviar({endpoint:sub.endpoint,keys:{p256dh:sub.p256dh,auth:sub.auth}},JSON.stringify({tipo}),{
     vapidDetails:vapor, timeout:3500, TTL:tipo==='teste'?60:900, urgency:'normal',topic:'mesa-avisos'
    });
    return true;
   }catch(e){
    if(e?.statusCode===404||e?.statusCode===410)
     await query('DELETE FROM public.mesa_push_inscricoes WHERE endpoint=$1 AND sessao_id=$2 AND atualizada_em=$3',[p.endpoint,p.sessao_id,p.atualizada_em]).catch(()=>{});
    return false;
   }
  }));
  return {tentativas:rows.length,aceitos:resultados.filter(Boolean).length};
 }
 function avisar(destino){
  if(!destino||!vapor)return;
  const p=disparar(destino.usuario,destino.tipo).catch(e=>{console.warn('Mesa Push indisponível:',e?.code??'erro');});
  // Na Vercel a tarefa fica viva após enviar a resposta da ação do jogador.
  try{agendar(p);}catch{/* O servidor local continua executando a promessa. */}
 }
 function rotas(app,asyncHandler){
  const autenticada=fn=>asyncHandler(async(req,res)=>{
   res.set('Cache-Control','private, no-store');
   const u=await atual(req);if(!u)return res.status(401).json({erro:'Entre na sua conta.'});
   return fn(req,res,u);
  });
  const recusar=(res)=>res.status(503).json({erro:'Notificações por aparelho só estão disponíveis no Mesa publicado.'});
  app.get(base+'/config',autenticada((req,res)=>res.json({chavePublica:vapor?.publicKey??null})));
  app.post(base+'/estado',autenticada(async(req,res,u)=>{
   const endpoint=endpointSeguro(req.body?.endpoint);
   if(!vapor||!endpoint)return res.json({ativo:false});
   const r=await query('SELECT 1 FROM public.mesa_push_inscricoes WHERE usuario_id=$1 AND sessao_id=$2 AND endpoint=$3',[u.id,req.sessionID,endpoint]);
   res.json({ativo:!!r.rowCount});
  }));
  app.post(base+'/ativar',autenticada(async(req,res,u)=>{
   if(!vapor)return recusar(res);
   const sub=inscricao(req.body);if(!sub)return res.status(400).json({erro:'Inscrição incompatível. Use Chrome, Firefox, Edge ou o Mesa instalado pelo Safari.'});
   const client=await pool.connect();
   try{
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended('mesa-push:'||$1::text,0))",[u.id]);
    await client.query('DELETE FROM public.mesa_push_inscricoes p USING public.sessoes s WHERE p.usuario_id=$1 AND p.sessao_id=s.sid AND s.expira_em<=$2',[u.id,Date.now()]);
    const r=await client.query(`INSERT INTO public.mesa_push_inscricoes(endpoint,usuario_id,sessao_id,p256dh,auth)
     SELECT $1,$2,s.sid,$4,$5 FROM public.sessoes s WHERE s.sid=$3 AND s.sessao->>'userId'=$2::bigint::text AND s.expira_em>$6
     AND ((SELECT count(*) FROM public.mesa_push_inscricoes WHERE usuario_id=$2)<8 OR EXISTS(SELECT 1 FROM public.mesa_push_inscricoes WHERE endpoint=$1 AND usuario_id=$2))
     ON CONFLICT(endpoint) DO UPDATE SET sessao_id=EXCLUDED.sessao_id,p256dh=EXCLUDED.p256dh,auth=EXCLUDED.auth,atualizada_em=now()
     WHERE mesa_push_inscricoes.usuario_id=EXCLUDED.usuario_id RETURNING 1`,[sub.endpoint,u.id,req.sessionID,sub.p256dh,sub.auth,Date.now()]);
    await client.query('COMMIT');
    if(!r.rowCount)return res.status(409).json({erro:'Não foi possível vincular este aparelho. Verifique sua sessão e o limite de oito aparelhos por conta.'});
    res.json({ativo:true});
   }catch(e){await client.query('ROLLBACK').catch(()=>{});throw e;}finally{client.release();}
  }));
  app.post(base+'/desativar',autenticada(async(req,res,u)=>{
   if(!vapor)return recusar(res);
   const endpoint=endpointSeguro(req.body?.endpoint);
   if(endpoint)await query('DELETE FROM public.mesa_push_inscricoes WHERE usuario_id=$1 AND endpoint=$2',[u.id,endpoint]);
   res.json({ativo:false});
  }));
  app.post(base+'/teste',autenticada(async(req,res,u)=>{
   if(!vapor)return recusar(res);
   const endpoint=endpointSeguro(req.body?.endpoint);
   if(!endpoint)return res.status(400).json({erro:'Ative as notificações neste aparelho primeiro.'});
   const r=await query('SELECT 1 FROM public.mesa_push_inscricoes WHERE usuario_id=$1 AND sessao_id=$2 AND endpoint=$3',[u.id,req.sessionID,endpoint]);
   if(!r.rowCount)return res.status(404).json({erro:'Ative as notificações neste aparelho primeiro.'});
   const envio=await disparar(u.id,'teste',endpoint);
   if(!envio.tentativas)return res.status(429).json({erro:'Aguarde alguns segundos antes de testar de novo.'});
   if(!envio.aceitos)return res.status(502).json({erro:'O navegador não aceitou o teste. Atualize a página e verifique a permissão.'});
   res.json({enviado:true});
  }));
 }
 return {avisar,rotas,disparar};
}
module.exports={criar,endpointSeguro,inscricao,credenciais,textos};
