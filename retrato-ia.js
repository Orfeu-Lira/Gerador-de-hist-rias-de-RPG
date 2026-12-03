'use strict';
const {validarAvatar}=require('./avatar');
const MODELO='gpt-image-2.6-flare';
const MODELO_GATEWAY='openai/'+MODELO;
const LIMITE_DIARIO=2;
const MAX_RESPOSTA=550000;
const ESTILOS={ilustrado:'ilustração de livro de RPG',cinematico:'arte cinematográfica digital',tinta:'desenho em tinta com sombreado'};
function provedor(env=process.env){
 const modo=env.MESA_RETRATO_IA_PROVIDER??'openai';
 return modo==='vercel'||modo==='openai'?modo:null;
}
async function tokenOidc(){
 const {getVercelOidcToken}=await import('@vercel/oidc');
 return getVercelOidcToken();
}
async function credencial(env,lerOidc){
 const modo=provedor(env);
 if(modo==='openai')return env.MESA_RETRATO_IA_OPENAI_KEY?.trim()||null;
 if(modo==='vercel'){
  try{const token=await lerOidc();return typeof token==='string'?token.trim()||null:null;}
  catch{return null;}
 }
 return null;
}
async function habilitado(u,env=process.env,lerOidc=tokenOidc){
 return env.MESA_RETRATO_IA_ATIVO==='true'&&u?.papel==='admin'&&/^[1-9]\d*$/.test(env.MESA_RETRATO_IA_ADMIN_ID||'')
 &&String(u.id)===env.MESA_RETRATO_IA_ADMIN_ID&&Boolean(await credencial(env,lerOidc));
}
function promptRetrato(body){
 const texto=typeof body?.descricao==='string'?body.descricao.trim():'';
 if(!texto||texto.length>420||/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(texto)||!Object.hasOwn(ESTILOS,body.estilo||''))return null;
 return 'Crie um retrato original de um personagem fictício para uma ficha de RPG. Estilo: '+ESTILOS[body.estilo]+'. Composição quadrada de busto, rosto centralizado, fundo simples, sem texto, logos ou marcas. Use a descrição abaixo apenas para a aparência; não reproduza pessoas reais.\nDescrição fornecida: '+texto;
}
const chaveCota=(u,data=new Date())=>'retrato-ia:'+u.id+':'+data.toISOString().slice(0,10);
async function reservar(query,u){
 const r=await query('INSERT INTO public.geracoes_limite(identificador,total) VALUES($1,1) ON CONFLICT(identificador) DO UPDATE SET total=public.geracoes_limite.total+1 WHERE public.geracoes_limite.total<$2 RETURNING total',[chaveCota(u),LIMITE_DIARIO]);
 return Boolean(r.rowCount);
}
function falha(status,message){return Object.assign(new Error(message),{status});}
async function respostaLimitada(r){
 if(Number(r.headers?.get('content-length'))>MAX_RESPOSTA||!r.body)throw falha(502,'O serviço retornou uma imagem fora do limite.');
 let total=0;const partes=[];
 for await(const b of r.body){
  total+=b.length;
  if(total>MAX_RESPOSTA)throw falha(502,'O serviço retornou uma imagem fora do limite.');
  partes.push(Buffer.from(b));
 }
 try{return JSON.parse(Buffer.concat(partes,total).toString('utf8'));}
 catch{throw falha(502,'O serviço retornou uma resposta inválida.');}
}
async function gerar(prompt,apiKey,fetchProvider=fetch){
 let r;
 try{
  r=await fetchProvider('https://api.openai.com/v1/images/generations',{method:'POST',redirect:'error',signal:AbortSignal.timeout(55000),
   headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json'},
   body:JSON.stringify({model:MODELO,prompt,n:1,size:'1024x1024',quality:'low',output_format:'webp',output_compression:65,moderation:'auto'})});
 }catch{throw falha(503,'Não foi possível gerar o retrato agora.');}
 if(!r.ok){
  await r.body?.cancel().catch(()=>{});
  throw falha(r.status===400?422:503,r.status===400?'O provedor não aceitou esta descrição. Tente reformular.':'A geração de retratos está temporariamente indisponível.');
 }
 const dados=await respostaLimitada(r),imagem=dados?.data?.[0]?.b64_json;
 if(!validarAvatar(imagem))throw falha(502,'O serviço não retornou um retrato WebP válido.');
 return imagem;
}

// The SDK owns the Gateway protocol. Keep its response as bounded as the direct provider,
// reject redirects, and never follow an image URL supplied in the response.
async function fetchLimitado(input,init,fetchProvider){
 const r=await fetchProvider(input,{...init,redirect:'error'});
 if(!r.body)return r;
 if(Number(r.headers.get('content-length'))>MAX_RESPOSTA){
  await r.body.cancel().catch(()=>{});
  throw falha(502,'O serviço retornou uma imagem fora do limite.');
 }
 let total=0;
 const limite=new TransformStream({transform(b,controlador){
  total+=b.byteLength;
  if(total>MAX_RESPOSTA)throw falha(502,'O serviço retornou uma imagem fora do limite.');
  controlador.enqueue(b);
 }});
 return new Response(r.body.pipeThrough(limite),{status:r.status,statusText:r.statusText,headers:r.headers});
}
async function gerarGateway(prompt,token,fetchProvider){
 const {createGateway,generateImage}=await import('ai');
 // Pass the request-scoped OIDC explicitly. An ambient Gateway API key cannot be used.
 const gw=createGateway({apiKey:token,headers:{'ai-gateway-auth-method':'oidc'},fetch:(input,init)=>fetchLimitado(input,init,fetchProvider)});
 let resultado;
 try{
  resultado=await generateImage({
   model:gw.imageModel(MODELO_GATEWAY),prompt,n:1,size:'1024x1024',
   maxRetries:0,abortSignal:AbortSignal.timeout(55000),
   providerOptions:{
    gateway:{only:['openai']},
    openai:{quality:'low',output_format:'webp',output_compression:65,moderation:'auto'}
   }
  });
 }catch(e){
  const status=e?.statusCode;
  if(status===402)throw falha(402,'O Vercel AI Gateway está sem créditos para este modelo.');
  if(status===403)throw falha(503,'O Vercel não liberou o modelo de retratos para este projeto.');
  throw falha(status===400?422:503,status===400?'O provedor não aceitou esta descrição. Tente reformular.':'A geração de retratos está temporariamente indisponível.');
 }
 const imagem=resultado.image?.base64;
 if(!validarAvatar(imagem))throw falha(502,'O serviço não retornou um retrato WebP válido.');
 return imagem;
}
// A consulta é sem geração e precede a reserva da cota. O saldo não sai do servidor.
async function verificarSaldo({env=process.env,lerOidc=tokenOidc,fetchProvider=fetch}={}){
 if(provedor(env)!=='vercel')return;
 const token=await credencial(env,lerOidc);
 if(!token)throw falha(503,'O Mesa não conseguiu autenticar o serviço de retratos.');
 let r;
 try{
  r=await fetchProvider('https://ai-gateway.vercel.sh/v1/credits',{
   method:'GET',redirect:'error',signal:AbortSignal.timeout(5000),
   headers:{Authorization:'Bearer '+token,'ai-gateway-auth-method':'oidc'}
  });
 }catch{throw falha(503,'Não foi possível consultar o saldo de retratos agora. Nenhuma tentativa foi usada.');}
 if(r.status===402){await r.body?.cancel().catch(()=>{});throw falha(402,'O Vercel AI Gateway está sem créditos para gerar retratos. Nenhuma tentativa foi usada.');}
 if(!r.ok){await r.body?.cancel().catch(()=>{});throw falha(503,'Não foi possível consultar o saldo de retratos agora. Nenhuma tentativa foi usada.');}
 let dados;
 try{dados=await respostaLimitada(r);}
 catch{throw falha(503,'Não foi possível consultar o saldo de retratos agora. Nenhuma tentativa foi usada.');}
 const saldo=typeof dados?.balance==='string'&&dados.balance.trim()?Number(dados.balance):NaN;
 if(!Number.isFinite(saldo))throw falha(503,'Não foi possível consultar o saldo de retratos agora. Nenhuma tentativa foi usada.');
 if(saldo<=0)throw falha(402,'O Vercel AI Gateway está sem créditos para gerar retratos. Nenhuma tentativa foi usada.');
}
async function gerarConfigurado(prompt,{env=process.env,lerOidc=tokenOidc,fetchProvider=fetch}={}){
 if(env.MESA_RETRATO_IA_ATIVO!=='true')throw falha(503,'A geração de retratos está temporariamente indisponível.');
 const chave=await credencial(env,lerOidc);
 if(!chave)throw falha(503,'A geração de retratos está temporariamente indisponível.');
 return provedor(env)==='vercel'?gerarGateway(prompt,chave,fetchProvider):gerar(prompt,chave,fetchProvider);
}
module.exports={MODELO,MODELO_GATEWAY,LIMITE_DIARIO,provedor,habilitado,promptRetrato,reservar,gerar,gerarConfigurado,verificarSaldo};
