'use strict';
window.mesaMapaZonas=(()=>{
 const $=id=>document.getElementById(id);
 const aba=$('campanha-zonas-aba'),painel=$('campanha-zonas'),grade=$('zonas-grade');
 const atalho=document.querySelector('[data-sessao-atalho=zonas]');
 const preparar=$('zonas-preparar'),status=$('zonas-status'),selecao=$('zonas-selecao'),destino=$('zonas-destino');
 const dialog=$('zonas-renomear'),dialogStatus=$('zonas-renomear-status');
 const idsPendentes=new Map();
 const tipos={personagem:'Personagem',npc:'NPC',objeto:'Objeto'};
 let mesa=null,mapa=null,hash=null,leitura=null,envio=null,epoca=0,ultima=0,escolha=null,renomeando=null;
 const chave=p=>p.especie+':'+p.id;
 const tag=(t,txt='',cls='')=>{const e=document.createElement(t);e.textContent=txt;if(cls)e.className=cls;return e;};
 const botao=(txt,fn)=>{const b=tag('button',txt);b.type='button';b.onclick=fn;return b;};
 const permitir=p=>!!mapa&&!mapa.arquivada&&(mapa.mestre||p.minha===true);
 const foco=k=>[...grade.querySelectorAll('[data-zonas-foco]')].find(x=>x.dataset.zonasFoco===k);
 function limpar(){
  mesa=null;mapa=null;hash=null;leitura=null;envio=null;epoca++;ultima=0;escolha=null;renomeando=null;
  aba.hidden=true;atalho.hidden=true;preparar.hidden=true;preparar.open=false;selecao.hidden=true;
  $('zonas-vazio').hidden=true;$('zonas-modo').hidden=true;$('zonas-atualizar').disabled=false;
  grade.replaceChildren();for(const f of painel.querySelectorAll('form'))f.reset();
  idsPendentes.clear();status.textContent='';dialogStatus.textContent='';dialog.close();
  for(const b of dialog.querySelectorAll('button'))b.disabled=false;
 }
 function sala(c){
  if(mesa&&mesa.chave!==c.chave)limpar();
  mesa=c;aba.hidden=!c.humana;atalho.hidden=!c.humana;
 }
 function pintar(){
  if(!mapa)return;
  const anterior=document.activeElement?.dataset.zonasFoco;
  const alvoAtual=destino.value;
  const p=mapa.pecas.find(x=>chave(x)===escolha&&permitir(x));
  if(!p)escolha=null;
  const mestre=mapa.mestre&&!mapa.arquivada;
  preparar.hidden=!mestre;selecao.hidden=!p;
  const modo=$('zonas-modo');modo.hidden=false;
  modo.textContent=mapa.arquivada?'Campanha arquivada: mapa só para leitura.':mestre?'Toque em uma peça e escolha o destino. Você pode mover qualquer peça.':'Toque na sua peça e escolha o destino. As outras posições são só para consulta.';
  const lugares=[...mapa.zonas,{id:null,nome:'Fora do mapa'}];
  if(p){
   $('zonas-peca-selecionada').textContent='Peça selecionada: '+p.nome;
   destino.replaceChildren(new Option('Escolha uma zona',''));
   for(const z of lugares)if(z.id!==p.zona)destino.add(new Option(z.nome,z.id??'fora'));
   if([...destino.options].some(o=>o.value===alvoAtual))destino.value=alvoAtual;
  }
  const vazio=$('zonas-vazio');vazio.hidden=!!mapa.zonas.length;
  vazio.textContent=mestre?'Crie o primeiro local em “Adicionar zona ou peça”.':'O mestre ainda não criou zonas para esta mesa.';
  grade.replaceChildren();
  for(const [i,z] of lugares.entries()){
   const card=tag('article','','zonas-cartao'),titulo=tag('h3',z.nome),presentes=mapa.pecas.filter(x=>(x.zona??null)===z.id);
   titulo.id='zonas-local-'+(z.id??'fora');titulo.tabIndex=-1;card.setAttribute('aria-labelledby',titulo.id);
   if(z.id===null)card.dataset.fora='';
   card.append(tag('span',z.id?'ZONA '+String(i+1).padStart(2,'0'):'RESERVA','zonas-rotulo'),titulo);
   if(presentes.length){
    const ul=tag('ul');for(const x of presentes){
     const k=chave(x),li=tag('li'),movivel=permitir(x)&&mapa.zonas.length>0;
     const item=movivel?botao('',()=>{
      escolha=escolha===k?null:k;destino.value='';pintar();
      if(escolha&&matchMedia('(max-width:700px)').matches){
       selecao.scrollIntoView({block:'start',behavior:'instant'});destino.focus({preventScroll:true});
      }
     }):tag('span');
     if(movivel){item.setAttribute('aria-pressed',String(escolha===k));item.dataset.zonasFoco=k;}
     item.className='zonas-peca';
     const sigla=tag('span',Array.from(x.nome)[0]?.toLocaleUpperCase('pt-BR')||'◇');sigla.setAttribute('aria-hidden','true');
     const dado=tag('span');dado.append(tag('strong',x.nome),tag('small',tipos[x.tipo]+(x.minha?' · Você':'')));
     item.append(sigla,dado);li.append(item);
     if(mestre&&x.especie==='peca'){
      const retirar=botao('×',()=>{if(confirm('Remover '+x.nome+' deste mapa?'))salvar({acao:'tirar-peca',id:x.id});});
      retirar.setAttribute('aria-label','Remover '+x.nome+' do mapa');li.append(retirar);
     }
     ul.append(li);
    }card.append(ul);
   }else card.append(tag('p','Nenhuma peça aqui.'));
   const acao=tag('div','','zonas-acoes');
   if(p&&p.zona!==z.id){
    const b=botao('Mover para cá',()=>mover(p,z.id));b.className='principal';b.setAttribute('aria-label','Mover para '+z.nome);acao.append(b);
   }
   if(mestre&&z.id){
    acao.append(botao('Renomear',()=>abrirRenomear(z)));
    if(!presentes.length)acao.append(botao('Remover zona',()=>{if(confirm('Remover a zona '+z.nome+'?'))salvar({acao:'tirar-zona',id:z.id});}));
   }
   if(acao.children.length)card.append(acao);
   grade.append(card);
  }
  if(anterior)(foco(anterior)||$('zonas-titulo')).focus({preventScroll:true});
 }
 function receber(r,forcar=false){
  const h=JSON.stringify(r);
  if(forcar||h!==hash){mapa=r;hash=h;pintar();}
 }
 async function ler(forcar=false){
  const c=mesa;if(!c?.humana||painel.hidden||leitura||envio||(!forcar&&(dialog.open||Date.now()-ultima<12000)))return;
  const token={};leitura=token;const v=epoca;ultima=Date.now();$('zonas-atualizar').disabled=true;
  if(!mapa)status.textContent='Abrindo mapa…';
  try{
   const r=await c.api('GET');
   if(leitura!==token||v!==epoca)return;
   receber(r);if(forcar||status.textContent==='Abrindo mapa…')status.textContent='';
  }catch(e){
   if(leitura===token&&v===epoca){
    if([401,403,404].includes(e.status)){mapa=null;hash=null;grade.replaceChildren();preparar.hidden=true;selecao.hidden=true;$('zonas-vazio').hidden=true;$('zonas-modo').hidden=true;dialog.close();}
    status.textContent=e.message;
   }
  }finally{
   if(leitura===token){leitura=null;$('zonas-atualizar').disabled=false;}
  }
 }
 async function salvar(cmd,modal=false){
  if(envio||!mapa||mapa.arquivada||!mesa?.humana)return false;
  const a=mesa,token={};envio=token;epoca++;
  const aviso=modal?dialogStatus:status;aviso.textContent='Salvando…';
  const sub=modal?dialog.querySelector('[type=submit]'):null;if(sub)sub.disabled=true;
  try{
   const r=await a.api('POST',cmd);
   if(envio!==token)return false;
   if(cmd.acao==='mover')escolha=null;
   if(modal)dialog.close();
   receber(r,true);
   const msg={mover:'Posição atualizada.','nova-zona':'Zona criada.','renomear-zona':'Nome atualizado.','nova-peca':'Peça criada na reserva.','tirar-zona':'Zona removida.','tirar-peca':'Peça retirada do mapa.'};
   status.textContent=msg[cmd.acao];
   if(cmd.acao==='mover'){
    const z=$('zonas-local-'+(cmd.zona??'fora'));z?.focus();
   }
   return true;
  }catch(e){if(envio===token)aviso.textContent=e.message;return false;}
  finally{if(envio===token)envio=null;if(sub&&mesa?.chave===a.chave)sub.disabled=false;}
 }
 function mover(p,zona){if(permitir(p)&&p.zona!==zona)return salvar({acao:'mover',especie:p.especie,id:p.id,zona});}
 function abrirRenomear(z){if(envio)return;renomeando=z;dialogStatus.textContent='';$('zonas-novo-nome').value=z.nome;dialog.showModal();$('zonas-novo-nome').focus();}
 $('zonas-atualizar').onclick=()=>ler(true);
 $('zonas-cancelar').onclick=()=>{const k=escolha;escolha=null;pintar();foco(k)?.focus({preventScroll:true});};
 $('zonas-mover-form').onsubmit=e=>{
  e.preventDefault();const p=mapa?.pecas.find(x=>chave(x)===escolha);
  if(p&&destino.value)mover(p,destino.value==='fora'?null:destino.value);
 };
 for(const [id,acao,campo] of [['zonas-form-zona','nova-zona','zonas-nome'],['zonas-form-peca','nova-peca','zonas-peca-nome']]){
  $(id).onsubmit=async e=>{
   e.preventDefault();const input=$(campo),nome=input.value.trim();if(!nome){status.textContent='Informe um nome.';return;}
   if(envio)return;
   const contexto=mesa?.chave,tipo=$('zonas-peca-tipo').value,sig=JSON.stringify([nome,tipo]);
   const pendente=idsPendentes.get(acao),chave=pendente?.sig===sig?pendente.chave:crypto.randomUUID();
   idsPendentes.set(acao,{sig,chave});
   const r=await salvar({acao,id:chave,nome,tipo});
   if(r&&mesa?.chave===contexto){idsPendentes.delete(acao);if(input.value.trim()===nome)input.value='';}
  };
 }
 $('zonas-form-renomear').onsubmit=e=>{
  e.preventDefault();const nome=$('zonas-novo-nome').value.trim();
  if(!nome){dialogStatus.textContent='Informe um nome.';return;}
  if(renomeando)salvar({acao:'renomear-zona',id:renomeando.id,nome},true);
 };
 $('zonas-renomear-fechar').onclick=()=>{if(!envio)dialog.close();};
 dialog.oncancel=e=>{if(envio)e.preventDefault();};
 dialog.onclose=()=>{if(!dialog.open){renomeando=null;dialogStatus.textContent='';}};
 return {sala,limpar,abrir:()=>{
  if(mesa?.humana&&matchMedia('(max-width:700px)').matches)painel.scrollIntoView({block:'start',behavior:'instant'});
  return ler(true);
 },atualizar:()=>ler()};
})();
