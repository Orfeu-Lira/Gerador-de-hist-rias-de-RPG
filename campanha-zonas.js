'use strict';
const {podeAcessar}=require('./campanha-conversa');
const uid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x);
const texto=(x,n)=>typeof x==='string'&&x.length<=n&&!x.includes('\0')?x.trim():'';
const negado=()=>erro(403,'Esta ação não está disponível para você.');
const erro=(status,msg)=>({status,dados:{erro:msg}});
const inicial=()=>({zonas:[],pecas:[],posicoes:{}});
const tipos=['npc','objeto'];
const climas=['limpo','chuva','neblina','neve','tempestade'];
const luzes=['dia','crepusculo','noite','tochas','escuridao'];
const ambiente=z=>({clima:climas.includes(z.clima)?z.clima:'limpo',luz:luzes.includes(z.luz)?z.luz:'dia',oculta:z.oculta===true});
const ocultacaoValida=d=>d.oculta===undefined||typeof d.oculta==='boolean';
const acha=(lista,id)=>lista.find(x=>x.id===id);

function validar(d){
 if(!d||typeof d!=='object')return null;
 const {acao,id}=d;
 if(acao==='mover'){
  if(d.zona!==null&&!uid(d.zona))return null;
  if(d.especie==='peca'&&uid(id))return {acao,id,especie:d.especie,zona:d.zona};
  if(d.especie==='jogador'&&typeof id==='string'&&/^[\p{L}\p{N}_]{3,24}$/u.test(id))return {acao,id,especie:d.especie,zona:d.zona};
  return null;
 }
 if(!uid(id))return null;
 if(['nova-zona','renomear-zona'].includes(acao)){
  const nome=texto(d.nome,45);
  if(!nome||!ocultacaoValida(d))return null;
  // Criação em sigilo evita publicar o nome da zona antes de ocultá-la.
  return {acao,id,nome,...(acao==='nova-zona'&&d.oculta===true?{oculta:true}:{})};
 }
 if(acao==='nova-peca'){
  const nome=texto(d.nome,55);
  if(!nome||!tipos.includes(d.tipo)||!ocultacaoValida(d))return null;
  return {acao,id,nome,tipo:d.tipo,...(d.oculta===true?{oculta:true}:{})};
 }
 if(acao==='config-zona'){
  if(!climas.includes(d.clima)||!luzes.includes(d.luz)||typeof d.oculta!=='boolean')return null;
  return {acao,id,clima:d.clima,luz:d.luz,oculta:d.oculta};
 }
 if(acao==='visibilidade-peca'){
  return typeof d.oculta==='boolean'?{acao,id,oculta:d.oculta}:null;
 }
 return ['tirar-zona','tirar-peca'].includes(acao)?{acao,id}:null;
}
function operar(q,d,membros,mestre,u){
 const {zonas,pecas,posicoes}=q, zona=acha(zonas,d.id), peca=acha(pecas,d.id);
 if(!mestre&&d.acao!=='mover')return negado();
 const concluir=(mudancas)=>({mapa:{...q,posicoes:Object.fromEntries(membros.flatMap(m=>posicoes[m.usuario_id]?[ [String(m.usuario_id),posicoes[m.usuario_id]] ]:[])),...mudancas}});
 switch(d.acao){
 case 'mover':{
  if(d.especie==='peca'&&!mestre)return negado();
  const membro=d.especie==='jogador'&&membros.find(m=>m.apelido===d.id);
  if(d.especie==='jogador'&&(!membro||(!mestre&&String(membro.usuario_id)!==String(u))))return negado();
  const destino=d.zona!==null?acha(zonas,d.zona):null;
  // Zonas encobertas respondem como inexistentes para jogadores.
  if(d.zona!==null&&(!destino||(!mestre&&destino.oculta===true)))return erro(404,'Esse local não existe mais no mapa.');
  if(d.especie==='jogador'&&destino?.oculta===true)return erro(409,'Revele a zona antes de mover um jogador para lá.');
  if(d.especie==='peca'){
   if(!peca)return erro(404,'Peça indisponível.');
   return peca.zona===d.zona?{mapa:q}:concluir({pecas:pecas.map(p=>p===peca?{...p,zona:d.zona}:p)});
  }
  const k=String(membro.usuario_id);
  if((posicoes[k]||null)===d.zona)return {mapa:q};
  const novos=Object.fromEntries(membros.flatMap(m=>posicoes[m.usuario_id]?[ [String(m.usuario_id),posicoes[m.usuario_id]] ]:[]));
  if(d.zona)novos[k]=d.zona;else delete novos[k];
  return concluir({posicoes:novos});
 }
 case 'nova-zona':
 case 'renomear-zona':{
  if(d.acao==='nova-zona'&&zona)return zona.nome===d.nome?{mapa:q}:erro(409,'Identificador de local já usado.');
  if(zonas.some(z=>z.id!==d.id&&z.nome.toLocaleLowerCase('pt-BR')===d.nome.toLocaleLowerCase('pt-BR')))return erro(409,'Já existe um local com esse nome.');
  if(d.acao==='renomear-zona'){
   if(!zona)return erro(404,'Local indisponível.');
   return concluir({zonas:zonas.map(z=>z===zona?{...z,nome:d.nome}:z)});
  }
  if(zonas.length>=8)return erro(409,'O mapa comporta até oito locais.');
  return concluir({zonas:[...zonas,{id:d.id,nome:d.nome,...(d.oculta===true?{oculta:true}:{})}]});
 }
 case 'config-zona':{
  if(!zona)return erro(404,'Local indisponível.');
  if(d.oculta&&membros.some(m=>posicoes[m.usuario_id]===zona.id))return erro(409,'Mova os personagens para fora antes de ocultar esta zona.');
  const antes=ambiente(zona);
  if(antes.clima===d.clima&&antes.luz===d.luz&&antes.oculta===d.oculta)return {mapa:q};
  return concluir({zonas:zonas.map(z=>z===zona?{...z,clima:d.clima,luz:d.luz,oculta:d.oculta}:z)});
 }
 case 'visibilidade-peca':{
  if(!peca)return erro(404,'Peça indisponível.');
  if((peca.oculta===true)===d.oculta)return {mapa:q};
  return concluir({pecas:pecas.map(p=>p===peca?{...p,oculta:d.oculta}:p)});
 }
 case 'tirar-zona':{
  if(!zona)return {mapa:q};
  if(pecas.some(p=>p.zona===zona.id)||membros.some(m=>posicoes[m.usuario_id]===zona.id))return erro(409,'Mova as peças para outro local antes de remover esta zona.');
  return concluir({zonas:zonas.filter(z=>z!==zona)});
 }
 case 'nova-peca':
  if(peca)return peca.nome===d.nome&&peca.tipo===d.tipo?{mapa:q}:erro(409,'Identificador de peça já usado.');
  if(pecas.length>=20)return erro(409,'O mapa comporta até vinte NPCs ou objetos.');
  return concluir({pecas:[...pecas,{id:d.id,nome:d.nome,tipo:d.tipo,zona:null,...(d.oculta===true?{oculta:true}:{})}]});
 case 'tirar-peca':
  return peca?concluir({pecas:pecas.filter(p=>p!==peca)}):{mapa:q};
 default:return erro(400,'Ação inválida.');
 }
}
function estado(q,membros,mestre,arquivada,u){
 const visiveis=q.zonas.filter(z=>mestre||z.oculta!==true);
 const zona=id=>acha(visiveis,id)?id:null;
 // Uma peça não reaparece na reserva se estiver dentro de uma zona oculta.
 const naNevoa=id=>acha(q.zonas,id)?.oculta===true;
 const jogadores=membros.filter(m=>mestre||!naNevoa(q.posicoes[m.usuario_id])).map(m=>{
  const minha=String(m.usuario_id)===String(u);
  return {especie:'jogador',id:m.apelido,nome:m.nome||m.apelido,
   apelido:m.apelido,minha,tipo:'personagem',zona:zona(q.posicoes[m.usuario_id])};
 });
 return {mestre,arquivada,zonas:visiveis.map(z=>({id:z.id,nome:z.nome,...ambiente(z)})),
  pecas:[...jogadores,...q.pecas.filter(p=>mestre||(p.oculta!==true&&!naNevoa(p.zona)))
   .map(p=>({especie:'peca',id:p.id,nome:p.nome,tipo:p.tipo,zona:zona(p.zona),...(mestre?{oculta:p.oculta===true}:{})}))]};
}
function rotas(comCampanha){
 function executar(req,res,d){
  return comCampanha(req,res,async(client,s,u,b)=>{
   res.set('Cache-Control','private, no-store');
   if(!podeAcessar(s,b)||s.modo_mestre!=='humano')return negado();
   if(d&&s.encerrada)return erro(409,'Mesa arquivada: mapa disponível somente para leitura.');
   const q=(await client.query('SELECT dados FROM public.mesa_campanha_mapa_zonas WHERE campanha_id=$1',[s.id])).rows[0]?.dados??inicial();
   const membros=(await client.query(`SELECT m.usuario_id, p.apelido, CASE WHEN m.compartilhar_ficha THEN f.nome ELSE NULL END AS nome
    FROM public.mesa_campanha_membros m JOIN public.mesa_perfis p ON p.usuario_id=m.usuario_id
    LEFT JOIN public.personagens_dnd f ON f.id=m.personagem_id AND f.usuario_id=m.usuario_id
    WHERE m.campanha_id=$1 AND m.estado='ativo' ORDER BY p.apelido`,[s.id])).rows;
   if(!d)return {dados:estado(q,membros,s.minha===true,s.encerrada,u.id)};
   const r=operar(q,d,membros,s.minha===true,u.id);
   if(!r.mapa)return r;
   if(r.mapa!==q)await client.query(`INSERT INTO public.mesa_campanha_mapa_zonas(campanha_id,dados) VALUES($1,$2::jsonb)
    ON CONFLICT(campanha_id) DO UPDATE SET dados=EXCLUDED.dados`,[s.id,JSON.stringify(r.mapa)]);
   return {dados:estado(r.mapa,membros,s.minha===true,false,u.id)};
  });
 }
 return {
  ler:(req,res)=>executar(req,res,null),
  escrever:(req,res)=>{
   const d=validar(req.body);if(!d)return res.status(400).json({erro:'Confira os dados e limites do mapa.'});
   return executar(req,res,d);
  }
 };
}
module.exports={inicial,validar,operar,estado,rotas};
