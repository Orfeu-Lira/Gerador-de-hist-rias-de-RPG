'use strict';
const {validarAvatar}=require('./avatar');
const MODELO='gpt-image-2.6-flare';
const LIMITE_DIARIO=2;
const MAX_RESPOSTA=550000;
const ESTILOS={ilustrado:'ilustração de livro de RPG',cinematico:'arte cinematográfica digital',tinta:'desenho em tinta com sombreado'};
function habilitado(u,env=process.env){
 return env.MESA_RETRATO_IA_ATIVO==='true'&&u?.papel==='admin'&&/^[1-9]\d*$/.test(env.MESA_RETRATO_IA_ADMIN_ID||'')
 &&String(u.id)===env.MESA_RETRATO_IA_ADMIN_ID&&Boolean(env.MESA_RETRATO_IA_OPENAI_KEY?.trim());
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
module.exports={MODELO,LIMITE_DIARIO,habilitado,promptRetrato,reservar,gerar};
