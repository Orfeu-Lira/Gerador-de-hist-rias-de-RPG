/* Mesa: cartões, favoritas, histórico e recursos pessoais. Sem efeito na ficha ou na campanha. */
(function(root,factory){
 'use strict';
 if(typeof module==='object'&&module.exports)module.exports=factory(require('./dice-rules'));
 else{
  root.MesaExtrasModules??={};
  root.MesaExtrasModules.jogador=(alvo,ctx)=>factory(root.MesaDiceRules).montar(alvo,ctx);
 }
})(typeof globalThis!=='undefined'?globalThis:this,function(regras){
 'use strict';
 const LIMITE=24,HISTORICO=30,MAX_CONTADOR=999;
 const modelo=()=>({
  cartoes:[
   {nome:'Atacar',detalhe:'Anote a arma, o bônus e o efeito. Se quiser, coloque uma rolagem local.',dados:''},
   {nome:'Conjurar',detalhe:'Anote o nome da magia, o alcance e como ela funciona.',dados:''},
   {nome:'Usar item',detalhe:'Anote o nome do item e o que ele faz.',dados:''}
  ],favoritas:[],historico:[],contadores:[]
 });
 const texto=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
 const numero=(v,max)=>Number.isSafeInteger(v)&&v>=0&&v<=max?v:null;
 const limitar=(v,max)=>Math.max(0,Math.min(max,v));
 function parseExpressao(v){
  if(!regras)throw Error('O motor de dados do Mesa não foi carregado.');
  const bruto=typeof v==='string'?v.trim():'';
  if(bruto.length>80)throw Error('Expressão de dados longa demais.');
  const m=/^(\d{1,2})?d(\d{1,3})(?:\+(\d{1,2})?d(\d{1,3}))?(?:([+-])(\d{1,3}))?$/i.exec(bruto.replace(/\s+/g,''));
  if(!m)throw Error('Use algo como d20+5 ou 2d6+1d4-2.');
  const op=regras.normalizar({tipo:'livre',quantidade:m[1]??1,lados:m[2],extraQuantidade:m[4]?(m[3]??1):0,extraLados:m[4]??4,modificador:Number((m[5]||'')+(m[6]||0))});
  const expressao=`${op.quantidade}d${op.lados}`+(op.extraQuantidade?`+${op.extraQuantidade}d${op.extraLados}`:'')+(op.modificador>0?'+'+op.modificador:op.modificador<0?String(op.modificador):'');
  return {op,expressao};
 }
 function item(tipo,v){
  const nome=texto(v?.nome,54);
  if(!nome)throw Error('Digite um nome.');
  if(tipo==='contadores'){
   const max=numero(v?.max,MAX_CONTADOR);
   if(!max)throw Error('O limite deve ser um número inteiro de 1 a 999.');
   const atual=numero(v?.atual,MAX_CONTADOR);
   if(atual===null||atual>max)throw Error('O valor atual deve ficar entre 0 e o limite.');
   return {nome,max,atual};
  }
  const dados=v?.dados?parseExpressao(v.dados).expressao:'';
  if(tipo==='favoritas'){
   if(!dados)throw Error('Digite a expressão da rolagem.');
   return {nome,dados};
  }
  return {nome,detalhe:texto(v?.detalhe,280),dados};
 }
 function registrar(entry,origem,tempo=Date.now(),rng){
  if(!['cartoes','favoritas'].includes(origem))throw Error('Origem da rolagem inválida.');
  if(!numero(tempo,8640000000000000)&&tempo!==0)throw Error('Data inválida.');
  const {op,expressao}=parseExpressao(entry.dados);
  const r=regras.rolar(op,rng);
  return {nome:entry.nome,origem,tempo,expressao,total:r.total,dados:r.valores,extras:r.adicionais,bonus:r.modificador};
 }
 function ler(raw){
  const ini=modelo();
  if(!raw||typeof raw!=='object')return ini;
  for(const t of ['cartoes','favoritas','contadores']){
   if(!Array.isArray(raw[t]))continue;
   ini[t]=raw[t].slice(0,LIMITE).flatMap(v=>{try{return [item(t,v)];}catch{return [];}});
  }
  if(Array.isArray(raw.historico))ini.historico=raw.historico.slice(0,HISTORICO).flatMap(r=>{
   if(!r||!texto(r.nome,54)||!['cartoes','favoritas'].includes(r.origem)||numero(r.tempo,8640000000000000)===null)return [];
   try{
    const {op,expressao}=parseExpressao(r.expressao);
    const valida=(arr,q,l)=>Array.isArray(arr)&&arr.length===q&&arr.every(n=>Number.isInteger(n)&&n>=1&&n<=l);
    if(!valida(r.dados,op.quantidade,op.lados)||!valida(r.extras,op.extraQuantidade,op.extraLados)||r.bonus!==op.modificador)return [];
    const total=[...r.dados,...r.extras].reduce((a,b)=>a+b,op.modificador);
    if(r.total!==total)return [];
    return [{nome:texto(r.nome,54),origem:r.origem,tempo:r.tempo,expressao,total,dados:r.dados,extras:r.extras,bonus:op.modificador}];
   }catch{return [];}
  });
  return ini;
 }
 function montar(root,{load,save,personagem}){
  const doc=root.ownerDocument;
  let estado;
  try{estado=ler(load(modelo()));}catch{estado=modelo();}
  const renderers={};
  let disposed=false;
  function node(tag,t,cl){
   const el=doc.createElement(tag);
   if(t!==undefined)el.textContent=t;
   if(cl)el.className=cl;
   return el;
  }
  function botao(t,fn,cl){
   const b=node('button',t,cl);
   b.type='button';
   b.addEventListener('click',fn);
   return b;
  }
  const nota=node('p',texto(personagem,80)?'Anotações pessoais de '+texto(personagem,80)+'.':'Ferramentas pessoais para a sua ficha.','mx-muted');
  const aviso=node('p','Rolagens e contadores são locais. Não alteram fichas, não gastam recursos reais, não conjuram magias e não avançam turnos.','mx-muted');
  const info=node('p','','mx-muted');
  info.setAttribute('role','status');
  info.setAttribute('aria-atomic','true');
  const grid=node('div',undefined,'mx-grid');
  root.append(nota,aviso,info,grid);
  const dizer=t=>{info.textContent=t;};
  function gravar(msg){
   try{
    if(save(estado)===false)throw Error('Salvamento indisponível');
    dizer(msg);
   }catch{dizer(msg+' Não foi possível salvar neste navegador; ao sair você pode perder a alteração.');}
  }
  function cartela(titulo,sobre){
   const s=node('section',undefined,'mx-card');
   s.append(node('h3',titulo),node('p',sobre,'mx-muted'));
   grid.append(s);
   return s;
  }
  function campo(form,nome,{valor='',min,max,limite,obrigatorio,exemplo,area=false}={}){
   const label=node('label',nome);
   const control=node(area?'textarea':'input');
   if(min!==undefined){control.type='number';control.min=min;control.max=max;control.step=1;control.inputMode='numeric';}
   if(limite)control.maxLength=limite;
   if(obrigatorio)control.required=true;
   if(exemplo)control.placeholder=exemplo;
   if(area)control.rows=2;
   control.value=valor;
   label.append(control);form.append(label);
   return control;
  }
  function resultado(v){
   const partes=['Dados: '+v.dados.join(', ')];
   if(v.extras.length)partes.push('Extras: '+v.extras.join(', '));
   partes.push('Bônus: '+(v.bonus>0?'+':'')+v.bonus);
   return partes.join(' · ');
  }
  function rolar(v,tipo){
   try{
    const r=registrar(v,tipo);
    estado.historico=[r,...estado.historico].slice(0,HISTORICO);
    renderers.historico();
    gravar(r.nome+': '+r.total+'. '+resultado(r)+'.');
    return r;
   }catch(e){dizer(e.message);return null;}
  }
  function editor(tipo,{titulo,sobre,novo,vazio}){
   const s=cartela(titulo,sobre);
   const abrir=node('button',novo,'principal');
   abrir.type='button';
   abrir.setAttribute('aria-expanded','false');
   const lista=node('ul',undefined,'mx-list');
   const caixa=node('div');
   s.append(abrir,caixa,lista);
   let focoAnterior=null;
   function fechar(){
    caixa.replaceChildren();
    abrir.setAttribute('aria-expanded','false');
    const alvo=focoAnterior?.isConnected?focoAnterior:abrir;
    alvo.focus();focoAnterior=null;
   }
   function editar(index,foco){
    const dados=estado[tipo][index];
    if(!dados&&estado[tipo].length>=LIMITE){dizer('Limite de '+LIMITE+' registros. Remova um antes de adicionar outro.');return;}
    focoAnterior=foco;
    abrir.setAttribute('aria-expanded','true');
    const form=node('form',undefined,'mx-list');
    const nome=campo(form,'Nome',{valor:dados?.nome,limite:54,obrigatorio:true});
    let detalhe,expressao,max,atual;
    if(tipo==='cartoes')detalhe=campo(form,'Como usar (opcional)',{valor:dados?.detalhe,limite:280,area:true});
    if(tipo!=='contadores')expressao=campo(form,tipo==='cartoes'?'Rolagem local (opcional)':'Expressão dos dados',{valor:dados?.dados,limite:80,obrigatorio:tipo==='favoritas',exemplo:'Ex.: 2d6+1d4-2'});
    if(tipo==='contadores'){
     atual=campo(form,'Valor atual',{min:0,max:999,valor:dados?.atual??1,obrigatorio:true});
     max=campo(form,'Limite',{min:1,max:999,valor:dados?.max??1,obrigatorio:true});
    }
    const barra=node('div',undefined,'mx-row');
    const salvar=node('button',dados?'Salvar alterações':'Salvar','principal');salvar.type='submit';
    barra.append(salvar,botao('Cancelar',fechar));
    form.append(barra);
    caixa.replaceChildren(form);
    nome.focus();
    form.addEventListener('submit',ev=>{
     ev.preventDefault();
     let novo;
     try{novo=item(tipo,{nome:nome.value,detalhe:detalhe?.value,dados:expressao?.value.trim(),max:max?.valueAsNumber,atual:atual?.valueAsNumber});}
     catch(e){dizer(e.message);return;}
     const destino=dados?index:estado[tipo].length;
     estado[tipo][destino]=novo;
     gravar('Salvo: '+novo.nome+'.');
     fechar();desenhar();
     lista.children[destino]?.querySelector('button[data-editar]')?.focus();
    });
   }
   abrir.addEventListener('click',()=>{if(caixa.childElementCount)fechar();else editar(-1,abrir);});
   function desenhar(){
    lista.replaceChildren();
    if(!estado[tipo].length){lista.append(node('li',vazio,'mx-muted'));return;}
    estado[tipo].forEach((v,i)=>{
     const row=node('li',undefined,'mx-list');
     row.append(node('strong',v.nome));
     if(v.detalhe)row.append(node('p',v.detalhe));
     if(v.dados)row.append(node('p','Rolagem: '+v.dados,'mx-muted'));
     const barra=node('div',undefined,'mx-row');
     const ultimo=node('p',undefined,'mx-muted');
     ultimo.hidden=true;
     if(v.dados)barra.append(botao('Rolar '+v.dados,async()=>{
      const {op,expressao}=parseExpressao(v.dados);
      if(globalThis.MesaDadosGesto&&!(await globalThis.MesaDadosGesto.preparar({faces:op.lados,quantidade:op.quantidade,rotulo:expressao,tipo:v.nome})))return;
      if(disposed||!row.isConnected)return;
      const r=rolar(v,tipo);if(!r)return;
      ultimo.hidden=false;ultimo.textContent='Total '+r.total+' · '+resultado(r);
     },'principal'));
     if(tipo==='contadores'){
      const numeroEl=node('p',v.atual+' / '+v.max);
      const diminui=botao('−1',()=>mudar(-1));
      const aumenta=botao('+1',()=>mudar(1));
      diminui.setAttribute('aria-label','Diminuir '+v.nome+' em 1');
      aumenta.setAttribute('aria-label','Aumentar '+v.nome+' em 1');
      const atualizar=()=>{
       numeroEl.textContent=v.atual+' / '+v.max;
       diminui.disabled=v.atual===0;aumenta.disabled=v.atual===v.max;
      };
      const mudar=delta=>{v.atual=limitar(v.atual+delta,v.max);atualizar();gravar(v.nome+': '+v.atual+' de '+v.max+'.');};
      atualizar();
      row.append(numeroEl);
      barra.append(diminui,aumenta);
     }
     const ed=botao('Editar',()=>editar(i,ed));
     ed.setAttribute('aria-label','Editar '+v.nome);
     ed.dataset.editar='';
     const remove=botao('Remover',()=>{
      if(caixa.childElementCount){dizer('Salve ou cancele a edição antes de remover um registro.');return;}
      const confirmar=node('div',undefined,'mx-row');
      confirmar.append(node('span','Remover '+v.nome+'?'));
      const sim=botao('Confirmar remoção',()=>{
       estado[tipo].splice(i,1);gravar('Removido: '+v.nome+'.');desenhar();
       (lista.children[i]?.querySelector('button[data-editar]')??abrir).focus();
      });
      confirmar.append(sim,botao('Cancelar remoção',()=>{confirmar.remove();remove.hidden=false;remove.focus();}));
      remove.hidden=true;row.append(confirmar);sim.focus();
     });
     remove.setAttribute('aria-label','Remover '+v.nome);
     barra.append(ed,remove);row.append(barra,ultimo);lista.append(row);
    });
   }
   desenhar();
  }
  editor('cartoes',{titulo:'Cartões de ação',sobre:'Prepare atalhos para atacar, conjurar ou usar itens. Personalize os exemplos antes de rolar.',novo:'Novo cartão',vazio:'Nenhum cartão. Adicione uma ação que você usa na mesa.'});
  editor('favoritas',{titulo:'Rolagens favoritas',sobre:'Guarde fórmulas que usa sempre. Ex.: 1d20+5 ou 2d6+1d4-2.',novo:'Nova favorita',vazio:'Nenhuma favorita. Salve sua primeira rolagem.'});
  const historico=cartela('Histórico de rolagens','Últimos '+HISTORICO+' resultados dos cartões e das favoritas, só neste navegador.');
  const limpar=botao('Limpar histórico',()=>{limpar.hidden=true;confirmar.hidden=false;sim.focus();});
  const confirmar=node('div',undefined,'mx-row');
  const sim=botao('Confirmar limpeza',()=>{
   estado.historico=[];confirmar.hidden=true;renderers.historico();historicoTitulo.focus();gravar('Histórico limpo. As favoritas e os cartões não foram alterados.');
  });
  const nao=botao('Cancelar',()=>{confirmar.hidden=true;limpar.hidden=false;limpar.focus();});
  confirmar.append(node('span','Apagar todas as rolagens deste histórico?'),sim,nao);
  confirmar.hidden=true;
  const lista=node('ol',undefined,'mx-list');
  const historicoTitulo=historico.querySelector('h3');historicoTitulo.tabIndex=-1;
  historico.append(limpar,confirmar,lista);
  renderers.historico=()=>{
   lista.replaceChildren();limpar.hidden=confirmar.hidden===false||!estado.historico.length;
   if(!estado.historico.length){lista.append(node('li','Nenhuma rolagem registrada.','mx-muted'));return;}
   for(const v of estado.historico){
    const row=node('li',undefined,'mx-list');
    const data=new Date(v.tempo),when=node('time',data.toLocaleString('pt-BR'));
    when.dateTime=data.toISOString();
    row.append(node('strong',v.nome+' · Total '+v.total),
     node('p',(v.origem==='cartoes'?'Cartão':'Favorita')+' · '+v.expressao,'mx-muted'),
     node('p',resultado(v)),when);
    lista.append(row);
   }
  };
  renderers.historico();
  editor('contadores',{titulo:'Contadores pessoais',sobre:'Acompanhe pontos de inspiração, munição ou cargas manualmente.',novo:'Novo contador',vazio:'Nenhum contador. Crie um e defina o limite.'});
  return ()=>{if(disposed)return;disposed=true;for(const el of [nota,aviso,info,grid])el.remove();};
 }
 return Object.freeze({parseExpressao,registrar,item,ler,limitar,montar});
});
