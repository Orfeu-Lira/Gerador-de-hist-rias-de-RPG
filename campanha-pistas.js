'use strict';
const {podeAcessar}=require('./campanha-conversa');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const tipos=['pista','npc','local','objeto'];
const id=v=>typeof v==='string'&&UUID.test(v);
const txt=(v,n)=>typeof v==='string'&&v.length<=n&&!v.includes('\0')?v.trim():null;
const versao=v=>Number.isSafeInteger(v)&&v>=0&&v<Number.MAX_SAFE_INTEGER;
const erro=(status,msg)=>({status,dados:{erro:msg}});
const conflito=()=>erro(409,'Esta pista mudou desde que você abriu. Confira o quadro antes de salvar de novo.');
const negado=()=>erro(403,'Ação não permitida neste quadro.');
const dadosIniciais=()=>({revisao:0,publica:0,cartas:[]});
function validar(d){
 if(!d||!id(d.id))return null;
 const {acao,id:chave}=d;
 if(acao==='criar'||acao==='editar'){
  const titulo=txt(d.titulo,80),texto=txt(d.texto,500);
  if(!titulo||texto===null||!tipos.includes(d.tipo)||(acao==='editar'&&!versao(d.revisao)))return null;
  return {acao,id:chave,titulo,texto,tipo:d.tipo,revisao:d.revisao};
 }
 if(['revelar','resolver','reabrir','descartar'].includes(acao)&&versao(d.revisao))return {acao,id:chave,revisao:d.revisao};
 if(acao==='teoria'){
  const texto=txt(d.texto,300);
  if(!texto||!id(d.teoria)||(d.alvo!==null&&(!id(d.alvo)||d.alvo===chave)))return null;
  return {acao,id:chave,teoria:d.teoria,texto,alvo:d.alvo};
 }
 if(acao==='apagar-teoria'&&id(d.teoria))return {acao,id:chave,teoria:d.teoria};
 return null;
}
function estado(q,mestre,arquivada,u){
 const visiveis=q.cartas.filter(c=>mestre||c.estado!=='rascunho');
 return {revisao:mestre?q.revisao:q.publica,mestre,arquivada,cartas:visiveis.map(c=>({
  id:c.id,titulo:c.titulo,texto:c.texto,tipo:c.tipo,estado:c.estado,revisao:c.revisao,
  teorias:c.teorias.map(t=>({id:t.id,texto:t.texto,alvo:t.alvo,apelido:t.apelido,minha:t.autor===String(u)}))
 }))};
}
function operar(q,cmd,mestre,usuario,apelido){
 const cartas=q.cartas,idx=cartas.findIndex(c=>c.id===cmd.id),c=cartas[idx],autor=String(usuario);
 const mudar=(proximas,publica=false)=>({quadro:{revisao:q.revisao+1,publica:q.publica+Number(publica),cartas:proximas}});
 const trocar=novo=>mudar(cartas.map((item,i)=>i===idx?novo:item),novo.estado!=='rascunho');
 const teoria=['teoria','apagar-teoria'].includes(cmd.acao);
 if(!mestre&&!teoria)return negado();
 if(cmd.acao==='criar'){
  if(c)return c.titulo===cmd.titulo&&c.texto===cmd.texto&&c.tipo===cmd.tipo?{quadro:q}:conflito();
  if(cartas.length>=50)return erro(409,'Este quadro já tem 50 pistas. Descarte um rascunho para abrir espaço.');
  return mudar([{id:cmd.id,titulo:cmd.titulo,texto:cmd.texto,tipo:cmd.tipo,estado:'rascunho',revisao:0,teorias:[]},...cartas]);
 }
 if(!c||(!mestre&&c.estado==='rascunho'))return erro(404,'Pista indisponível.');
 if(teoria){
  if(c.estado==='rascunho')return erro(409,'Revele a pista antes de adicionar teorias.');
  const existente=c.teorias.find(t=>t.id===cmd.teoria);
  if(cmd.acao==='apagar-teoria'){
   if(!existente)return {quadro:q};
   if(existente.autor!==autor)return negado();
   return trocar({...c,teorias:c.teorias.filter(t=>t!==existente)});
  }
  if(existente)return existente.autor===autor&&existente.texto===cmd.texto&&existente.alvo===cmd.alvo?{quadro:q}:erro(409,'Identificador de teoria já usado.');
  if(c.teorias.length>=8)return erro(409,'Esta pista já tem oito teorias.');
  if(cmd.alvo&&!cartas.some(a=>a.id===cmd.alvo&&a.estado!=='rascunho'))return erro(404,'A pista vinculada não está disponível.');
  if(!apelido)return negado();
  return trocar({...c,teorias:[...c.teorias,{id:cmd.teoria,texto:cmd.texto,alvo:cmd.alvo,apelido,autor}]});
 }
 if(c.revisao!==cmd.revisao)return conflito();
 if(cmd.acao==='editar')return trocar({...c,titulo:cmd.titulo,texto:cmd.texto,tipo:cmd.tipo,revisao:c.revisao+1});
 if(cmd.acao==='descartar'&&c.estado==='rascunho')return mudar(cartas.filter(a=>a!==c));
 const transicoes={revelar:['rascunho','aberta'],resolver:['aberta','resolvida'],reabrir:['resolvida','aberta']};
 const passo=transicoes[cmd.acao];
 if(!passo||c.estado!==passo[0])return erro(409,'Esta ação não se aplica ao estado atual da pista.');
 return trocar({...c,estado:passo[1],revisao:c.revisao+1});
}
function rotas(comCampanha){
 const permitir=(s,b)=>podeAcessar(s,b)&&s.modo_mestre==='humano';
 const lerQuadro=async(client,s)=>{
  const r=await client.query('SELECT dados FROM public.mesa_campanha_quadro_pistas WHERE campanha_id=$1',[s.id]);
  return r.rows[0]?.dados??dadosIniciais();
 };
 return {
  ler:(req,res)=>comCampanha(req,res,async(client,s,u,bloqueado)=>{
   res.set('Cache-Control','private, no-store');
   if(!permitir(s,bloqueado))return negado();
   return {dados:estado(await lerQuadro(client,s),s.minha===true,s.encerrada,u.id)};
  }),
  escrever:(req,res)=>{
   const cmd=validar(req.body);if(!cmd)return res.status(400).json({erro:'Confira os campos e os limites do quadro.'});
   return comCampanha(req,res,async(client,s,u,bloqueado)=>{
    res.set('Cache-Control','private, no-store');
    if(!permitir(s,bloqueado))return negado();
    if(s.encerrada)return erro(409,'Esta mesa está arquivada. O quadro é só para leitura.');
    const q=await lerQuadro(client,s);
    const apelido=cmd.acao==='teoria'?(await client.query('SELECT apelido FROM public.mesa_perfis WHERE usuario_id=$1',[u.id])).rows[0]?.apelido:null;
    const r=operar(q,cmd,s.minha===true,u.id,apelido);
    if(!r.quadro)return r;
    if(r.quadro!==q)await client.query(`INSERT INTO public.mesa_campanha_quadro_pistas(campanha_id,dados) VALUES($1,$2::jsonb)
      ON CONFLICT(campanha_id) DO UPDATE SET dados=EXCLUDED.dados`,[s.id,JSON.stringify(r.quadro)]);
    return {dados:estado(r.quadro,s.minha===true,false,u.id)};
   });
  }
 };
}
module.exports={dadosIniciais,validar,estado,operar,rotas};
