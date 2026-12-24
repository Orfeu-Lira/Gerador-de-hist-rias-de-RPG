/* Interactive dice tray. Gestures are presentation only; the existing roll
   engine/server still decides every result. No device motion permission. */
(function(){
 'use strict';
 const key='mesa-dados-gesto-v1';
 const shapes={4:'30,4 56,54 4,54',6:'30,3 55,17 55,43 30,57 5,43 5,17',8:'30,3 56,30 30,57 4,30',10:'30,3 56,25 49,45 30,57 11,45 4,25',12:'30,3 47,10 57,25 53,44 39,57 21,57 7,44 3,25 13,10',20:'30,3 49,12 58,31 47,49 30,57 13,49 2,31 11,12',100:'30,3 48,10 58,25 56,42 43,55 17,55 4,42 2,25 12,10'};
 const $=id=>document.getElementById(id);
 const dialog=$('mesa-gesto-dialog'),stage=$('mesa-gesto-palco'),object=$('mesa-gesto-objeto'),dice=$('mesa-gesto-dados'),flight=$('mesa-gesto-voo'),status=$('mesa-gesto-status'),launch=$('mesa-gesto-lancar');
 let active=null,pointer=null,timer=null,mode='copo',quick=false,flights=[];
 try{const p=JSON.parse(localStorage.getItem(key)||'{}');mode=p.mode==='mao'?'mao':'copo';quick=p.quick===true;}catch{}
 const reduce=()=>document.documentElement.classList.contains('mesa-movimento-reduzido')||matchMedia('(prefers-reduced-motion: reduce)').matches;
 function sync(){dialog.dataset.modo=mode;for(const b of dialog.querySelectorAll('[data-gesto-modo]'))b.setAttribute('aria-pressed',String(b.dataset.gestoModo===mode));for(const b of document.querySelectorAll('[data-gesto-rapido]'))b.checked=quick;}
 function persist(){try{localStorage.setItem(key,JSON.stringify({mode,quick}));}catch{}sync();}
 for(const b of document.querySelectorAll('[data-gesto-rapido]'))b.addEventListener('change',()=>{quick=b.checked;persist();});
 for(const b of dialog.querySelectorAll('[data-gesto-modo]'))b.onclick=()=>{if(!active||active.launching)return;mode=b.dataset.gestoModo;persist();resetVisual();};
 function resetVisual(){
  pointer=null;for(const a of flights)a.cancel();flights=[];flight.replaceChildren();
  for(const key of ['--dx','--dy','--rot','--lanc-x','--lanc-y','--sacode-tempo'])object.style.removeProperty(key);
  object.classList.remove('segurando','lancando');stage.dataset.fase='pronto';status.textContent='Segure e balance para chacoalhar. Arraste e solte para lançar.';
 }
 function draw(faces,count){
  dice.replaceChildren();const ns='http://www.w3.org/2000/svg',n=Math.min(count,5),size=n===1?43:n===2?35:29;
  for(let i=0;i<n;i++){
   const svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 60 60');svg.setAttribute('aria-hidden','true');
   const p=document.createElementNS(ns,'polygon');p.setAttribute('points',shapes[faces]||shapes[20]);
   const l=document.createElementNS(ns,'path');l.setAttribute('d','M30 3 17 33 43 33 30 3 M17 33 30 57 43 33');
   const t=document.createElementNS(ns,'text');t.setAttribute('x','30');t.setAttribute('y','38');t.textContent='d'+faces;
   svg.style.setProperty('--tamanho',size+'px');
   svg.style.setProperty('--x',n===1?'calc(50% - 21px)':(i%2===0?12:47)+'%');
   svg.style.setProperty('--y',n===1?'calc(50% - 21px)':(12+Math.floor(i/2)*30)+'%');
   svg.style.setProperty('--angulo',(-13+i*31)+'deg');svg.style.setProperty('--atraso',(-i*61)+'ms');
   svg.append(p,l,t);dice.append(svg);
  }
 }
 // The airborne dice are visual copies only; no number is generated here.
 // The original dice engine computes the roll after the animation resolves.
 function scatter(dx,dy){
  const w=stage.clientWidth,h=stage.clientHeight;
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const tx=clamp(dx*.26,-Math.min(80,w*.21),Math.min(80,w*.21));
  const cup=mode==='copo';
  // Keep the inverted cup inside even a short mobile tray.
  const ty=cup?Math.max(-40,92-(h-101)):-Math.min(68,Math.max(24,h-155));
  object.style.setProperty('--lanc-x',tx+'px');object.style.setProperty('--lanc-y',ty+'px');
  const n=dice.children.length,startX=w/2+tx,startY=h-139+(cup?38:75)+ty;
  const direction=dx===0?1:Math.sign(dx),delay=cup?410:330;
  for(let i=0;i<n;i++){
   const face=dice.children[i].cloneNode(true),size=n===1?44:Math.min(39,Math.max(29,w*.105)),spread=(i-(n-1)/2)*Math.min(36,w/7);
   const x=clamp(startX-size/2+spread*.2,8,w-size-8);
   const y=clamp(startY-size/2,8,h-size-8);
   const endX=clamp(w/2+direction*Math.min(Math.abs(dx)*.42,w*.22)+spread+18*direction-size/2,12,w-size-12);
   const endY=clamp(cup?h*.64+(i%2)*16:h*.48+(i%2)*22,16,h-size-12);
   face.style.setProperty('--tamanho',size+'px');flight.append(face);
   const firstY=cup?clamp(y+30,10,h-size-8):Math.max(7,y-50);
   const turn=(i%2===0?1:-1)*(430+i*72);
   const move=(xx,yy,rot,scale=1)=>'translate('+xx+'px,'+yy+'px) rotate('+rot+'deg) scale('+scale+')';
   if(typeof face.animate==='function')flights.push(face.animate([
    {transform:move(x,y,0,.86),opacity:0,offset:0},
    {transform:move(x,y,18,.94),opacity:1,offset:.03},
    {transform:move(x+(endX-x)*.45,firstY,turn*.38,1.05),opacity:1,offset:.3},
    {transform:move(endX,endY,turn*.77,.91),opacity:1,offset:.61},
    {transform:move(endX-direction*5,Math.max(9,endY-13),turn*.9,1),opacity:1,offset:.78},
    {transform:move(endX,endY,turn,1),opacity:1,offset:1}
   ],{duration:Math.min(650,680-i*12),delay:delay+i*11,fill:'both',easing:'linear'}));
   else {face.style.transform=move(endX,endY,turn);face.style.opacity='1';}
  }
 }
 function disableLaunch(disabled){launch.disabled=disabled;$('mesa-gesto-direto').disabled=disabled;for(const b of dialog.querySelectorAll('[data-gesto-modo]'))b.disabled=disabled;}
 function finish(roll){
  if(!active)return;
  const a=active;active=null;clearTimeout(timer);timer=null;resetVisual();disableLaunch(false);
  if(dialog.open)dialog.close();a.resolve(roll);
 }
 function throwDice(instant=false,dx=0,dy=-100){
  if(!active||active.launching)return;active.launching=true;pointer=null;disableLaunch(true);stage.dataset.fase='lancando';status.textContent='Dados lançados!';
  object.classList.remove('segurando');
  if(instant||reduce()){finish(true);return;}
  scatter(dx,dy);object.classList.add('lancando');
  // Keep cancellation possible until the genuine roll is committed.
  timer=setTimeout(()=>finish(true),1120);
 }
 stage.addEventListener('pointerdown',e=>{
  if(!active||active.launching||pointer||!e.isPrimary||e.button!==0)return;
  pointer={id:e.pointerId,x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,travel:0};
  stage.setPointerCapture(e.pointerId);object.classList.add('segurando');stage.dataset.fase='segurando';status.textContent='Chacoalhe para preparar ou deslize e solte para jogar.';
 });
 stage.addEventListener('pointermove',e=>{
  if(!pointer||pointer.id!==e.pointerId)return;
  const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;
  const passo=Math.hypot(e.clientX-pointer.lastX,e.clientY-pointer.lastY);pointer.travel+=passo;pointer.lastX=e.clientX;pointer.lastY=e.clientY;
  if(!reduce()){
   object.style.setProperty('--dx',Math.max(-95,Math.min(95,dx*.55))+'px');object.style.setProperty('--dy',Math.max(-95,Math.min(50,dy*.55))+'px');object.style.setProperty('--rot',Math.max(-30,Math.min(30,dx*.26))+'deg');
   object.style.setProperty('--sacode-tempo',Math.max(150,Math.min(420,420-passo*9))+'ms');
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
