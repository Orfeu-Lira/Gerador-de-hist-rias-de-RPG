'use strict';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const inteiro = (n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
const texto = (t,max)=>typeof t==='string'&&t.length<=max&&!t.includes('\0');

function podeVer(s,bloqueado){
 return s.estado==='ativo'&&s.minha===true&&s.modo_mestre==='humano'&&!bloqueado;
}
function estado(s){
 const p=s?.painel_mestre;
 return {revisao:p?.revisao??0,notas:p?.notas??'',encontro:p?.encontro??{rodada:1,atual:null,combatentes:[]}};
}
function validar(d){
 if(!inteiro(d?.revisao,0,Number.MAX_SAFE_INTEGER-1)||!texto(d.notas,5000))return null;
 const e=d.encontro;
 if(!e||!inteiro(e.rodada,1,10000)||!Array.isArray(e.combatentes)||e.combatentes.length>24)return null;
 const ids=new Set(),combatentes=[];
 for(const c of e.combatentes){
  if(!c||typeof c.id!=='string'||!UUID.test(c.id)||ids.has(c.id)||!texto(c.nome,70)||!c.nome.trim()
    ||!inteiro(c.iniciativa,-99,999)||!(c.pv===null||inteiro(c.pv,0,99999))||!texto(c.condicoes,100))return null;
  ids.add(c.id);combatentes.push({id:c.id,nome:c.nome.trim(),iniciativa:c.iniciativa,pv:c.pv,condicoes:c.condicoes.trim()});
 }
 if(e.atual!==null&&!ids.has(e.atual))return null;
 return {revisao:d.revisao,notas:d.notas,encontro:{rodada:e.rodada,atual:e.atual,combatentes}};
}
function rotas(comCampanha){
 const indisponivel={status:403,dados:{erro:'Painel disponível só ao mestre humano desta campanha.'}};
 return {
  ler:(req,res)=>comCampanha(req,res,async(_client,s,_u,bloqueado)=>{
   if(!podeVer(s,bloqueado))return indisponivel;
   res.set('Cache-Control','private, no-store');return {dados:estado(s)};
  }),
  editar:(req,res)=>{
   const p=validar(req.body);
   if(!p)return res.status(400).json({erro:'Painel inválido. Confira os campos e limites.'});
   return comCampanha(req,res,async(client,s,_u,bloqueado)=>{
    if(!podeVer(s,bloqueado))return indisponivel;
    res.set('Cache-Control','private, no-store');
    if(s.encerrada)return {status:409,dados:{erro:'Esta mesa está arquivada. O painel é somente para leitura.'}};
    if(estado(s).revisao!==p.revisao)return {status:409,dados:{codigo:'painel_conflito',erro:'Este painel foi alterado em outra aba. Copie o que quiser preservar antes de recarregar a versão salva.'}};
    const novo={...p,revisao:p.revisao+1};
    await client.query('UPDATE public.mesa_campanhas_online SET painel_mestre=$2::jsonb WHERE id=$1',[s.id,JSON.stringify(novo)]);
    return {dados:novo};
   });
  }
 };
}
module.exports={validar,estado,podeVer,rotas};
