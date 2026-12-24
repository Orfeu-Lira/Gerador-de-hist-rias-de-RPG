/* Interactive dice tray. Gestures are presentation only; the existing roll
   engine/server still decides every result. No device motion permission. */
(function(){
 'use strict';
 const key='mesa-dados-gesto-v1';
 const shapes={4:'30,4 56,54 4,54',6:'30,3 55,17 55,43 30,57 5,43 5,17',8:'30,3 56,30 30,57 4,30',10:'30,3 56,25 49,45 30,57 11,45 4,25',12:'30,3 47,10 57,25 53,44 39,57 21,57 7,44 3,25 13,10',20:'30,3 49,12 58,31 47,49 30,57 13,49 2,31 11,12',100:'30,3 48,10 58,25 56,42 43,55 17,55 4,42 2,25 12,10'};
 const $=id=>document.getElementById(id);
 const dialog=$('mesa-gesto-dialog'),stage=$('mesa-gesto-palco'),object=$('mesa-gesto-objeto'),dice=$('mesa-gesto-dados'),status=$('mesa-gesto-status'),launch=$('mesa-gesto-lancar');
 let active=null,pointer=null,timer=null,mode='copo',quick=false;
 try{const p=JSON.parse(localStorage.getItem(key)||'{}');mode=p.mode==='mao'?'mao':'copo';quick=p.quick===true;}catch{}
 const reduce=()=>document.documentElement.classList.contains('mesa-movimento-reduzido')||matchMedia('(prefers-reduced-motion: reduce)').matches;
 function sync(){dialog.dataset.modo=mode;for(const b of dialog.querySelectorAll('[data-gesto-modo]'))b.setAttribute('aria-pressed',String(b.dataset.gestoModo===mode));for(const b of document.querySelectorAll('[data-gesto-rapido]'))b.checked=quick;}
 function persist(){try{localStorage.setItem(key,JSON.stringify({mode,quick}));}catch{}sync();}
 for(const b of document.querySelectorAll('[data-gesto-rapido]'))b.addEventListener('change',()=>{quick=b.checked;persist();});
 for(const b of dialog.querySelectorAll('[data-gesto-modo]'))b.onclick=()=>{if(!active||active.launching)return;mode=b.dataset.gestoModo;persist();resetVisual();};
 function resetVisual(){pointer=null;object.style.removeProperty('--dx');object.style.removeProperty('--dy');object.style.removeProperty('--rot');object.classList.remove('segurando','lancando');stage.dataset.fase='pronto';status.textContent='Segure e balance para chacoalhar. Arraste e solte para lançar.';}
 function draw(faces,count){
  dice.replaceChildren();const ns='http://www.w3.org/2000/svg';
  for(let i=0;i<Math.min(count,5);i++){
   const svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 60 60');svg.setAttribute('aria-hidden','true');
   const p=document.createElementNS(ns,'polygon');p.setAttribute('points',shapes[faces]||shapes[20]);
   const l=document.createElementNS(ns,'path');l.setAttribute('d','M30 3 17 33 43 33 30 3 M17 33 30 57 43 33');
   const t=document.createElementNS(ns,'text');t.setAttribute('x','30');t.setAttribute('y','38');t.textContent='d'+faces;
   svg.append(p,l,t);dice.append(svg);
  }
 }
 function finish(roll){
  if(!active)return;
  const a=active;active=null;clearTimeout(timer);timer=null;resetVisual();launch.disabled=false;
  if(dialog.open)dialog.close();a.resolve(roll);
 }
 function throwDice(instant=false,dx=0,dy=-100){
  if(!active||active.launching)return;active.launching=true;pointer=null;launch.disabled=true;stage.dataset.fase='lancando';status.textContent='Dados lançados!';
  object.classList.remove('segurando');
  if(instant||reduce()){finish(true);return;}
  object.style.setProperty('--dx',Math.max(-95,Math.min(95,dx*.45))+'px');
  object.style.setProperty('--dy',Math.min(-60,Math.max(-135,dy*.6))+'px');
  object.classList.add('lancando');timer=setTimeout(()=>finish(true),430);
 }
 stage.addEventListener('pointerdown',e=>{
  if(!active||active.launching||pointer||!e.isPrimary||e.button!==0)return;
  pointer={id:e.pointerId,x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,travel:0};
  stage.setPointerCapture(e.pointerId);object.classList.add('segurando');stage.dataset.fase='segurando';status.textContent='Chacoalhe para preparar ou deslize e solte para jogar.';
 });
 stage.addEventListener('pointermove',e=>{
  if(!pointer||pointer.id!==e.pointerId)return;
  const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;
  pointer.travel+=Math.hypot(e.clientX-pointer.lastX,e.clientY-pointer.lastY);pointer.lastX=e.clientX;pointer.lastY=e.clientY;
  if(!reduce()){
   object.style.setProperty('--dx',Math.max(-95,Math.min(95,dx*.55))+'px');object.style.setProperty('--dy',Math.max(-95,Math.min(50,dy*.55))+'px');object.style.setProperty('--rot',Math.max(-30,Math.min(30,dx*.26))+'deg');
  }
  if(Math.hypot(dx,dy)>45) {stage.dataset.fase='mira';status.textContent='Solte para lançar!';}
  else if(pointer.travel>55){stage.dataset.fase='chacoalhando';status.textContent='Dados chacoalhados. Deslize e solte ou use Lançar.';}
 });
 stage.addEventListener('pointerup',e=>{
  if(!pointer||pointer.id!==e.pointerId)return;
  const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y,travel=pointer.travel;pointer=null;
  if(Math.hypot(dx,dy)>45){throwDice(false,dx,dy);return;}
  resetVisual();if(travel>55)status.textContent='Dados preparados. Arraste e solte ou toque em Lançar.';
 });
 for(const event of ['pointercancel','lostpointercapture'])stage.addEventListener(event,e=>{if(pointer?.id===e.pointerId)resetVisual();});
 stage.addEventListener('click',e=>{if(e.detail===0)throwDice();}); // keyboard/assistive technology
 launch.onclick=()=>throwDice();
 $('mesa-gesto-direto').onclick=()=>throwDice(true);
 $('mesa-gesto-cancelar').onclick=()=>finish(false);
 dialog.addEventListener('cancel',e=>{e.preventDefault();finish(false);});
 dialog.addEventListener('close',()=>{if(!dialog.open&&active)finish(false);});
 // Promise resolves only once, after explicit launch. Caller validates its
 // current campaign/test before invoking the pre-existing roll.
 function preparar({faces=20,quantidade=1,rotulo='',tipo=''}={}){
  if(active)return Promise.resolve(false);
  if(quick||!dialog.showModal)return Promise.resolve(true);
  faces=Object.hasOwn(shapes,faces)?Number(faces):20;
  quantidade=Math.max(1,Math.min(80,Number(quantidade)||1));
  $('mesa-gesto-formula').textContent=rotulo||quantidade+'d'+faces;
  $('mesa-gesto-contexto').textContent=tipo||'Bandeja de dados';
  draw(faces,quantidade);resetVisual();sync();
  return new Promise(resolve=>{
   active={resolve,launching:false};
   try{dialog.showModal();stage.focus({preventScroll:true});}catch{finish(true);}
  });
 }
 window.addEventListener('pagehide',()=>finish(false));
 sync();window.MesaDadosGesto=Object.freeze({preparar,cancelar:()=>finish(false)});
})();
