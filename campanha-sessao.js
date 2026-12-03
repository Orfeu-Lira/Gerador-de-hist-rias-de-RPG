'use strict';

const {podeAcessar}=require('./campanha-conversa');
const artes=new Set(['','cripta','floresta','orbita']);
const trilhas=new Set(['','floresta','taverna','misterio','epico','tensao','terror','futuro']);
const campos={cena:{titulo:80,texto:450},resumo:{decisoes:500,pistas:500,pendencias:500}};
const texto=(v,n)=>typeof v==='string'&&v.length<=n&&!v.includes('\0');
const idValido=t=>Object.hasOwn(campos,t);

function conteudo(tipo,d){
 if(!d||typeof d!=='object'||Array.isArray(d))return null;
 const valores={};
 for(const [k,n] of Object.entries(campos[tipo])){
  if(!texto(d[k],n))return null;
  valores[k]=d[k].trim();
 }
 if(tipo==='cena'){
  if(!valores.titulo||!artes.has(d.arte)||!trilhas.has(d.trilha))return null;
  return {...valores,arte:d.arte,trilha:d.trilha};
 }
 return Object.values(valores).some(Boolean)?valores:null;
}
function secao(tipo,e){
 return {revisao:Number.isSafeInteger(e?.revisao)&&e.revisao>=0?e.revisao:0,
  conteudo:conteudo(tipo,e?.conteudo)};
}
function estado(s){
 return {cena:secao('cena',s?.sessao_compartilhada?.cena),resumo:secao('resumo',s?.sessao_compartilhada?.resumo)};
}
function validar(tipo,d){
 if(!idValido(tipo)||!Number.isSafeInteger(d?.revisao)||d.revisao<0||d.revisao===Number.MAX_SAFE_INTEGER)return null;
 const c=conteudo(tipo,d.conteudo);
 return c||d.conteudo===null?{revisao:d.revisao,conteudo:c}:null;
}

function rota(comCampanha){
 return (req,res)=>{
  const tipo=req.params.tipo;
  const d=validar(tipo,req.body);
  if(!d)return res.status(400).json({erro:'Confira os campos e os limites da sessão.'});
  return comCampanha(req,res,async(client,s,_u,bloqueado)=>{
   res.set('Cache-Control','private, no-store');
   if(!podeAcessar(s,bloqueado)||s.minha!==true||s.modo_mestre!=='humano')
    return {status:403,dados:{erro:'Só o mestre humano pode publicar cenas e resumos nesta mesa.'}};
   if(s.encerrada)return {status:409,dados:{erro:'Mesa arquivada. Cenas e resumo estão disponíveis só para leitura.'}};
   const anterior=estado(s);
   if(anterior[tipo].revisao!==d.revisao)
    return {status:409,dados:{erro:'Mudou em outra aba. Copie seu rascunho antes de carregar a versão publicada.'}};
   const proximo={...anterior,[tipo]:{...d,revisao:d.revisao+1}};
   await client.query('UPDATE public.mesa_campanhas_online SET sessao_compartilhada=$2::jsonb WHERE id=$1',[s.id,JSON.stringify(proximo)]);
   return {dados:proximo};
  });
 };
}
module.exports={estado,validar,rota};
