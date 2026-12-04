/* Opção por aparelho, integrada ao sino. A permissão só é pedida no toque. */
(()=>{
 const $=id=>document.getElementById(id);
 const painel=$('mesa-push-opcao'),estado=$('mesa-push-estado'),alternar=$('mesa-push-alternar'),teste=$('mesa-push-teste');
 const base='/api/notificacoes/push';
 let reg=null,chave=null,sub=null,ativo=false,ocupado=false,geracao=0;
 const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 const instalado=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
 function suporte(){
  if(ios&&!instalado)return 'No iPhone ou iPad, abra no Safari, use Compartilhar → Adicionar à Tela de Início e abra o ícone do Mesa.';
  if(!isSecureContext||!('serviceWorker' in navigator)||!('PushManager' in window)||!('Notification' in window))return 'Este navegador não recebe avisos do sistema. Os avisos seguem disponíveis no sino.';
  if(Notification.permission==='denied')return 'As notificações estão bloqueadas. Libere a permissão do Mesa nas configurações do navegador ou do aparelho.';
  return '';
 }
 function render(mensagem){
  estado.textContent=mensagem;
  alternar.textContent=ativo?'Desativar neste aparelho':'Ativar neste aparelho';
  alternar.classList.toggle('principal',!ativo);
  alternar.hidden=!chave;
  alternar.disabled=ocupado||(!ativo&&!!suporte());
  teste.hidden=!ativo;
  teste.disabled=ocupado;
 }
 const normal=()=>ativo?'Ativas neste aparelho. O Mesa não mostra o conteúdo privado na tela bloqueada.':'Receba mensagens, convites e outros avisos mesmo com o Mesa fechado.';
 const post=(s,d)=>api(base+'/'+s,'POST',d);
 const obterReg=()=>new Promise((resolve,reject)=>{
  const t=setTimeout(()=>reject(Error('O navegador ainda não preparou as notificações. Atualize o Mesa e tente de novo.')),7000);
  navigator.serviceWorker.ready.then(v=>{clearTimeout(t);resolve(v);},e=>{clearTimeout(t);reject(e);});
 });
 function bytes(v){return Uint8Array.from(atob(v.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(v.length/4)*4,'=')),c=>c.charCodeAt(0));}
 async function verificar(){
  if(ocupado||!eu.logado)return;
  painel.hidden=false;
  const id=++geracao,sessao=eu.perfilSessao;
  const mesmo=()=>id===geracao&&eu.logado&&sessao===eu.perfilSessao;
  ocupado=true;chave=null;ativo=false;
  const problema=suporte();
  render(problema||'Verificando notificações deste aparelho…');
  try{
   // Uma permissão negada ainda permite desativar uma inscrição já existente.
   if((ios&&!instalado)||!('serviceWorker' in navigator)||!('PushManager' in window)||!('Notification' in window)||!isSecureContext)return;
   const cfg=await api(base+'/config');
   if(!mesmo())return;
   chave=cfg.chavePublica;
   if(!chave){render('Os avisos do sistema estão disponíveis no Mesa publicado.');return;}
   reg=await obterReg();sub=await reg.pushManager.getSubscription();
   const status=sub?await post('estado',{endpoint:sub.endpoint}):null;
   if(!mesmo())return;
   ativo=!!status?.ativo;
   render(problema||normal());
  }catch(e){if(mesmo()){chave=null;render(e.message);}}
  finally{ocupado=false;if(mesmo())render(estado.textContent);}
 }
 alternar.addEventListener('click',async()=>{
  if(ocupado||!chave||!reg||!eu.logado)return;
  ocupado=true;render(ativo?'Desativando…':'Solicitando permissão…');
  const sessao=eu.perfilSessao;
  const confere=()=>{if(!eu.logado||sessao!==eu.perfilSessao)throw Error('A sessão mudou. Abra o sino e tente de novo.');};
  try{
   if(ativo){
    if(sub){
     await post('desativar',{endpoint:sub.endpoint});confere();
     ativo=false;
     await sub.unsubscribe().catch(()=>{});
    }
    sub=null;render('Notificações desativadas neste aparelho.');return;
   }
   // Chamado antes do primeiro await de rede, dentro do gesto exigido no iOS.
   const permissao=await Notification.requestPermission();confere();
   if(permissao!=='granted'){render(suporte()||'Permissão não concedida. Você pode tentar novamente quando quiser.');return;}
   const key=bytes(chave),anterior=sub?.options?.applicationServerKey;
   if(sub&&anterior&&new Uint8Array(anterior).join(',')!==key.join(',')){
    await sub.unsubscribe();sub=null;
   }
   if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
   confere();
   const r=await post('ativar',sub.toJSON());confere();
   ativo=r.ativo===true;render(normal());
  }catch(e){render(e.message||'Não foi possível concluir a alteração.');}
  finally{ocupado=false;render(estado.textContent);}
 });
 teste.addEventListener('click',async()=>{
  if(ocupado||!ativo||!sub||!eu.logado)return;
  ocupado=true;render('Enviando uma notificação de teste…');
  try{await post('teste',{endpoint:sub.endpoint});render('Teste enviado. Confira a central de notificações do aparelho.');}
  catch(e){render(e.message);}
  finally{ocupado=false;render(estado.textContent);}
 });
 $('notificacoes-abrir').addEventListener('click',()=>{if(!$('notificacoes-painel').hidden)verificar();});
 let chegou=new URL(location.href).searchParams.get('aviso')==='push';
 function abrirAvisos(){
  if(!eu.logado)return;
  chegou=false;
  const url=new URL(location.href);
  if(url.searchParams.get('aviso')==='push'){url.searchParams.delete('aviso');history.replaceState(history.state,'',url);}
  if($('notificacoes-painel').hidden)$('notificacoes-abrir').click();
  else notificacoesAtualizar(true);
 }
 if(chegou){
  const obs=new MutationObserver(()=>{if(!chegou||eu.logado){obs.disconnect();if(chegou)abrirAvisos();}});
  obs.observe($('mesa-notificacoes'),{attributes:true,attributeFilter:['hidden']});
  if(eu.logado){obs.disconnect();abrirAvisos();}
 }
 navigator.serviceWorker?.addEventListener('message',e=>{if(e.data?.tipo==='mesa-abrir-notificacoes')abrirAvisos();});
})();
