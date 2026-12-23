// Complemento de experiência: sem dados de conta, sem dependências externas.
(function(){
 'use strict';
 const $=id=>document.getElementById(id);
 const chave='mesa-leitura-confortavel-v1';
 const leitura=$('mesa-leitura-confortavel');
 const restaurar=$('mesa-a11y-restaurar');
 const status=$('mesa-acessibilidade-status');
 const aplicar=on=>{
  document.body.classList.toggle('mesa-leitura-confortavel',on);
  leitura.checked=on;
  try{localStorage.setItem(chave,on?'1':'0');}catch{}
 };
 if(leitura){
  let ativa=false;
  try{ativa=localStorage.getItem(chave)==='1';}catch{}
  aplicar(ativa);
  leitura.addEventListener('change',()=>{aplicar(leitura.checked);status.textContent='Preferência de leitura atualizada.';});
  restaurar?.addEventListener('click',()=>{
   aplicar(false);
   for(const id of ['mesa-fonte-grande','mesa-alto-contraste','mesa-reduzir-movimento']){
    const campo=$(id);
    if(campo?.checked){campo.checked=false;campo.dispatchEvent(new Event('change',{bubbles:true}));}
   }
   const voz=$('mesa-velocidade-voz');
   if(voz){voz.value='1';voz.dispatchEvent(new Event('change',{bubbles:true}));}
   status.textContent='Preferências de acessibilidade restauradas.';
  });
 }
 // Gaveta móvel: impedir tabulação por controles que estão fora da tela.
 const menu=$('menu-lateral');
 const mobile=window.matchMedia('(max-width:850px)');
 if(menu && typeof MutationObserver==='function'){
  let aberta=false,anterior=null;
  function atualizarMenu(){
   const atual=mobile.matches&&document.body.classList.contains('menu-mobile-aberto');
   menu.inert=mobile.matches&&!atual;
   if(atual&&!aberta){
    anterior=document.activeElement;
    const primeiro=menu.querySelector('button:not([disabled]),a[href]');
    primeiro?.focus({preventScroll:true});
   }else if(!atual&&aberta&&mobile.matches&&anterior?.isConnected&&document.activeElement?.closest('#menu-lateral')){
    anterior.focus({preventScroll:true});
   }
   aberta=atual;
  }
  new MutationObserver(atualizarMenu).observe(document.body,{attributes:true,attributeFilter:['class']});
  mobile.addEventListener?.('change',atualizarMenu);
  document.addEventListener('keydown',event=>{
   if(event.key!=='Tab'||!aberta)return;
   const itens=[...menu.querySelectorAll('button:not([disabled]),a[href],summary,[tabindex="0"]')].filter(e=>e.getClientRects().length);
   if(!itens.length)return;
   const primeiro=itens[0],ultimo=itens[itens.length-1],foco=document.activeElement;
   if(!menu.contains(foco)||(event.shiftKey?foco===primeiro:foco===ultimo)){
    event.preventDefault();(event.shiftKey?ultimo:primeiro).focus();
   }
  });
  atualizarMenu();
 }
 // O painel de início é construído pelo app antes deste script.
 const inicio=$('v-inicio');
 if(inicio){
  const modos=inicio.querySelectorAll('.mesa-home-modos .mesa-home-card');
  // Classes semânticas de apresentação; os botões e seus eventos continuam os originais.
  ['solo','campanhas','gerador','npc'].forEach((destino,i)=>{if(modos[i])modos[i].dataset.mesaDestino=destino;});
  const hero=inicio.querySelector('.mesa-home-hero');
  const titulo=hero?.querySelector('h1');
  if(titulo){
   const em=document.createElement('em');em.textContent='aventura';
   titulo.replaceChildren('Sua próxima ',em,'.');
  }
  const legenda=hero?.querySelector('.sobretitulo');
  if(legenda)legenda.textContent='MESA · RPG DE MESA';
  const intro=hero?.querySelector('p');
  if(intro)intro.textContent='Jogue sozinho, reúna seu grupo ou prepare a próxima história.';
 }
})();
