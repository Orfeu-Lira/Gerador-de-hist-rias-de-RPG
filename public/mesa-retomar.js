/* O painel reutiliza as duas listas autorizadas; não lê histórias ou chats no Início. */
(function(factory){
 'use strict';
 if(typeof module==='object'&&module.exports)module.exports=factory();
 else window.MesaRetomar=factory();
})(()=>{
 'use strict';
 const data=v=>{const n=typeof v==='string'?Date.parse(v):NaN;return Number.isFinite(n)?n:0;};
 const idValido=v=>(typeof v==='string'||(Number.isSafeInteger(v)&&v>0))&&/^[1-9]\d{0,17}$/.test(String(v));
 function resumir(tipo,lista){
  if(!Array.isArray(lista))return [];
  const vistos=new Set(),itens=[];
  for(const l of lista){
   if(!idValido(l?.id)||vistos.has(String(l.id))||typeof l.titulo!=='string'||!l.titulo.trim()||l.encerrada||l.encerradaEm)continue;
   if(tipo==='online'&&l.estado!=='ativo')continue;
   const id=String(l.id);vistos.add(id);
   itens.push({id,titulo:l.titulo.trim().slice(0,160),quando:data(l.atualizado_em),ia:l.modo_mestre==='ia',
    acoes:Number.isSafeInteger(Number(l.turno_atual))?Math.max(0,Number(l.turno_atual)):0});
  }
  if(tipo==='solo')itens.sort((a,b)=>b.quando-a.quando);
  return itens.slice(0,2);
 }
 function criar({api,alvo,abrirSolo,abrirOnline,listaSolo,listaOnline,atual}){
  const doc=alvo.ownerDocument, cr=(tag,texto,classe)=>{
   const n=doc.createElement(tag);if(texto)n.textContent=texto;if(classe)n.className=classe;return n;
  };
  let versao=0, cache=null;
  const escopo=()=>atual();
  const limpar=()=>{versao++;alvo.hidden=true;alvo.replaceChildren();};
  const blocos=[
   ['solo','RPG Solo','/api/solo/campanhas',abrirSolo,listaSolo],
   ['online','Campanhas online','/api/comunidade/campanhas',abrirOnline,listaOnline]
  ];
  function botao(rotulo,acao,classe){
   const b=cr('button',rotulo,classe);b.type='button';b.onclick=acao;return b;
  }
  function desenhar(resultado){
   const foco=doc.activeElement?.dataset?.retomarAcao;
   const head=cr('div',null,'mesa-retomar-cabecalho');
   const h=cr('h2','Retomar jogo');h.id='mesa-retomar-titulo';
   const recarregar=botao('Atualizar',()=>abrir(true));recarregar.dataset.retomarAcao='atualizar';
   recarregar.disabled=resultado?.some(r=>r===null)??true;
   head.append(h,recarregar);
   const grid=cr('div',null,'mesa-retomar-grid');
   for(const [i,[tipo,rotulo,_,reabrir,verLista]] of blocos.entries()){
    const s=cr('section',null,'mesa-retomar-grupo');s.append(cr('h3',rotulo));
    const r=resultado?.[i];
    if(!r)s.append(cr('p','Buscando jogos em andamento…','suave'));
    else if(!r.ok)s.append(cr('p','Lista indisponível aqui. Abra a aba para conferir.','suave'));
    else if(!r.itens.length)s.append(cr('p',tipo==='solo'?'Nenhuma aventura Solo em andamento.':'Nenhuma mesa online em andamento.','suave'));
    else for(const item of r.itens){
     const linha=cr('article',null,'mesa-retomar-item');
     const texto=cr('div');texto.append(cr('strong',item.titulo));
     texto.append(cr('span',tipo==='solo'?(item.acoes===1?'1 ação registrada':item.acoes+' ações registradas'):(item.ia?'Mestre IA':'Mestre humano'),'suave'));
     const b=botao(tipo==='solo'?'Continuar Solo':'Abrir mesa',()=>reabrir(item.id),'principal');
     b.dataset.retomarAcao=tipo+':'+item.id;
     b.setAttribute('aria-label',b.textContent+': '+item.titulo);linha.append(texto,b);s.append(linha);
    }
    const lista=botao('Ver '+(tipo==='solo'?'aventuras Solo':'todas as mesas'),verLista);lista.dataset.retomarAcao=tipo+':lista';
    s.append(lista);grid.append(s);
   }
   alvo.replaceChildren(head,grid);alvo.hidden=false;
   if(foco)[...alvo.querySelectorAll('button')].find(n=>n.dataset.retomarAcao===foco)?.focus({preventScroll:true});
  }
  async function abrir(forcar=false){
   const sessao=escopo();if(!sessao){limpar();return;}
   if(!forcar&&cache?.sessao===sessao&&Date.now()-cache.hora<20000){desenhar(cache.dados);return;}
   const v=++versao, dados=[null,null], valida=()=>v===versao&&sessao===escopo();
   desenhar(dados);
   await Promise.all(blocos.map(async([tipo,_,url],i)=>{
    try{const lista=await api(url);if(!Array.isArray(lista))throw Error();dados[i]={ok:true,itens:resumir(tipo,lista)};}
    catch{dados[i]={ok:false,itens:[]};}
    if(valida())desenhar(dados);
   }));
   if(valida()&&dados.every(r=>r?.ok))cache={sessao,hora:Date.now(),dados};
  }
  return {abrir,limpar};
 }
 return {criar,resumir};
});
