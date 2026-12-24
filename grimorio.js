'use strict';
const evolucao=require('./evolucao-nivel');
const regras=require('./public/mesa-5e');
const magias=regras.catalogo.magias;
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
const aliases={'m-magic-missile':['misseis magicos','missil magico','dardos magicos'],'m-mage-armor':['armadura arcana','armadura de mago'],'m-shield':['escudo arcano','escudo'],'m-sleep':['sono'],'m-fireball':['bola de fogo'],'m-burning-hands':['maos flamejantes'],'m-feather-fall':['queda suave'],'m-detect-magic':['detectar magia','deteccao de magia'],'m-misty-step':['passo nebuloso'],'m-counterspell':['contramagica','contra magia'],'m-invisibility':['invisibilidade'],'m-thunderwave':['onda trovejante'],'m-fly':['voo','voar'],'m-lightning-bolt':['relampago']};
function identificar(nome){const n=norm(nome);return magias.find(m=>norm(m.nome)===n||aliases[m.id]?.includes(n));}
function estado(p,c,nivel,modo){
 const classe=p?.dados?.classe,prog=regras.progressao(classe,nivel),es=regras.espacos(classe,nivel);
 if(p?.dados?.edicao!=='2024'||!es||!prog)return null;
 const max=es.max,mapa=new Map(),g=c?.grimorio||{},mago=classe==='Mago';
 const add=m=>{if(m&&m.classes.includes(classe)&&m.circulo<=max.length&&(m.circulo>0||prog.truques))mapa.set(m.id,m);};
 if(!mago){for(const m of magias)add(m);}else{
  for(const m of magias)if(m.circulo===0)add(m);
  for(const r of p.aquisicoes_rpg?.evolucaoNivel||[])if(r.regra==='dnd'&&r.classe===classe&&r.nivel<=nivel)for(const x of r.escolhas||[])add(magias.find(m=>m.id===x.id));
  for(const h of p.aquisicoes_rpg?.habilidades||[])if(h.tipo==='Magia'&&h.grimorioRetro===true)add(identificar(h.nome));
  for(const h of p.dados?.habilidades||[])if(h.tipo==='Magia'&&h.treinavel!==false&&!String(h.descricao||'').startsWith('Ideia narrativa para discutir com o mestre;'))add(identificar(h.nome));
 }
 const conhecidas=[...mapa.values()].sort((a,b)=>a.circulo-b.circulo||a.nome.localeCompare(b.nome));
 // Legacy Wizard sheets retain their learned-spell workflow. Cantrips are listed separately
 // so they never count against the prepared-circle limit.
 const truques=conhecidas.filter(m=>m.circulo===0),feitiços=conhecidas.filter(m=>m.circulo>0);
 const ids=[...new Set(Array.isArray(g.preparadas)?g.preparadas.filter(id=>mapa.has(id)):[])];
 const preparadas=ids.filter(id=>mapa.get(id).circulo>0).slice(0,prog.preparadas);
 preparadas.push(...ids.filter(id=>mapa.get(id).circulo===0).slice(0,prog.truques));
 const gastos=max.map((m,i)=>Math.min(m,Math.max(0,Number.isInteger(g.gastos?.[i])?g.gastos[i]:0)));
 let permissao=['livre','uma','fechada'].includes(g.permissao)?g.permissao:'livre';
 if(Number.isInteger(g.nivel)&&nivel>g.nivel&&['Bardo','Feiticeiro','Bruxo','Patrulheiro','Paladino'].includes(classe))permissao='uma';
 return {classe,conhecidas:feitiços,truques,limiteTruques:prog.truques,preparadas,limite:prog.preparadas,max,gastos,tipo:es.tipo,modo,permissao,nivel};
}
function falha(msg){const e=Error(msg);e.status=409;throw e;}
function preparar(g,ids){
 const todos=g?[...g.conhecidas,...g.truques]:[],porId=new Map(todos.map(m=>[m.id,m]));
 if(!g||!Array.isArray(ids)||ids.some(id=>typeof id!=='string'||!porId.has(id))||new Set(ids).size!==ids.length)falha('Escolha somente magias elegíveis da classe.');
 const fe=ids.filter(id=>porId.get(id).circulo>0),tr=ids.filter(id=>porId.get(id).circulo===0);
 if(fe.length!==Math.min(g.limite,g.conhecidas.length)||tr.length>g.limiteTruques)falha('Complete a lista de feitiços dentro dos limites de preparação e truques.');
 const removidas=g.preparadas.filter(id=>!ids.includes(id)),adicionadas=ids.filter(id=>!g.preparadas.includes(id));
 if(g.permissao==='fechada'&&(removidas.length||!adicionadas.length))falha('Trocas exigem o descanso ou a evolução previstos pela classe.');
 if(g.permissao==='uma'&&removidas.length>1)falha('Apenas uma troca por esta oportunidade.');
 return {...g,preparadas:ids.slice(),permissao:'fechada'};
}
function conjurar(g,id,circulo,mana){
 const m=g&&[...g.conhecidas,...g.truques].find(x=>x.id===id);
 if(!m||!g.preparadas.includes(id))falha('Prepare o feitiço ou selecione o truque antes de conjurá-lo.');
 if(m.circulo===0){if(circulo!==0)falha('Truques não utilizam espaços.');return {tipo:'magia',id,nome:m.nome,circulo:0,custo:0};}
 if(!Number.isInteger(circulo)||circulo<m.circulo||circulo>g.max.length||!g.max[circulo-1])falha('Círculo de conjuração inválido.');
 if(g.modo==='mana'){if(mana<circulo)falha('Mana insuficiente.');return {tipo:'magia',id,nome:m.nome,circulo,custo:circulo};}
 if(g.gastos[circulo-1]>=g.max[circulo-1])falha('Espaço de magia esgotado.');
 return {tipo:'magia',id,nome:m.nome,circulo,custo:0};
}
function descanso(g,tipo){
 if(!g)return;
 if(tipo==='longo'){
  g.gastos=g.max.map(()=>0);
  if(['Mago','Clérigo','Druida'].includes(g.classe))g.permissao='livre';
  else if(['Paladino','Patrulheiro'].includes(g.classe)&&g.permissao==='fechada')g.permissao='uma';
 }else if(tipo==='curto'){
  if(g.tipo==='pacto')g.gastos=g.max.map(()=>0);
  if(g.classe==='Mago'&&g.nivel>=5&&g.permissao!=='livre')g.permissao='uma';
 }
}
function persistir(g){return g?{preparadas:g.preparadas,gastos:g.gastos,permissao:g.permissao,nivel:g.nivel}:null;}
module.exports={estado,preparar,conjurar,descanso,persistir,identificar};
