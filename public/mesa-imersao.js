'use strict';
// Camada de apresentação: não altera regras, resultados, turnos ou mensagens.
(function(factory){
 const core=factory();
 if(typeof module==='object'&&module.exports)module.exports=core;
 if(typeof window==='undefined'||!window.document)return;
 const $=id=>document.getElementById(id), tag=(t,txt='',cls='')=>{const n=document.createElement(t);n.textContent=txt;if(cls)n.className=cls;return n;};
 const key='mesa-imersao-v1', prefs=core.preferencias((()=>{try{return JSON.parse(localStorage.getItem(key))}catch{return null}})());
 const views={}, forms={}, estado={solo:null,campanha:null};
 const rotulos=core.rotulos;
 // Gravações não musicais existentes, disponibilizadas pelos autores em domínio público.
 const biblioteca={
  chuva:{nome:'Chuva',url:'https://upload.wikimedia.org/wikipedia/commons/0/0e/Rain_%281%29.ogg',autor:'ezwa',fonte:'https://commons.wikimedia.org/wiki/File:Rain_(1).ogg',loop:true},
  tempestade:{nome:'Chuva e trovões',url:'https://upload.wikimedia.org/wikipedia/commons/4/42/Rain_and_thunder.ogg',autor:'Caesar',fonte:'https://commons.wikimedia.org/wiki/File:Rain_and_thunder.ogg',loop:true},
  passos:{nome:'Passos na floresta',url:'https://upload.wikimedia.org/wikipedia/commons/1/10/Forest_track.ogg',autor:'tball74',fonte:'https://commons.wikimedia.org/wiki/File:Forest_track.ogg',loop:false},
  porta:{nome:'Porta rangendo',url:'https://upload.wikimedia.org/wikipedia/commons/7/74/Door_handle_creaking.ogg',autor:'stephan',fonte:'https://commons.wikimedia.org/wiki/File:Door_handle_creaking.ogg',loop:false}
 };
 let som=null,url=null,arquivo=null,donoAudio=null,origemAudio='local';
 function ativo(tipo){const root=$(tipo==='solo'?'solo-jogo':'campanha-sala');return !!root&&!root.closest('[hidden]')&&!document.hidden;}
 function movimento(){return !document.documentElement.classList.contains('mesa-movimento-reduzido')&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&prefs.visual==='completo';}
 function criarPainel(tipo){
  const pai=$(tipo==='solo'?'solo-mensagens':'campanha-historico')?.parentElement;
  if(!pai)return;
  const card=tag('section','','imersao-cena');card.hidden=true;card.dataset.imersaoModo=tipo;card.setAttribute('aria-label','Ambiente da cena');
  const arte=tag('div','','imersao-paisagem');arte.setAttribute('aria-hidden','true');arte.append(tag('div','','imersao-clima'),tag('div','','imersao-luz'));
  const conteudo=tag('div','','imersao-conteudo'),sob=tag('span','AMBIENTE DA CENA','imersao-sobre'),titulo=tag('strong','','imersao-titulo'),meta=tag('span','','imersao-meta');
  conteudo.append(sob,titulo,meta);
  const npc=tag('div','','imersao-npc'),avatar=tag('span','','imersao-avatar'),nome=tag('div'),n=tag('strong'),exp=tag('small');avatar.setAttribute('aria-hidden','true');avatar.append(tag('span','','imersao-rosto'),tag('span','','imersao-npc-iniciais'));nome.append(n,exp);npc.append(avatar,nome);npc.hidden=true;
  const status=tag('div','','imersao-evento');status.setAttribute('role','status');status.hidden=true;conteudo.append(status);card.append(arte,conteudo,npc);pai.prepend(card);
  views[tipo]={card,titulo,meta,npc,avatar,n,exp,status,timer:null};
 }
 function fazerOpcao(label,opcoes,value){
  const l=tag('label',label),select=tag('select');for(const [k,v] of Object.entries(opcoes))select.append(new Option(v,k));select.value=value;l.append(select);return [l,select];
 }
 function criarOpcoes(tipo){
  const parent=$(tipo==='solo'?'solo-ajustes-dialog':'campanha-som-painel');if(!parent)return;
  const d=tag('details','','imersao-opcoes'),summary=tag('summary','✦ Imersão dinâmica'),body=tag('div','','imersao-opcoes-corpo');
  const info=tag('p','Cenários e feedback são decorativos. Nenhuma regra ou resultado de jogo muda.','suave');
  const [l,visual]=fazerOpcao('Cenários e efeitos',{completo:'Completo',leve:'Leve (sem animações)',desligado:'Desligado'},prefs.visual);
  const vib=tag('input');vib.type='checkbox';vib.checked=prefs.vibracao;vib.disabled=typeof navigator.vibrate!=='function';
  const vl=tag('label',vib.disabled?'Vibração indisponível neste navegador':'Vibração ao rolar dados (opcional)');vl.prepend(vib);
  const [la,auto]=fazerOpcao('Ambiente do Solo',{auto:'Acompanhar a narração',...rotulos.cenario},prefs.solo);
  if(tipo==='solo')body.append(la);
  const [lb,efeito]=fazerOpcao('Biblioteca de efeitos',Object.fromEntries(Object.entries(biblioteca).map(([k,v])=>[k,v.nome])),'chuva');
  const usar=tag('button','Ouvir efeito selecionado');usar.type='button';
  const credito=tag('a','Créditos da gravação');credito.target='_blank';credito.rel='noopener noreferrer';credito.href=biblioteca.chuva.fonte;
  efeito.onchange=()=>{credito.href=biblioteca[efeito.value].fonte;credito.textContent='Créditos: '+biblioteca[efeito.value].autor+' · domínio público';};
  efeito.onchange();
  const externo=tag('p','Gravações de domínio público do Wikimedia Commons. Conexão externa apenas ao tocar.','suave');
  const file=tag('input');file.type='file';file.accept='audio/*';const fl=tag('label','Efeito ambiente próprio (arquivo de áudio, até 20 MB)');fl.append(file);
  const play=tag('button','Reproduzir ambiente'),clear=tag('button','Remover arquivo');play.type=clear.type='button';play.disabled=clear.disabled=true;
  const vol=tag('input');vol.type='range';vol.min='0';vol.max='100';vol.value=String(prefs.volume);const vl2=tag('label','Volume do ambiente');vl2.append(vol);
  const msg=tag('p','Arquivo local, não é enviado nem sincronizado. A música mantém seu próprio controle.','suave');msg.setAttribute('role','status');
  const row=tag('div','','imersao-audio-acoes');row.append(play,clear);
  body.prepend(info,l,vl);body.append(lb,usar,credito,externo,fl,vl2,row,msg);d.append(summary,body);parent.append(d);
  forms[tipo]={visual,vib,auto,file,play,clear,vol,msg};
  visual.onchange=()=>{prefs.visual=visual.value;salvar();};
  vib.onchange=()=>{prefs.vibracao=vib.checked;salvar();};
  auto.onchange=()=>{prefs.solo=auto.value;salvar();};
  vol.oninput=()=>{prefs.volume=Number(vol.value);if(som)som.volume=prefs.volume/100;salvar();};
  usar.onclick=async()=>{
   if(!ativo(tipo))return;const faixa=biblioteca[efeito.value];if(!faixa)return;
   limparAudio();origemAudio='biblioteca';arquivo=faixa.nome;carregarAudio(faixa.url,faixa.loop,msg);
   donoAudio=tipo;try{await som.play();if(!ativo(tipo))pararAudio();}catch{msg.textContent='Não foi possível reproduzir a gravação agora. Tente outra ou use um arquivo local.';return;}atualizarAudio();
  };
  file.onchange=()=>{
   const f=file.files?.[0];if(!f)return;
   if(!f.type.startsWith('audio/')||f.size>20*1024*1024){file.value='';msg.textContent='Escolha um arquivo de áudio de até 20 MB.';return;}
   limparAudio();origemAudio='local';arquivo=f.name;url=URL.createObjectURL(f);carregarAudio(url,true,msg);
   atualizarAudio();
  };
  play.onclick=async()=>{
   if(!som)return;if(!som.paused){pararAudio();return;}
   if(!ativo(tipo))return;
   donoAudio=tipo;try{await som.play();if(!ativo(tipo))pararAudio();}catch{msg.textContent='Não foi possível reproduzir este áudio. Tente outro formato.';return;}atualizarAudio();
  };
  clear.onclick=limparAudio;
 }
 function carregarAudio(src,loop,msg){
  som=new Audio();som.preload='none';som.loop=loop;som.volume=prefs.volume/100;const fonte=som;
  fonte.addEventListener('error',()=>{if(som!==fonte)return;limparAudio();msg.textContent='Áudio indisponível. Tente outra gravação ou formato.';});
  fonte.addEventListener('ended',()=>{if(som===fonte){donoAudio=null;atualizarAudio();}});
  fonte.src=src;
 }
 function atualizarAudio(){for(const f of Object.values(forms)){f.play.disabled=f.clear.disabled=!som;f.play.textContent=som&&!som.paused?'Pausar ambiente':'Reproduzir ambiente';f.msg.textContent=arquivo?(origemAudio==='biblioteca'?'Biblioteca: ':'Arquivo local: ')+arquivo+' · '+(som&&!som.paused?'tocando':'pausado'):'Arquivo local, não é enviado nem sincronizado. A música mantém seu próprio controle.';}}
 function pararAudio(){som?.pause();donoAudio=null;atualizarAudio();}
 function limparAudio(){if(som){som.pause();som.removeAttribute('src');som.load();}if(url)URL.revokeObjectURL(url);som=null;url=null;arquivo=null;donoAudio=null;for(const f of Object.values(forms))f.file.value='';atualizarAudio();}
 function salvar(){document.documentElement.dataset.imersaoVisual=prefs.visual;try{localStorage.setItem(key,JSON.stringify(prefs));}catch{}for(const f of Object.values(forms)){f.visual.value=prefs.visual;f.vib.checked=prefs.vibracao;f.auto.value=prefs.solo;f.vol.value=String(prefs.volume);}
  for(const t of Object.keys(views))pintar(t);
 }
 function reset(tipo){
  estado[tipo]=null;const v=views[tipo];if(v){clearTimeout(v.timer);v.status.hidden=true;v.status.textContent='';delete v.card.dataset.evento;v.card.hidden=true;v.npc.hidden=true;}
  if(donoAudio===tipo)pararAudio();
 }
 function iniciar(tipo,id,modo){
  const s=estado[tipo];if(s&&s.id===String(id)){s.modo=modo||s.modo;return;}
  reset(tipo);estado[tipo]={id:String(id),modo,auto:core.normalizar(),direcao:null,titulo:'',revisao:-1,pv:null};pintar(tipo);
 }
 function pintar(tipo,transicao=false){
  const v=views[tipo],s=estado[tipo];if(!v)return;
  const on=!!s&&prefs.visual!=='desligado';v.card.hidden=!on;
  if(!on){clearTimeout(v.timer);v.status.hidden=true;v.status.textContent='';delete v.card.dataset.evento;return;}
  const c=s.direcao||s.auto,local=tipo==='solo'&&prefs.solo!=='auto'?{...c,cenario:prefs.solo}:c;
  v.card.dataset.qualidade=movimento()?'completo':'leve';
  const mudou=v.card.dataset.cenario&&v.card.dataset.cenario!==local.cenario;
  for(const k of ['cenario','clima','periodo'])v.card.dataset[k]=local[k];
  if(transicao&&mudou&&movimento()&&ativo(tipo)&&typeof v.card.querySelector('.imersao-paisagem').animate==='function')v.card.querySelector('.imersao-paisagem').animate([{opacity:.4},{opacity:1}],{duration:420,easing:'ease-out'});
  v.titulo.textContent=s.titulo||rotulos.cenario[local.cenario];
  v.meta.textContent=rotulos.cenario[local.cenario]+' · '+rotulos.clima[local.clima]+' · '+rotulos.periodo[local.periodo];
  v.npc.hidden=!local.personagem;
  v.avatar.dataset.expressao=local.expressao;v.avatar.querySelector('.imersao-npc-iniciais').textContent=local.personagem.split(/\s+/).slice(0,2).map(x=>Array.from(x)[0]).join('').toLocaleUpperCase('pt-BR');
  v.n.textContent=local.personagem;v.exp.textContent=rotulos.expressao[local.expressao];
 }
 function destacar(tipo,evento,msg){
  if(!ativo(tipo)||prefs.visual==='desligado')return;const v=views[tipo];if(!v)return;
  if(['dano','cura','critico'].includes(v.card.dataset.evento)&&!['dano','cura','critico'].includes(evento))return;
  clearTimeout(v.timer);v.status.hidden=false;v.status.textContent=msg;v.card.dataset.evento=evento;
  // Sem flashes ou modal; eventos em um único cartão, sem disputar o foco com a leitura.
  v.timer=setTimeout(()=>{delete v.card.dataset.evento;v.status.hidden=true;v.status.textContent='';},5000);
 }
 function narrar(tipo,txt,historico=false){
  const s=estado[tipo];if(!s||typeof txt!=='string')return;
  const novo=core.inferir(txt,s.auto);s.auto=novo;
  if(!s.direcao){pintar(tipo,!historico);if(!historico&&novo.evento!=='nenhum')destacar(tipo,novo.evento,rotulos.evento[novo.evento]);}
 }
 function campanhaCena(c,titulo,revisao){
  if(revisao===-1){reset('campanha');return;}
  const s=estado.campanha;if(!s||s.revisao===revisao)return;
  const anterior=s.revisao;s.revisao=revisao;s.direcao=c?core.normalizar(c):null;s.titulo=c?String(titulo||'').slice(0,80):'';
  pintar('campanha',anterior>=0);if(c&&anterior>=0&&s.direcao.evento!=='nenhum')destacar('campanha',s.direcao.evento,rotulos.evento[s.direcao.evento]);
 }
 function vida(tipo,pv,animar){
  const s=estado[tipo];if(!s||typeof pv!=='number'||!Number.isFinite(pv))return;
  const antes=s.pv;s.pv=pv;if(!animar||antes===null||antes===pv)return;
  destacar(tipo,pv<antes?'dano':'cura',(pv<antes?'−':'＋')+Math.abs(pv-antes)+' PV · '+(pv<antes?'Dano recebido':'Vida recuperada'));
 }
 function dado(tipo,critico=false,vibrar=true){
  if(!ativo(tipo))return;if(vibrar&&prefs.vibracao&&typeof navigator.vibrate==='function'&&!document.documentElement.classList.contains('mesa-movimento-reduzido')&&!matchMedia('(prefers-reduced-motion: reduce)').matches){try{navigator.vibrate(critico?[35,45,55]:25);}catch{}}
  if(critico)destacar(tipo,'critico','✦ Acerto crítico!');
 }
 document.documentElement.dataset.imersaoVisual=prefs.visual;criarPainel('solo');criarPainel('campanha');criarOpcoes('solo');criarOpcoes('campanha');
 // Ao navegar ou bloquear a tela, nenhum som local continua sem ação explícita.
 const observar=()=>{if(donoAudio&&!ativo(donoAudio))pararAudio();for(const t of Object.keys(views))if(!ativo(t)){const v=views[t];clearTimeout(v.timer);delete v.card.dataset.evento;v.status.textContent='';v.status.hidden=true;}};
 document.addEventListener('visibilitychange',observar);
 const observer=new MutationObserver(observar);for(const id of ['solo-jogo','campanha-sala','v-solo','v-campanhas'])if($(id))observer.observe($(id),{attributes:true,attributeFilter:['hidden']});
 window.MesaImersao={iniciar,reset,narrar,campanhaCena,vida,dado,limparAudio,current:()=>estado.campanha?.direcao||estado.campanha?.auto||core.normalizar()};
})(function(){
 const rotulos={
  cenario:{neutro:'Exploração',taverna:'Taverna',floresta:'Floresta',castelo:'Castelo',cripta:'Cripta',cidade:'Cidade',orbita:'Espaço sideral'},
  clima:{limpo:'Tempo limpo',chuva:'Chuva',neblina:'Neblina',neve:'Neve',tempestade:'Tempestade'},
  periodo:{dia:'Dia',crepusculo:'Crepúsculo',noite:'Noite'},
  evento:{nenhum:'Sem evento',combate:'⚔ Combate',chefe:'♛ Encontro com chefe',revelacao:'✦ Descoberta',magia:'✧ Manifestação mágica'},
  expressao:{neutra:'Expressão neutra',alegre:'Expressão alegre',seria:'Expressão séria',ameacadora:'Expressão ameaçadora',surpresa:'Expressão surpresa'}
 };
 const escolhas=(k,v,p)=>Object.hasOwn(rotulos[k],v)?v:p;
 function normalizar(d={}){d=d&&typeof d==='object'?d:{};return {cenario:escolhas('cenario',d.cenario,'neutro'),clima:escolhas('clima',d.clima,'limpo'),periodo:escolhas('periodo',d.periodo,'dia'),evento:escolhas('evento',d.evento,'nenhum'),personagem:typeof d.personagem==='string'?d.personagem.trim().slice(0,80):'',expressao:escolhas('expressao',d.expressao,'neutra')};}
 function preferencias(d){d=d&&typeof d==='object'?d:{};return {visual:['completo','leve','desligado'].includes(d.visual)?d.visual:'completo',vibracao:d.vibracao===true,solo:d.solo==='auto'||Object.hasOwn(rotulos.cenario,d.solo)?d.solo:'auto',volume:Number.isFinite(d.volume)?Math.max(0,Math.min(100,d.volume)):35};}
 function inferir(txt,prev){
  const d=normalizar(prev),original=String(txt||'').slice(0,20000),t=original.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  // Apenas decoração, por menções explícitas; não faz afirmações sobre a mecânica ou inventa acontecimentos.
  const regras=[
   ['cenario',{taverna:/\b(taverna|estalagem|taberna)\b/,floresta:/\b(floresta|bosque|mata)\b/,castelo:/\b(castelo|fortaleza|palacio)\b/,cripta:/\b(cripta|catacumba|masmorra)\b/,cidade:/\b(cidade|vila|mercado|praca)\b/,orbita:/\b(orbita|nave espacial|espaco sideral|estacao espacial)\b/}],
   ['clima',{tempestade:/\b(tempestade|trovoada)\b/,chuva:/\b(chuva|chove|chuvoso)\b/,neblina:/\b(neblina|nevoa|bruma)\b/,neve:/\b(neve|nevando|nevasca)\b/,limpo:/\b(ceu limpo|tempo limpo|chuva cessa|neblina se dissipa)\b/}],
   ['periodo',{noite:/\b(noite|meia-noite|lua cheia|anoitece)\b/,crepusculo:/\b(crepusculo|por do sol|entardecer)\b/,dia:/\b(amanhecer|amanhece|luz do dia|meio-dia)\b/}]
  ];
  for(const [k,r] of regras){let ultimo=-1;for(const [v,re] of Object.entries(r)){const regex=new RegExp(re.source,'g');for(const m of t.matchAll(regex)){if(m.index<ultimo)continue;if(/\b(sem|nao ha|nao existe|longe d[ao]|lembranca d[aeo])\s*$/.test(t.slice(Math.max(0,m.index-30),m.index)))continue;d[k]=v;ultimo=m.index;}}}
  d.evento=/\b(chefe|guardiao|vilao)\b.{0,35}\b(surge|aparece|emerge|se revela)\b/.test(t)?'chefe':/\b(combate (?:comeca|inicia)|iniciativa|ataca|atacam)\b/.test(t)?'combate':/\b(revela-se|revelacao|descobre|descoberta|artefato lendario)\b/.test(t)?'revelacao':/\b(magia|feitico)\b.{0,30}\b(brilha|irrompe|se manifesta|explode)\b/.test(t)?'magia':'nenhum';
  const fala=original.match(/(?:^|\n)\s*([\p{L}][\p{L} .'-]{1,45}):\s*[“"—]/u);
  d.personagem=fala?fala[1].trim():'';d.expressao='neutra';
  return d;
 }
 return {rotulos,normalizar,preferencias,inferir};
});
