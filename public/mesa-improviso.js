/* Kit de Improviso: tabelas narrativas originais. Nenhuma requisição de rede. */
(function () {
 'use strict';
 const categorias = {gancho:'Gancho de aventura', pista:'Pista', encontro:'Encontro', npc:'Personagem (NPC)'};
 const mundos = {
  fantasia:{
   nome:'Fantasia',
   gancho:[
    'Um sino toca debaixo de um lago seco. O primeiro que o ouve recebe uma chave fria.',
    'Uma caravana chega à cidade trazendo uma árvore que dá frutos com nomes gravados.',
    'O mapa do reino encolhe toda noite. De manhã, ninguém lembra das aldeias que sumiram.',
    'Um dragão oferece pagar a dívida de toda a vila em troca de uma canção esquecida.',
    'Um festival anuncia a volta de quem vencer a corrida. Os perdedores voltam antes da partida.'
   ],
   pista:[
    'O pó nos degraus forma pegadas de alguém que caminhou de costas.',
    'Há uma folha verde no livro queimado. Na folha, alguém bordou a hora de um encontro.',
    'Duas versões da mesma carta se contradizem apenas no nome da testemunha.',
    'A estátua reflete na água com um objeto que não está em suas mãos.',
    'O velho mapa marca uma porta onde hoje só há parede. O papel está quente nesse ponto.'
   ],
   encontro:[
    'Uma ponte muda de lado quando alguém mente. Há gente esperando nas duas margens.',
    'Criaturas luminosas carregam os barcos da margem errada. Elas aceitam ajuda, não ordens.',
    'Dois mensageiros disputam o mesmo cavalo cansado, cada um com uma notícia urgente.',
    'Em uma clareira, cavaleiros fazem vigília ao redor de uma armadura vazia que pede água.',
    'Um mercado é montado sobre as costas de uma tartaruga que decidiu voltar pro mar.'
   ],
   npc:[
    'Iara, cartógrafa, desenha estradas que ainda não existem. Procura a única rota que não consegue imaginar.',
    'Bento, aprendiz de ferreiro, conhece pelo som quem forjou cada espada. Quer descobrir de onde veio a sua ferramenta.',
    'Mila, guardiã da ponte, coleciona promessas cumpridas. Pede ao grupo uma entrega que não pode explicar.',
    'Dário, antigo arauto, reconhece brasões falsos com um olhar. Está procurando o dono de um anel sem marca.',
    'Nara, cozinheira de estrada, troca comida por histórias. Precisa que alguém conte uma que ela nunca ouviu.'
   ],
   virada:[
    'Quem ofereceu a recompensa não sabe o que ela realmente vale.',
    'Uma criança já viu isso antes e lembra de um detalhe que os adultos ignoram.',
    'O objetivo pode ser alcançado de duas formas, mas cada uma decepciona um aliado diferente.',
    'Uma promessa antiga é mais importante aqui do que qualquer pagamento.',
    'Nada se resolve pela força: alguém precisa descobrir o nome que foi apagado.'
   ]
  },
  misterio:{
   nome:'Mistério',
   gancho:[
    'Três pessoas recebem o mesmo convite para um velório, mas o homenageado está sentado com elas.',
    'A rádio local lê uma notícia de amanhã. Só um detalhe muda cada vez que ela repete.',
    'Um cofre vazio acaba de ser pesado e está mais pesado do que ontem.',
    'Do outro lado da rua, uma janela acende sempre que alguém toca uma determinada fotografia.',
    'Todos os relógios de uma estação atrasam na mesma hora. Apenas um passageiro parece satisfeito.'
   ],
   pista:[
    'A foto parece antiga, mas a tinta no verso ainda mancha os dedos.',
    'A gravação tem uma segunda voz que só aparece quando o locutor para de respirar.',
    'O recibo marca uma entrega no andar que não existe no painel do elevador.',
    'O bilhete rasgado omite o destino, mas preserva um número de assento.',
    'Um guarda-chuva seco está entre cinco encharcados, todos da mesma cor.'
   ],
   encontro:[
    'Duas testemunhas chegam juntas e insistem, separadamente, que nunca se viram.',
    'Uma mensageira deixa a encomenda e pede que ninguém assine: o último nome escrito desapareceu.',
    'A biblioteca abre uma sala de consulta que fecha assim que alguém diz a palavra certa.',
    'Um comboio fica parado. Cada passageiro conta uma versão diferente do mesmo minuto.',
    'Um zelador oferece dez minutos dentro do arquivo, mas quer escolher o primeiro documento.'
   ],
   npc:[
    'Lina, restauradora de fotos, reconhece qualquer rosto que já apagou. Quer devolver um retrato ao dono.',
    'Raul, cobrador, nunca esquece quem desceu no ponto errado. Hoje carrega um bilhete que não emitiu.',
    'Célia, apresentadora de rádio, guarda fitas rejeitadas. Uma delas conhece a programação da semana que vem.',
    'Noé, porteiro, recebe cartas para moradores que ainda não chegaram. Quer descobrir quem paga o aluguel.',
    'Emília, arquivista, decorou as lacunas do catálogo. Há uma ficha que ela mesma escondeu e agora precisa encontrar.'
   ],
   virada:[
    'A coincidência se repete, mas apenas quando ninguém está olhando diretamente.',
    'O detalhe mais chamativo foi plantado para esconder algo mais cotidiano.',
    'Uma pessoa mentiu para proteger outra, não para encobrir o que aconteceu.',
    'A ordem dos acontecimentos está certa; os horários, não.',
    'A próxima resposta depende de voltar ao lugar onde tudo parecia normal.'
   ]
  },
  futuro:{
   nome:'Ficção científica',
   gancho:[
    'Uma estação recebe um chamado de socorro com a voz da pessoa que está na cabine.',
    'O coletor de lixo orbital devolve um artefato que ninguém admite ter descartado.',
    'A tripulação encontra uma nave idêntica à sua, com uma diferença no registro de cada viajante.',
    'Um elevador não listado oferece viagem a uma órbita que não consta no mapa.',
    'Uma colônia recebe sementes que germinam em direção a uma estrela invisível.'
   ],
   pista:[
    'O registro é assinado por dois relógios sincronizados que discordam por onze anos.',
    'Uma peça tem um número de série correto, mas a fábrica nem existe ainda.',
    'O terminal troca uma palavra da mensagem toda vez que é desconectado.',
    'O inventário lista um uniforme extra com um bordado igual ao de alguém da equipe.',
    'Todos os sensores discordam sobre o tamanho da sala, menos o termômetro.'
   ],
   encontro:[
    'Uma sonda bloqueia passagem para pedir uma despedida. Só depois ela libera o caminho.',
    'Dois grupos de colonos chegam ao mesmo abrigo, cada qual com um mapa incompatível.',
    'Uma máquina de carga se recusa a descarregar até que alguém troque a música ambiente.',
    'Turistas de um planeta vizinho esperam um guia num lugar onde ninguém deveria viver.',
    'Uma criatura luminosa segue o grupo enquanto as luzes da nave falham uma a uma.'
   ],
   npc:[
    'Tal, piloto de rebocador, entende a vibração de cascos antigos. Quer guiar uma nave que não pode ser vista no radar.',
    'Mina, jardineira orbital, identifica plantas pelo cheiro do solo. Procura quem alterou o ciclo de luz.',
    'Ayo, intérprete de máquinas, já ouviu cinco sistemas inventarem a mesma palavra. Quer saber o que ela significa.',
    'Cora, cozinheira de bordo, guarda receitas em códigos de manutenção. Hoje recebeu uma receita de alguém que está longe.',
    'Solis, inspetor de trajes, encontra uma etiqueta nova em um equipamento que estava desativado há décadas.'
   ],
   virada:[
    'A solução mais rápida resolve o problema de agora, mas impede que uma prova seja recuperada.',
    'O sistema está fazendo exatamente o que foi instruído a fazer. A pergunta é por quem.',
    'Uma rota alternativa só existe para quem aceita deixar um registro da passagem.',
    'A equipe recebe duas respostas verdadeiras, cada uma de um momento diferente.',
    'O item mais descartável da sala é a única coisa que não pode ser substituída.'
   ]
  }
 };
 const escolher=(tamanho,anterior=-1,aleatorio=Math.random)=>{
  if(tamanho<2)return 0;
  const excluir=Number.isInteger(anterior)&&anterior>=0&&anterior<tamanho;
  const i=Math.floor(aleatorio()*(tamanho-(excluir?1:0)));
  return excluir&&i>=anterior?i+1:i;
 };
 function valido(x){
  if(!x||!Object.hasOwn(mundos,x.mundo)||!Object.hasOwn(categorias,x.tipo))return false;
  const w=mundos[x.mundo];
  return Number.isInteger(x.ideia)&&x.ideia>=0&&x.ideia<w[x.tipo].length
   &&Number.isInteger(x.virada)&&x.virada>=0&&x.virada<w.virada.length;
 }
 function sortear(mundo,tipo,anterior=null,aleatorio=Math.random){
  if(!Object.hasOwn(mundos,mundo)||!Object.hasOwn(categorias,tipo))return null;
  const w=mundos[mundo],mesma=valido(anterior)&&anterior.mundo===mundo&&anterior.tipo===tipo;
  return {mundo,tipo,ideia:escolher(w[tipo].length,mesma?anterior.ideia:-1,aleatorio),
   virada:escolher(w.virada.length,mesma?anterior.virada:-1,aleatorio)};
 }
 function outraVirada(x,aleatorio=Math.random){
  return valido(x)?{...x,virada:escolher(mundos[x.mundo].virada.length,x.virada,aleatorio)}:null;
 }
 function ler(x){
  if(!valido(x))return null;
  const w=mundos[x.mundo];
  return {cabecalho:categorias[x.tipo]+' · '+w.nome,ideia:w[x.tipo][x.ideia],virada:w.virada[x.virada]};
 }
 if(typeof module!=='undefined'&&module.exports){module.exports={sortear,outraVirada,ler};return;}
 const $=id=>document.getElementById(id);
 const max=8;
 const id=x=>[x.mundo,x.tipo,x.ideia,x.virada].join(':');
 const ui={mundo:$('improviso-mundo'),tipo:$('improviso-tipo'),papel:$('improviso-carta'),
  titulo:$('improviso-carta-titulo'),ideia:$('improviso-ideia'),virada:$('improviso-virada'),
  trocar:$('improviso-trocar'),copiar:$('improviso-copiar'),guardar:$('improviso-guardar'),
  arquivo:$('improviso-arquivo'),status:$('improviso-status'),texto:$('improviso-texto'),manual:$('improviso-manual')};
 let chave=null,atual=null,guardadas=[],animacao=null;
 const informar=s=>{ui.status.textContent=s;};
 function persistir(){
  if(!chave)return false;
  try{sessionStorage.setItem(chave,JSON.stringify({atual,guardadas}));return true;}catch{return false;}
 }
 function renderArquivo(foco){
  ui.arquivo.replaceChildren();
  if(!guardadas.length){
   const p=document.createElement('p');p.className='suave';p.textContent='As cartas que você guardar aparecem aqui.';ui.arquivo.append(p);return;
  }
  for(const x of guardadas){
   const d=ler(x),linha=document.createElement('div'),abrir=document.createElement('button'),remover=document.createElement('button');
   linha.className='improviso-guardada';abrir.type=remover.type='button';abrir.className='guia-abrir';remover.className='guia-abrir';
   const tema=document.createElement('small');tema.textContent=d.cabecalho;const previa=document.createElement('span');previa.textContent=d.ideia;
   abrir.append(tema,previa);abrir.onclick=()=>{atual=x;ui.mundo.value=x.mundo;ui.tipo.value=x.tipo;render(true);persistir();ui.titulo.focus();};
   remover.textContent='Remover';remover.setAttribute('aria-label','Remover carta: '+d.ideia);
   remover.onclick=()=>{
    const pos=guardadas.indexOf(x);
    guardadas=guardadas.filter(y=>id(y)!==id(x));
    const salvo=persistir();render();renderArquivo(Math.min(pos,guardadas.length-1));
    if(!guardadas.length)$('improviso-arquivo-titulo').focus();
    informar(salvo?'Carta removida.':'Carta removida nesta página. Não foi possível salvar na aba.');
   };
   linha.append(abrir,remover);ui.arquivo.append(linha);
  }
  if(foco>=0)ui.arquivo.children[foco]?.querySelector('button')?.focus();
 }
 function render(mostrar=false){
  const d=ler(atual);
  ui.papel.hidden=!d;ui.manual.hidden=true;ui.texto.value='';
  if(!d)return;
  ui.titulo.textContent=d.cabecalho;ui.ideia.textContent=d.ideia;ui.virada.textContent=d.virada;
  const existe=guardadas.some(x=>id(x)===id(atual));
  ui.guardar.disabled=existe||guardadas.length>=max;
  ui.guardar.textContent=existe?'Carta guardada':guardadas.length>=max?'Limite de 8 cartas':'Guardar carta';
  animacao?.cancel();
  if(mostrar&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches&&!document.documentElement.classList.contains('mesa-movimento-reduzido'))
   animacao=ui.papel.animate?.([{opacity:.6,transform:'translateY(6px)'},{opacity:1,transform:'translateY(0)'}],{duration:210,easing:'ease-out'});
 }
 $('improviso-form').onsubmit=ev=>{
  ev.preventDefault();atual=sortear(ui.mundo.value,ui.tipo.value,atual);
  render(true);persistir();informar('Carta sorteada.');ui.titulo.focus();
 };
 ui.trocar.onclick=()=>{if(!atual)return;atual=outraVirada(atual);render(true);persistir();informar('Reviravolta trocada. A ideia original foi mantida.');};
 ui.guardar.onclick=()=>{
  if(!atual||guardadas.length>=max||guardadas.some(x=>id(x)===id(atual)))return;
  guardadas.unshift(atual);const salvo=persistir();render();renderArquivo();
  ui.titulo.focus();informar(salvo?'Carta guardada nesta aba.':'Carta guardada só nesta página. O navegador bloqueou o armazenamento.');
 };
 ui.copiar.onclick=async()=>{
  const d=ler(atual);if(!d)return;
  const texto=d.cabecalho+'\n'+d.ideia+'\nReviravolta opcional: '+d.virada;
  try{await navigator.clipboard.writeText(texto);informar('Carta copiada.');}
  catch{ui.manual.hidden=false;ui.texto.value=texto;ui.texto.focus();ui.texto.select();informar('Selecione e copie a carta no campo abaixo.');}
 };
 window.MesaImproviso={abrir(sessao){
  const nova=sessao?'mesa:improviso:v1:'+sessao:null;
  if(nova===chave)return;
  chave=nova;atual=null;guardadas=[];
  try{
   const saved=chave&&JSON.parse(sessionStorage.getItem(chave)||'null');
   if(valido(saved?.atual))atual=saved.atual;
   if(Array.isArray(saved?.guardadas))guardadas=saved.guardadas.filter(valido).slice(0,max);
  }catch{}
  ui.mundo.value=atual?.mundo||'fantasia';ui.tipo.value=atual?.tipo||'gancho';
  render();renderArquivo();informar('');
 }};
})();
