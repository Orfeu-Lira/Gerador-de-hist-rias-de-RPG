/* Busca privada por nome num só ponto: nenhum conteúdo é pesquisado ou colocado no endereço. */
(()=>{
 'use strict';
 const nomes={solo:'RPG Solo',mesa:'Campanhas online',ficha:'Minhas fichas',historia:'Histórias salvas'};
 function criar({alvo,api,atual,abrir}){
  const doc=alvo.ownerDocument;
  function add(p,tag,txt,cls){const n=doc.createElement(tag);if(txt)n.textContent=txt;if(cls)n.className=cls;p.append(n);return n;}
  add(alvo,'summary','Buscar no Mesa');
  const form=add(alvo,'form',null,'mesa-busca-form');
  form.setAttribute('role','search');form.setAttribute('aria-label','Buscar na minha biblioteca');
  const campo=add(form,'label','Nome ou parte do nome');
  const q=add(campo,'input');q.type='search';q.required=true;q.minLength=2;q.maxLength=100;q.autocomplete='off';q.placeholder='Ex.: Cripta, Corvos, Vaelis';
  const categoria=add(form,'label','Categoria');
  const tipo=add(categoria,'select');
  for(const [k,nome] of Object.entries({tudo:'Todas as categorias',...nomes}))add(tipo,'option',nome).value=k;
  const botao=add(form,'button','Buscar','principal');botao.type='submit';
  const status=add(alvo,'p',null,'suave');status.setAttribute('role','status');
  const resultados=add(alvo,'div',null,'mesa-busca-resultados');
  let revisao=0;
  const limpar=()=>{
   revisao++;form.reset();q.setCustomValidity('');botao.disabled=false;status.textContent='';resultados.replaceChildren();alvo.open=false;
  };
  q.oninput=()=>q.setCustomValidity('');
  form.onsubmit=async e=>{
   e.preventDefault();
   const termo=q.value.trim();if(termo.length<2){q.setCustomValidity('Digite pelo menos dois caracteres.');q.reportValidity();return;}
   const sessao=atual();if(!sessao)return;
   const r=++revisao, filtro=tipo.value;const ok=()=>r===revisao&&sessao===atual();
   botao.disabled=true;status.textContent='Buscando…';resultados.replaceChildren();
   try{
    const resp=await api('/api/biblioteca/busca','POST',{q:termo,tipo:filtro});
    if(!ok())return;
    const itens=(Array.isArray(resp?.itens)?resp.itens:[]).filter(v=>Object.hasOwn(nomes,v?.tipo)&&/^[1-9]\d{0,17}$/.test(v.id)&&typeof v.titulo==='string');
    if(!itens.length){status.textContent='Nenhum resultado. Tente outro nome ou escolha todas as categorias.';return;}
    status.textContent=itens.length===1?'1 resultado.':itens.length+' resultados.';
    for(const [k,nome] of Object.entries(nomes)){
     const lista=itens.filter(v=>v.tipo===k);if(!lista.length)continue;
     const grupo=add(resultados,'section',null,'mesa-busca-grupo');
     add(grupo,'h3',nome);
     const ul=add(grupo,'ul');
     for(const v of lista){
      const li=add(ul,'li'),b=add(li,'button',v.titulo);
      b.type='button';
      if(v.encerrada)add(b,'small','Concluída · abrir arquivo');
      b.onclick=()=>{if(ok())abrir(k,v.id);};
     }
     if(filtro==='tudo'&&lista.length===6)add(grupo,'p','Para ver mais resultados, filtre por esta categoria.','suave');
     if(filtro!=='tudo'&&lista.length===30)add(grupo,'p','Refine o nome se não achou o registro.','suave');
    }
   }catch(e){if(ok())status.textContent=e.message||'Não foi possível buscar. Tente novamente.';}
   finally{if(ok())botao.disabled=false;}
  };
  return {limpar};
 }
 window.MesaBusca={criar};
})();
