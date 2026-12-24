'use strict';
window.mesaCampanhaSessao=(()=>{
 const get=id=>document.getElementById(id);
 const sala=get('campanha-sala'),foco=get('sessao-foco'),toolbar=get('sessao-toolbar');
 const atalhos=Object.fromEntries([...toolbar.querySelectorAll('[data-sessao-atalho]')].map(b=>[b.dataset.sessaoAtalho,b]));
 const artes={cripta:'Cripta iluminada por duas tochas',floresta:'Floresta de pinheiros sob uma lua dourada',orbita:'Planeta com anéis e uma nave entre as estrelas'};
 const resumoCampos={decisoes:'Decisões',pistas:'Pistas encontradas',pendencias:'O que ficou em aberto'};
 const nomes={cena:'Cena',resumo:'Resumo'};
 const camposImersao=['cenario','clima','periodo','evento','personagem','expressao'];
 const ativarImersao=get('sessao-imersao-ativar'),direcaoImersao=get('sessao-imersao-campos');
 const secoes=Object.fromEntries(Object.keys(nomes).map(k=>{
  const form=get('sessao-form-'+k);
  return [k,{form,cartao:get('sessao-'+k),corpo:get('sessao-'+k+'-conteudo'),
   remover:form.querySelector('[data-sessao-remover]'),recarregar:form.querySelector('[data-sessao-recarregar]'),
   status:form.querySelector('[data-sessao-status]'),publicado:null,rascunho:0,sujo:false,ocupado:false}];
 }));
 let contexto=null;
 const tag=(nome,texto)=>{const e=document.createElement(nome);e.textContent=texto;return e;};
 function controles(s){
  const fechado=!contexto?.editar||contexto.arquivada;
  for(const e of s.form.elements)e.disabled=fechado||s.ocupado;
  if(s===secoes.cena){
   direcaoImersao.hidden=!ativarImersao.checked;
   direcaoImersao.disabled=fechado||s.ocupado||!ativarImersao.checked;
  }
  const mudou=s.publicado?.revisao!==s.rascunho;
  s.recarregar.hidden=fechado||!mudou;
  s.remover.hidden=fechado||!s.publicado?.conteudo||mudou;
  if(!fechado&&mudou)s.form.querySelector('[type=submit]').disabled=true;
 }
 function preencher(s){
  s.form.reset();
  for(const [campo,valor] of Object.entries(s.publicado?.conteudo||{})){
   if(s===secoes.cena&&campo==='imersao'){
    ativarImersao.checked=!!valor;
    if(valor)for(const k of camposImersao)s.form.elements.namedItem(k).value=valor[k];
   }else{
    const input=s.form.elements.namedItem(campo);if(input)input.value=valor;
   }
  }
  s.rascunho=s.publicado?.revisao??0;s.sujo=false;controles(s);
 }
 function pintar(k,s,c,anunciar){
  s.cartao.hidden=!c;
  if(!c){
   if(s.cartao.contains(document.activeElement))foco.focus({preventScroll:true});
   s.cartao.open=false;s.corpo.replaceChildren();
   if(k==='cena'){get('sessao-cena-titulo').textContent='';get('sessao-som-status').textContent='';}
   return;
  }
  // Não troque os controles embaixo do foco do usuário ao atualizar por polling.
  if(s.corpo.contains(document.activeElement))s.cartao.querySelector('summary').focus({preventScroll:true});
  s.corpo.replaceChildren();
  if(k==='cena'){
   get('sessao-cena-titulo').textContent=c.titulo;
   get('sessao-som-status').textContent='';
   if(Object.hasOwn(artes,c.arte)){
    const img=document.createElement('img');img.src='./icons/cenas/'+c.arte+'.svg';
    img.alt=artes[c.arte];img.loading='lazy';img.decoding='async';img.width=800;img.height=270;s.corpo.append(img);
   }
   if(c.texto)s.corpo.append(tag('p',c.texto));
   const trilha=contexto.nomeTrilha(c.trilha);
   if(trilha){
    const b=tag('button','♫ Ouvir '+trilha);b.type='button';
    b.onclick=async()=>{
     if(b.disabled)return;
     const a=contexto;b.disabled=true;const status=get('sessao-som-status');
     status.textContent='Abrindo a trilha…';
     try{const msg=await a.tocar(c.trilha);if(contexto?.id===a.id&&b.isConnected)status.textContent=msg;}
     finally{b.disabled=false;}
    };
    s.corpo.append(b);
   }
  }else{
   for(const [chave,nome] of Object.entries(resumoCampos))if(c[chave]){
    const e=document.createElement('section');e.append(tag('h4',nome),tag('p',c[chave]));s.corpo.append(e);
   }
  }
  if(anunciar)get('sessao-anuncio').textContent=k==='cena'?'Nova cena na mesa: '+c.titulo:'O mestre atualizou o resumo da sessão.';
 }
 function sincronizar(d){
  for(const [k,s] of Object.entries(secoes)){
   const nova=d?.[k]||{revisao:0,conteudo:null};
   if(s.publicado&&nova.revisao<=s.publicado.revisao){controles(s);continue;}
   const anterior=s.publicado;s.publicado=nova;pintar(k,s,nova.conteudo,!!anterior);
   if(k==='cena')window.MesaImersao?.campanhaCena?.(nova.conteudo?.imersao??null,nova.conteudo?.titulo??'',nova.revisao);
   if(!s.sujo&&!s.ocupado)preencher(s);
   if(s.sujo&&!s.ocupado&&s.rascunho!==nova.revisao)s.status.textContent='Mudou em outra aba. Copie o rascunho antes de carregar a versão publicada.';
   controles(s);
  }
 }
 function mostrar(novo){
  if(contexto&&contexto.id!==novo.id)limpar();
  contexto=novo;toolbar.hidden=false;
  get('sessao-editor').hidden=!novo.editar||novo.arquivada;
  atalhos.mestre.hidden=!novo.editar||novo.arquivada;
  sincronizar(novo.dados);
 }
 function atualizarAtalhos(){
  atalhos.dados.hidden=get('campanha-dados-livres').hidden&&get('campanha-teste-ia').hidden;
 }
 function limpar(){
  contexto=null;window.MesaImersao?.campanhaCena?.(null,'',-1);toolbar.hidden=true;delete sala.dataset.sessaoFoco;foco.setAttribute('aria-pressed','false');
  get('sessao-editor').open=false;get('sessao-editor').hidden=true;
  get('sessao-anuncio').textContent='';get('sessao-som-status').textContent='';
  for(const [k,s] of Object.entries(secoes)){
   s.publicado=null;s.ocupado=false;s.status.textContent='';preencher(s);pintar(k,s,null,false);
  }
 }
 foco.onclick=()=>{
  const on=foco.getAttribute('aria-pressed')!=='true';
  sala.dataset.sessaoFoco=String(on);foco.setAttribute('aria-pressed',String(on));
  if(contexto?.segue())contexto.irFim();
 };
 for(const [k,b] of Object.entries(atalhos))b.onclick=()=>{
  if(k==='dados'){
   const livres=get('campanha-dados-livres');
   if(!livres.hidden){livres.open=true;livres.querySelector('summary').focus();}
   else if(!get('campanha-teste-ia').hidden)get('campanha-teste-rolar').focus();
   return;
  }
  contexto?.abrirAba(k);
 };
 for(const [k,s] of Object.entries(secoes)){
  s.form.oninput=()=>{s.sujo=true;if(k==='cena')controles(s);};
  async function salvar(c){
   const a=contexto;
   if(!a?.editar||a.arquivada||s.ocupado||s.rascunho!==s.publicado?.revisao)return;
   s.ocupado=true;s.status.textContent='Publicando…';controles(s);
   try{
    const d=await a.salvar(k,{revisao:s.rascunho,conteudo:c});
    if(contexto?.escopo!==a.escopo)return;
    sincronizar(d);preencher(s);
    s.status.textContent=c?nomes[k]+(k==='cena'?' publicada':' publicado')+' para esta mesa.':nomes[k]+(k==='cena'?' retirada':' retirado')+' da sessão.';
   }catch(e){
    if(contexto?.escopo!==a.escopo)return;
    s.status.textContent=e.message;
    if(e.status===409)await a.atualizar();
   }finally{
    if(contexto?.escopo===a.escopo){s.ocupado=false;controles(s);}
   }
  }
  s.form.onsubmit=ev=>{
   ev.preventDefault();
   const c=Object.fromEntries([...new FormData(s.form)].map(([key,value])=>[key,value.trim()]));
   if(k==='cena'){
    const imersao=Object.fromEntries(camposImersao.map(campo=>[campo,c[campo]??'']));
    for(const campo of camposImersao)delete c[campo];
    delete c['imersao-ativar'];
    if(ativarImersao.checked)c.imersao=imersao;
   }
   if(k==='cena'&&!c.titulo){s.status.textContent='Informe um título pra cena.';return;}
   if(k==='resumo'&&!Object.values(c).some(Boolean)){s.status.textContent='Preencha pelo menos uma parte do resumo.';return;}
   salvar(c);
  };
  s.remover.onclick=()=>salvar(null);
  s.recarregar.onclick=()=>{preencher(s);s.status.textContent='Versão publicada carregada.';};
 }
 return {limpar,mostrar,atualizarAtalhos};
})();
