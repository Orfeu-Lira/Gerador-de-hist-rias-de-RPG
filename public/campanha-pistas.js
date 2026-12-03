'use strict';
window.mesaQuadroPistas=(()=>{
 const $=id=>document.getElementById(id);
 const painel=$('campanha-pistas'),aba=$('campanha-pistas-aba'),grade=$('pistas-grade'),filtros=$('pistas-filtros'),novo=$('pistas-nova');
 const foco=document.querySelector('[data-sessao-atalho=pistas]'),dialog=$('pistas-editor'),formCarta=$('pistas-form-carta'),formTeoria=$('pistas-form-teoria');
 const botoes=[...filtros.querySelectorAll('button')];
 const nomes={aberta:'Em aberto',resolvida:'Resolvidas',rascunho:'Bastidores'};
 const tipos={pista:'Pista',npc:'NPC',local:'Local',objeto:'Objeto'};
 const mensagens={criar:'Rascunho salvo. Só você vê esta pista.',editar:'Pista atualizada.',revelar:'Pista revelada ao grupo.',resolver:'Pista marcada como resolvida.',reabrir:'Pista reaberta.',descartar:'Rascunho descartado.',teoria:'Teoria registrada para o grupo.','apagar-teoria':'Teoria removida.'};
 const vazios={aberta:'Nenhuma pista em aberto por enquanto.',resolvida:'Nenhuma pista foi marcada como resolvida.',rascunho:'Crie uma pista privada. Ela só aparece para o grupo quando você a revelar.'};
 let sala=null,quadro=null,editor=null,filtro='aberta',leitura=null,envio=null,ultima=0;
 function tag(nome,texto='',classe=''){const e=document.createElement(nome);e.textContent=texto;if(classe)e.className=classe;return e;}
 function botao(texto,f){const b=tag('button',texto);b.type='button';b.onclick=f;return b;}
 const status=msg=>{$('pistas-status').textContent=msg;};
 const editorStatus=msg=>{$('pistas-editor-status').textContent=msg;};
 const podeEscrever=()=>quadro&&!quadro.arquivada;
 function limpar(){
  sala=null;quadro=null;editor=null;envio=null;leitura=null;ultima=0;filtro='aberta';
  dialog.close();formCarta.reset();formTeoria.reset();editorStatus('');
  for(const b of dialog.querySelectorAll('button[type=submit]'))b.disabled=false;
  status('');grade.replaceChildren();aba.hidden=true;foco.hidden=true;novo.hidden=true;filtros.hidden=true;
  $('pistas-arquivo').hidden=true;$('pistas-vazio').hidden=true;$('pistas-atualizar').disabled=false;
 }
 function salaAtual(c){
  if(sala&&sala.chave!==c.chave)limpar();
  sala=c;aba.hidden=!c.humana;foco.hidden=!c.humana;
 }
 function focoCarta(id){
  const h=document.getElementById('pista-'+id);if(h){h.focus();return;}
  $('pistas-titulo').focus();
 }
 function abrirEditor(acao,c){
  if(!podeEscrever()||envio)return;
  editor={chave:sala.chave,acao,c,id:c?.id||crypto.randomUUID(),teoria:acao==='teoria'?crypto.randomUUID():null};
  formCarta.reset();formTeoria.reset();editorStatus('');
  formTeoria.hidden=acao!=='teoria';formCarta.hidden=acao==='teoria';
  $('pistas-editor-titulo').textContent=acao==='teoria'?'Teoria sobre '+c.titulo:c?'Editar pista':'Nova pista privada';
  $('pistas-visibilidade').textContent=c&&c.estado!=='rascunho'?'As alterações ficarão visíveis aos participantes.':'Salva nos Bastidores. Revele só quando o grupo descobrir.';
  for(const k of ['titulo','tipo','texto'])if(c&&acao!=='teoria')formCarta.elements.namedItem(k).value=c[k];
  const alvos=$('pistas-teoria-alvo');alvos.replaceChildren(new Option('Sem vínculo',''));
  if(acao==='teoria')for(const a of quadro.cartas.filter(a=>a.id!==c.id&&a.estado!=='rascunho'))alvos.add(new Option(a.titulo,a.id));
  dialog.showModal();(acao==='teoria'?$('pistas-teoria-texto'):$('pistas-carta-titulo')).focus();
 }
 function trocar(k,id){
  filtro=k;pintar();
  if(id)focoCarta(id);
 }
 function pintar(){
  if(!quadro)return;
  const abertos=new Set([...grade.querySelectorAll('details[open]')].map(d=>d.dataset.id));
  const tocada=document.activeElement?.closest('.pistas-carta')?.dataset.id;
  $('pistas-arquivo').hidden=!quadro.arquivada;novo.hidden=!quadro.mestre||quadro.arquivada;filtros.hidden=false;
  const contagem={aberta:0,resolvida:0,rascunho:0};
  const visiveis=new Map(quadro.cartas.map(c=>[c.id,c]));
  for(const c of quadro.cartas)contagem[c.estado]++;
  if(filtro==='rascunho'&&!quadro.mestre)filtro='aberta';
  for(const b of botoes){const k=b.dataset.pistasFiltro;b.hidden=k==='rascunho'&&!quadro.mestre;b.textContent=nomes[k]+' ('+contagem[k]+')';b.setAttribute('aria-pressed',String(k===filtro));}
  const cartas=quadro.cartas.filter(c=>c.estado===filtro);
  const vazio=$('pistas-vazio');vazio.hidden=!!cartas.length;vazio.textContent=vazios[filtro];grade.replaceChildren();
  for(const c of cartas){
   const card=tag('article','','pistas-carta'),titulo=tag('h3',c.titulo);
   card.dataset.id=c.id;titulo.id='pista-'+c.id;titulo.tabIndex=-1;card.setAttribute('aria-labelledby',titulo.id);
   card.append(tag('span',tipos[c.tipo]+(c.estado==='rascunho'?' · Só o mestre':' · '+(c.estado==='resolvida'?'Resolvida':'Em aberto')),'pistas-etiqueta'),titulo);
   if(c.texto){const p=tag('p',c.texto);p.dataset.pistaTexto='';card.append(p);}
   const a=tag('div','','pistas-acoes');
   if(podeEscrever()&&quadro.mestre){
    a.append(botao('Editar',()=>abrirEditor('editar',c)));
    const cmd={id:c.id,revisao:c.revisao};
    if(c.estado==='rascunho'){
     a.append(botao('Revelar ao grupo',()=>salvar({...cmd,acao:'revelar'},false,'aberta')));
     a.append(botao('Descartar rascunho',()=>{if(confirm('Descartar esta pista privada?'))salvar({...cmd,acao:'descartar'});}));
    }else if(c.estado==='aberta')a.append(botao('Marcar resolvida',()=>salvar({...cmd,acao:'resolver'},false,'resolvida')));
    else a.append(botao('Reabrir pista',()=>salvar({...cmd,acao:'reabrir'},false,'aberta')));
   }
   if(c.estado!=='rascunho'&&podeEscrever()&&c.teorias.length<8)a.append(botao('Adicionar teoria',()=>abrirEditor('teoria',c)));
   if(a.children.length)card.append(a);
   if(c.estado!=='rascunho'){
    const d=tag('details');d.dataset.id=c.id;d.open=abertos.has(c.id);
    d.append(tag('summary','Teorias do grupo ('+c.teorias.length+')'));
    if(!c.teorias.length)d.append(tag('p','Nenhuma teoria registrada.'));
    else{
     const lista=tag('ul','','pistas-teorias');
     for(const t of c.teorias){
      const li=tag('li');li.append(tag('strong',t.apelido+(t.minha?' (você)':'')),tag('p',t.texto));
      const destino=t.alvo&&visiveis.get(t.alvo);
      if(destino){const b=botao('Ver vínculo: '+destino.titulo,()=>trocar(destino.estado,destino.id));li.append(b);}
      if(t.minha&&podeEscrever()){
       const b=botao('Apagar teoria',()=>{if(confirm('Apagar sua teoria?'))salvar({acao:'apagar-teoria',id:c.id,teoria:t.id});});li.append(b);
      }
      lista.append(li);
     }
     d.append(lista);
    }
    card.append(d);
   }
   grade.append(card);
  }
  if(tocada)focoCarta(tocada);
 }
 function receber(r,forcar=false){
  if(!quadro||r.revisao>quadro.revisao||r.arquivada!==quadro.arquivada||r.mestre!==quadro.mestre||forcar){
   quadro=r;pintar();
  }
 }
 async function ler(forcar=false){
  const a=sala;
  if(!a?.humana||painel.hidden||leitura||envio||(!forcar&&(dialog.open||Date.now()-ultima<12000)))return;
  const token={};leitura=token;ultima=Date.now();$('pistas-atualizar').disabled=true;
  if(!quadro)status('Abrindo quadro…');
  try{
   const r=await a.api('GET');
   if(leitura===token&&sala?.chave===a.chave&&!envio){receber(r);if(forcar||$('pistas-status').textContent==='Abrindo quadro…')status('');}
  }catch(e){
   if(leitura===token&&sala?.chave===a.chave){
    if([401,403,404].includes(e.status)){quadro=null;grade.replaceChildren();filtros.hidden=true;novo.hidden=true;$('pistas-vazio').hidden=true;if(dialog.open)dialog.close();}
    status(e.message);
   }
  }finally{
   if(leitura===token){leitura=null;$('pistas-atualizar').disabled=false;}
  }
 }
 async function salvar(cmd,modal=false,proximo=null){
  const a=sala;if(!a?.humana||envio||!podeEscrever())return;
  if(cmd.texto!==undefined&&cmd.acao==='teoria'&&!cmd.texto){editorStatus('Escreva uma teoria antes de publicar.');return;}
  if(['criar','editar'].includes(cmd.acao)&&!cmd.titulo){editorStatus('Informe um título para a pista.');return;}
  const token={};envio=token;
  const aviso=modal?editorStatus:status;aviso('Salvando…');
  const bot=dialog.querySelector('form:not([hidden]) button[type=submit]');if(modal)bot.disabled=true;
  try{
   const r=await a.api('POST',cmd);
   if(envio!==token)return;
   if(modal){editor=null;dialog.close();}
   if(proximo)filtro=proximo;
   if(cmd.acao==='teoria'){
    // Abra a conversa após publicar e mantenha o usuário na mesma pista.
    receber(r,true);
    const d=[...grade.querySelectorAll('details')].find(d=>d.dataset.id===cmd.id);if(d)d.open=true;
   }else receber(r,true);
   status(mensagens[cmd.acao]);if(proximo||modal)focoCarta(cmd.id);
  }catch(e){
   if(envio!==token)return;
   aviso(e.message);
   if(!modal&&e.status===409){envio=null;await ler(true);status(e.message);}
  }finally{if(envio===token)envio=null;if(bot&&sala?.chave===a.chave)bot.disabled=false;}
 }
 novo.onclick=()=>abrirEditor('criar',null);
 $('pistas-atualizar').onclick=()=>ler(true);
 for(const b of botoes)b.onclick=()=>trocar(b.dataset.pistasFiltro);
 $('pistas-editor-fechar').onclick=()=>{if(!envio)dialog.close();};
 dialog.oncancel=e=>{if(envio)e.preventDefault();};
 dialog.onclose=()=>{if(!dialog.open){editor=null;editorStatus('');}};
 formCarta.onsubmit=e=>{
  e.preventDefault();if(!editor)return;
  const {acao,c,id}=editor;
  salvar({acao,id,revisao:c?.revisao,titulo:$('pistas-carta-titulo').value.trim(),texto:$('pistas-carta-texto').value.trim(),tipo:$('pistas-carta-tipo').value},true,acao==='criar'?'rascunho':null);
 };
 formTeoria.onsubmit=e=>{
  e.preventDefault();if(editor)salvar({acao:'teoria',id:editor.id,teoria:editor.teoria,texto:$('pistas-teoria-texto').value.trim(),alvo:$('pistas-teoria-alvo').value||null},true);
 };
 return {limpar,sala:salaAtual,abrir:()=>ler(true),atualizar:()=>ler()};
})();
