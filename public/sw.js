/* Mesa PWA. Cache estritamente limitado a recursos públicos estáticos. */
const CACHE_NAME='mesa-shell-v2';
const STATIC=['/offline.html','/style.css','/app.js','/dice-rules.js','/icons/mesa-192.png','/icons/mesa-512.png','/manifest.webmanifest'];
self.addEventListener('install',event=>{
 event.waitUntil(caches.open(CACHE_NAME).then(cache=>cache.addAll(['/offline.html'])));
 self.skipWaiting();
});
self.addEventListener('activate',event=>{
 event.waitUntil(Promise.all([caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('mesa-shell-')&&k!==CACHE_NAME).map(k=>caches.delete(k)))),self.clients.claim()]));
});
self.addEventListener('fetch',event=>{
 const req=event.request;
 if(req.method!=='GET'||new URL(req.url).origin!==self.location.origin)return;
 const url=new URL(req.url);
 // Nunca armazenar API, configurações privadas, URLs com tokens, cookies, páginas autenticadas ou respostas pessoais.
 if(url.pathname.startsWith('/api/')||url.pathname==='/config.js'||url.search||req.headers.has('Authorization'))return;
 if(req.mode==='navigate'){
  event.respondWith(fetch(req).catch(()=>caches.match('/offline.html')));
  return;
 }
 if(!STATIC.includes(url.pathname))return;
 event.respondWith(fetch(req).then(response=>{
  if(response.ok&&response.type==='basic'){const clone=response.clone();event.waitUntil(caches.open(CACHE_NAME).then(c=>c.put(req,clone)));}
  return response;
 }).catch(()=>caches.match(req)));
});

// O serviço de push recebe só uma categoria. Não recebe nomes, conversas, IDs ou links pessoais.
const AVISOS_PUSH=Object.freeze({
 mensagem:'Você recebeu uma nova mensagem.',
 solicitacao:'Você recebeu uma solicitação de amizade.',
 amizade:'Uma solicitação de amizade foi aceita.',
 convite:'Você recebeu um convite de campanha.',
 ficha:'Uma ficha foi compartilhada com você.',
 conta:'Você tem um novo aviso da conta.',
 teste:'As notificações do Mesa estão funcionando neste aparelho.'
});
self.addEventListener('push',event=>{
 let tipo;
 try{tipo=event.data?.json()?.tipo;}catch{/* Versões futuras usam o texto genérico. */}
 event.waitUntil(self.registration.showNotification('Mesa',{
  body:Object.hasOwn(AVISOS_PUSH,tipo)?AVISOS_PUSH[tipo]:'Você tem um novo aviso no Mesa.',
  icon:'/icons/mesa-192.png',tag:'mesa-avisos'
 }));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil((async()=>{
  const janelas=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  const janela=janelas.find(c=>{const u=new URL(c.url);return u.origin===self.location.origin&&u.pathname==='/';});
  if(janela){
   try{await janela.focus();janela.postMessage({tipo:'mesa-abrir-notificacoes'});return;}catch{/* Abre uma janela nova se a anterior fechou. */}
  }
  await self.clients.openWindow(new URL('/?aviso=push',self.location.origin).href);
 })());
});
