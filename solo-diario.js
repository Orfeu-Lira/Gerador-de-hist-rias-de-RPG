'use strict';
const {randomUUID}=require('node:crypto');
const limites={notas:3000,objetivos:24,objeto:120,cenas:60};
const idValido=id=>typeof id==='string'&&/^[a-f0-9-]{36}$/i.test(id);
const cenaValida=n=>Number.isInteger(n)&&n>=0&&n<=300;
const notaRev=n=>Number.isSafeInteger(n)&&n>=0;
function estado(raw){
 return {
  notas:typeof raw?.notas==='string'?raw.notas.slice(0,limites.notas):'',
  revisaoNotas:notaRev(raw?.revisaoNotas)?raw.revisaoNotas:0,
  objetivos:(Array.isArray(raw?.objetivos)?raw.objetivos:[]).filter(x=>idValido(x?.id)&&typeof x.texto==='string'&&x.texto.length<=limites.objeto).slice(0,limites.objetivos).map(x=>({id:x.id,texto:x.texto,feito:x.feito===true})),
  cenas:[...new Set((Array.isArray(raw?.cenas)?raw.cenas:[]).filter(cenaValida))].slice(0,limites.cenas)
 };
}
function falhar(status,message,codigo,diario){throw Object.assign(Error(message),{status,codigo,diario});}
function validar(p){
 if(!p||typeof p!=='object')falhar(400,'Informe uma alteração do diário.');
 switch(p.tipo){
  case 'notas':
   if(typeof p.texto==='string'&&p.texto.length<=limites.notas&&notaRev(p.revisao))return {tipo:p.tipo,texto:p.texto,revisao:p.revisao};
   break;
  case 'objetivo-novo':{
   const texto=typeof p.texto==='string'?p.texto.trim():'';
   if(texto&&texto.length<=limites.objeto)return {tipo:p.tipo,texto};
   break;
  }
  case 'objetivo-marcar':
   if(idValido(p.id)&&typeof p.feito==='boolean')return {tipo:p.tipo,id:p.id,feito:p.feito};
   break;
  case 'objetivo-remover':
   if(idValido(p.id))return {tipo:p.tipo,id:p.id};
   break;
  case 'cena':
   if(cenaValida(p.numero)&&typeof p.salvar==='boolean')return {tipo:p.tipo,numero:p.numero,salvar:p.salvar};
 }
 falhar(400,'Alteração inválida ou longa demais para o diário.');
}
function aplicar(raw,entrada){
 const d=estado(raw),op=validar(entrada);
 switch(op.tipo){
  case 'notas':
   if(op.texto===d.notas)break;
   if(op.revisao!==d.revisaoNotas)falhar(409,'As notas mudaram em outro lugar. Seu rascunho foi mantido.','notas_conflito',d);
   d.notas=op.texto;d.revisaoNotas++;break;
  case 'objetivo-novo':
   if(d.objetivos.some(o=>o.texto===op.texto))break;
   if(d.objetivos.length>=limites.objetivos)falhar(409,'O diário já tem 24 objetivos. Remova um antes de adicionar outro.');
   d.objetivos.push({id:randomUUID(),texto:op.texto,feito:false});break;
  case 'objetivo-marcar':{
   const o=d.objetivos.find(o=>o.id===op.id);
   if(!o)falhar(409,'Este objetivo já foi removido.','diario_atualizado',d);
   o.feito=op.feito;break;
  }
  case 'objetivo-remover':d.objetivos=d.objetivos.filter(o=>o.id!==op.id);break;
  case 'cena':
   if(op.salvar&&!d.cenas.includes(op.numero)){
    if(d.cenas.length>=limites.cenas)falhar(409,'O diário já tem 60 cenas favoritas. Desmarque uma antes de adicionar outra.');
    d.cenas.push(op.numero);
   }else if(!op.salvar)d.cenas=d.cenas.filter(n=>n!==op.numero);
   break;
 }
 return d;
}
const gravarSql="UPDATE public.mesa_solo_campanhas SET recursos=jsonb_set(recursos,'{diario}',$3::jsonb,true) WHERE id=$1 AND usuario_id=$2";
// A narração pode começar antes da edição do diário. Preserve a cópia atual
// da coluna ao confirmar o turno, sem usar o diário no contexto enviado à IA.
const gravarTurnoSql=`UPDATE public.mesa_solo_campanhas
 SET recursos=($2::jsonb-'diario') || CASE WHEN recursos ? 'diario' THEN jsonb_build_object('diario',recursos->'diario') ELSE '{}'::jsonb END
 WHERE id=$1`;
module.exports={estado,validar,aplicar,gravarSql,gravarTurnoSql};
