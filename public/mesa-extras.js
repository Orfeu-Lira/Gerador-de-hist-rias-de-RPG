// Ferramentas manuais pessoais: os módulos são baixados só ao abrir a área.
(()=>{
 'use strict';
 const rotas=Object.freeze({
  ritmo:'/mesa-extras-ritmo.js?v=1',
  jogador:'/mesa-extras-jogador.js?v=1',
  viagem:'/mesa-extras-viagem.js?v=1',
  bastidores:'/mesa-extras-bastidores.js?v=1',
  backup:'/mesa-extras-backup.js?v=1'
 });
 const titulos={ritmo:'Ritmo da sessão',jogador:'Ferramentas do jogador',viagem:'Viagem e espólios',bastidores:'Bastidores',backup:'Backup'};
 const tela=document.getElementById('v-extras');
 const corpo=document.getElementById('mx-conteudo');
 const estado=document.getElementById('mx-estado');
 const titulo=document.getElementById('mx-area-titulo');
 const botoes=[...tela.querySelectorAll('[data-mx-area]')];
 const modulos=new Map();
 const memoria=new Map();
 let token=0,desmontar,conta=null,identidade=null,selecionada='ritmo';
 const conhecida=area=>Object.hasOwn(rotas,area);
 function escopo(perfil){
  const email=typeof perfil?.email==='string'?perfil.email.trim().toLowerCase():'';
  if(email&&globalThis.crypto?.subtle){
   return globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode('mesa-extras-v1:'+email))
    .then(buf=>({id:Array.from(new Uint8Array(buf),b=>b.toString(16).padStart(2,'0')).join(''),persistente:true}))
    .catch(()=>({id:perfil?.perfilSessao||'temporario',persistente:false}));
  }
  return Promise.resolve({id:perfil?.perfilSessao||'temporario',persistente:false});
 }
 const chaveArea=(escopo,area)=>'mesa-extras-v1:'+escopo.id+':'+area;
 function armazenamento(escopo,area){
  const chave=chaveArea(escopo,area);
  return {
   load(fallback){
    if(memoria.has(chave))return JSON.parse(memoria.get(chave));
    if(!escopo.persistente)return fallback;
    try{const v=localStorage.getItem(chave);return v===null?fallback:JSON.parse(v);}
    catch{return fallback;}
   },
   save(dados){
    let v;
    try{v=JSON.stringify(dados);if(!v||v.length>400000)return false;}
    catch{return false;}
    memoria.set(chave,v);
    if(!escopo.persistente){estado.textContent='Salvo temporariamente nesta aba.';return false;}
    try{localStorage.setItem(chave,v);memoria.delete(chave);estado.textContent='';return true;}
    catch{estado.textContent='Este navegador não permite salvar agora. As mudanças ficam só nesta aba.';return false;}
   }
  };
 }
 function dadosBackup(espaco){
  return Object.fromEntries(Object.keys(rotas).filter(k=>k!=='backup').map(k=>[k,armazenamento(espaco,k).load(null)]).filter(([,v])=>v!==null));
 }
 function restaurarBackup(espaco,dados){
  if(!espaco.persistente)throw Error('Este navegador não permite restaurar os registros.');
  const alteracoes=Object.entries(dados).map(([k,v])=>{
   const chave=chaveArea(espaco,k);return {chave,antes:localStorage.getItem(chave),valor:JSON.stringify(v)};
  });
  const aplicadas=[];
  try{for(const item of alteracoes){localStorage.setItem(item.chave,item.valor);aplicadas.push(item);}}
  catch{
   let recuperado=true;
   for(const {chave,antes} of aplicadas.reverse()){
    try{if(antes===null)localStorage.removeItem(chave);else localStorage.setItem(chave,antes);}
    catch{recuperado=false;}
   }
   throw Error(recuperado?'Não foi possível restaurar. Os dados anteriores foram mantidos.':'A restauração foi interrompida. Confira os dados antes de tentar novamente.');
  }
  for(const {chave} of alteracoes)memoria.delete(chave);
 }
 function limpar(){
  token++;
  if(typeof desmontar==='function')desmontar();
  desmontar=null;
  corpo.replaceChildren();
  corpo.removeAttribute('aria-busy');
  estado.textContent='';
 }
 function fechar(){limpar();conta=null;}
 async function abrir(perfil,area){
  if(!perfil?.logado){fechar();identidade=null;memoria.clear();return;}
  const proxima=perfil.perfilSessao||perfil.email||null;
  if(proxima!==identidade){identidade=proxima;memoria.clear();selecionada='ritmo';}
  conta=perfil;
  if(conhecida(area))selecionada=area;
  const alvo=selecionada;
  limpar();
  const tentativa=token;
  titulo.textContent=titulos[alvo];
  for(const b of botoes)b.setAttribute('aria-pressed',String(b.dataset.mxArea===alvo));
  corpo.setAttribute('aria-busy','true');
  estado.textContent='Carregando ferramentas…';
  if(!modulos.has(alvo))modulos.set(alvo,import(rotas[alvo]).catch(e=>{modulos.delete(alvo);throw e;}));
  try{
   const [espaco]=await Promise.all([escopo(perfil),modulos.get(alvo)]);
   if(tentativa!==token||tela.hidden)return;
   if(alvo==='backup'){
    estado.textContent='';
    window.MesaExtrasBackup.montar(corpo,{dados:()=>dadosBackup(espaco),restaurar:d=>restaurarBackup(espaco,d),compativel:espaco.persistente});
    return;
   }
   const montar=window.MesaExtrasModules?.[alvo];
   if(typeof montar!=='function')throw Error('Não foi possível abrir as ferramentas.');
   estado.textContent='';
   desmontar=montar(corpo,armazenamento(espaco,alvo));
  }catch{
   if(tentativa!==token)return;
   estado.textContent='Não foi possível carregar esta área. Toque nela para tentar de novo.';
  }finally{if(tentativa===token)corpo.removeAttribute('aria-busy');}
 }
 for(const b of botoes)b.addEventListener('click',()=>{if(conta)abrir(conta,b.dataset.mxArea);});
 window.MesaExtras={abrir,fechar};
})();
