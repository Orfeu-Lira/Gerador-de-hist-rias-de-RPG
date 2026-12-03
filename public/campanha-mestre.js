'use strict';
const mesaPainelMestre=(()=>{
 const get=id=>document.getElementById(id),prefixo='campanha-mestre-';
 const $p=id=>get(prefixo+id);
 const painel=$p('painel'),aba=$p('aba'),notas=$p('notas'),status=$p('status'),lista=$p('lista');
 const form=$p('adicionar'),adicionar=form.querySelector('button');
 const botoes=[...painel.querySelectorAll('[data-mestre-area]')];
 function escolher(area){
  for(const b of botoes){
   const ativa=b.dataset.mestreArea===area;b.setAttribute('aria-pressed',String(ativa));
   get(b.getAttribute('aria-controls')).hidden=!ativa;
  }
 }
 for(const b of botoes)b.onclick=()=>escolher(b.dataset.mestreArea);
 const participantes=get('campanha-participantes'),origem=participantes.parentElement;
 let contexto=null,estado=null,ocupado=false,sujo=false;
 const msg=t=>{if(status.textContent!==t)status.textContent=t;};
 const ordem=()=>[...(estado?.encontro.combatentes||[])].sort((a,b)=>b.iniciativa-a.iniciativa);
 function controles(){
  const pode=!!estado&&!!contexto&&!contexto.encerrada&&!ocupado;
  notas.disabled=!pode;adicionar.disabled=!pode||ordem().length>=24;
  $p('nome').disabled=!pode;$p('valor').disabled=!pode;
  $p('proximo').disabled=!pode||!ordem().length;
  $p('salvar').disabled=!pode||!sujo;
  $p('salvamento').dataset.sujo=String(sujo);$p('vazio').hidden=!!ordem().length;
  $p('recarregar').disabled=ocupado;$p('narrar').hidden=!contexto||contexto.encerrada;
  for(const c of lista.querySelectorAll('input,button'))c.disabled=!pode;
 }
 function limpar(){
  contexto=null;estado=null;ocupado=false;sujo=false;notas.value='';lista.replaceChildren();form.reset();
  escolher('sessao');aba.hidden=true;painel.hidden=true;$p('turno').textContent='';msg('');
  const nav=get('campanha-sala').querySelector('.campanha-abas');nav.classList.remove('campanha-tem-mestre');
  if(participantes.parentElement!==origem)origem.querySelector('h2').after(participantes);
  controles();
 }
 function sala(id,permitido,encerrada){
  if(!permitido){
   if(contexto){const ativo=!painel.hidden;limpar();if(ativo)campanhaAba('narrativa');}
   return;
  }
  if(contexto?.id!==id){
   limpar();contexto={id,encerrada};
   $p('participantes').append(participantes);aba.hidden=false;
   get('campanha-sala').querySelector('.campanha-abas').classList.add('campanha-tem-mestre');
  }else if(contexto.encerrada!==encerrada){contexto.encerrada=encerrada;controles();}
 }
 function alterou(){
  sujo=true;msg('Alterações ainda não salvas.');controles();
 }
 function pintar(){
  lista.replaceChildren();
  const e=estado?.encontro;
  if(!e){$p('turno').textContent='';controles();return;}
  const atual=e.combatentes.find(c=>c.id===e.atual);
  $p('turno').textContent=atual?'Rodada '+e.rodada+' · Vez de '+atual.nome:'Nenhum turno selecionado';
  for(const c of ordem()){
   const linha=el('li','','campanha-mestre-combatente');linha.dataset.atual=String(e.atual===c.id);
   if(e.atual===c.id)linha.setAttribute('aria-current','step');
   const nome=el('strong',c.iniciativa+' · '+c.nome);
   const pv=el('input');pv.type='number';pv.min='0';pv.max='99999';pv.placeholder='PV';pv.value=c.pv??'';pv.setAttribute('aria-label','PV de '+c.nome);
   pv.onchange=()=>{if(pv.validity.badInput||!pv.checkValidity()){pv.reportValidity();pv.value=c.pv??'';return;}c.pv=pv.value===''?null:Number(pv.value);alterou();};
   const cond=el('input');cond.maxLength=100;cond.placeholder='Condições';cond.value=c.condicoes;cond.setAttribute('aria-label','Condições de '+c.nome);
   cond.oninput=()=>{c.condicoes=cond.value;alterou();};
   const tirar=el('button','Remover');tirar.type='button';tirar.setAttribute('aria-label','Remover '+c.nome+' da iniciativa');
   tirar.onclick=()=>{e.combatentes=e.combatentes.filter(x=>x!==c);if(e.atual===c.id)e.atual=null;if(!e.combatentes.length)e.rodada=1;alterou();pintar();$p('nome').focus();};
   const campo=(rotulo,entrada)=>{const l=el('label','','mestre-campo-combate');l.append(el('span',rotulo),entrada);return l;};
   linha.append(nome,campo('PV',pv),campo('Condições',cond),tirar);lista.append(linha);
  }
  controles();
 }
 async function abrir(forcar=false){
  if(contexto&&!forcar){
   $p('titulo').focus({preventScroll:true});
   if(matchMedia('(max-width:700px)').matches)
    painel.scrollIntoView({block:'start',behavior:'instant'});
  }
  if(!contexto||ocupado||(estado&&!forcar))return;
  if(forcar&&sujo&&!confirm('Descartar suas alterações não salvas e carregar o painel salvo?'))return;
  const c=contexto;ocupado=true;msg('Carregando painel…');controles();
  try{
   const d=await api(campanhaBase+'/'+c.id+'/painel-mestre');
   if(contexto!==c)return;
   estado=d;notas.value=d.notas;sujo=false;pintar();msg(c.encerrada?'Mesa arquivada: painel somente para leitura.':'Painel pronto.');
  }catch(e){if(contexto===c)msg(e.message);}
  finally{if(contexto===c){ocupado=false;controles();}}
 }
 notas.oninput=()=>{if(estado){estado.notas=notas.value;alterou();}};
 form.onsubmit=ev=>{
  ev.preventDefault();if(!estado||ocupado||contexto?.encerrada||ordem().length>=24)return;
  const nome=$p('nome').value.trim(),iniciativa=Number($p('valor').value);if(!nome)return;
  estado.encontro.combatentes.push({id:crypto.randomUUID(),nome,iniciativa,pv:null,condicoes:''});
  form.reset();alterou();pintar();$p('nome').focus();
 };
 $p('proximo').onclick=()=>{
  const o=ordem();if(!o.length||ocupado||contexto?.encerrada)return;
  const e=estado.encontro,i=o.findIndex(x=>x.id===e.atual);
  if(i===o.length-1&&e.rodada<10000)e.rodada++;
  e.atual=o[(i+1)%o.length].id;alterou();pintar();
 };
 $p('salvar').onclick=async()=>{
  if(!estado||!contexto||contexto.encerrada||ocupado||!sujo)return;
  const c=contexto;ocupado=true;msg('Salvando painel…');controles();
  try{
   const d=await api(campanhaBase+'/'+c.id+'/painel-mestre','PATCH',estado);
   if(contexto!==c)return;
   estado=d;notas.value=d.notas;sujo=false;pintar();msg('Painel salvo.');
  }catch(e){if(contexto===c)msg(e.message);}
  finally{if(contexto===c){ocupado=false;controles();}}
 };
 $p('recarregar').onclick=()=>abrir(true);
 $p('narrar').onclick=()=>{
  if(!contexto||contexto.encerrada)return;
  campanhaAba('narrativa');get('campanha-tipo').value='narracao';atualizarTipoCampanha();get('campanha-texto').focus();
 };
 return {sala,abrir,limpar};
})();
