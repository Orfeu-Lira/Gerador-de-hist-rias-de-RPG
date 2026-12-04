/* Backup portátil só das ferramentas manuais do Mesa. Não lê a conta, histórico de campanha ou sessão. */
(function(factory){
 'use strict';
 if(typeof module==='object'&&module.exports)module.exports=factory();
 else window.MesaExtrasBackup=factory();
})(()=>{
 'use strict';
 const formato='mesa-ferramentas-rpg',versao=1,limite=1800000;
 const areas=Object.freeze({ritmo:'Ritmo da sessão',jogador:'Jogador',viagem:'Viagem e espólios',bastidores:'Bastidores'});
 const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
 const txt=(n,min=0)=>v=>typeof v==='string'&&v.length<=n&&v.trim().length>=min;
 const num=(a,b,inteiro=true)=>v=>typeof v==='number'&&Number.isFinite(v)&&v>=a&&v<=b&&(!inteiro||Number.isSafeInteger(v));
 const bool=v=>typeof v==='boolean';
 const nulo=p=>v=>v===null||p(v);
 const arr=(n,p)=>v=>Array.isArray(v)&&v.length<=n&&v.every(p);
 const campos=shape=>v=>obj(v)&&Object.keys(v).length===Object.keys(shape).length&&Object.keys(shape).every(k=>Object.hasOwn(v,k)&&shape[k](v[k]));
 const data=num(1,8640000000000000);
 const nome=txt(54,1), id=txt(80,1), rol=txt(80), dia=num(0,90*60000), mes=num(0,30*24*3600000);
 const dado=num(1,999);
 const valores={
  ritmo:campos({
   sessao:campos({tempo:mes,inicio:nulo(data)}),
   intervalo:campos({minutos:num(1,90),fim:nulo(data),restante:dia}),
   checklist:campos({resumo:bool,preparo:bool,combinados:bool,decisoes:bool,recompensas:bool,proximo:bool}),
   pauta:arr(24,campos({id:num(1,Number.MAX_SAFE_INTEGER-1),texto:txt(120,1),feito:bool}))
  }),
  jogador:campos({
   cartoes:arr(24,campos({nome,detalhe:txt(280),dados:rol})),
   favoritas:arr(24,campos({nome,dados:txt(80,1)})),
   contadores:arr(24,campos({nome,max:num(1,999),atual:num(0,999)})),
   historico:arr(30,campos({nome,origem:v=>v==='cartoes'||v==='favoritas',tempo:num(0,8640000000000000),
    expressao:txt(80,1),total:num(-10000,100000),dados:arr(40,dado),extras:arr(40,dado),bonus:num(-999,999)}))
  }),
  viagem:campos({
   etapas:arr(30,campos({nome:txt(60,1),distancia:num(.01,100000,false)})),
   ritmo:num(.1,500,false),jornada:num(1,24,false),pessoas:num(1,100),dias:num(.25,365,false),
   comida:num(0,50,false),agua:num(0,100,false),roster:txt(700),vigilia:num(.25,24,false),
   turno:num(5,1440),saquePessoas:num(1,100),
   moedas:campos(Object.fromEntries(['cobre','prata','ouro','platina'].map(k=>[k,num(0,1000000000)])))
  }),
  bastidores:campos({
   relacoes:arr(150,campos({id,origem:txt(80,1),tipo:txt(65,1),destino:txt(80,1),descricao:txt(400)})),
   eventos:arr(150,campos({id,titulo:txt(100,1),data:txt(75,1),ordem:num(-999999,999999),descricao:txt(400)})),
   locais:arr(150,campos({id,nome:txt(100,1),etiquetas:txt(150),descricao:txt(400)}))
  })
 };
 const info=campos({formato:v=>v===formato,versao:v=>v===versao,criadoEm:v=>typeof v==='string'&&v.length<=26&&Number.isFinite(Date.parse(v)),areas:obj});
 function verificar(k,v){return Object.hasOwn(areas,k)&&valores[k](v);}
 function ler(texto){
  if(typeof texto!=='string'||!texto.trim()||texto.length>limite)throw Error('O arquivo vazio ou grande demais não pode ser aberto.');
  let a;try{a=JSON.parse(texto);}catch{throw Error('O arquivo não contém um backup válido do Mesa.');}
  if(!info(a))throw Error('Formato ou versão de backup incompatível.');
  const ks=Object.keys(a.areas);
  if(!ks.length||ks.length>4||ks.some(k=>!verificar(k,a.areas[k])))throw Error('O arquivo contém ferramentas ou registros inválidos.');
  return a;
 }
 function pausar(v,agora){
  const {sessao:s,intervalo:i}=v;
  return {...v,sessao:{tempo:Math.min(30*24*3600000,s.tempo+(s.inicio===null?0:Math.max(0,agora-s.inicio))),inicio:null},
   intervalo:{minutos:i.minutos,fim:null,restante:i.fim===null?i.restante:Math.max(0,Math.min(i.minutos*60000,i.fim-agora))}};
 }
 function montarArquivo(dados,agora=Date.now()){
  const entradas=Object.entries(dados).map(([k,v])=>{
   if(!verificar(k,v))throw Error('Não foi possível validar os registros de '+(Object.hasOwn(areas,k)?areas[k]:'uma área')+'. Nenhum arquivo foi baixado.');
   return [k,k==='ritmo'?pausar(v,agora):v];
  });
  if(!entradas.length)throw Error('Ainda não há dados salvos nessas ferramentas.');
  return {formato,versao,criadoEm:new Date(agora).toISOString(),areas:Object.fromEntries(entradas)};
 }
 function resumo(k,v){
  if(k==='ritmo')return v.pauta.length+' na pauta, '+Object.values(v.checklist).filter(Boolean).length+' itens marcados';
  if(k==='jogador')return v.cartoes.length+' cartões, '+v.favoritas.length+' favoritas, '+v.contadores.length+' contadores, '+v.historico.length+' rolagens';
  if(k==='viagem')return v.etapas.length+' etapas e os ajustes de viagem';
  return v.relacoes.length+' relações, '+v.eventos.length+' eventos e '+v.locais.length+' locais';
 }
 function montar(root,{dados,restaurar,compativel}){
  const doc=root.ownerDocument,win=doc.defaultView;
  const criar=(tag,t,cl)=>{const el=doc.createElement(tag);if(t)el.textContent=t;if(cl)el.className=cl;return el;};
  const b=(t,fn,cl)=>{const el=criar('button',t,cl);el.type='button';el.onclick=fn;return el;};
  const h=criar('h3','Cópia de segurança das ferramentas');
  const nota=criar('p','O arquivo guarda apenas os registros destas quatro áreas, sem histórico das campanhas, fichas, e-mail ou senha. Como ele pode conter anotações privadas, guarde-o num lugar seguro.','mx-muted');
  const card=criar('section','','mx-card'),acoes=criar('div','','mx-row'),previa=criar('div','','mx-backup-previa'),status=criar('p','','mx-muted');
  status.setAttribute('role','status');
  let arquivo=null,seq=0;
  const input=criar('input');input.type='file';input.accept='.json,application/json';input.id='mx-backup-arquivo';
  const label=criar('label','Selecionar um backup do Mesa');label.htmlFor=input.id;
  const baixar=b('Baixar cópia',()=>{
   try{
    const texto=JSON.stringify(montarArquivo(dados()),null,2);
    const blob=new win.Blob([texto],{type:'application/json'});
    if(blob.size>limite)throw Error('Os registros ultrapassaram o tamanho aceito.');
    const url=win.URL.createObjectURL(blob);
    const link=criar('a');link.href=url;link.download='mesa-ferramentas-'+new Date().toISOString().slice(0,10)+'.json';
    doc.body.append(link);link.click();link.remove();win.setTimeout(()=>win.URL.revokeObjectURL(url),30000);
    status.textContent='Cópia preparada. Confira os downloads do navegador.';
   }catch(e){status.textContent=e.message;}
  },'principal');
  acoes.append(baixar);card.append(h,nota,acoes,label,input,previa,status);root.append(card);
  if(!compativel){
   input.disabled=true;status.textContent='Este navegador não consegue restaurar arquivos nesta conta.';
  }
  input.addEventListener('change',async()=>{
   const t=++seq;
   previa.replaceChildren();arquivo=null;
   const file=input.files?.[0];if(!file){status.textContent='';return;}
   if(file.size>limite){status.textContent='Escolha um arquivo de até 1,8 MB.';return;}
   try{
    const lido=ler(await file.text());
    if(t!==seq||!card.isConnected)return;
    arquivo=lido;
    const atuais=dados(),f=criar('fieldset',null,'mx-backup-escolhas');
    f.append(criar('legend','Prévia: quais áreas restaurar?'));
    const selecionaveis=[];
    for(const [k,v] of Object.entries(arquivo.areas)){
     const atual=Object.hasOwn(atuais,k);
     const opcao=criar('label',null,'mx-backup-opcao');
     const c=criar('input');c.type='checkbox';c.value=k;c.checked=!atual;
     const texto=criar('span');texto.append(criar('strong',areas[k]),criar('small',resumo(k,v)+(atual?' · substitui dados deste navegador':' · sem dados salvos aqui')));
     opcao.append(c,texto);f.append(opcao);selecionaveis.push(c);
    }
    const confirmar=b('Restaurar áreas selecionadas',()=>{
     if(!arquivo)return;
     const ks=selecionaveis.filter(c=>c.checked).map(c=>c.value);
     if(!ks.length){status.textContent='Selecione ao menos uma área.';return;}
     const perda=ks.some(k=>Object.hasOwn(dados(),k));
     if(perda&&!win.confirm('Isto substitui os dados locais das áreas escolhidas. Se quiser guardá-los, baixe uma cópia antes. Restaurar mesmo assim?'))return;
     try{
      restaurar(Object.fromEntries(ks.map(k=>[k,k==='ritmo'?pausar(arquivo.areas[k],Date.now()):arquivo.areas[k]])));
      previa.replaceChildren();input.value='';arquivo=null;
      status.textContent='Restauração concluída. Abra as áreas escolhidas para conferir.';
      baixar.focus();
     }catch(e){status.textContent=e.message;}
    },'principal');
    previa.append(f,confirmar);status.textContent='Confira a prévia antes de restaurar. Nenhum dado foi alterado.';
   }catch(e){if(t===seq&&card.isConnected)status.textContent=e.message;}
  });
 }
 return {limite,ler,montarArquivo,montar,pausar};
});
