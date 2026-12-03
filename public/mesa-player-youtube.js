'use strict';
const mesaPlayerYouTube=(()=>{
 let carregando=null, atual=null;
 function carregar(){
  if(typeof window.YT?.Player==='function')return Promise.resolve(window.YT);
  if(carregando)return carregando;
  carregando=new Promise((resolve,reject)=>{
   const tag=document.createElement('script');
   tag.src='https://www.youtube.com/iframe_api';tag.async=true;
   const anterior=window.onYouTubeIframeAPIReady;
   const falhar=()=>{
    clearTimeout(timer);tag.remove();
    if(window.onYouTubeIframeAPIReady===pronto)window.onYouTubeIframeAPIReady=anterior;
    reject(Error('API do YouTube indisponível.'));
   };
   const pronto=()=>{
    if(typeof window.YT?.Player!=='function'){falhar();return;}
    clearTimeout(timer);window.onYouTubeIframeAPIReady=anterior;
    resolve(window.YT);
    if(typeof anterior==='function')anterior();
   };
   const timer=setTimeout(falhar,9000);
   window.onYouTubeIframeAPIReady=pronto;
   tag.onerror=falhar;document.head.append(tag);
  }).catch(e=>{carregando=null;throw e;});
  return carregando;
 }
 function aplicar(s,gesto=false){
  if(!s.pronto)return;
  try{
   s.player.setVolume(s.volume);
   if(s.volume===0)s.player.mute();
   else if(gesto&&s.player.isMuted())s.player.unMute();
  }catch{if(atual===s)s.callbacks.falhou('Use o volume do próprio vídeo ou do aparelho.');}
 }
 async function vincular(frame,volume,callbacks){
  const s={frame,volume,callbacks,player:null,pronto:false,timer:null};atual=s;
  try{
   const YT=await carregar();
   if(atual!==s||!frame.isConnected)return;
   s.timer=setTimeout(()=>{if(atual===s&&!s.pronto)callbacks.falhou('Controle do Mesa indisponível. Use o volume do vídeo ou abra no YouTube.');},10000);
   s.player=new YT.Player(frame,{events:{
    onReady:e=>{
     if(atual!==s)return;
     clearTimeout(s.timer);s.player=e.target;s.pronto=true;aplicar(s);
     if(document.hidden)s.player.pauseVideo();
    },
    onStateChange:e=>{if(atual===s)callbacks.tocando(e.data===1);},
    onError:()=>{if(atual===s){clearTimeout(s.timer);callbacks.falhou('Este vídeo não tocou no player. Use Abrir no YouTube.');}}
   }});
  }catch{if(atual===s)callbacks.falhou('Controle do Mesa indisponível. Ajuste o volume no vídeo ou no aparelho.');}
 }
 function volume(v){
  if(atual){atual.volume=Math.round(Math.max(0,Math.min(100,v)));aplicar(atual,true);}
 }
 function fechar(){
  const s=atual;atual=null;
  if(s){clearTimeout(s.timer);try{s.player?.destroy();}catch{}}
 }
 // O vídeo continua ao trocar de tela do Mesa, mas não quando o app fica oculto.
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&atual?.pronto)try{atual.player.pauseVideo();}catch{}
 });
 return {vincular,volume,fechar};
})();
