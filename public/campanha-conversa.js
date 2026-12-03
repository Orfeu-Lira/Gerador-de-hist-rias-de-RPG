'use strict';
// The app helpers below are invoked only after app.js has initialized the shell.
const mesaComunicacao=(()=>{
 const get=id=>document.getElementById(id);
 const log=get('campanha-chat-log'),form=get('campanha-chat-form'),campo=get('campanha-chat-texto');
 const status=get('campanha-chat-status'),fim=get('campanha-chat-fim'),dock=get('mesa-comunicacao-abrir'),dialog=get('mesa-comunicacao-dialog');
 const contador=get('mesa-comunicacao-contagem'),btnChat=get('campanha-chat-aba');
 let cursor=null,naoLidas=0,acompanhar=true,envio=null,ocupado=false;
 const aberto=()=>mesaTelaVisivel==='campanhas'&&!!campanhaId&&!get('campanha-chat').hidden;
 const sincronizarFim=()=>{fim.hidden=acompanhar||!log.childElementCount;};
 function irAoFim(){log.scrollTop=log.scrollHeight;acompanhar=true;sincronizarFim();}
 function atualizar(){
  const naMesa=mesaTelaVisivel==='campanhas'&&!!campanhaId;
  dock.hidden=!eu.logado||!['amigos','mensagens','compartilhadas','campanhas'].includes(mesaTelaVisivel);
  get('mesa-comunicacao-mesa').hidden=!naMesa;
  if(aberto()){naoLidas=0;if(acompanhar)irAoFim();}
  const n=naoLidas>99?'99+':String(naoLidas);
  contador.textContent=n;contador.hidden=!naMesa||!naoLidas;
  btnChat.textContent=naoLidas?'Chat da mesa · '+n:'Chat da mesa';
 }
 function limpar(){
  cursor=null;naoLidas=0;acompanhar=true;envio=null;ocupado=false;
  log.replaceChildren();campo.value='';status.textContent='';form.hidden=true;fim.hidden=true;get('campanha-chat-leitura').hidden=true;
  campo.readOnly=false;form.querySelector('button').disabled=false;
  if(dialog.open)dialog.close();
 }
 function consulta(narrativa){
  const q=new URLSearchParams({conversa:'1'});
  if(narrativa)q.set('depois',narrativa);
  if(cursor!==null)q.set('conversaDepois',cursor);
  return q.toString();
 }
 function receber(mensagens,encerrada){
  if(!Array.isArray(mensagens))return;
  const inicial=cursor===null;
  for(const m of mensagens){
   if(!m||typeof m.id!=='string')continue;
   const item=el('article','','mesa-chat-bolha'+(m.minha?' minha':''));
   item.append(el('strong',m.minha?'Você':m.apelido),el('p',m.texto),el('small',new Date(m.criado_em).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})));
   log.append(item);cursor=m.id;if(!m.minha&&!inicial&&!aberto())naoLidas++;
  }
  if(cursor===null)cursor='0';
  while(log.children.length>160)log.firstChild.remove();
  form.hidden=!!encerrada;get('campanha-chat-leitura').hidden=!encerrada;
  atualizar();sincronizarFim();
 }
 function abrirChat(){
  if(!campanhaId)return;
  if(dialog.open)dialog.close();
  campanhaAba('conversa');get('campanha-chat-titulo').focus({preventScroll:true});
 }
 log.addEventListener('scroll',()=>{
  if(!aberto())return;
  acompanhar=log.scrollHeight-log.scrollTop-log.clientHeight<48;sincronizarFim();
 },{passive:true});
 fim.onclick=()=>{irAoFim();log.focus({preventScroll:true});};
 dock.onclick=()=>dialog.showModal();
 get('mesa-comunicacao-fechar').onclick=()=>dialog.close();
 get('mesa-comunicacao-mesa').onclick=abrirChat;
 for(const b of dialog.querySelectorAll('[data-comunicacao-tela]'))b.onclick=()=>{dialog.close();navegarMesa(b.dataset.comunicacaoTela);};
 form.onsubmit=async ev=>{
  ev.preventDefault();
  const texto=campo.value.trim(),id=campanhaId,v=campanhaVersao;
  if(!id||!texto||ocupado||campanhaEncerrada)return;
  if(!envio||envio.texto!==texto)envio={texto,chave:crypto.randomUUID()};
  ocupado=true;campo.readOnly=true;form.querySelector('button').disabled=true;status.textContent='Enviando…';
  try{
   await api(campanhaBase+'/'+id+'/conversa','POST',envio);
   if(v!==campanhaVersao)return;
   envio=null;campo.value='';status.textContent='';acompanhar=true;
   await atualizarCampanha();
  }catch(e){if(v===campanhaVersao)status.textContent=e.message;}
  finally{if(v===campanhaVersao){ocupado=false;campo.readOnly=false;form.querySelector('button').disabled=false;}}
 };
 return {atualizar,limpar,consulta,receber};
})();
