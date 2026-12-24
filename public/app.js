// app.js — a parte que roda no NAVEGADOR. Ela só cuida da tela.
// Todas as regras de verdade (limites, permissões) ficam no servidor.
const $ = (id) => document.getElementById(id);
const API_BASE_URL = (window.MESA_CONFIG && window.MESA_CONFIG.apiBaseUrl || '').replace(/\/+$/, '');
const GENEROS = ['Fantasia sombria', 'Fantasia épica', 'D&D clássico', 'Ficção científica', 'Terror', 'Investigação', 'Piratas e mares'];
const TONS = ['Misterioso', 'Aventureiro', 'Sombrio', 'Leve e bem-humorado', 'Tenso'];
let eu = { logado: false };
// Links novos trazem o código no fragmento, que não faz parte da requisição HTTP.
// Links antigos continuam válidos; removemos o código da barra assim que o app inicia.
let tokenRecuperacao = (() => {
 const url = new URL(location.href);
 const fragmento = new URLSearchParams(url.hash.slice(1));
 const temFragmento = fragmento.has('reset_token');
 if (!temFragmento && !url.searchParams.has('reset_token')) return null;
 const valor = temFragmento ? fragmento.get('reset_token') : url.searchParams.get('reset_token');
 if (temFragmento) { fragmento.delete('reset_token'); url.hash = fragmento.toString(); }
 url.searchParams.delete('reset_token');
 history.replaceState(history.state, '', url.pathname + url.search + url.hash);
 return valor;
})();
 
// Cria um elemento com texto. Usar textContent (e não innerHTML) impede que
// um texto malicioso vire código na página (XSS).
function el(tag, texto, classe) {
  const e = document.createElement(tag);
  if (texto) e.textContent = texto;
  if (classe) e.className = classe;
  return e;
}

const mesaConsultas=new Map(),mesaEnvios=new Set();
function mesaConexao(texto){
 let p=$('mesa-conexao-status');
 if(!p){p=el('div','','mesa-conexao-status');p.id='mesa-conexao-status';p.setAttribute('role','status');document.body.append(p);}
 p.textContent=texto;p.hidden=!texto;
}
window.addEventListener('offline',()=>mesaConexao('Sem conexão. Seus textos permanecem nesta página.'));
window.addEventListener('online',()=>mesaConexao(''));
async function api(url, metodo = 'GET', corpo) {
 if (!API_BASE_URL) throw new Error('Configure a URL do backend em config.js antes de usar a API.');
 metodo=metodo.toUpperCase();
 const leitura=metodo==='GET',sessaoPerfil=eu.perfilSessao||'',perfil=url==='/api/conta/perfil'||url.startsWith('/api/conta/perfil/'),chave=metodo+' '+url+' '+sessaoPerfil;
 if(leitura&&mesaConsultas.has(chave))return mesaConsultas.get(chave);
 if(!leitura&&mesaEnvios.has(chave))throw Error('Uma solicitação igual já está em andamento.');
 if(!navigator.onLine){mesaConexao('Sem conexão com a internet.');throw Error('Sem conexão. Verifique sua internet.');}
 if(!leitura)mesaEnvios.add(chave);
 const executar=async()=>{
  for(let tentativa=0;tentativa<(leitura?3:1);tentativa++){
   if(!navigator.onLine)throw Error('Sem conexão. Verifique sua internet.');
   const controle=new AbortController();
   const longa=!leitura&&(/gerar|\/solo\/|\/narrar$|\/avatar$|\/perfil\/foto$/.test(url));
   const timer=setTimeout(()=>controle.abort(),longa?90000:15000);
   let erro;
   try{
    const r=await fetch(API_BASE_URL+url,{method:metodo,credentials:'include',cache:'no-store',headers:{'Content-Type':'application/json',...(perfil?{'X-Mesa-Perfil-Sessao':sessaoPerfil}:{})},body:corpo?JSON.stringify(corpo):undefined,signal:controle.signal});
    const dados=await r.json().catch(()=>({}));
    if(perfil&&sessaoPerfil!==(eu.perfilSessao||''))throw Error('A sessão mudou. Abra seu perfil novamente.');
    if(perfil&&dados.codigo==='perfil_sessao_alterada'){perfilLimparCampos();location.replace('/');throw Error('A sessão mudou. Reabra o Mesa.');}
    if(!r.ok){if(r.status===401&&dados.codigo==='login_obrigatorio'&&eu.logado){eu={logado:false};document.body.classList.add('mesa-sem-sessao');location.replace('/');}throw Object.assign(Error(dados.erro||'Não foi possível concluir a solicitação.'),{dados,status:r.status});}
    mesaConexao('');return dados;
   }catch(e){erro=e;}finally{clearTimeout(timer);}
   const rede=erro.name==='AbortError'||erro instanceof TypeError;
   if(!leitura||!rede||tentativa===2){
    if(rede){mesaConexao('Conexão instável. Verifique sua internet.');throw Error(leitura?'A consulta não respondeu. Tente novamente.':'Não foi possível confirmar o resultado. Confira se a ação foi concluída antes de reenviar.');}
    throw erro;
   }
   await new Promise(resolve=>setTimeout(resolve,2000*(tentativa+1)));
  }
 };
 const promessa=executar();
 if(leitura)mesaConsultas.set(chave,promessa);
 try{return await promessa;}finally{if(leitura)mesaConsultas.delete(chave);else mesaEnvios.delete(chave);}
}

function aviso(texto, bom) { const a = $('aviso'); a.textContent = texto || ''; a.className = bom ? 'bom' : ''; }

// ---- Navegação entre telas ----
const TELAS = ['gerador','solo','dados','historico','personagens','assistente','tutorial','novidades','suporte','instalar','conta','admin','privacidade','termos','musica','improviso','inicio','perfil','opcoes','amigos','compartilhadas','mensagens','campanhas','extras','regras','combate'];
// Mantém o player no mesmo documento e fora das configurações de acessibilidade.
(function separarMusica(){
  const player=$('musica-ambiente');
  const pagina=document.createElement('section');
  pagina.id='v-musica';pagina.hidden=true;pagina.setAttribute('aria-labelledby','mesa-musica-titulo');
  const cabecalho=el('div','','pagina-intro');
  const titulo=el('h1','Música');titulo.id='mesa-musica-titulo';
  cabecalho.append(el('span','AMBIENTE DA AVENTURA','sobretitulo'),titulo,el('p','Escolha a trilha sonora da sua mesa. A música é opcional e independente da acessibilidade.'));
  player.before(pagina);pagina.after($('musica-mini'));const contexto=el('div','','folha musica-contexto');contexto.id='musica-historia-contexto';contexto.hidden=true;pagina.append(cabecalho,contexto,player);
  $('musica-abrir').hidden=true;
  $('musica-painel').hidden=false;
  $('musica-abrir').setAttribute('aria-expanded','true');
  $('musica-fechar').textContent='Voltar';
  $('musica-fechar').setAttribute('aria-label','Voltar à tela anterior');
  $('musica-painel').querySelector('.musica-painel-topo h2').appendChild($('musica-indicador'));
  const nota=el('p','Os recursos de acessibilidade são gratuitos e disponíveis para todos, inclusive sem conta.','suave');
  $('mesa-acessibilidade-painel').insertBefore(nota,$('mesa-acessibilidade-painel').children[1]);
})();
let mesaAntesDaMusica='inicio';
let mesaRetomar,mesaBusca;
// Dashboard: atalhos para ferramentas existentes, sem duplicar formulários.
(function criarInicio(){
 const pagina=el('section');pagina.id='v-inicio';pagina.hidden=true;pagina.setAttribute('aria-labelledby','mesa-inicio-titulo');
 const hero=el('div','','hero mesa-home-hero'),copia=el('div','','hero-copia');
 const titulo=el('h1');titulo.append('Sua ',el('em','mesa de RPG'), '.');titulo.id='mesa-inicio-titulo';
 copia.append(el('span','✦ SEU PORTAL DE AVENTURAS','sobretitulo'),titulo,el('p','Reúna o grupo, crie personagens e jogue com as regras da quinta edição. A IA é opcional.'));
 const arte=el('div','','mesa-portal-arte');arte.setAttribute('aria-hidden','true');
 const dado=el('img');dado.src='./icons/portal-d20.svg?v=2';dado.alt='';dado.width=320;dado.height=272;arte.append(el('span','','mesa-portal-orbita'),dado);hero.append(copia,arte);
 const grade=el('div','','mesa-home-grade mesa-home-modos'), ferramentas=el('div','','mesa-home-grade');
 const atalhos=[
 ['⚔','Minhas campanhas','Crie uma mesa, convide o grupo e retome suas sessões.','campanhas'],
 ['♙','Meus personagens','Crie, organize e consulte suas fichas de 5e.','personagens'],
 ['◇','Regras do jogo','Consulte fundamentos, combate, magia e exploração.','regras'],
 ['✧','Jogar RPG Solo','Aventure-se individualmente com o Mestre IA.','solo'],
 ['⚔','Encontro e iniciativa','Organize turnos, ações e pontos de vida na sua sessão.','combate'],
 ['◇','Oráculo dos dados','Role dados e calcule testes, ataques e dano.','dados'],
 ['▤','Minhas aventuras','Revise histórias salvas ou retome uma campanha Solo.','historico'],
 ['♫','Música da mesa','Escolha uma trilha para acompanhar sua aventura.','musica'],
 ['✧','Kit de Improviso','Sorteie ganchos, pistas, encontros e NPCs sem gastar IA.','improviso'],
 ['▤','Ferramentas de RPG','Organize sessões, encontre rolagens favoritas e prepare viagens.','extras'],
 ['✦','Gerar aventura','Inspire-se com sugestões narrativas opcionais.','gerador',false],
 ['♙','Gerar NPC','Prepare personagens não jogáveis com IA.','gerador',true]
 ];
 for(const [indice,[simbolo,nome,descricao,tela,npc]] of atalhos.entries()){
  const b=el('button','','mesa-home-card'+(tela==='campanhas'?' mesa-home-destaque':''));b.type='button';b.dataset.mesaDestino=tela;
  const icone=el('span',simbolo,'mesa-home-icone');icone.setAttribute('aria-hidden','true');
  const seta=el('span','','mesa-home-seta');seta.setAttribute('aria-hidden','true');
  b.append(icone,el('strong',nome),el('span',descricao,'mesa-home-descricao'),seta);
  if(tela==='campanhas')b.append(el('span','Mestre humano ou IA','mesa-home-selo'));
  b.onclick=()=>navegarMesa(tela,typeof npc==='boolean'?()=>modoGeradorNPC(npc):undefined);
  (indice<4?grade:ferramentas).append(b);
 }
 const retomar=el('section','','folha');retomar.id='mesa-retomar';retomar.hidden=true;retomar.setAttribute('aria-labelledby','mesa-retomar-titulo');
 mesaRetomar=window.MesaRetomar?.criar({api,alvo:retomar,atual:()=>eu.logado&&mesaTelaVisivel==='inicio'?eu.perfilSessao:null,
  abrirSolo:id=>navegarMesa('solo',()=>soloAbrir(id,false)),
  abrirOnline:id=>navegarMesa('campanhas',()=>abrirCampanha(id).catch(e=>campanhaStatus(e.message))),
  listaSolo:()=>navegarMesa('solo'),listaOnline:()=>navegarMesa('campanhas')});
 const busca=el('details','','folha');busca.id='mesa-busca';
 mesaBusca=window.MesaBusca?.criar({alvo:busca,api,atual:()=>eu.logado&&mesaTelaVisivel==='inicio'?eu.perfilSessao:null,abrir:(tipo,id)=>{
  if(tipo==='solo')navegarMesa('solo',()=>soloAbrir(id,false));
  else if(tipo==='mesa')navegarMesa('campanhas',()=>abrirCampanha(id).catch(e=>campanhaStatus(e.message)));
  else if(tipo==='ficha')navegarMesa('personagens',null,{ficha:id});
  else if(tipo==='historia')navegarMesa('historico',()=>abrirHistoriaBusca(id),{historias:true});
 }});
 pagina.append(hero,retomar,busca,el('h2','Sua sessão de RPG', 'mesa-home-ferramentas-titulo'),grade,el('h2','Ferramentas de jogo e preparação','mesa-home-ferramentas-titulo'),ferramentas);$('v-gerador').before(pagina);
})();
let mesaPortalFrame=0;
function mesaPortalAnimar(){
 const arte=document.querySelector('.mesa-portal-arte');
 if(!arte||mesaTelaVisivel!=='inicio'||document.hidden||$('mesa-abertura'))return;
 cancelAnimationFrame(mesaPortalFrame);
 arte.classList.remove('mesa-portal-animada');
 if(mesaMovimentoReduzido())return;
 const retomar=()=>mesaTelaVisivel==='inicio'&&!document.hidden&&!mesaMovimentoReduzido();
 mesaPortalFrame=requestAnimationFrame(()=>{
  mesaPortalFrame=requestAnimationFrame(()=>{
   if(retomar())arte.classList.add('mesa-portal-animada');
  });
 });
}
document.addEventListener('mesa:abertura-concluida',mesaPortalAnimar);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)mesaPortalAnimar();});
function mesaMenuAtualizar(tela){
 document.querySelectorAll('#nav button[data-tela],#mesa-mobile-nav button[data-tela]').forEach(b=>{
  const ativo=b.dataset.tela===tela && (!b.hasAttribute('data-modo-gerador') || b.dataset.modoGerador===String(!$('f-gerar-npc').hidden));
  if(ativo)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
  if(ativo){const grupo=b.closest('.mesa-nav-grupo');if(grupo)grupo.open=true;}
 });
}
(function criarBarraMobile(){
 const nav=el('nav','','mesa-mobile-nav');nav.id='mesa-mobile-nav';nav.setAttribute('aria-label','Atalhos principais');
 for(const [t,simbolo,nome] of [['inicio','⌂','Início'],['campanhas','⚔','Mesas'],['personagens','♙','Fichas'],['regras','◇','Regras'],['mais','☰','Mais']]){
  const b=el('button');b.type='button';b.setAttribute('aria-label',nome);
  if(t!=='mais')b.dataset.tela=t;else b.setAttribute('aria-controls','menu-lateral');
  const i=el('span',simbolo);i.setAttribute('aria-hidden','true');b.append(i,el('small',nome));
  b.onclick=()=>t==='mais'?menuMobile(!document.body.classList.contains('menu-mobile-aberto')):navegarMesa(t);
  nav.append(b);
 }
 document.body.append(nav);
})();
const estadoNavegacao={
  ler(chave){try{return sessionStorage.getItem('mesa:'+chave);}catch{return null;}},
  gravar(chave,valor){try{if(valor===null)sessionStorage.removeItem('mesa:'+chave);else sessionStorage.setItem('mesa:'+chave,String(valor));}catch{}}
};

$('dnd-tutorial-mesa').onclick=()=>navegarMesa('tutorial',()=>tutorialMostrarPasso(0));
const tutorialEtapas = [
 {titulo:'Bem-vindo ao Mesa',sub:'Seu espaço de histórias',texto:'Comece em Campanhas para reunir seu grupo, ou crie uma ficha em Personagens. Consulte o Compêndio e use o gerador apenas para preparar material opcional. Os dois últimos capítulos deste guia ensinam a começar e retomar uma campanha solo. Use o menu lateral para alternar de ferramenta. Você pode deixá-lo expandido ou compacto, e no celular basta tocar em Menu.',dicas:['O tutorial fica disponível sempre no menu lateral.','Sua conta guarda o histórico e as fichas privadas.'],tela:'campanhas',rotulo:'Abrir minhas mesas'},
 {titulo:'Abra sua primeira mesa',sub:'Campanhas',texto:'Crie uma campanha, selecione Mestre humano, dê um nome à mesa e convide amigos. Cada jogador vincula a ficha. O mestre conduz a sessão; o gerador é opcional.',dicas:['Comece sem história prévia se quiser.','Use fichas, dados e o compêndio durante a sessão.'],tela:'campanhas',rotulo:'Criar campanha',requerLogin:true},
 {titulo:'Role os dados',sub:'Oráculo dos dados',texto:'Os dados introduzem sorte no jogo. Um d20 tem 20 faces; d4, d6, d8, d10 e d12 possuem as quantidades de faces indicadas. No Oráculo dos dados você encontra botões para rolar e um tutorial ilustrado para iniciantes.',dicas:['O mestre determina quando uma rolagem é necessária.','Os efeitos de cada resultado dependem das regras da campanha.'],tela:'dados',rotulo:'Abrir os dados'},
 {titulo:'Crie uma conta',sub:'Acesso ao seu espaço',texto:'Ao entrar ou criar uma conta, você pode guardar aventuras, fichas e preferências. A opção Manter conectado preserva a sessão por até 30 dias. Se perder sua senha, use o link de recuperação da tela de entrada.',dicas:['Nunca compartilhe sua senha.','O login e o cadastro ficam em Entrar, no menu.'],tela:'conta',rotulo:'Abrir acesso'},
 {titulo:'Recupere o acesso quando precisar',sub:'Segurança da conta',texto:'Na tela Entrar, toque em Esqueceu sua senha? e siga as instruções para solicitar a recuperação. Você também pode criar uma conta nova se ainda não tiver registro. Não compartilhe sua senha com o mestre ou outros jogadores.',dicas:['Use um e-mail ao qual você tenha acesso.','Se o envio de e-mail não estiver configurado pelo administrador, a recuperação poderá ficar indisponível.'],tela:'conta',rotulo:'Ver tela de acesso'},
 {titulo:'Consulte suas aventuras',sub:'Histórico',texto:'Após entrar na conta, abra Histórico para rever histórias anteriores. Dessa forma, você pode reutilizar locais, personagens e ideias sem precisar gerar tudo novamente.',dicas:['O histórico requer login.','Se a seção não aparecer, entre primeiro na sua conta.'],tela:'historico',rotulo:'Abrir histórico',requerLogin:true},
 {titulo:'Monte sua ficha',sub:'Personagens',texto:'Acesse Personagens, clique em Nova ficha e selecione o cenário. Para fantasia, o Mesa oferece a ficha D&D 2024 com atributos de compra de 27 pontos; nos outros mundos, a ficha usa uma abordagem narrativa.',dicas:['As abas dividem a ficha em Identidade, Atributos, Inventário, Habilidades e História.','Salve a ficha antes de enviar um retrato.'],tela:'personagens',rotulo:'Criar personagem',requerLogin:true},
 {titulo:'Personalize o retrato e a ficha',sub:'Identidade do personagem',texto:'Depois de salvar a ficha, abra o personagem pela Minha biblioteca. Na aba Identidade, envie um retrato JPG, PNG ou WebP, selecione o cenário e associe a história, se desejar. O retrato fica privado na sua conta.',dicas:['O botão de geração de avatar por IA está desativado por enquanto.','O personagem selecionado recebe destaque verde e dourado, e a seleção volta após atualizar a página.'],tela:'personagens',rotulo:'Abrir personagens',requerLogin:true},
 {titulo:'Organize a mochila',sub:'Inventário',texto:'Na ficha, abra a aba Inventário. Você pode sugerir um kit inicial, adicionar itens, definir categorias, quantidades, descrição e marcar o que está equipado. Salve a ficha para preservar as alterações.',dicas:['Equipado é uma marcação manual, não calcula automaticamente dano ou defesa.','Confira itens e proficiências com as regras da campanha.'],tela:'personagens',rotulo:'Abrir personagens',requerLogin:true},
 {titulo:'Escreva habilidades e conquistas',sub:'Grimório e evolução',texto:'Na aba Habilidades, registre perícias, magias, talentos e características, com suas descrições. Na aba História, registre missões, conquistas, mudanças e anotações do personagem.',dicas:['Temas sugeridos não liberam poderes nem proficiências automaticamente.','O mestre valida as regras utilizadas.'],tela:'personagens',rotulo:'Abrir fichas',requerLogin:true},
 {titulo:'Peça ajuda ao tutor',sub:'Tutor D&D',texto:'O Tutor D&D responde dúvidas sobre conceitos e regras, com base de referência na SRD 5.2.1. Abra a ferramenta, descreva a dúvida e examine a resposta. Existem limites de perguntas por conta.',dicas:['Uma pergunta específica costuma render uma explicação mais útil.','O tutor não substitui a decisão do mestre.'],tela:'assistente',rotulo:'Abrir tutor',requerLogin:true},
 {titulo:'Entenda as regras de D&D do zero',sub:'Material gratuito oficial',texto:'No Tutor D&D você encontra o guia oficial para começar a jogar e o livro eletrônico gratuito das regras de 2024. Aprenda testes, rolagens, atributos, combate, classes, espécies, antecedentes, magias, equipamentos e progressão. Depois, use o Tutor para dúvidas específicas.',dicas:['Comece pelo guia introdutório e avance para o compêndio de regras.','O conteúdo do D&D Beyond está em inglês e pode ser traduzido pelo navegador.'],tela:'assistente',rotulo:'Ver trilha oficial de D&D',requerLogin:true},
 {titulo:'Administração do Mesa',sub:'Painel do administrador',texto:'Quando a conta tem perfil de administrador, o menu inclui Painel, onde é possível consultar informações gerais como número de usuários e aventuras geradas. Usuários comuns não têm acesso a essa área.',dicas:['O painel não dá acesso às fichas privadas de outras pessoas.','Se você não for administrador, essa área não aparecerá no seu menu.'],tela:'admin',rotulo:'Abrir painel (administrador)',requerAdmin:true},
 {titulo:'Crie a atmosfera da mesa',sub:'Música e ajustes finais',texto:'A aba Música fica no menu lateral, inclusive sem login. Abra-a para escolher a trilha sonora, controlar volume e pausar. A reprodução começa somente quando você solicitar.',dicas:['O player mostra autor, licença e fonte das gravações.','Se preferir silêncio, deixe o player pausado. Pronto: sua aventura pode começar!'],tela:'gerador',rotulo:'Começar aventura'},
 {
   titulo:'Comece sua campanha solo',sub:'RPG Solo · Mestre IA',
   texto:'Entre na sua conta e, no Gerador, abra RPG Solo · Mestre IA. Dê um nome à campanha. Em História inicial, escolha uma aventura salva ou escreva uma ideia sua. Por exemplo: “Toda noite, o sino de uma torre submersa toca três vezes.” Escolha o gênero e o tom.',
   dicas:['Se for sua primeira partida, marque “Sim, me ensine enquanto jogo” para receber ajuda na primeira cena.','Escolha uma ficha salva, crie um personagem ou mantenha “Sem ficha por enquanto”. Depois, toque em Iniciar aventura solo.'],
   tela:'solo',rotulo:'Abrir RPG Solo',requerLogin:true
 },
 {
   titulo:'Jogue a primeira cena e retome depois',sub:'Na mesa com o Mestre IA',
   texto:'Leia a cena e escolha Ação do meu personagem. Conte o que você tenta fazer: “Espero o sino tocar e observo se a água se move.” Toque em Enviar ao Mestre IA para descobrir o que acontece. Se a cena pedir um teste, use o botão Rolar que aparece na mensagem.',
   dicas:['Para mudar algo no enredo, selecione Pedir modificação da história. Por exemplo: “Quero que o mistério aconteça durante o dia.”','Para voltar depois, abra RPG Solo na mesma conta e escolha sua campanha em Minhas campanhas salvas.'],
   tela:'solo',rotulo:'Abrir minhas campanhas',requerLogin:true
 }
];
let tutorialPasso=0;
function tutorialMostrarPasso(indice){
  tutorialPasso=Math.max(0,Math.min(tutorialEtapas.length-1,indice));
  const etapa=tutorialEtapas[tutorialPasso];
  $('tutorial-contagem').textContent='Passo '+(tutorialPasso+1)+' de '+tutorialEtapas.length;
  $('tutorial-progresso').value=tutorialPasso+1;
  $('tutorial-progresso').max=tutorialEtapas.length;
  const conteudo=$('tutorial-conteudo');conteudo.replaceChildren();
  conteudo.append(el('span',etapa.sub,'sobretitulo'),el('h2',etapa.titulo),el('p',etapa.texto));
  const ul=el('ul');etapa.dicas.forEach(d=>ul.appendChild(el('li',d)));conteudo.append(ul);
  $('tutorial-anterior').disabled=tutorialPasso===0;
  $('tutorial-proximo').textContent=tutorialPasso===tutorialEtapas.length-1?'✓ Concluir tutorial':'Próximo capítulo →';
  $('tutorial-ir').textContent=etapa.rotulo+' ↗';
  try{localStorage.setItem('mesa-tutorial-etapa',String(tutorialPasso));}catch{}
}
$('tutorial-anterior').onclick=()=>tutorialMostrarPasso(tutorialPasso-1);
$('tutorial-proximo').onclick=()=>{if(tutorialPasso===tutorialEtapas.length-1){navegarMesa('inicio');return;}tutorialMostrarPasso(tutorialPasso+1);};
$('tutorial-recomecar').onclick=()=>tutorialMostrarPasso(0);
$('tutorial-ir').onclick=()=>{
  const etapa=tutorialEtapas[tutorialPasso];
  if(etapa.requerLogin&&!eu.logado){navegarMesa('conta',()=>aviso('Entre na sua conta primeiro para usar essa ferramenta.'));return;}
  if(etapa.requerAdmin&&eu.papel!=='admin'){aviso('O painel é exclusivo para administradores.');return;}
  navegarMesa(etapa.tela);
};
try{const guardado=Number(localStorage.getItem('mesa-tutorial-etapa'));if(Number.isInteger(guardado))tutorialPasso=Math.max(0,Math.min(tutorialEtapas.length-1,guardado));}catch{}
if(new URL(location.href).searchParams.get('capitulo')==='solo'){
  tutorialPasso=tutorialEtapas.findIndex(etapa=>etapa.tela==='solo');
}
tutorialMostrarPasso(tutorialPasso);

// Menu lateral: recolhível no computador e gaveta no celular.
const preferirMobile=()=>window.matchMedia('(max-width:850px)').matches;
function menuRecolher(recolher){
  if(preferirMobile()){desenharMenuMobile(false);return;}
  document.body.classList.toggle('menu-compacto',recolher);
  $('menu-retrair').textContent=recolher?'›':'‹';
  $('menu-retrair').setAttribute('aria-expanded',String(!recolher));
  $('menu-retrair').setAttribute('aria-label',recolher?'Expandir menu lateral':'Recolher menu lateral');
  $('menu-retrair').title=recolher?'Expandir menu':'Recolher menu';
  try{localStorage.setItem('mesa-menu-compacto',recolher?'1':'0');}catch{}
}
function menuMobile(aberto){
  if(aberto && preferirMobile() && !document.body.classList.contains('mesa-sem-sessao') && mesaTelaVisivel && !history.state?.mesaMenu){
    history.pushState({...history.state,mesaMenu:true},'');
  }else if(!aberto && history.state?.mesaMenu){
    history.back();
  }
  desenharMenuMobile(aberto);
}
function desenharMenuMobile(aberto){
  const ativo=Boolean(aberto)&&preferirMobile();
  document.body.classList.toggle('menu-mobile-aberto',ativo);
  $('menu-fundo').hidden=!ativo;
  document.querySelector('#mesa-mobile-nav [aria-controls="menu-lateral"]')?.setAttribute('aria-expanded',String(ativo));
  $('menu-abrir-mobile').setAttribute('aria-expanded',String(ativo));
  $('menu-abrir-mobile').setAttribute('aria-label',ativo?'Fechar menu lateral':'Abrir menu lateral');
  if(!ativo&&preferirMobile()&&document.activeElement?.closest('#menu-lateral'))$('menu-abrir-mobile').focus({preventScroll:true});
}
$('menu-retrair').onclick=()=>preferirMobile()?menuMobile(false):menuRecolher(!document.body.classList.contains('menu-compacto'));
$('menu-abrir-mobile').onclick=()=>menuMobile(!document.body.classList.contains('menu-mobile-aberto'));
$('menu-fundo').onclick=()=>menuMobile(false);
document.addEventListener('keydown',ev=>{if(ev.key==='Escape'&&document.body.classList.contains('menu-mobile-aberto'))menuMobile(false);});
window.addEventListener('resize',()=>{if(!preferirMobile()&&document.body.classList.contains('menu-mobile-aberto'))menuMobile(false);});
try{menuRecolher(localStorage.getItem('mesa-menu-compacto')==='1');}catch{menuRecolher(false);}
// Transições sem atrasar a lógica de navegação: snapshot nativo quando disponível.
let mesaTelaVisivel=null, mesaAnimacaoTela=null, mesaTransicaoAtiva=null;
function mesaMovimentoReduzido(){
 return window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
 document.documentElement.classList.contains('mesa-movimento-reduzido');
}
function mesaTransicaoTela(tela, primeira){
  mesaAnimacaoTela?.cancel();
  mesaAnimacaoTela=null;
  const painel=$('v-'+tela);
  mesaSubirConteudo();
  if(!primeira && document.activeElement?.closest('section[hidden]'))
    $('mesa-conteudo')?.focus({preventScroll:true});
  if(mesaMovimentoReduzido() || mesaTransicaoAtiva || typeof painel.animate!=='function')return;
  mesaAnimacaoTela=painel.animate(
    [{opacity:0,transform:'translateY('+ (primeira?12:7) +'px)'},{opacity:1,transform:'translateY(0)'}],
    {duration:primeira?420:220,easing:'cubic-bezier(.2,.75,.25,1)'}
  );
}
// Ações de navegação interativas usam a mesma transição, inclusive atalhos internos.
// A lógica dependente da tela roda junto da troca, nunca antes do snapshot.
function navegarMesa(tela, depois, opcoes){
  const aplicar=()=>{mostrar(tela,false,opcoes);if(mesaTelaVisivel===tela)depois?.();};
  if(mesaTransicaoAtiva){
    const anterior=mesaTransicaoAtiva;
    mesaTransicaoAtiva=null;
    anterior.skipTransition();
  }
  if(!mesaTelaVisivel || tela===mesaTelaVisivel || mesaMovimentoReduzido() ||
     typeof document.startViewTransition!=='function'){
    aplicar();return;
  }
  const transicao=document.startViewTransition(()=>{
    if(mesaTransicaoAtiva===transicao)aplicar();
  });
  mesaTransicaoAtiva=transicao;
  transicao.ready.catch(()=>{});
  transicao.finished.catch(()=>{}).finally(()=>{
    if(mesaTransicaoAtiva===transicao)mesaTransicaoAtiva=null;
  });
}
function registrarTela(tela){
  const raiz=eu.logado?'inicio':'conta';
  let atual=history.state;
  if(atual?.mesaRaiz!==raiz){
    atual={mesaRaiz:raiz,mesaTela:raiz,mesaNivel:0};
    history.replaceState(atual,'');
  }
  if(tela===raiz && atual.mesaNivel>0){
    history.go(-atual.mesaNivel-(atual.mesaMenu?1:0));
    return;
  }
  if(atual.mesaMenu && atual.mesaTela===tela){history.back();return;}
  if(atual.mesaTela===tela)return;
  const proximo={mesaRaiz:raiz,mesaTela:tela,mesaNivel:atual.mesaNivel+1};
  if(atual.mesaMenu)history.replaceState(proximo,'');
  else history.pushState(proximo,'');
}
window.addEventListener('popstate',ev=>{
  if(!mesaTelaVisivel)return;
  if(mesaTransicaoAtiva){mesaTransicaoAtiva.skipTransition();mesaTransicaoAtiva=null;}
  const raiz=eu.logado?'inicio':'conta';
  const estado=ev.state;
  const tela=estado?.mesaRaiz===raiz && TELAS.includes(estado.mesaTela)?estado.mesaTela:raiz;
  if(estado?.mesaRaiz!==raiz)history.replaceState({mesaRaiz:raiz,mesaTela:raiz,mesaNivel:0},'');
  if(tela!==mesaTelaVisivel)mostrar(tela,true);
  desenharMenuMobile(Boolean(estado?.mesaMenu && eu.logado));
});
function mostrar(tela, restaurando=false, opcoes={}) {
  if(mesaTelaVisivel!==tela)window.MesaDadosGesto?.cancelar();
  if(!TELAS.includes(tela))return;
  const retomarSolo=tela==='solo'&&mesaTelaVisivel==='musica'&&mesaAntesDaMusica==='solo'&&soloCampanhaId&&!$('solo-jogo').hidden;
  pararJornada();
  if(mesaTelaVisivel==='solo'&&tela!=='solo'){if(tela!=='musica')soloLimparAvatar();soloBuscarVistas=null;soloFecharPaineis();soloAcessibilidadePosicao(false);fecharCinema();}
  if(tela!=='amigos'&&mesaTelaVisivel==='amigos')amigosLimpar();
  if(tela!=='personagens'&&mesaTelaVisivel==='personagens'){fecharAvatarAmpliado();retratoIALimpar();}
  if(tela!=='compartilhadas'&&mesaTelaVisivel==='compartilhadas')limparCompartilhadas();
  if(tela!=='mensagens'&&mesaTelaVisivel==='mensagens')limparMensagens();
  if(tela!=='campanhas'&&mesaTelaVisivel==='campanhas')limparCampanha();
  if(tela!=='perfil'&&mesaTelaVisivel==='perfil')perfilLimparCampos();
  if(tela!=='extras'&&mesaTelaVisivel==='extras')window.MesaExtras?.fechar();
  if(tela!=='inicio'&&mesaTelaVisivel==='inicio'){mesaRetomar?.limpar();mesaBusca?.limpar();}
  if(!eu.logado&&!['conta','privacidade','termos'].includes(tela))tela='conta';
  if(tela==='admin'&&eu.papel!=='admin')tela='inicio';
  if(tela==='musica'&&mesaTelaVisivel&&mesaTelaVisivel!=='musica')mesaAntesDaMusica=mesaTelaVisivel;
  estadoNavegacao.gravar('tela',tela);
  document.body.classList.toggle('mesa-sem-sessao',!eu.logado);
  document.body.classList.toggle('tela-acesso', tela === 'conta');
  TELAS.forEach((t) => { $('v-' + t).hidden = t !== tela; });
  mesaMenuAtualizar(tela);
  if(tela==='tutorial')tutorialMostrarPasso(tutorialPasso);
  if(!restaurando)registrarTela(tela);
  desenharMenuMobile(false);
  const primeira=mesaTelaVisivel===null;
  const mudou=mesaTelaVisivel!==tela;
  mesaTelaVisivel=tela;
  musicaAtualizarMini();
  mesaComunicacao.atualizar();
  if(mudou)mesaTransicaoTela(tela,primeira);
  aviso('');
  if (tela === 'gerador' && !$('f-gerar-npc').hidden) { carregarOrigensNPC(); if(eu.logado)carregarBibliotecaNPC(); }
  if (tela === 'solo'&&!retomarSolo) soloAtualizarInicio();
  if(retomarSolo)soloAcessibilidadePosicao(true);
  if (tela === 'historico') {if(opcoes.historias)bibliotecaAbaAtiva='geradas';bibliotecaAtualizar();}
  if (tela === 'personagens') carregarPersonagens(carregarAventurasDaFicha(),opcoes.ficha);
  if (tela === 'admin') {carregarResumo();notificacoesAtualizar();}
  if (tela === 'suporte') suporteListar();
  if (tela === 'novidades'||tela === 'tutorial') noticiasMesa();
  if (tela === 'perfil') carregarMeuPerfil();
  if (tela === 'amigos') carregarAmigos();
  if (tela === 'compartilhadas') carregarCompartilhadas();
  if (tela === 'improviso') window.MesaImproviso?.abrir(eu.perfilSessao);
  if (tela === 'extras') {
    const url=new URL(location.href);
    const area=url.searchParams.get('tela')==='extras'?url.searchParams.get('area'):null;
    if(area){url.searchParams.delete('area');history.replaceState(history.state,'',url);}
    window.MesaExtras?.abrir(eu,area);
  }
  if (tela === 'mensagens') iniciarMensagens();
  if (tela === 'campanhas') iniciarCampanhas();
  if (tela === 'inicio') {mesaSaudacao();if(mudou){mesaPortalAnimar();mesaRetomar?.abrir();}}
}
$('abrir-tutorial-menu').onclick=()=>navegarMesa('tutorial');
$('solo-ir-gerador')?.addEventListener('click',()=>navegarMesa('gerador'));
// Notificações internas do administrador: novos chamados de suporte e feedback.
let notificacoesAberto=false;
let notificacoesUltimoCarregamento=0;
let notificacoesEmAndamento=false;
function notificacoesFechar(devolverFoco=false){
 const painel=$('notificacoes-painel');
 painel.hidden=true;notificacoesAberto=false;
 $('notificacoes-abrir').setAttribute('aria-expanded','false');
 if(devolverFoco)$('notificacoes-abrir').focus();
}
let notificacoesMutacao=false,notificacoesRecarregar=false;
async function notificacoesAcao(fn){if(notificacoesMutacao||!eu.logado)return;const sessao=eu.perfilSessao;notificacoesMutacao=true;try{await fn();if(eu.perfilSessao===sessao){notificacoesUltimoCarregamento=0;notificacoesRecarregar=true;}}catch(e){if(eu.perfilSessao===sessao)$('notificacoes-estado').textContent=e.message;}finally{notificacoesMutacao=false;if(notificacoesRecarregar&&!notificacoesEmAndamento){notificacoesRecarregar=false;await notificacoesAtualizar(true);}}}
async function notificacoesAtualizar(force=false){
 if(!eu.logado||!navigator.onLine)return;
 if(notificacoesMutacao||notificacoesEmAndamento){if(force)notificacoesRecarregar=true;return;}
 if(!force&&Date.now()-notificacoesUltimoCarregamento<18000)return;
 notificacoesEmAndamento=true;
 try{
  const sessao=eu.perfilSessao,admin=eu.papel==='admin';
  const [social,data]=await Promise.all([api('/api/comunidade/notificacoes'),admin?api('/api/admin/notificacoes'):Promise.resolve({naoLidas:0,itens:[]})]);
  if(!eu.logado||eu.perfilSessao!==sessao||admin!==(eu.papel==='admin')||notificacoesMutacao)return;
  notificacoesUltimoCarregamento=Date.now();
  const totalSuporte=Number(data.naoLidas)||0,totalConta=Number(social.avisosNaoLidos)||0;
  eu.iaIlimitada=social.iaIlimitada===true;eu.restantes=social.restantes;$('info').textContent=textoInfo();
  const contador=$('notificacoes-contador'),quantidade=totalSuporte+totalConta+['solicitacoes','mensagens','fichas','convites','denuncias'].reduce((n,k)=>n+(Number(social[k])||0),0);
  contador.hidden=quantidade<1;
  contador.textContent=quantidade>99?'99+':String(quantidade);
  $('notificacoes-abrir').setAttribute('aria-label',quantidade?quantidade+' notificações pendentes':'Abrir notificações');
  $('notificacoes-abrir').title=quantidade?quantidade+' notificações não lidas':'Nenhuma notificação pendente';
  const estado=$('notificacoes-estado');
  estado.textContent=quantidade?quantidade+' aviso(s) pendente(s).':'Tudo em dia! Nenhum aviso pendente.';
  const lista=$('notificacoes-lista');lista.replaceChildren();
  for(const [k,n,tela] of [['solicitacoes','Solicitações de amizade','amigos'],['mensagens','Mensagens não lidas','mensagens'],['fichas','Fichas recebidas','compartilhadas'],['convites','Convites para campanhas','campanhas'],['denuncias','Denúncias pendentes','admin']]){
   if(!social[k])continue;
   const card=add('article',lista,'','notificacoes-item nao-lida');
   add('strong',card,n);add('p',card,String(social[k])+' pendente(s)','suave');
   if(k==='solicitacoes'&&Array.isArray(social.solicitantes))for(const apelido of social.solicitantes.slice(0,20))add('p',card,apelido+' enviou uma solicitação de amizade.');
   const linha=add('div',card,'','notificacoes-item-acoes');botaoAdmin(linha,'Abrir',()=>{notificacoesFechar();if(k==='denuncias')adminSecao='moderacao';navegarMesa(tela);});
   botaoAdmin(linha,'Remover avisos',()=>notificacoesAcao(()=>api('/api/comunidade/notificacoes/social/dispensar','POST',{categoria:k}))).classList.add('notificacoes-remover');
  }
  if(social.avisos?.length)add('h3',lista,'Avisos da sua conta');
  for(const item of social.avisos||[]){
   const card=add('article',lista,'','notificacoes-item'+(item.lido?'':' nao-lida')),concedida=item.tipo==='ia_concedida';
   const d=item.dados||{};
   const msg=concedida?['Você recebeu IA ilimitada!','As cotas diárias de geração do Mesa foram liberadas para sua conta.','perfil','Meu perfil']:item.tipo==='ia_revogada'?['Seu privilégio de IA foi alterado','Sua conta voltou aos limites padrão de geração.','perfil','Meu perfil']:item.tipo==='ia_renovada'?['Sua cota de IA foi renovada!',(d.nome||'Gerações')+' · '+(d.limite||'')+' disponíveis por dia.','perfil','Ver limite']:item.tipo==='amizade_aceita'?['Solicitação aceita',(d.apelido||'Um jogador')+' aceitou sua amizade.','amigos','Ver amigos']:item.tipo==='suporte_atualizado'?['Seu chamado foi atualizado',(d.assunto||'Chamado')+' · '+(d.status||'Atualização'),'suporte','Abrir suporte']:['Aviso da conta','Há uma atualização na sua conta.','perfil','Meu perfil'];
   add('strong',card,msg[0]);add('p',card,msg[1]);
   add('p',card,dataBR(item.criado_em),'suave');
   const linha=add('div',card,'','notificacoes-item-acoes');
   const ler=async()=>{if(!item.lido)await api('/api/comunidade/notificacoes/'+item.id+'/ler','POST',{});};
   if(!item.lido)botaoAdmin(linha,'Marcar como lida',async()=>{try{await ler();await notificacoesAtualizar(true);}catch(e){estado.textContent=e.message;}});
   botaoAdmin(linha,'Remover',()=>notificacoesAcao(()=>api('/api/comunidade/notificacoes/'+item.id,'DELETE'))).classList.add('notificacoes-remover');
   botaoAdmin(linha,msg[3],async()=>{try{await ler();notificacoesFechar();navegarMesa(msg[2]);notificacoesAtualizar(true);}catch(e){estado.textContent=e.message;}});
  }
  if(admin&&data.itens.length)add('h3',lista,'Suporte administrativo');
  for(const item of data.itens){
   const card=add('article',lista,'','notificacoes-item'+(item.lido?'':' nao-lida'));
   add('strong',card,item.assunto);
   add('p',card,item.email+' · '+dataBR(item.criado_em),'suave');
   const linha=add('div',card,'','notificacoes-item-acoes');
   if(!item.lido)botaoAdmin(linha,'Marcar como lida',async()=>{
    try{await api('/api/admin/notificacoes/'+item.id+'/ler','POST',{});notificacoesUltimoCarregamento=0;await notificacoesAtualizar(true);}
    catch(e){estado.textContent=e.message;}
   });
   botaoAdmin(linha,'Remover',()=>notificacoesAcao(()=>api('/api/admin/notificacoes/'+item.id,'DELETE'))).classList.add('notificacoes-remover');
   botaoAdmin(linha,'Atender ↗',async()=>{
    try{
     if(!item.lido)await api('/api/admin/notificacoes/'+item.id+'/ler','POST',{});
     notificacoesFechar();adminSecao='suporte';mostrar('admin');notificacoesUltimoCarregamento=0;notificacoesAtualizar(true);
    }catch(e){estado.textContent=e.message;}
   });
  }
  const lidos=(Number(social.avisosLidos)||0)+(Number(data.lidas)||0);$('notificacoes-limpar-lidas').disabled=lidos===0;$('notificacoes-limpar-todas').disabled=quantidade+lidos===0;if(!lista.children.length)lista.append(el('p','Sua caixa de notificações está vazia.','suave'));
  $('notificacoes-ler-todas').disabled=totalSuporte+totalConta===0;$('notificacoes-ler-todas').textContent=admin?'Marcar avisos da conta e suporte como lidos':'Marcar avisos da conta como lidos';
 }catch(e){
  $('notificacoes-estado').textContent='Não foi possível atualizar os avisos. '+e.message;
 }finally{notificacoesEmAndamento=false;if(notificacoesRecarregar&&!notificacoesMutacao){notificacoesRecarregar=false;notificacoesAtualizar(true);}}
}
$('notificacoes-abrir').onclick=()=>{
 notificacoesAberto=!notificacoesAberto;
 $('notificacoes-painel').hidden=!notificacoesAberto;
 $('notificacoes-abrir').setAttribute('aria-expanded',String(notificacoesAberto));
 if(notificacoesAberto)notificacoesAtualizar(true);
};
$('notificacoes-fechar').onclick=()=>notificacoesFechar(true);
$('notificacoes-ler-todas').onclick=async()=>{
 try{await api('/api/comunidade/notificacoes/ler-todas','POST',{});if(eu.papel==='admin')await api('/api/admin/notificacoes/ler-todas','POST',{});notificacoesUltimoCarregamento=0;await notificacoesAtualizar(true);}
 catch(e){$('notificacoes-estado').textContent=e.message;}
};
for(const [id,modo] of [['notificacoes-limpar-lidas','lidas'],['notificacoes-limpar-todas','todas']])$(id).onclick=()=>{if(modo==='todas'&&!confirm('Remover todos os avisos atuais da caixa? Mensagens, solicitações, convites e chamados continuarão disponíveis nas respectivas abas.'))return;const sessao=eu.perfilSessao,admin=eu.papel==='admin';notificacoesAcao(async()=>{await api('/api/comunidade/notificacoes/limpar','POST',{modo});if(admin&&eu.perfilSessao===sessao)await api('/api/admin/notificacoes/limpar','POST',{modo});});};
$('notificacoes-ir-suporte').onclick=()=>{notificacoesFechar();adminSecao='suporte';mostrar('admin');};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&notificacoesAberto)notificacoesFechar(true);});
document.addEventListener('pointerdown',e=>{if(notificacoesAberto&&!e.target.closest('#mesa-notificacoes'))notificacoesFechar();});
function notificacoesSessao(){
 const ativo=eu.logado;
 $('notificacoes-ler-todas').hidden=!ativo;$('notificacoes-ir-suporte').hidden=eu.papel!=='admin';
 $('mesa-notificacoes').hidden=!ativo;
 if(!ativo){
  fecharAvatarAmpliado();notificacoesFechar();notificacoesUltimoCarregamento=0;
  notificacoesRecarregar=false;$('notificacoes-limpar-lidas').disabled=true;$('notificacoes-limpar-todas').disabled=true;$('notificacoes-contador').hidden=true;$('notificacoes-lista').replaceChildren();
 }else notificacoesAtualizar(true);
}
// Consulta de 60 em 60 segundos enquanto o documento estiver visível e autenticado.
window.setInterval(()=>{if(!document.hidden)notificacoesAtualizar();},20000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&eu.logado)notificacoesAtualizar(true);});
function montarNav() {
  const nav=$('nav');nav.replaceChildren();
  if(!eu.logado)return;
  function item(t,simbolo,nome,modo){
   const botao=el('button','','menu-item');botao.dataset.tela=t;botao.type='button';
   botao.title=nome;botao.setAttribute('aria-label',nome);
   const icone=el('span',simbolo,'menu-item-icone');icone.setAttribute('aria-hidden','true');
   botao.append(icone,el('span',nome,'menu-item-texto'));
   if(typeof modo==='boolean')botao.dataset.modoGerador=String(modo);
   botao.onclick=()=>navegarMesa(t,typeof modo==='boolean'?()=>modoGeradorNPC(modo):undefined);
   return botao;
  }
  function grupo(nome,itens,aberto=true){
   const d=el('details','','mesa-nav-grupo');d.open=aberto;
   const s=el('summary',nome,'mesa-nav-titulo');d.append(s);
   const corpo=el('div','','mesa-nav-itens');for(const x of itens)corpo.append(item(...x));d.append(corpo);nav.append(d);
  }
  nav.append(item('inicio','⌂','Início'));
  grupo('Jogar',[['campanhas','⚔','Minhas campanhas'],['personagens','♙','Personagens'],['solo','✧','RPG Solo'],['historico','▤','Minhas aventuras']]);
  grupo('Regras e sessão',[['regras','◇','Compêndio 5e'],['combate','⚔','Encontro e iniciativa'],['dados','◇','Oráculo dos dados'],['extras','▤','Ferramentas de RPG'],['musica','♫','Música']]);
  grupo('Preparação opcional',[['improviso','✧','Kit de Improviso'],['gerador','✦','Gerador de histórias',false],['gerador','♙','Gerador de NPCs',true],['assistente','✧','Tutor com IA']],false);
  grupo('Comunidade',[...(eu.logado?[['amigos','♙','Amigos'],['compartilhadas','▤','Fichas compartilhadas'],['mensagens','✉','Mensagens']]:[]),['novidades','✦','Novidades'],['tutorial','❖','Tutorial'],...(eu.logado?[['suporte','✉','Suporte']]:[])]);
  grupo('Minha conta',[...(eu.logado?[['perfil','♙','Meu perfil']]:[['conta','↪','Entrar']]),['opcoes','⚙','Opções'],['instalar','⬇','Instalar Mesa']]);
  if(eu.papel==='admin')grupo('Administração',[['admin','⚙','Painel']]);
  const acesso=el('button','','menu-item');acesso.type='button';acesso.title='Acessibilidade';acesso.setAttribute('aria-label','Abrir acessibilidade');acesso.setAttribute('aria-controls','mesa-acessibilidade-painel');
  const simbolo=el('span','♿','menu-item-icone');simbolo.setAttribute('aria-hidden','true');
  acesso.append(simbolo,el('span','Acessibilidade','menu-item-texto'));
  acesso.onclick=()=>{menuMobile(false);if($('mesa-acessibilidade-painel').hidden)$('mesa-acessibilidade-abrir').click();else $('mesa-acessibilidade-fechar').focus({preventScroll:true});};nav.append(acesso);
  if(eu.logado){
   const sair=el('button','','menu-item');sair.type='button';sair.title='Sair';sair.setAttribute('aria-label','Sair');
   const i=el('span','↪','menu-item-icone');i.setAttribute('aria-hidden','true');sair.append(i,el('span','Sair','menu-item-texto'));
   sair.onclick=async()=>{
    await api('/api/logout','POST');window.MesaImersao?.limparAudio();window.MesaImersao?.reset('solo');window.MesaImersao?.reset('campanha');soloRascunhoLimparSessao();estadoNavegacao.gravar('personagem',null);estadoNavegacao.gravar('aba-ficha',null);estadoNavegacao.gravar('tela',null);fichaAbertaId=null;
    location.replace('/');
   };nav.append(sair);
  }
  mesaMenuAtualizar(mesaTelaVisivel||'inicio');
}
function textoInfo() {
  if (!eu.logado) return 'Entre ou crie uma conta para acessar o Mesa.';
  return eu.restantes === null ? (eu.papel==='admin'?'Acesso total (administrador).':'Gerações de IA ilimitadas.') : 'Gerações restantes hoje: ' + eu.restantes;
}

async function atualizarEu() {
  // Não substitua o estado de login antes que o servidor confirme a sessão.
  const resposta=await api('/api/eu');
  if(eu.logado&&eu.perfilSessao&&eu.perfilSessao!==resposta.perfilSessao){perfilLimparCampos();location.replace('/');throw Error('A conta mudou. Reabra o Mesa.');}
  eu=resposta;
  document.body.classList.toggle('mesa-sem-sessao',!eu.logado);
  if(!eu.logado)window.Mesa5eCombate?.limpar();
  montarNav();
  notificacoesSessao();
  $('info').textContent=textoInfo();
}

// ---- Mostrar uma aventura na tela ----
function desenharAventura(a, alvo, aventuraId=null, genero='', tom='') {
  alvo.replaceChildren();
  const f = el('article', '', 'folha aventura');
  f.appendChild(el('h2', a.titulo || 'Aventura'));
  f.appendChild(el('p', a.gancho));
  acessibilidadeBotaoLer(f,()=>f.innerText.replace(/🔊 Ouvir texto/g,''));
  if (a.locais && a.locais.length) { f.appendChild(el('h3', 'Locais')); const ul = el('ul'); a.locais.forEach((l) => ul.appendChild(el('li', l))); f.appendChild(ul); }
  if (a.npcs && a.npcs.length) { f.appendChild(el('h3', 'NPCs')); const ul = el('ul'); a.npcs.forEach((n) => ul.appendChild(el('li', n.nome + ': ' + n.descricao))); f.appendChild(ul); }
  if (a.vilao) { f.appendChild(el('h3', 'Vilão')); f.appendChild(el('p', a.vilao)); }
  musicaContextoHistoria(a.titulo,a.trilha||'');playerDaHistoria(f,genero,tom,a.trilha||'',a.titulo);
  if(eu.logado){const b=el('button','✦ Iniciar jornada com personagem','principal');b.type='button';
    b.onclick=()=>{soloOrigemPreferida=Number(aventuraId)||null;soloTituloPreferido=a.titulo||'';soloAbrirCriacaoAoEntrar=true;navegarMesa('solo');};
    const area=el('div','','jornada-inicio');area.append(b);f.append(area);
  }else f.append(el('p','Entre na sua conta para iniciar uma campanha com personagem e progresso salvo.','suave'));
  alvo.appendChild(f);
}

// ---- Gerador ----
GENEROS.forEach((g) => $('genero').appendChild(new Option(g, g)));
TONS.forEach((t) => $('tom').appendChild(new Option(t, t)));

$('f-gerar').onsubmit = async (ev) => {
  ev.preventDefault();
  $('b-gerar').disabled = true; aviso('Gerando...');
  try {
    const r = await api('/api/gerar', 'POST', {
      genero: $('genero').value, tom: $('tom').value,
      jogadores: Number($('jogadores').value), ideia: $('ideia').value
    });
    desenharAventura(r.aventura, $('saida'),r.aventuraId,$('genero').value,$('tom').value);
    await atualizarEu(); aviso('');
  } catch (e) {
    aviso(e.message);
    await atualizarEu();
  }
  $('b-gerar').disabled = false;
};

// ---- Gerador independente de NPCs, a partir de campanhas salvas ou de descrição livre ----
GENEROS.forEach(g=>$('npc-genero').appendChild(new Option(g,g)));
TONS.forEach(t=>$('npc-tom').appendChild(new Option(t,t)));
function modoGeradorNPC(ativar){
 $('f-gerar').hidden=ativar;
 $('f-gerar-npc').hidden=!ativar;
 $('modo-aventura').setAttribute('aria-pressed',String(!ativar));
 $('modo-npc').setAttribute('aria-pressed',String(ativar));
 $('modo-aventura').classList.toggle('ativo',!ativar);
 $('modo-npc').classList.toggle('ativo',ativar);
 $('saida').replaceChildren();
 $('npc-biblioteca').hidden=!ativar||!eu.logado;
 estadoNavegacao.gravar('modo-gerador',ativar?'npc':'historia');
 mesaMenuAtualizar(mesaTelaVisivel);
 if(ativar){carregarOrigensNPC();if(eu.logado)carregarBibliotecaNPC();}
}
$('modo-solo').onclick=()=>navegarMesa('solo');
$('modo-aventura').onclick=()=>modoGeradorNPC(false);
$('modo-npc').onclick=()=>modoGeradorNPC(true);
let aventurasNpcSalvas=[];
async function carregarOrigensNPC(){
 const select=$('npc-origem'),anterior=select.value;
 select.replaceChildren(new Option('Descrição livre (sem aventura vinculada)','livre'));
 aventurasNpcSalvas=[];
 if(!eu.logado){
  $('npc-origem-info').textContent='Entre na sua conta para criar NPCs ligados a aventuras salvas.';
  return;
 }
 try{
  aventurasNpcSalvas=await api('/api/aventuras');
  for(const a of aventurasNpcSalvas){
   select.appendChild(new Option((a.conteudo?.titulo||'Aventura')+' · '+new Date(a.criado_em).toLocaleDateString('pt-BR'),String(a.id)));
  }
  if([...select.options].some(o=>o.value===anterior))select.value=anterior;
  $('npc-origem-info').textContent=aventurasNpcSalvas.length?'O NPC usará os locais, conflitos e personagens dessa aventura como contexto.':'Você ainda não tem aventuras salvas. Pode criar um NPC com descrição livre.';
 }catch(e){$('npc-origem-info').textContent='Não foi possível carregar suas aventuras: '+e.message;}
}
$('npc-origem').onchange=()=>{
 const a=aventurasNpcSalvas.find(x=>String(x.id)===$('npc-origem').value);
 if(a){
  if(GENEROS.includes(a.genero))$('npc-genero').value=a.genero;
  if(TONS.includes(a.tom))$('npc-tom').value=a.tom;
 }
};
function desenharNPC(npc,alvo){
 alvo.replaceChildren();
 const art=el('article','','folha npc-ficha');
 art.appendChild(el('span','✧ DOSSIÊ DO NPC','sobretitulo'));
 art.appendChild(el('h2',npc.nome||'NPC sem nome'));
 const campos=[['Papel na história','papel'],['Aparência','aparencia'],['Personalidade','personalidade'],
 ['História','historia'],['Objetivo','objetivo'],['Segredo','segredo'],['Vínculo com a aventura','vinculo'],
 ['Como interpretar','interpretacao'],['Gancho de encontro','gancho']];
 for(const [titulo,chave] of campos){
  if(!npc[chave])continue;
  const bloco=el('section','','npc-ficha-campo');
  bloco.appendChild(el('h3',titulo));bloco.appendChild(el('p',npc[chave]));
  art.appendChild(bloco);
 }
 acessibilidadeBotaoLer(art,()=>art.innerText.replace(/🔊 Ouvir texto/g,''));
 const botao=el('button','⧉ Copiar NPC','guia-abrir');botao.type='button';
 botao.onclick=async()=>{
  const texto=[npc.nome,...campos.map(([t,k])=>npc[k]?t+': '+npc[k]:'').filter(Boolean)].join('\n\n');
  try{await navigator.clipboard.writeText(texto);aviso('NPC copiado!',true);}
  catch{aviso('Não foi possível copiar automaticamente. Selecione o texto da ficha.');}
 };
 art.appendChild(botao);alvo.appendChild(art);
}
async function carregarBibliotecaNPC(){
 const lista=$('npc-biblioteca-lista');lista.replaceChildren();
 if(!eu.logado)return;
 try{
  const itens=await api('/api/npcs');
  if(!itens.length){lista.appendChild(el('p','Nenhum NPC salvo ainda.','suave'));return;}
  for(const item of itens){
   const linha=el('article','','npc-biblioteca-item');
   const titulo=el('button',item.conteudo?.nome||'NPC','guia-abrir');titulo.type='button';
   titulo.onclick=()=>{desenharNPC(item.conteudo,$('saida'));$('saida').scrollIntoView({behavior:'smooth',block:'start'});};
   const apagar=el('button','Excluir','apagar');apagar.type='button';
   apagar.onclick=async()=>{
    if(!confirm('Excluir este NPC salvo?'))return;
    try{await api('/api/npcs/'+item.id,'DELETE');await carregarBibliotecaNPC();}
    catch(e){aviso(e.message);}
   };
   linha.append(titulo,el('span',new Date(item.criado_em).toLocaleDateString('pt-BR'),'suave'),apagar);
   lista.appendChild(linha);
  }
 }catch(e){lista.appendChild(el('p','Não foi possível carregar seus NPCs: '+e.message,'suave'));}
}
$('f-gerar-npc').onsubmit=async ev=>{
 ev.preventDefault();
 const b=$('b-gerar-npc');b.disabled=true;aviso('Criando NPC...');
 try{
  const aventuraId=$('npc-origem').value;
  const descricao=$('npc-descricao').value.trim();
  const resumo=$('npc-resumo').value.trim(),tematica=$('npc-tematica').value.trim(),situacao=$('npc-situacao').value.trim();
  if(aventuraId==='livre'&&!descricao&&!resumo&&!tematica&&!situacao){
    throw new Error('Descreva o NPC, a história, a temática ou a situação da cena, ou selecione uma aventura salva.');
  }
  const resposta=await api('/api/npcs/gerar','POST',{
   genero:$('npc-genero').value,tom:$('npc-tom').value,descricao,resumo,tematica,situacao,
   aventuraId:aventuraId==='livre'?null:Number(aventuraId)
  });
  desenharNPC(resposta.npc,$('saida'));
  if(eu.logado)await carregarBibliotecaNPC();
  await atualizarEu();aviso('NPC criado com sucesso!',true);
 }catch(e){aviso(e.message);try{await atualizarEu();}catch{}}
 finally{b.disabled=false;}
};


/* RPG Solo independente: usuário autenticado, aventuras do Gerador e campanhas privadas. */
GENEROS.forEach(g=>$('solo-genero').appendChild(new Option(g,g)));$('solo-genero').value='D&D clássico';
TONS.forEach(t=>$('solo-tom').appendChild(new Option(t,t)));
let soloCampanhaId=null,soloVeioDaBiblioteca=false,soloPedidoAbrir=0;
let soloCampanhaEncerrada=false;
let soloPreferenciasCampanha=null,soloPrimeiraAcao=false,soloPrimeiraRolagem=false;
let soloOrigens=[];
let soloOcupado=false;
let soloOrigemPreferida=null,soloTituloPreferido='',soloPersonagemPreferido=null,soloRetomarFicha=false,soloPersonagens=[],soloAbrirCriacaoAoEntrar=false,soloLeituraInicio=0;
const soloTemas={
 exploracao:'Uma descoberta inesperada convida você a explorar um lugar desconhecido.',
 misterio:'Um acontecimento inexplicável deixa pistas para você investigar.',
 heroismo:'Um desafio ameaça a comunidade e abre caminho para uma jornada heroica.',
 amizade:'Um encontro inesperado dá início a uma jornada de amizade e descobertas.',
 politica:'Um conflito entre interesses coloca escolhas difíceis diante de você.'
};
function soloSugestaoAtualizar(){$('solo-sugestao').textContent=soloTemas[$('solo-tema').value];}
$('solo-tema').addEventListener('change',soloSugestaoAtualizar);
soloSugestaoAtualizar();
function soloRecomendar(){
 const sugestao=window.MesaSoloRecomendacoes?.sugerir({
  mundo:$('solo-mundo-preferido').value,
  tema:$('solo-tema').value,
  evitar:[...document.querySelectorAll('input[name="solo-evitar"]:checked')].map(c=>c.value)
 });
 if(!sugestao){$('solo-usar-recomendacao').disabled=true;return null;}
 $('solo-recomendacao-genero').textContent=sugestao.genero;
 $('solo-recomendacao-sistema').textContent=sugestao.sistema;
 $('solo-recomendacao-motivo').textContent=sugestao.motivo;
 $('solo-recomendacao-status').textContent='';
 return sugestao;
}
for(const campo of [$('solo-mundo-preferido'),$('solo-tema'),...document.querySelectorAll('input[name="solo-evitar"]')]){
 campo.addEventListener('change',soloRecomendar);
}
$('solo-usar-recomendacao').onclick=()=>{
 if($('solo-aventura').value){
  $('solo-recomendacao-status').textContent='Para usar a sugestão, selecione a opção de criar uma história nova.';
  return;
 }
 const sugestao=soloRecomendar();
 if(!sugestao)return;
 const {genero}=sugestao;
 $('solo-genero').value=genero;
 $('solo-recomendacao-status').textContent='Gênero selecionado: '+genero+'.';
};
soloRecomendar();
$('solo-personagem').onchange=()=>{$('solo-personagem-info').textContent=$('solo-personagem').value?'A ficha orienta o Mestre IA. XP, PV e mana são acompanhados automaticamente nas regras padrão do Mesa, salvo se você mudar as opções.':'Use uma ficha já criada ou faça outra.';};
$('solo-criar-personagem').onclick=()=>{
 if(!eu.logado){navegarMesa('conta');return;}
 soloOrigemPreferida=Number($('solo-aventura').value)||soloOrigemPreferida;
 soloTituloPreferido=$('solo-titulo-campanha').value;
 soloRetomarFicha=true;navegarMesa('personagens',()=>{
 limparFicha();
 if($('solo-experiencia').value!=='experiente')guiaFichaAbrir();
 aviso('Salve a nova ficha para voltar à preparação da jornada.');
 });
};
function soloEstado(mensagem,erro=false){
 const jogo=!$('solo-jogo').hidden;
 for(const id of ['solo-alerta','solo-jogo-alerta']){const e=$(id),mostrar=(id==='solo-jogo-alerta')===jogo&&Boolean(mensagem);e.textContent=mostrar?mensagem:'';e.classList.toggle('erro',erro);if(id==='solo-jogo-alerta')e.hidden=!mostrar;}
 if(jogo&&erro&&$('solo-personagem-dialog').open){$('solo-personagem-dialog').close();}
}
let soloBuscarVistas=null;
const soloArquivo=$('solo-lista-concluidas').closest('details');
soloArquivo.addEventListener('toggle',()=>{if(soloArquivo.open)soloBuscarVistas?.();});
function soloEntradaModo(criar,reposicionar=false){
 $('solo-biblioteca').hidden=criar;
 $('solo-form').hidden=!criar;
 $('solo-continuar-btn').setAttribute('aria-pressed',String(!criar));
 $('solo-criar-btn').setAttribute('aria-pressed',String(criar));
 soloBuscarVistas?.();
 if(reposicionar)$(criar?'solo-form-titulo':'solo-biblioteca-titulo').focus();
}
function soloAcessibilidadePosicao(partida){
 const widget=$('mesa-acessibilidade'),origem=$('mesa-acessibilidade-origem');
 const destino=partida?$('solo-jogo').querySelector('.solo-topo-acoes'):origem.parentNode;
 if(widget.parentNode===destino)return;
 $('mesa-acessibilidade-painel').hidden=true;
 $('mesa-acessibilidade-abrir').setAttribute('aria-expanded','false');
 if(partida)destino.append(widget);else origem.after(widget);
}
$('solo-continuar-btn').onclick=()=>{if(!soloOcupado)soloEntradaModo(false,true);};
$('solo-criar-btn').onclick=()=>{if(!soloOcupado)soloEntradaModo(true,true);};
async function soloAtualizarInicio(){
 const leitura=++soloLeituraInicio, criar=soloAbrirCriacaoAoEntrar;
 soloPedidoAbrir++;soloMarcarVoltaBiblioteca(false);
 soloAbrirCriacaoAoEntrar=false;soloBuscarVistas=null;
 soloEntradaModo(criar);soloAcessibilidadePosicao(false);
 soloLimparAvatar();soloPintarAliados([]);soloFecharPaineis();$('solo-entrada').hidden=false;$('solo-jogo').hidden=true;soloCampanhaId=null;soloResumoXP=null;soloResumoEstado=null;soloResumoModo='xp';soloEstado('');
 const lista=$('solo-lista'),concluidas=$('solo-lista-concluidas');
 lista.replaceChildren();concluidas.replaceChildren();
 const select=$('solo-aventura'),anterior=select.value,psel=$('solo-personagem'),personagemAnterior=psel.value,btn=$('solo-recarregar');
 if(!eu.logado){
  soloEstado('Entre na sua conta para criar campanhas e salvar seu progresso.');
  lista.append(el('p','As campanhas solo ficam vinculadas à sua conta.','suave'));
  $('solo-criar').disabled=true;
  return;
 }
 if(criar&&soloTituloPreferido&&!$('solo-titulo-campanha').value.trim())$('solo-titulo-campanha').value=soloTituloPreferido;
 $('solo-criar').disabled=true;btn.disabled=true;
 const atual=()=>leitura===soloLeituraInicio&&mesaTelaVisivel==='solo'&&!$('solo-entrada').hidden;
 const carregarLista=async (alvo,arquivadas)=>{
  try{
   alvo.replaceChildren(el('p','Carregando campanhas…','suave'));
   const campanhas=await api('/api/solo/campanhas'+(arquivadas?'?estado=encerradas':''));
   if(!atual())return;
   alvo.replaceChildren();
   if(!campanhas.length)alvo.append(el('p',arquivadas?'Suas aventuras aparecem aqui quando são encerradas.':'Você ainda não tem campanhas solo. Selecione Criar aventura para começar.','suave'));
   soloListarCampanhas(alvo,campanhas,arquivadas);
  }catch(e){if(atual())alvo.replaceChildren(el('p','Não foi possível carregar esta lista. Use Atualizar lista.','suave'));}
 };
 const carregarOpcoes=async ()=>{
  $('solo-criacao-status').textContent='Carregando as fichas e histórias salvas…';
  try{
   const [aventuras,personagens]=await Promise.all([api('/api/aventuras'),api('/api/personagens')]);
   if(!atual())return;
   soloPersonagens=personagens;
   psel.replaceChildren(new Option('Sem ficha por enquanto',''));
   for(const p of personagens)psel.add(new Option(p.nome+(p.dados?.classe?' · '+p.dados.classe:''),String(p.id)));
   const id=String(soloPersonagemPreferido??personagemAnterior);
   if([...psel.options].some(o=>o.value===id))psel.value=id;
   psel.onchange();
   soloOrigens=aventuras;
   select.replaceChildren(new Option('Criar com uma ideia minha',''));
   for(const a of aventuras)select.appendChild(new Option(a.conteudo?.titulo||'Aventura sem título',String(a.id)));
   const origem=String(soloOrigemPreferida??anterior);
   if([...select.options].some(o=>o.value===origem))select.value=origem;
   if(select.value)select.onchange();
   soloOrigemPreferida=null;soloTituloPreferido='';soloPersonagemPreferido=null;
   $('solo-criacao-status').textContent='';
  }catch(e){
   if(!atual())return;
   soloPersonagens=[];soloOrigens=[];
   psel.replaceChildren(new Option('Sem ficha por enquanto',''));psel.onchange();
   select.replaceChildren(new Option('Criar com uma ideia minha',''));select.onchange();
   $('solo-criacao-status').textContent='Não foi possível carregar as fichas ou histórias salvas. Você pode começar do zero ou atualizar a lista e tentar novamente.';
  }finally{if(atual())$('solo-criar').disabled=false;}
 };
 let ativas=null,arquivo=null,opcoes=null;
 soloBuscarVistas=()=>{
  if(!atual())return;
  if(!$('solo-form').hidden){opcoes??=carregarOpcoes();return opcoes;}
  ativas??=carregarLista(lista,false).finally(()=>{if(atual())btn.disabled=false;});
  if(soloArquivo.open)arquivo??=carregarLista(concluidas,true);
  return Promise.all([ativas,arquivo]);
 };
 await soloBuscarVistas();
}
function soloListarCampanhas(lista,campanhas,encerradas){
 for(const c of campanhas){
  const linha=el('article','','solo-salva');
  const abrir=el('button',c.titulo,'guia-abrir');abrir.type='button';abrir.onclick=()=>soloAbrir(c.id);
  const quando=new Date(c.encerradaEm||c.atualizado_em).toLocaleDateString('pt-BR');
  const acoes=Number(c.turno_atual)||0;
  const detalhes=el('span',encerradas?'Concluída em '+quando:acoes+' '+(acoes===1?'ação':'ações')+' · '+quando,'suave');
  linha.append(abrir,detalhes);
  if(!encerradas){
   const excluir=el('button','Excluir','apagar');excluir.type='button';
   excluir.onclick=async()=>{
    if(!confirm('Excluir a campanha e TODO o histórico? Esta ação não pode ser desfeita.'))return;
    try{await api('/api/solo/campanhas/'+c.id,'DELETE');await soloAtualizarInicio();}
    catch(e){soloEstado(e.message,true);}
   };
   linha.append(excluir);
  }
  lista.append(linha);
 }
 if(campanhas.length!==40)return;
 const mais=el('button','Carregar mais aventuras','guia-abrir');
 mais.type='button';
 mais.onclick=async()=>{
  mais.disabled=true;
  try{
   const antes=encodeURIComponent(campanhas.at(-1).id);
   const pagina=await api('/api/solo/campanhas?'+(encerradas?'estado=encerradas&':'')+'antes='+antes);
   mais.remove();soloListarCampanhas(lista,pagina,encerradas);
  }catch(e){mais.disabled=false;soloEstado(e.message,true);}
 };
 lista.append(mais);
}
$('solo-recarregar').onclick=soloAtualizarInicio;
$('solo-aventura').onchange=()=>{
 const origem=soloOrigens.find(x=>String(x.id)===$('solo-aventura').value);
 if(origem){
  if(GENEROS.includes(origem.genero))$('solo-genero').value=origem.genero;
  if(TONS.includes(origem.tom))$('solo-tom').value=origem.tom;
  if(!$('solo-titulo-campanha').value.trim())$('solo-titulo-campanha').value=(origem.conteudo?.titulo||'Minha campanha').slice(0,140);
  $('solo-ajuda-origem').textContent='Você pode adicionar novas ideias abaixo. A IA usará a história salva como ponto de partida.';
 }else $('solo-ajuda-origem').textContent='Escolha suas preferências e use a sugestão abaixo, ou escreva uma ideia própria.';
};
let soloResumoXP=null,soloResumoEstado=null,soloResumoModo='xp',soloAvatarUrl=null,soloAvatarPedido=null,soloAvatarVersao=0;
function pintarXP(alvo,xp,modo='xp'){
 alvo.replaceChildren();if(!xp){alvo.append(el('p','Vincule uma ficha para registrar experiência.','suave'));return;}
 alvo.append(el('strong',xp.personagem+' · '+(xp.nivel===null?'Perfil narrativo':'Nível '+xp.nivel)),el('p',xp.total.toLocaleString('pt-BR')+' XP'+(xp.proximo===null?'':' / '+xp.proximo.toLocaleString('pt-BR')+' XP')));
 if(xp.proximo!==null){const p=el('progress');p.max=xp.proximo-xp.base;p.value=Math.max(0,xp.total-xp.base);p.setAttribute('aria-label','Experiência para o próximo nível');alvo.append(p);}
 if(modo!=='xp')alvo.append(el('p',modo==='marcos'?'Marcos narrativos: evolução manual.':'Progressão automática desativada.','suave'));
}
function soloXP(xp,art){if(!xp)return;soloResumoXP=xp;soloAtualizarResumo();pintarXP($('solo-xp'),xp,soloResumoModo);if(xp.ganho>0&&art){art.append(el('p','✦ +'+xp.ganho+' XP · '+xp.categoria+(xp.subiu?' · Você subiu para o nível '+(xp.nivelNovo??xp.nivel)+'!':''),'mesa-xp-recompensa'));if(xp.subiu){if(xp.recompensasNivel){const b=el('button','✦ Conferir recompensas de nível','guia-abrir');b.type='button';b.onclick=()=>{soloFichaAba='evolucao';soloPintarColecao();soloFecharPaineis();$('solo-personagem-dialog').showModal();};art.append(b);}if(!mesaMovimentoReduzido()&&!acessibilidadeMovimentoReduzido())art.animate([{opacity:.6},{opacity:1}],{duration:650});try{if(cinemaAudio?.state==='running'&&$('solo-cinema-som').checked){const t=cinemaAudio.currentTime;for(const [i,f] of [523,659,784].entries()){const o=cinemaAudio.createOscillator(),g=cinemaAudio.createGain();o.frequency.value=f;g.gain.setValueAtTime(.07,t+i*.13);g.gain.exponentialRampToValueAtTime(.001,t+i*.13+.22);o.connect(g);g.connect(cinemaAudio.destination);o.start(t+i*.13);o.stop(t+i*.13+.23);}}}catch{}}}}
function barraRecurso(alvo,nome,atual,max,classe){const linha=el('div','','mesa-recurso-linha');linha.append(el('strong',nome+' · '+atual+' / '+max));const p=el('progress');p.max=max;p.value=atual;p.className=classe;p.setAttribute('aria-label',nome);linha.append(p);alvo.append(linha);}
function dominioHabilidade(h){const pontos=Math.min(200,Math.max(0,Number(h.proficiencia)||0)),faixas=[[0,'Iniciante',0],[20,'Aprendiz',0],[50,'Proficiente',1],[100,'Especialista',2],[200,'Mestre',3]];let i=0;while(i+1<faixas.length&&pontos>=faixas[i+1][0])i++;const [base,grau,desconto]=faixas[i];const custo=Math.max(h.mana?1:0,(Number(h.mana)||0)-Math.min(Math.floor((Number(h.mana)||0)/2),desconto));return {pontos,base,grau,custo,proximo:faixas[i+1]?.[0]??null};}
function listarAquisicoes(alvo,a,nivel){
 for(const [titulo,lista] of [['Itens conquistados',a?.itens||[]],['Habilidades e proficiência',a?.habilidades||[]]]){const d=el('details');d.append(el('summary',titulo+' ('+lista.length+')'));for(const x of lista){const item=x.quantidade!==undefined,h=item?null:dominioHabilidade(x),card=el('div','','mesa-dominio');card.append(el('p',x.nome+' · Nível mínimo '+x.nivelMin+(item?' · ×'+x.quantidade:' · '+h.grau+' · custo de mana '+h.custo)+(nivel<x.nivelMin?' · Bloqueado':'')+(x.manual?' · Cadastrada':'')+' — '+x.descricao));if(h){barraRecurso(card,'Proficiência',h.pontos,200,'mesa-proficiencia');if(h.proximo!==null)card.append(el('p','Próximo grau: '+h.proximo+' pontos','suave'));else card.append(el('p','Domínio máximo','suave'));}d.append(card);}if(!lista.length)d.append(el('p','Nenhum ainda.','suave'));alvo.append(d);}
}
let soloFichaDados=null,soloFichaAba='inventario',soloEscolhendoNivel=false;
function soloPintarEvolucao(lista,registros){
 if(!registros.length){lista.append(el('p','Vincule uma ficha para acompanhar a evolução.','suave'));return;}
 const pendentes=registros.reduce((n,r)=>n+(r.pendentes||0),0);
 lista.append(el('p',pendentes?pendentes+' escolha(s) disponível(is). Recompensas anteriores já recebidas podem ser contabilizadas sem criar duplicatas.':'Nenhuma escolha de recompensa pendente. Confira as revisões de cada nível.','suave'));
 for(const r of registros){
  const card=el('article','','solo-ficha-item');card.append(el('strong','Nível '+r.nivel+' · '+(r.regra==='dnd'?'D&D 2024':'Regra Mesa')));
  if(r.retroativo)card.append(el('p','Nível já alcançado · revisão retroativa','suave'));
  if(!r.valida){card.append(el('p','Registro de um perfil anterior; não há novas escolhas disponíveis para ele.','suave'));lista.append(card);continue;}
  for(const n of r.notas||[])card.append(el('p',n));
  if(r.regra==='dnd'){const link=el('a','Regras oficiais de classe ↗','guia-abrir');link.href='https://www.dndbeyond.com/sources/dnd/br-2024/character-classes';link.target='_blank';link.rel='noopener noreferrer';card.append(link);}
  for(const c of r.escolhas||[])card.append(el('p','✓ '+c.nome+(c.circulo?' · círculo '+c.circulo:''),'solo-ficha-escolha'));
  const info=el('p','','suave');
  async function resgatar(opcao,botao){
   if(!opcao||soloOcupado||soloEscolhendoNivel||!soloCampanhaId)return;
   soloEscolhendoNivel=true;botao.disabled=true;const id=soloCampanhaId;
   try{const v=await api('/api/solo/campanhas/'+id+'/recompensa-nivel','POST',{nivel:r.nivel,opcao});if(String(id)===String(soloCampanhaId)){soloRecursos(v);aviso(v.escolha.nome,true);}}
   catch(e){info.textContent=e.message;}finally{soloEscolhendoNivel=false;botao.disabled=false;}
  }
  if(!soloCampanhaEncerrada&&r.limite>0){
   card.append(el('p',r.usadas+'/'+r.limite+' escolhas contabilizadas'+(r.jaAplicadas?' · '+r.jaAplicadas+' já aplicadas antes':''),'suave'));
   if(r.disponiveis?.length){
    const sel=el('select');sel.setAttribute('aria-label','Recompensa do nível '+r.nivel);sel.add(new Option('Escolha uma recompensa',''));
    for(const op of r.disponiveis)sel.add(new Option(op.nome+(op.circulo?' · círculo '+op.circulo:''),op.id));
    sel.onchange=()=>{const op=r.disponiveis.find(x=>x.id===sel.value);info.textContent=op?.descricao||(op?.circulo?'Adiciona ao grimório, não prepara automaticamente.':'');};
    const b=el('button','Aprender','principal');b.type='button';b.onclick=()=>resgatar(sel.value,b);card.append(sel,b);
   }else if(r.pendentes)card.append(el('p','Sem opções adicionais disponíveis no catálogo atual.','suave'));
   if(r.retroativo&&r.pendentes){const b=el('button','Já recebi esta escolha','guia-abrir');b.type='button';b.onclick=()=>{if(confirm('Contabilizar uma escolha já recebida neste nível? Nenhum novo poder será concedido.'))resgatar('ja-aplicada',b);};card.append(b);}
  }
  if(r.revisado)card.append(el('p','✓ Revisão concluída','solo-ficha-escolha'));
  else if(!soloCampanhaEncerrada){const b=el('button','Marcar nível como revisado','guia-abrir');b.type='button';b.onclick=()=>resgatar('revisar',b);card.append(b);}
  card.append(info);lista.append(card);
 }
}
let soloSalvandoMagias=false;
function montarPreparacaoMagias(painel,g,aoSalvar,bloqueado){
 const status=el('p','','suave'),selecionadas=new Set(g.preparadas),todos=[...g.conhecidas,...(g.truques||[])],alvo=Math.min(g.limite,g.conhecidas.length),maxTruques=g.limiteTruques||0;
 painel.append(el('strong','Preparação · '+(g.classe||'Mago')+' D&D 2024'),el('p',g.permissao==='livre'?'Preparação disponível.':g.permissao==='uma'?'Uma troca disponível.':'Lista definida. Trocas conforme descanso ou evolução da classe.','suave'));
 if(g.modo==='mana')painel.append(el('p','Regra alternativa: mana igual ao círculo. Truques gratuitos.','suave'));
 else {const slots=el('div','','solo-grimorio-slots');for(let i=0;i<g.max.length;i++)if(g.max[i])slots.append(el('span',(i+1)+'º círculo · '+(g.max[i]-g.gastos[i])+'/'+g.max[i]));painel.append(slots);}
 const busca=el('input');busca.type='search';busca.placeholder='Buscar magia pelo nome';busca.setAttribute('aria-label','Buscar magia');
 const filtro=el('select');filtro.setAttribute('aria-label','Círculo');filtro.add(new Option('Todos os círculos','-1'));if(maxTruques)filtro.add(new Option('Truques','0'));for(let i=1;i<=g.max.length;i++)filtro.add(new Option(i+'º círculo',String(i)));
 painel.append(busca,filtro,status);const lista=el('div'),checks=[],salvar=el('button','Salvar preparação','principal');salvar.type='button';
 const conta=()=>({fe:todos.filter(m=>m.circulo>0&&selecionadas.has(m.id)).length,tr:todos.filter(m=>m.circulo===0&&selecionadas.has(m.id)).length});
 function atualizar(){const {fe,tr}=conta(),removidas=g.preparadas.filter(x=>!selecionadas.has(x)).length,mudou=removidas>0||selecionadas.size!==g.preparadas.length;
 status.textContent=fe+'/'+alvo+' preparadas · '+tr+'/'+maxTruques+' truques';
 salvar.disabled=bloqueado()||!mudou||fe!==alvo||tr>maxTruques||(g.permissao==='fechada'&&removidas>0)||(g.permissao==='uma'&&removidas>1);
 for(const [m,c,l] of checks){c.disabled=bloqueado()||(!c.checked&&(m.circulo===0?tr>=maxTruques:fe>=alvo))||(g.permissao==='fechada'&&g.preparadas.includes(m.id));l.hidden=(!m.nome.toLowerCase().includes(busca.value.toLowerCase())||(+filtro.value>=0&&m.circulo!==+filtro.value));}
 }
 for(const m of todos){const linha=el('label','','solo-grimorio-check'),c=el('input');c.type='checkbox';c.checked=selecionadas.has(m.id);c.onchange=()=>{if(c.checked)selecionadas.add(m.id);else selecionadas.delete(m.id);atualizar();};checks.push([m,c,linha]);linha.append(c,el('span',m.nome+' · '+(m.circulo?m.circulo+'º círculo':'Truque')+(m.concentracao?' · concentração':'')+(m.ritual?' · ritual':'')));lista.append(linha);}
 if(!g.conhecidas.length)painel.append(el('p','Aprenda feitiços na aba Evolução ou cadastre magias reconhecidas na ficha.','suave'));
 painel.append(lista,salvar);busca.oninput=filtro.onchange=atualizar;
 salvar.onclick=async()=>{salvar.disabled=true;try{await aoSalvar([...selecionadas]);}catch(e){status.textContent=e.message;return;}finally{if(salvar.isConnected)salvar.disabled=false;}};
 atualizar();
}
function soloPintarGrimorio(lista,g){
 const painel=el('section','','solo-ficha-item solo-grimorio');
 montarPreparacaoMagias(painel,g,async ids=>{if(soloOcupado||soloSalvandoMagias||!soloCampanhaId)return;soloSalvandoMagias=true;const id=soloCampanhaId;try{const r=await api('/api/solo/campanhas/'+id+'/preparar-magias','POST',{magias:ids});if(String(id)===String(soloCampanhaId)){soloSalvandoMagias=false;soloRecursos(r);aviso('Preparação salva.',true);}}finally{soloSalvandoMagias=false;}},()=>soloOcupado||soloSalvandoMagias||soloCampanhaEncerrada);
 lista.append(painel);
}
function soloFichaBotaoRecurso(card,h,ehItem){
 if(soloCampanhaEncerrada)return;
 const tipo=ehItem?'item':'habilidade',prefixo='magia:'+h.id+':';
 const opcoes=h.id?[...$('solo-uso').options].filter(o=>h.grimorio?o.value.startsWith(prefixo):o.value===tipo+':'+h.id):[];
 const disponiveis=opcoes.filter(o=>!o.disabled);
 const controles=el('div','','solo-ficha-acoes');
 if(disponiveis.length){
  let circulo=null;
  if(h.grimorio&&disponiveis.length>1){
   circulo=el('select');circulo.setAttribute('aria-label','Círculo de '+h.nome);
   for(const op of disponiveis)circulo.add(new Option(op.textContent,op.value));
   controles.append(circulo);
  }
  const usar=el('button','Usar na ação','guia-abrir');usar.type='button';usar.setAttribute('aria-label','Usar '+h.nome+' na ação');
  usar.onclick=()=>{if(soloOcupado)return;const valor=circulo?.value||disponiveis[0].value;
   if(![...$('solo-uso').options].some(o=>o.value===valor&&!o.disabled))return;
   $('solo-tipo').value='acao';$('solo-uso').value=valor;soloFecharPaineis();soloAtualizarCompositor();$('solo-acao').focus();
  };controles.append(usar);
  card.append(controles);return;
 }
 if(opcoes.length||h.grimorio||h.utilizavel===true||h.quantidade===0||soloResumoEstado?.pv===0){
  card.append(el('p','Indisponível para esta ação. Confira os requisitos ou recursos da ficha.','suave'));return;
 }
 if(h.origem!=='ficha')return;
 const citar=el('button','Citar na ação','guia-abrir');citar.type='button';citar.setAttribute('aria-label','Citar '+h.nome+' na ação');
 citar.onclick=()=>{
  if(soloOcupado)return;
  const campo=$('solo-acao'),frase='Quero usar '+h.nome+' para ',rascunho=campo.value;
  const novo=rascunho.trim()?rascunho+'\n'+frase:frase;
  if(novo.length>campo.maxLength){soloFecharPaineis();soloEstado('O rascunho está no limite. Encurte o texto antes de citar este recurso.',true);campo.focus();return;}
  $('solo-tipo').value='acao';$('solo-uso').value='';campo.value=novo;soloFecharPaineis();soloAtualizarCompositor();soloRascunhoSalvar();campo.focus();campo.setSelectionRange(novo.length,novo.length);
 };
 controles.append(citar);card.append(controles);
}
$('solo-recursos-atalho').onclick=()=>{
 if(soloOcupado)return;
 soloFichaAba='inventario';soloPintarColecao();soloFecharPaineis();$('solo-personagem-dialog').showModal();
};
function soloPintarColecao(){
 const box=$('solo-ficha-colecao'),lista=$('solo-ficha-lista'),dados=soloFichaDados,e=soloResumoEstado;
 box.hidden=!dados||!e;lista.replaceChildren();$('solo-revisao-painel').hidden=soloFichaAba!=='revisao';lista.hidden=soloFichaAba==='revisao';const pendentes=(dados?.evolucao||[]).reduce((n,r)=>n+(r.pendentes||0),0);$('solo-personagem-abrir').setAttribute('aria-label','Abrir ficha do personagem'+(pendentes?' · '+pendentes+' recompensas disponíveis':''));$('solo-personagem-abrir').classList.toggle('solo-ficha-pendente',pendentes>0);if(box.hidden)return;
 const nomes={inventario:'Inventário',feiticos:'Feitiços',habilidades:'Habilidades',evolucao:'Evolução',revisao:'Revisão'};
 for(const b of box.querySelectorAll('[data-solo-colecao]')){const k=b.dataset.soloColecao;b.textContent=k==='revisao'?'Revisão':nomes[k]+' ('+(dados[k]?.length||0)+')';b.hidden=soloCampanhaEncerrada&&k==='revisao';b.setAttribute('aria-pressed',String(k===soloFichaAba));}
 if(soloFichaAba==='revisao')return;
 if(soloFichaAba==='evolucao'){soloPintarEvolucao(lista,dados.evolucao||[]);return;}
 if(soloFichaAba==='feiticos'&&dados.grimorio)soloPintarGrimorio(lista,dados.grimorio);
 const itens=dados[soloFichaAba]||[];if(!itens.length){lista.append(el('p',soloFichaAba==='inventario'?'Inventário vazio.':soloFichaAba==='feiticos'?'Nenhum feitiço registrado. Cadastre uma habilidade do tipo Magia na ficha.':'Nenhuma habilidade registrada.','suave'));return;}
 for(const h of itens){const card=el('article','','solo-ficha-item'),topo=el('div','','solo-ficha-item-topo');topo.append(el('strong',h.nome));const ehItem=soloFichaAba==='inventario',dom=ehItem||!h.utilizavel?null:dominioHabilidade(h);const info=ehItem?'×'+h.quantidade:dom?dom.grau:h.grimorio?(h.preparada?'Preparada':'Não preparada'):'Não habilitada';topo.append(el('span',info,'solo-ficha-marca'));card.append(topo);const meta=[h.tipo,h.origem==='ficha'?'Ficha':'Aventura'];if(ehItem){if(h.equipado)meta.push('Equipado');if(h.quantidade===0)meta.push('Esgotado');}else{meta.push('Nível mínimo '+(h.nivelMin||1));if(e.nivel<h.nivelMin)meta.push('Bloqueada');if(dom&&e.manaMax)meta.push(dom.custo+' MP');if(dom&&e.manaMax&&dom.custo>e.mana)meta.push('Mana insuficiente');}card.append(el('p',meta.filter(Boolean).join(' · '),'suave'));if(h.descricao)card.append(el('p',h.descricao));if(dom)barraRecurso(card,'Proficiência',dom.pontos,200,'mesa-proficiencia');
  soloFichaBotaoRecurso(card,h,ehItem);
  lista.append(card);
 }
}
for(const b of document.querySelectorAll('[data-solo-colecao]'))b.onclick=()=>{soloFichaAba=b.dataset.soloColecao;soloPintarColecao();};
function soloRecursos(r,art){
 if(r.campanha&&r.resgateRpg){soloPintarResgate(r);soloPintarRetro(r);}
 if(Array.isArray(r.companheiros))soloPintarAliados(r.companheiros);
 if(r.xpAtual){soloResumoXP=r.xpAtual;pintarXP($('solo-xp'),r.xpAtual,soloResumoModo);}
 soloResumoEstado=r.recursos;soloFichaDados=r.fichaSolo??null;soloAtualizarResumo();
 window.MesaImersao?.vida('solo',r.recursos?.pv,!!art);
 const e=r.recursos,alvo=$('solo-recursos'),sel=$('solo-uso');alvo.hidden=!e;$('solo-uso-campo').hidden=!e;alvo.replaceChildren();sel.replaceChildren(new Option('Ação livre',''));if(!e){soloPintarColecao();soloAtualizarCompositor();if(art&&r.eventosRecursos?.length)for(const ev of r.eventosRecursos)art.append(el('p',ev,'mesa-xp-recompensa'));return;}
 barraRecurso(alvo,'PV',e.pv,e.pvMax,'mesa-pv');if(e.manaMax)barraRecurso(alvo,'Mana',e.mana,e.manaMax,'mesa-mana');else if(!soloCampanhaEncerrada){const ativar=el('button','Ativar mana (regra alternativa)','guia-abrir');ativar.type='button';ativar.onclick=async()=>{if(soloOcupado||!soloCampanhaId||!confirm('Ativar mana nesta campanha? Esta escolha é permanente e não faz parte das regras padrão de D&D.'))return;const id=soloCampanhaId;ativar.disabled=true;try{await api('/api/solo/campanhas/'+id+'/mana','POST',{});await soloAbrir(id);}catch(err){soloEstado(err.message,true);}finally{ativar.disabled=false;}};alvo.append(ativar);}if(!e.dnd)alvo.append(el('p','Nível narrativo Mesa: '+e.nivel,'suave'));
 if(e.pv===0)alvo.append(el('p','Sem PV: escolha pedir socorro ou descansar.','erro'));sel.add(new Option('Pedir socorro / descansar','socorro'));
 for(const [tipo,lista] of [['item',e.itens],['habilidade',e.habilidades]])for(const x of lista){if(tipo==='habilidade'&&e.grimorio&&x.tipo==='Magia'&&!soloFichaDados?.feiticos.some(h=>h.id===x.id&&!h.grimorio))continue;const custo=tipo==='habilidade'&&e.manaMax?dominioHabilidade(x).custo:0;const o=new Option(x.nome+(tipo==='item'?' · ×'+x.quantidade:' · '+dominioHabilidade(x).grau+(custo?' · '+custo+' mana':''))+(e.nivel<x.nivelMin?' · requer nível '+x.nivelMin:''),tipo+':'+x.id);o.disabled=e.pv===0||e.nivel<x.nivelMin||(tipo==='item'&&x.quantidade<1)||custo>e.mana;sel.add(o);}
 if(e.grimorio){const g=e.grimorio;for(const m of [...g.conhecidas,...(g.truques||[])].filter(m=>g.preparadas.includes(m.id)))for(let c=m.circulo;c<=(m.circulo===0?0:g.max.length);c++){if(c>0&&!g.max[c-1])continue;const o=new Option(m.nome+' · '+(c===0?'Truque':c+'º círculo'+(g.modo==='mana'?' · '+c+' MP':' · '+(g.max[c-1]-g.gastos[c-1])+' espaços')),'magia:'+m.id+':'+c);o.disabled=e.pv===0||(c>0&&(g.modo==='mana'?e.mana<c:g.gastos[c-1]>=g.max[c-1]));sel.add(o);}}
 if(e.pv===0)sel.value='socorro';soloAtualizarCompositor();soloPintarColecao();if(art&&r.eventosRecursos?.length)for(const ev of r.eventosRecursos)art.append(el('p',ev,'mesa-xp-recompensa'));
}
let soloRetroOcupado=false,soloRetroDados=null,soloResgateOcupado=false;
function soloPintarResgate(r){
 const box=$('solo-resgate-rpg'),b=$('solo-resgate-confirmar'),p=$('solo-resgate-status'),lista=$('solo-resgate-resultado'),s=r.resgateRpg;box.hidden=!r.campanha.personagem_id||!s;lista.replaceChildren();if(box.hidden)return;
 p.textContent=s.concluido?s.total+' recurso(s) recuperado(s).':Math.max(0,s.cursor+1)+'/'+(s.ate+1)+' cenas revisadas.';b.disabled=soloResgateOcupado||s.concluido;b.textContent=s.concluido?'Revisão concluída':s.cursor>=0?'Continuar revisão':'Revisar inventário e conquistas';
 if(s.concluido){for(const x of s.resultado||[]){const card=el('details','','solo-resgate-item'),sum=el('summary',x.nome+' · '+x.status);card.append(sum,el('p','Turno '+x.numero+' · '+x.tipo,'suave'),el('p',x.evidencia));lista.append(card);}if(!s.resultado?.length)lista.append(el('p','Nenhuma conquista adicional confirmada.','suave'));}
}
$('solo-resgate-confirmar').onclick=async()=>{const id=soloCampanhaId;if(!id||soloOcupado||soloResgateOcupado||soloRetroOcupado)return;soloResgateOcupado=true;const b=$('solo-resgate-confirmar'),p=$('solo-resgate-status');b.disabled=true;try{let d;do{p.textContent='Mestre IA conferindo conquistas, consumos e perdas…';d=await api('/api/solo/campanhas/'+id+'/resgate-conquistas','POST',{});if(String(id)!==String(soloCampanhaId)||mesaTelaVisivel!=='solo')return;p.textContent=Math.max(0,d.cursor+1)+'/'+(d.ate+1)+' cenas revisadas';}while(!d.concluido&&$('solo-personagem-dialog').open);soloResgateOcupado=false;if(String(id)===String(soloCampanhaId)&&mesaTelaVisivel==='solo'&&$('solo-personagem-dialog').open){await soloAbrir(id);soloFichaAba='revisao';soloPintarColecao();soloFecharPaineis();$('solo-personagem-dialog').showModal();}}catch(e){p.textContent=e.message+' A revisão pode ser retomada.';}finally{soloResgateOcupado=false;if(String(id)===String(soloCampanhaId)&&b.textContent!=='Revisão concluída')b.disabled=false;}};
function soloVinculoOpcoes(){const sel=$('solo-xp-ficha'),antes=sel.value;sel.replaceChildren(new Option('Escolha uma ficha',''));for(const p of soloPersonagens)sel.add(new Option(p.nome,String(p.id)));if([...sel.options].some(o=>o.value===antes))sel.value=antes;else if(soloPersonagens.length===1)sel.value=String(soloPersonagens[0].id);$('solo-xp-confirmar').disabled=!soloPersonagens.length;$('solo-xp-vinculo-status').textContent=soloPersonagens.length?'':'Nenhuma ficha encontrada. Crie e salve uma em Personagens e retorne à campanha.';}
async function soloVinculoAtualizar(){const id=soloCampanhaId;try{const p=await api('/api/personagens');if(String(id)!==String(soloCampanhaId))return;soloPersonagens=p;soloVinculoOpcoes();}catch(e){$('solo-xp-vinculo-status').textContent=e.message;}}
function soloPintarRetro(r){soloRetroDados=r.retroXP;const box=$('solo-xp-retro'),b=$('solo-xp-resgatar'),p=$('solo-xp-retro-status');box.hidden=!r.campanha.personagem_id||r.campanha.progressao!=='xp'||!r.retroXP?.ate;if(box.hidden)return;const d=r.retroXP;p.textContent=d.cursor+'/'+d.ate+' turnos revisados · '+d.total+' XP recuperados';b.disabled=soloRetroOcupado||d.cursor>=d.ate;b.textContent=d.cursor>=d.ate?'Revisão concluída':d.cursor?'Continuar revisão':'Revisar eventos anteriores';}
function soloXPInicio(r){soloPintarResgate(r);$('solo-aliados').open=false;soloPintarAliados(r.companheiros||[]);soloFichaAba='inventario';soloResumoModo=r.campanha.progressao;soloResumoXP=r.xp;soloRecursos(r);soloCarregarAvatar(r.campanha.personagem_id,r.xp?.personagem);pintarXP($('solo-xp'),r.xp,r.campanha.progressao);soloVinculoOpcoes();$('solo-xp-vincular').hidden=Boolean(r.campanha.personagem_id)||soloCampanhaEncerrada;if(!r.campanha.personagem_id&&!soloCampanhaEncerrada)soloVinculoAtualizar();soloPintarRetro(r);}
$('solo-xp-atualizar-fichas').onclick=soloVinculoAtualizar;
$('solo-xp-confirmar').onclick=async()=>{const id=soloCampanhaId,p=$('solo-xp-ficha').value;if(!id||soloOcupado)return;if(!p){$('solo-xp-vinculo-status').textContent='Selecione uma ficha.';return;}const b=$('solo-xp-confirmar');b.disabled=true;try{await api('/api/solo/campanhas/'+id+'/personagem','POST',{personagemId:Number(p),ativarXP:soloResumoModo==='xp'||confirm('Ativar XP automático e permitir revisão retroativa nesta campanha?')});await soloAbrir(id);soloFichaAba='revisao';soloPintarColecao();soloFecharPaineis();$('solo-personagem-dialog').showModal();}catch(e){$('solo-xp-vinculo-status').textContent=e.message;}finally{b.disabled=false;}};
$('solo-xp-resgatar').onclick=async()=>{const id=soloCampanhaId;if(!id||soloOcupado||soloRetroOcupado||soloResgateOcupado)return;soloRetroOcupado=true;const b=$('solo-xp-resgatar'),p=$('solo-xp-retro-status');b.disabled=true;try{let d;do{p.textContent='Mestre IA revisando eventos anteriores…';d=await api('/api/solo/campanhas/'+id+'/xp-retroativo','POST',{});if(String(id)!==String(soloCampanhaId))return;p.textContent=d.cursor+'/'+d.ate+' turnos revisados · '+d.total+' XP recuperados';}while(!d.concluido&&$('solo-personagem-dialog').open);soloRetroOcupado=false;if(String(id)===String(soloCampanhaId)&&mesaTelaVisivel==='solo'&&$('solo-personagem-dialog').open){await soloAbrir(id);soloFichaAba='revisao';soloPintarColecao();soloFecharPaineis();$('solo-personagem-dialog').showModal();}}catch(e){p.textContent=e.message+' A revisão pode ser retomada.';}finally{soloRetroOcupado=false;if(String(id)===String(soloCampanhaId)&&!b.textContent.includes('concluída'))b.disabled=false;}};
// Diário privado: só o que a pessoa salva é sincronizado com a campanha.
let soloDiario=null,soloDiarioChave='',soloDiarioRevisao=0,soloDiarioConflito=false,soloDiarioPedido=null;
function soloDiarioVazio(){return {notas:'',revisaoNotas:0,objetivos:[],cenas:[]};}
function soloDiarioIniciar(id,dados){
 const chave=String(eu.perfilSessao||'')+':'+String(id),campo=$('solo-diario-notas');
 const mesmo=chave===soloDiarioChave;
 const manter=mesmo&&soloDiario&&campo.value!==soloDiario.notas;
 if(!mesmo)$('solo-diario-objetivo').value='';
 soloDiarioChave=chave;soloDiarioPedido=null;soloDiario=dados||soloDiarioVazio();
 if(!manter){campo.value=soloDiario.notas;soloDiarioRevisao=soloDiario.revisaoNotas;}
 soloDiarioConflito=Boolean(manter&&soloDiarioRevisao!==soloDiario.revisaoNotas);
 $('solo-diario-status').textContent='';
 soloDiarioPintar();
}
function soloDiarioControles(){
 const campo=$('solo-diario-notas'),alterou=campo.value!==soloDiario?.notas;
 $('solo-diario-notas-info').textContent=campo.value.length+'/3000 · '+(alterou?'Rascunho não salvo.':'Salve para acessar em outro dispositivo.');
 $('solo-diario-salvar').disabled=!alterou||Boolean(soloDiarioPedido)||soloDiarioConflito;
 $('solo-diario-adicionar').disabled=Boolean(soloDiarioPedido);
 $('solo-diario-conflito').hidden=!soloDiarioConflito;
 $('solo-diario-notas-salvas').textContent=soloDiarioConflito?(soloDiario.notas||'Nenhuma nota salva.'):'';
}
function soloDiarioPintarCena(botao){
 const marcada=soloDiario?.cenas.includes(Number(botao.dataset.diarioMarca));
 botao.setAttribute('aria-pressed',String(Boolean(marcada)));
 botao.textContent=marcada?'★ Cena marcada':'☆ Marcar cena';
 botao.disabled=Boolean(soloDiarioPedido);
}
function soloDiarioCena(art,numero){
 if(numero==null||!Number.isInteger(Number(numero))||Number(numero)<0||art.dataset.diarioCena!=null)return;
 art.dataset.diarioCena=String(numero);art.tabIndex=-1;
 const linha=el('div','','solo-marcador-linha'),botao=el('button','','solo-marcador'),status=el('span','','solo-marcador-status');
 status.setAttribute('role','status');botao.type='button';botao.dataset.diarioMarca=String(numero);
 botao.onclick=()=>soloDiarioEnviar({tipo:'cena',numero:Number(numero),salvar:!soloDiario?.cenas.includes(Number(numero))},status);
 linha.append(botao,status);art.append(linha);soloDiarioPintarCena(botao);
}
function soloDiarioPintar(focoAnterior=null){
 if(!soloDiario)return;
 soloDiarioControles();
 const objs=$('solo-diario-objetivos'),cenas=$('solo-diario-cenas'),foco=focoAnterior||document.activeElement?.dataset.diarioControle;
 const feitos=soloDiario.objetivos.filter(o=>o.feito).length;
 $('solo-diario-progresso').textContent=soloDiario.objetivos.length?feitos+' de '+soloDiario.objetivos.length+' concluídos.':'Nenhum objetivo adicionado.';
 objs.replaceChildren();cenas.replaceChildren();
 for(const o of soloDiario.objetivos){
  const linha=el('li','','solo-diario-objetivo'),label=el('label'),check=el('input');
  check.type='checkbox';check.checked=o.feito;check.disabled=Boolean(soloDiarioPedido);check.dataset.diarioControle='marcar-'+o.id;
  check.onchange=()=>soloDiarioEnviar({tipo:'objetivo-marcar',id:o.id,feito:check.checked});
  label.append(check,el('span',o.texto));
  const remover=el('button','Remover','guia-abrir');remover.type='button';remover.disabled=Boolean(soloDiarioPedido);
  remover.dataset.diarioControle='remover-'+o.id;remover.setAttribute('aria-label','Remover objetivo: '+o.texto);
  remover.onclick=()=>{if(confirm('Remover este objetivo do diário?'))soloDiarioEnviar({tipo:'objetivo-remover',id:o.id});};
  linha.append(label,remover);objs.append(linha);
 }
 const todas=[...$('solo-mensagens').querySelectorAll('[data-diario-cena]')];
 const porNumero=new Map(todas.map(a=>[Number(a.dataset.diarioCena),a]));
 for(const numero of [...soloDiario.cenas].sort((a,b)=>b-a)){
  const cena=porNumero.get(numero),linha=el('li'),trecho=cena?.querySelector('p')?.textContent?.trim().replace(/\s+/g,' ')||'';
  const b=el('button','Cena '+(numero===0?'inicial':numero)+(trecho?' · '+trecho.slice(0,90)+(trecho.length>90?'…':''):''),'guia-abrir');
  b.type='button';b.disabled=!cena;b.onclick=()=>{
   if(!cena?.isConnected)return;
   $('solo-diario-dialog').close();cena.focus({preventScroll:true});cena.scrollIntoView({block:'center',behavior:'instant'});
  };linha.append(b);cenas.append(linha);
 }
 for(const b of document.querySelectorAll('[data-diario-marca]'))soloDiarioPintarCena(b);
 if(foco&&$('solo-diario-dialog').open&&!soloDiarioPedido){
  ([...objs.querySelectorAll('[data-diario-controle]')].find(c=>c.dataset.diarioControle===foco)||$('solo-diario-objetivo')).focus();
 }
}
async function soloDiarioEnviar(op,status=$('solo-diario-status')){
 if(!soloCampanhaId||!soloDiario||soloDiarioPedido)return false;
 const chave=soloDiarioChave,sessao=eu.perfilSessao,id=soloCampanhaId,pedido={},foco=document.activeElement?.dataset.diarioControle;
 const atual=()=>soloDiarioPedido===pedido&&chave===soloDiarioChave&&sessao===eu.perfilSessao&&id===soloCampanhaId;
 soloDiarioPedido=pedido;status.textContent='Salvando…';
 soloDiarioControles();
 for(const c of document.querySelectorAll('[data-diario-controle],[data-diario-marca]'))c.disabled=true;
 try{
  const r=await api('/api/solo/campanhas/'+encodeURIComponent(id)+'/diario','PATCH',op);
  if(!atual())return false;
  soloDiario=r.diario;
  if(op.tipo==='notas'){soloDiarioRevisao=soloDiario.revisaoNotas;soloDiarioConflito=false;}
  status.textContent=op.tipo==='cena'?(op.salvar?'Cena salva no diário.':'Cena retirada do diário.'):'Diário salvo.';
  return true;
 }catch(e){
  if(atual()){
   if(e.dados?.diario)soloDiario=e.dados.diario;
   if(e.dados?.codigo==='notas_conflito')soloDiarioConflito=true;
   status.textContent=e.message;
  }
  return false;
 }finally{if(atual()){soloDiarioPedido=null;soloDiarioPintar(foco);}else if(soloDiarioPedido===pedido){soloDiarioPedido=null;}}
}
$('solo-diario-notas').oninput=soloDiarioControles;
$('solo-diario-notas-form').onsubmit=ev=>{
 ev.preventDefault();if(soloDiarioConflito)return;
 soloDiarioEnviar({tipo:'notas',texto:$('solo-diario-notas').value,revisao:soloDiarioRevisao});
};
$('solo-diario-objetivo-form').onsubmit=async ev=>{
 ev.preventDefault();const campo=$('solo-diario-objetivo'),texto=campo.value;
 if(await soloDiarioEnviar({tipo:'objetivo-novo',texto})&&campo.value===texto)campo.value='';
};
$('solo-diario-usar-salvas').onclick=()=>{
 $('solo-diario-notas').value=soloDiario.notas;$('solo-diario-manter-rascunho').click();
};
$('solo-diario-manter-rascunho').onclick=()=>{
 soloDiarioConflito=false;soloDiarioRevisao=soloDiario.revisaoNotas;$('solo-diario-status').textContent='';
 soloDiarioControles();$('solo-diario-notas').focus();
};

function soloMensagem(papel,texto,tipo='acao',teste=null,numero=null,animar=true){
 const art=el('article','','solo-mensagem '+(papel==='mestre'?'mestre':'jogador'));
 if(animar&&!acessibilidadeMovimentoReduzido()){
  art.classList.add('solo-mensagem-nova');
  const finalizar=ev=>{if(ev.target===art&&['mesa-mensagem-entrada','mesa-rolagem-luz'].includes(ev.animationName)){art.classList.remove('solo-mensagem-nova');art.removeEventListener('animationend',finalizar);art.removeEventListener('animationcancel',finalizar);}};
  art.addEventListener('animationend',finalizar);art.addEventListener('animationcancel',finalizar);
 }
 art.appendChild(el('strong',papel==='mestre'?'✧ Mestre IA':tipo==='ajuste'?'✎ Modificação solicitada':'♙ Você'));
 const p=el('p',texto);art.appendChild(p);
 if(papel==='mestre'){acessibilidadeBotaoLer(art,()=>p.textContent);soloDiarioCena(art,numero);}
 $('solo-mensagens').appendChild(art);
 if(papel==='mestre'&&teste&&Number.isInteger(Number(numero)))soloAdicionarTeste(art,teste,Number(numero));
 return art;
}
function elementoSoloVisivel(elemento){
 const painel=$('solo-mensagens').getBoundingClientRect(),b=elemento.getBoundingClientRect();
 return b.bottom>=Math.max(painel.top,0)&&b.top<=Math.min(painel.bottom,window.innerHeight);
}
function soloResultadoRolagem(caixa,palco,v,formula){
 const desfecho=v.criticoNatural?'critico':v.falhaNatural?'falha':v.critico?'critico':v.passou===true?'sucesso':v.passou===false?'falha':'neutro';
 const rotulo=v.criticoNatural?'Acerto crítico · 20 natural':v.falhaNatural?'Falha automática · 1 natural':v.critico?'Dano crítico':v.passou===true?'Sucesso':v.passou===false?'Falha':'Resultado';
 caixa.dataset.desfecho=desfecho;
 const resumo=el('div','','solo-rolagem-resumo');
 resumo.append(el('strong',rotulo,'solo-rolagem-desfecho'),el('p','Total '+v.total+(Number.isInteger(v.dificuldade)?' · dificuldade '+v.dificuldade:''),'solo-rolagem-total'));
 const dados=el('p','','solo-rolagem-detalhe');
 const base=v.comparacao?'Dados: '+v.comparacao.primeiro+' e '+v.comparacao.segundo+' · escolhido: '+v.comparacao.escolhido:'Dados: '+v.valores.join(' + ');
 const extras=v.adicionais?.length?' · adicionais: '+v.adicionais.join(' + '):'';
 const mod=v.modificador?' · modificador: '+(v.modificador>0?'+':'')+v.modificador:'';
 dados.textContent=(v.expressao||formula)+' · '+base+extras+mod;
 resumo.append(dados);palco.append(resumo);
 return resumo;
}
function soloRolagemSalva(v){
 return Boolean(v&&typeof v.nome==='string'&&[4,6,8,10,12,20,100].includes(v.dado)&&Number.isInteger(v.total)&&
  Array.isArray(v.valores)&&v.valores.length>0&&v.valores.every(n=>Number.isInteger(n)&&n>=1&&n<=v.dado)&&
  (!v.adicionais||Array.isArray(v.adicionais))&&
  (!v.comparacao||['primeiro','segundo','escolhido'].every(k=>Number.isInteger(v.comparacao[k]))));
}
function soloMensagemRolagemSalva(v){
 const art=soloMensagem('jogador',v.nome,'acao',null,null,false);
 art.querySelector('strong').textContent='🎲 Rolagem registrada';
 art.classList.add('solo-mensagem-rolagem','solo-rolagem-registrada');
 const caixa=el('div','','solo-teste solo-rolagem-historico');
 const palco=el('div','','solo-dado-animacao');
 art.append(caixa);caixa.append(palco);
 const dado=iniciarAnimacaoDado(palco,v.dado,v.valores.length,true);
 dado.concluir(v.comparacao?[v.comparacao.escolhido]:v.valores);
 soloResultadoRolagem(caixa,palco,v,v.valores.length+'d'+v.dado);
 return art;
}
function soloAdicionarTeste(art,teste,numero,confirmarModificador=false){
 if(!teste||![4,6,8,10,12,20,100].includes(Number(teste.dado))||!Number.isInteger(Number(teste.quantidade))||Number(teste.quantidade)<1||Number(teste.quantidade)>5)return;
 const caixa=el('div','','solo-teste');
 caixa.appendChild(el('strong','🎲 '+(teste.nome||'Teste solicitado'),'solo-teste-nome'));
 const tipo=['dano','cura','ataque','teste'].includes(teste.tipo)?teste.tipo:'teste';
 const q=Number(teste.quantidade),faces=Number(teste.dado),mod=Number(teste.modificador);
 const critico=tipo==='dano'&&teste.critico===true;
 const extras=['dano','cura'].includes(tipo)?Number(teste.extraQuantidade||0):0;
 const extraFaces=Number(teste.extraLados||4);
 const bonus=mod?(mod>0?' + '+mod:' - '+Math.abs(mod)):'';
 const formula=(critico?'Crítico: ':'')+(critico?q*2:q)+'d'+faces+
  (extras?' + '+(critico?extras*2:extras)+'d'+extraFaces:'')+bonus;
 const vantagem=teste.vantagem==='vantagem'?' · Vantagem (maior d20)'
  :teste.vantagem==='desvantagem'?' · Desvantagem (menor d20)':'';
 caixa.appendChild(el('p','Role '+formula+vantagem+
  (Number.isInteger(teste.dificuldade)?' · Dificuldade '+teste.dificuldade:''),'solo-teste-formula'));
 caixa.appendChild(el('p',teste.explicacao||'O dado indica o resultado de uma ação incerta.','solo-teste-explicacao'));
 if(confirmarModificador)caixa.appendChild(el('p','A ficha mudou. Confira a nova fórmula e confirme para rolar; nenhum dado foi rolado ainda.','solo-teste-status'));
 const primeiroTeste=el('p','Primeira rolagem? Toque em Rolar. O Mesa calcula o resultado e, em seguida, o Mestre conta o que aconteceu.','solo-teste-primeiro');
 primeiroTeste.hidden=true;caixa.append(primeiroTeste);
 const palco=el('div','','solo-dado-animacao');
 caixa.appendChild(palco);
  const botao=el('button',(confirmarModificador?'Confirmar e rolar ':'🎲 Rolar ')+formula,'guia-abrir');botao.type='button';botao.dataset.soloRolar='';
 botao.onclick=async()=>{
  if(soloOcupado||!soloCampanhaId)return;
  const campanha=soloCampanhaId;
  if(window.MesaDadosGesto&&!(await window.MesaDadosGesto.preparar({faces,quantidade:teste.vantagem&&teste.vantagem!=='normal'?2:(critico?q*2:q),rotulo:formula,tipo:'Teste do Mestre Solo'})))return;
  if(soloOcupado||campanha!==soloCampanhaId||mesaTelaVisivel!=='solo'||!botao.isConnected||botao.disabled)return;
  soloOcupado=true;botao.disabled=true;$('solo-enviar').disabled=true;$('solo-voltar').disabled=true;
  const animacao=iniciarAnimacaoDado(palco,faces,critico?q*2:q);
  acessibilidadeSomDado();
  const texto=el('p','Rolando e consultando o Mestre IA...','solo-teste-status');caixa.appendChild(texto);
  try{
   const r=await api('/api/solo/campanhas/'+campanha+'/turnos','POST',{tipo:'rolagem',numero,...(confirmarModificador?{modificadorConfirmado:mod}:{})});
   if(campanha!==soloCampanhaId||!caixa.isConnected){animacao.cancelar();return;}
   const v=r.rolagem,reduz=acessibilidadeMovimentoReduzido();window.MesaImersao?.dado('solo',v.criticoNatural===true);
   const acompanhar=mesaTelaVisivel==='solo'&&(soloPertoDoFim()||elementoSoloVisivel(caixa));
   animacao.concluir(v.comparacao?[v.comparacao.escolhido]:v.valores);
   const resumo=soloResultadoRolagem(caixa,palco,v,formula);
   soloPrimeiraRolagem=false;
   texto.textContent='Resultado registrado nesta campanha.';
   botao.remove();primeiroTeste.hidden=true;soloAtualizarGuia();
   if(mesaTelaVisivel==='solo'&&acompanhar&&!reduz){
    palco.scrollIntoView({block:'nearest',behavior:'instant'});
    if(!elementoSoloVisivel(resumo))resumo.scrollIntoView({block:'nearest',behavior:'instant'});
    await new Promise(resolve=>setTimeout(resolve,850));
   }
   if(campanha!==soloCampanhaId||!caixa.isConnected)return;
   const detalhe=v.comparacao
     ?'2d20 ['+v.comparacao.primeiro+', '+v.comparacao.segundo+'] → '+v.comparacao.escolhido
     :'['+v.valores.join(' + ')+']';
   const outros=v.adicionais?.length?' + ['+v.adicionais.join(' + ')+']':'';
   const modificador=v.modificador?(v.modificador>=0?' + ':' - ')+Math.abs(v.modificador):'';
   const resultado='🎲 '+v.nome+' · '+(v.expressao||formula)+': '+detalhe+outros+
     modificador+' = '+v.total+
     (v.criticoNatural?' · 🎯 Acerto crítico (20 natural)!':v.falhaNatural?' · Falha automática (1 natural)':'')+
     (v.passou===null?'':v.passou?' · Sucesso!':' · Falha');
   soloMensagem('jogador',resultado,'acao').classList.add('solo-mensagem-rolagem');
   const art=soloMensagem('mestre',r.narracao,'acao',r.teste,r.numero);soloXP(r.xp,art);soloRecursos(r,art);if(mesaTelaVisivel==='solo'&&acompanhar&&(reduz||elementoSoloVisivel(resumo)))soloFimLista(art);else soloBotaoFim();
   if(mesaTelaVisivel==='solo')cinemaSolo(r.narracao,art);
   soloEstado('');
  }catch(e){
   animacao.cancelar();if(campanha!==soloCampanhaId||!caixa.isConnected)return;palco.replaceChildren();
   const atualizado=e.dados?.codigo==='teste_atualizado'&&e.dados.teste;
   if(atualizado&&Number.isInteger(atualizado.modificador)&&[4,6,8,10,12,20,100].includes(Number(atualizado.dado))&&Number.isInteger(Number(atualizado.quantidade))&&Number(atualizado.quantidade)>=1&&Number(atualizado.quantidade)<=5){
    caixa.remove();soloAdicionarTeste(art,atualizado,numero,true);soloEstado('A ficha mudou. Confira e confirme a nova rolagem.',true);
   }else{texto.textContent=e.message;botao.disabled=false;soloEstado('Não foi possível concluir a rolagem: '+e.message,true);}
  }
  finally{soloOcupado=false;$('solo-enviar').disabled=false;$('solo-voltar').disabled=false;soloBotaoFim();}
 };
 caixa.appendChild(botao);art.appendChild(caixa);soloAtualizarGuia();
}
function soloLimparAvatar(){
 soloAvatarVersao++;if(soloAvatarPedido){soloAvatarPedido.abort();soloAvatarPedido=null;}
 if(soloAvatarUrl){URL.revokeObjectURL(soloAvatarUrl);soloAvatarUrl=null;}
 const img=$('solo-avatar-img');img.hidden=true;img.removeAttribute('src');$('solo-avatar-iniciais').hidden=false;
}
async function soloCarregarAvatar(id,nome){
 soloLimparAvatar();const versao=soloAvatarVersao;
 const iniciais=String(nome||'').trim().split(/\s+/).filter(Boolean).slice(0,2).map(n=>Array.from(n)[0]).join('').toUpperCase();
 $('solo-avatar-iniciais').textContent=iniciais||'♙';
 if(!id)return;
 const pedido=new AbortController();soloAvatarPedido=pedido;
 try{
  const resp=await fetch(API_BASE_URL+'/api/personagens/'+encodeURIComponent(String(id))+'/avatar',{credentials:'include',cache:'no-store',signal:pedido.signal});
  if(!resp.ok||!(resp.headers.get('content-type')||'').includes('image/webp'))return;
  const blob=await resp.blob();if(versao!==soloAvatarVersao||blob.size>393216||!blob.size)return;
  const url=URL.createObjectURL(blob);soloAvatarUrl=url;
  const img=$('solo-avatar-img');
  img.onload=()=>{if(versao===soloAvatarVersao&&soloAvatarUrl===url){img.hidden=false;$('solo-avatar-iniciais').hidden=true;}};
  img.onerror=()=>{if(versao===soloAvatarVersao&&soloAvatarUrl===url){img.hidden=true;$('solo-avatar-iniciais').hidden=false;URL.revokeObjectURL(url);soloAvatarUrl=null;}};
  img.src=url;
 }catch(e){if(e.name!=='AbortError')console.warn('Mesa: retrato do Solo indisponível');}
 finally{if(soloAvatarPedido===pedido)soloAvatarPedido=null;}
}
// Retrato procedural sem serviços externos: somente formas e cores autorizadas.
const soloCoresAliado={preto:'#34313e',branco:'#e5e3d7',cinza:'#838995',marrom:'#99704f',vermelho:'#b75036',dourado:'#d8ae62',verde:'#558b64',azul:'#527faf',roxo:'#8b67a8'};
function soloRetratoAliado(a){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),v=a.visual||{},cor=soloCoresAliado[v.cor]||soloCoresAliado.marrom,olhos=soloCoresAliado[v.olhos]||'#d8ae62';
 svg.setAttribute('viewBox','0 0 96 96');svg.setAttribute('aria-hidden','true');svg.setAttribute('class','solo-retrato-aliado');
 const add=(tag,attrs)=>{const n=document.createElementNS(ns,tag);for(const [k,x] of Object.entries(attrs))n.setAttribute(k,x);svg.append(n);};
 const path=(d,fill,stroke='#25272c')=>add('path',{d,fill,stroke,'stroke-width':1.5,'stroke-linejoin':'round'});
 const circ=(cx,cy,r,fill)=>add('circle',{cx,cy,r,fill});
 const oval=(cx,cy,rx,ry,fill)=>add('ellipse',{cx,cy,rx,ry,fill});
 add('rect',{width:96,height:96,rx:12,fill:'#213934'});circ(48,44,37,'#39564b');circ(48,44,30,'#496256');
 if(v.forma==='humanoide'){
  path('M10 96 Q15 70 37 67 L59 67 Q83 70 87 96Z','#495a6c');path('M25 47 Q17 19 48 13 Q79 16 72 49 L67 68 29 68Z',cor);
  oval(48,46,19,25,'#c89577');path('M26 34 Q30 10 48 12 Q70 12 73 37 Q51 34 39 25 L29 47Z',cor);path('M38 67 L48 78 58 67 63 79 48 92 33 79Z','#bfa46c');
  oval(40,46,3,2,olhos);oval(56,46,3,2,olhos);path('M44 57 Q48 59 52 57','none');
 }else if(v.forma==='ave'){
  path('M12 87 Q17 44 45 48 Q80 43 86 88Z',cor);path('M22 45 Q21 18 48 14 Q75 18 74 45 L61 65 37 65Z',cor);path('M34 44 L48 64 62 44 48 47Z','#c9a25c');circ(35,39,7,'#e5d6ac');circ(61,39,7,'#e5d6ac');circ(35,39,4,olhos);circ(61,39,4,olhos);
 }else if(v.forma==='serpente'){
  path('M20 75 Q9 47 38 48 Q81 45 76 72 Q68 96 31 88 Q17 82 37 76 Q58 83 62 68 Q61 61 45 64 Q30 65 35 77Z',cor);oval(48,30,24,19,cor);oval(37,29,4,3,olhos);oval(59,29,4,3,olhos);path('M48 46 L48 56 44 59 M48 56 L52 59','none','#d86d70');
 }else{
  const gato=v.forma==='gato',raposa=v.forma==='raposa',dragao=v.forma==='dragao',cavalo=v.forma==='cavalo';
  path('M12 96 Q18 71 48 68 Q78 71 84 96Z',cor);
  if(dragao){path('M19 51 L6 24 30 36 34 17 44 37Z','#7b694f');path('M77 51 L90 24 66 36 62 17 52 37Z','#7b694f');}
  else if(v.forma!=='criatura'){path('M23 43 L'+(raposa?13:20)+' 12 43 31Z',cor);path('M73 43 L'+(raposa?83:76)+' 12 53 31Z',cor);path('M25 32 L23 20 37 33Z','#c7a397');path('M71 32 L73 20 59 33Z','#c7a397');}
  path(cavalo?'M25 37 Q48 17 71 37 L66 69 Q48 89 30 69Z':'M20 48 Q20 26 48 26 Q76 26 76 48 Q70 78 48 82 Q26 78 20 48Z',cor);
  if(raposa||gato)path('M22 52 L48 63 74 52 Q68 79 48 82 Q28 79 22 52Z','#e6d4b9');
  oval(35,48,6,4,olhos);oval(61,48,6,4,olhos);circ(35,48,2,'#161923');circ(61,48,2,'#161923');
  oval(48,65,cavalo?11:7,5,'#25272c');path('M48 69 L48 74 Q42 77 38 72 M48 74 Q54 77 58 72','none');
 }
 return svg;
}
function soloPintarAliados(lista){
 const painel=$('solo-aliados'),mini=$('solo-aliados-lista'),detalhes=$('solo-aliados-detalhe-lista');mini.replaceChildren();detalhes.replaceChildren();
 painel.hidden=!lista.length;if(painel.hidden)painel.open=false;$('solo-aliados-titulo').textContent='Companheiros · '+lista.filter(a=>a.ativo).length;
 const status=a=>!a.ativo?(a.status==='morto'?'Falecido':'Fora do grupo'):a.pv===0?'0 PV · fora de combate':a.pv<a.pvMax?'Ferido':'Ativo';
 const barra=(alvo,nome,v,max,classe)=>{const linha=el('div','','solo-aliado-recurso '+classe),p=el('progress');p.max=max;p.value=v;p.setAttribute('aria-label',nome+' '+v+' de '+max);linha.append(el('span',nome+' '+v+'/'+max),p);if(classe==='pv')linha.dataset.vida=v/max<=.25?'critica':v/max<=.5?'baixa':'normal';alvo.append(linha);};
 for(const a of lista){
  const card=el('article','','solo-aliado-card'+(!a.ativo?' inativo':'')),info=el('div','','solo-aliado-info');card.append(soloRetratoAliado(a),info);
  info.append(el('strong',a.nome),el('small',a.tipo+' · '+status(a)));barra(info,'PV',a.pv,a.pvMax,'pv');if(a.manaMax)barra(info,'MP',a.mana,a.manaMax,'mana');if(a.ativo)mini.append(card);
  const d=el('article','','solo-ficha-item solo-aliado-detalhe'),topo=el('div','','solo-aliado-detalhe-topo');topo.append(soloRetratoAliado(a),el('strong',a.nome+' · '+a.tipo));d.append(topo,el('p',a.descricao),el('p',status(a),'suave'));barra(d,'PV',a.pv,a.pvMax,'pv');if(a.manaMax)barra(d,'MP',a.mana,a.manaMax,'mana');detalhes.append(d);
 }
 if(!mini.children.length)mini.append(el('p','Nenhum companheiro ativo.','suave'));
}
$('solo-aliados-detalhes').onclick=()=>{soloFecharPaineis();$('solo-aliados-dialog').showModal();};
$('solo-aliados').addEventListener('toggle',()=>{if(!$('solo-jogo').hidden)soloBotaoFim();});
function soloAtualizarResumo(){
 const alvo=$('solo-resumo-recursos'),e=soloResumoEstado,x=soloResumoXP,barras=$('solo-hud-barras'),xp=$('solo-hud-xp');
 alvo.hidden=!x&&!e;barras.replaceChildren();xp.replaceChildren();if(alvo.hidden)return;
 $('solo-hud-nome').textContent=x?.personagem||'Personagem';
 const nivel=e?.nivel??x?.nivel;$('solo-hud-nivel').textContent=nivel==null?'Perfil narrativo':'Nível '+nivel;
 if(x){xp.append(el('strong',Number(x.total).toLocaleString('pt-BR')+' XP'));if(soloResumoModo==='xp'&&x.proximo!=null){const p=el('progress');p.max=Math.max(1,x.proximo-x.base);p.value=Math.max(0,x.total-x.base);p.setAttribute('aria-label','Experiência para o próximo nível');xp.append(p);}else if(soloResumoModo!=='xp')xp.append(el('small',soloResumoModo==='marcos'?'Marcos':'XP manual'));}
 const barra=(nome,atual,max,classe)=>{
  const bloco=el('div','','solo-hud-recurso '+classe),linha=el('div','','solo-hud-valores'),p=el('progress');
  const seguro=Math.max(0,Math.min(max,atual)),fracao=max>0?seguro/max:0;
  linha.append(el('strong',nome),el('span',seguro+'/'+max));p.max=Math.max(1,max);p.value=seguro;p.setAttribute('aria-label',nome);p.setAttribute('aria-valuetext',seguro+' de '+max);
  if(classe==='pv')bloco.dataset.vida=fracao<=.25?'critica':fracao<=.5?'baixa':'normal';
  bloco.append(linha,p);barras.append(bloco);
 };
 if(e){barra('Vida (PV)',e.pv,e.pvMax,'pv');if(e.manaMax>0)barra('Mana (MP)',e.mana,e.manaMax,'mana');}
 barras.hidden=!e;
}
$('solo-avatar-botao').onclick=()=>{soloFecharPaineis();$('solo-personagem-dialog').showModal();};
function soloFecharPaineis(){for(const id of ['solo-personagem-dialog','solo-ajustes-dialog','solo-aliados-dialog','solo-preferencias-dialog','solo-menu-dialog','solo-guia-dialog','solo-diario-dialog']){const d=$(id);if(d?.open)d.close();}}
for(const [botao,painel] of [['solo-personagem-abrir','solo-personagem-dialog'],['solo-ajustes-abrir','solo-ajustes-dialog'],['solo-menu-abrir','solo-menu-dialog'],['solo-guia-abrir','solo-guia-dialog'],['solo-guia-direto','solo-guia-dialog'],['solo-diario-atalho','solo-diario-dialog'],['solo-diario-menu','solo-diario-dialog']]){
 $(botao).onclick=()=>{soloFecharPaineis();if(painel==='solo-diario-dialog')soloDiarioPintar();$(painel).showModal();};
}
for(const b of document.querySelectorAll('[data-solo-fechar]'))b.onclick=()=>$(b.dataset.soloFechar).close();
for(const id of ['solo-personagem-dialog','solo-ajustes-dialog','solo-aliados-dialog','solo-preferencias-dialog','solo-menu-dialog','solo-guia-dialog','solo-diario-dialog'])$(id).addEventListener('click',ev=>{const d=$(id);if(ev.target!==d)return;const b=d.getBoundingClientRect();if(ev.clientX<b.left||ev.clientX>b.right||ev.clientY<b.top||ev.clientY>b.bottom)d.close();});
const soloPreferenciasPadrao={experiencia:'iniciante',regras:'basico',guia:'sim',tema:'exploracao',dificuldade:'equilibrada',risco:'moderado',narracao:'equilibrada',evitar:[]};
$('solo-preferencias-abrir').onclick=()=>{
 if(!soloCampanhaId)return;
 const p=soloPreferenciasCampanha||soloPreferenciasPadrao;
 for(const chave of ['experiencia','regras','guia','tema','dificuldade','risco','narracao'])$('solo-editar-'+chave).value=p[chave];
 for(const c of document.querySelectorAll('input[name="solo-editar-evitar"]'))c.checked=(p.evitar||[]).includes(c.value);
 $('solo-preferencias-status').textContent=soloPreferenciasCampanha?'':'Esta campanha ainda não tem preferências salvas. Confira as sugestões antes de salvar.';
 soloFecharPaineis();$('solo-preferencias-dialog').showModal();
};
$('solo-guia-preferencias').onclick=()=>$('solo-preferencias-abrir').click();
$('solo-preferencias-form').onsubmit=async ev=>{
 ev.preventDefault();if(!soloCampanhaId)return;
 if(soloOcupado){$('solo-preferencias-status').textContent='Aguarde a conclusão da ação em andamento para salvar.';return;}
 const id=soloCampanhaId,preferencias={};
 for(const chave of ['experiencia','regras','guia','tema','dificuldade','risco','narracao'])preferencias[chave]=$('solo-editar-'+chave).value;
 preferencias.evitar=[...document.querySelectorAll('input[name="solo-editar-evitar"]:checked')].map(c=>c.value);
 const botao=$('solo-preferencias-salvar'),status=$('solo-preferencias-status');soloOcupado=true;botao.disabled=true;status.textContent='Salvando preferências...';
 try{
  const r=await api('/api/solo/campanhas/'+id+'/preferencias','PATCH',{preferencias});
  if(String(id)===String(soloCampanhaId)){soloPreferenciasCampanha=r.preferencias;soloAtualizarGuia();status.textContent='Preferências salvas. As dicas na tela foram atualizadas.';}
 }catch(e){if(String(id)===String(soloCampanhaId))status.textContent=e.message;}
 finally{soloOcupado=false;botao.disabled=false;}
};
$('solo-exemplo-acao').onclick=()=>{
 if(soloOcupado||soloCampanhaEncerrada)return;
 const campo=$('solo-acao');
 if(!campo.value.trim()){
  $('solo-tipo').value='acao';
  campo.value='Observo o ambiente ao meu redor, procurando algo fora do comum.';
  soloAtualizarCompositor();soloRascunhoSalvar();
 }
 campo.focus();
};
function soloRolagemPendente(){return [...$('solo-mensagens').querySelectorAll('[data-solo-rolar]')].at(-1);}
$('solo-ir-rolagem').onclick=()=>{
 const rolar=soloRolagemPendente();if(!rolar)return;
 rolar.focus({preventScroll:true});rolar.closest('.solo-teste').scrollIntoView({block:'nearest'});
};
function soloAtualizarGuia(){
 const ajuste=$('solo-tipo').value==='ajuste';
 const dica=$('solo-modo-dica'), botaoRolagem=soloRolagemPendente(), pendente=Boolean(botaoRolagem);
 $('solo-passo-pendente').hidden=!pendente||soloCampanhaEncerrada;
 const guiaAtivo=Boolean(soloCampanhaId)&&!soloCampanhaEncerrada&&(soloPreferenciasCampanha?.guia??soloPreferenciasPadrao.guia)==='sim';
 const primeiroTeste=botaoRolagem?.closest('.solo-teste')?.querySelector('.solo-teste-primeiro');
 if(primeiroTeste)primeiroTeste.hidden=!guiaAtivo||!soloPrimeiraRolagem;
 const sel=$('solo-uso'),recurso=sel.selectedOptions[0],selecionado=$('solo-recurso-selecionado');
 const ativo=!ajuste&&!sel.disabled&&!$('solo-uso-campo').hidden&&Boolean(recurso?.value)&&!recurso.disabled;
 selecionado.hidden=!ativo;
 const rotulo=ativo?'Selecionado: '+recurso.textContent:'';
 if(selecionado.textContent!==rotulo)selecionado.textContent=rotulo;
 $('solo-recursos-atalho').hidden=ajuste||!soloFichaDados||soloCampanhaEncerrada;
 $('solo-primeiro-passo').hidden=!guiaAtivo||!soloPrimeiraAcao||ajuste||pendente||ativo;
 let texto=ajuste?'Solicite uma alteração na história.':'Descreva sua ação ou selecione um recurso.';
 if(guiaAtivo){
  if(pendente)
   texto='Dica: o Mestre pediu um teste. Veja o motivo e a fórmula no cartão e toque em Rolar.';
  else if(ajuste)
   texto='Dica: fale com o Mestre fora do personagem. Ex.: “Pode explicar onde estamos?”';
  else if(!$('solo-uso-campo').hidden&&$('solo-uso').value)
   texto='Dica: descreva como você pretende usar o recurso escolhido. O Mestre narra o resultado.';
  else
   texto='Dica: escreva o que você tenta fazer, sem decidir o resultado. Ex.: “Examino a porta antes de abrir”.';
 }
 if(dica.textContent!==texto)dica.textContent=texto;
 dica.classList.toggle('solo-dica-ativa',guiaAtivo);
}
// Rascunhos ficam nesta aba e não são enviados ao Mestre nem sincronizados.
const soloRascunhoPrefixo='mesa:solo:rascunho:v1:';
function soloRascunhoChave(id=soloCampanhaId){
 return eu.logado&&eu.perfilSessao&&id!=null?soloRascunhoPrefixo+eu.perfilSessao+':'+id:null;
}
function soloRascunhoExcluir(chave){
 if(chave)try{sessionStorage.removeItem(chave);}catch{}
}
function soloRascunhoLimparSessao(){
 const prefixo=eu.perfilSessao?soloRascunhoPrefixo+eu.perfilSessao+':':null;
 if(!prefixo)return;
 try{for(let i=sessionStorage.length-1;i>=0;i--){const chave=sessionStorage.key(i);if(chave?.startsWith(prefixo))soloRascunhoExcluir(chave);}}catch{}
}
function soloRascunhoAvisar(texto=''){
 const aviso=$('solo-rascunho-aviso');aviso.hidden=!texto;
 if(aviso.textContent!==texto)aviso.textContent=texto;
}
function soloRascunhoSalvar(){
 if(soloCampanhaEncerrada||$('solo-acao').readOnly)return;
 const chave=soloRascunhoChave(),texto=$('solo-acao').value;
 try{
  if(!chave)throw Error('Sessão indisponível');
  if(texto.trim())sessionStorage.setItem(chave,JSON.stringify({texto,tipo:$('solo-tipo').value}));
  else sessionStorage.removeItem(chave);
  soloRascunhoAvisar(texto.trim()?'Rascunho salvo nesta aba.':'');
 }catch{soloRascunhoAvisar(texto.trim()?'O navegador não pôde salvar o rascunho.':'');}
}
function soloRascunhoRestaurar(){
 const campo=$('solo-acao'),tipo=$('solo-tipo'),chave=soloRascunhoChave();
 campo.value='';tipo.value='acao';soloRascunhoAvisar();
 if(chave&&!soloCampanhaEncerrada)try{
  const salvo=JSON.parse(sessionStorage.getItem(chave));
  if(typeof salvo?.texto==='string'&&salvo.texto.trim()){
   campo.value=salvo.texto.slice(0,campo.maxLength);tipo.value=salvo.tipo==='ajuste'?'ajuste':'acao';
   soloRascunhoAvisar('Rascunho recuperado nesta aba.');
  }
 }catch{}
 soloAtualizarCompositor();
}
function soloAtualizarCompositor(){
 const ajuste=$('solo-tipo').value==='ajuste',campo=$('solo-acao'),recurso=$('solo-uso');
 recurso.disabled=ajuste;
 soloAtualizarGuia();
 campo.placeholder=ajuste?'O que você quer mudar na história?':'O que você faz agora?';
 $('solo-contagem').textContent=campo.value.length+'/1600';
 campo.style.height='auto';campo.style.height=Math.min(campo.scrollHeight,120)+'px';
}
$('solo-tipo').addEventListener('change',()=>{soloAtualizarCompositor();soloRascunhoSalvar();});
$('solo-uso').addEventListener('change',soloAtualizarGuia);
$('solo-acao').addEventListener('input',()=>{soloAtualizarCompositor();soloRascunhoSalvar();});
$('solo-acao').addEventListener('keydown',ev=>{
 if(ev.key!=='Enter'||ev.shiftKey||ev.ctrlKey||ev.altKey||ev.metaKey||ev.isComposing||ev.keyCode===229||!matchMedia('(any-pointer: fine)').matches)return;
 ev.preventDefault();if(ev.repeat||soloOcupado||!soloCampanhaId||$('solo-enviar').disabled||!$('solo-acao').value.trim())return;
 $('solo-acao-form').requestSubmit($('solo-enviar'));
});
function soloPertoDoFim(){const p=$('solo-mensagens');return p.scrollHeight-p.scrollTop-p.clientHeight<90;}
function soloBotaoFim(){$('solo-ultima-mensagem').hidden=soloPertoDoFim();}
$('solo-mensagens').addEventListener('scroll',soloBotaoFim,{passive:true});
$('solo-ultima-mensagem').onclick=()=>soloFimLista();
function soloFimLista(cena=null){
 const painel=$('solo-mensagens');
 requestAnimationFrame(()=>{if($('solo-jogo').hidden)return;if(cena&&painel.contains(cena)){const y=cena.getBoundingClientRect().top-painel.getBoundingClientRect().top+painel.scrollTop;const altura=cena.getBoundingClientRect().height;if(altura>painel.clientHeight-24)painel.scrollTop=Math.max(0,y-12);else painel.scrollTop=painel.scrollHeight;}else painel.scrollTop=painel.scrollHeight;soloBotaoFim();});
}
function soloMarcarVoltaBiblioteca(veio){
 soloVeioDaBiblioteca=veio;
 const voltar=$('solo-voltar');
 voltar.setAttribute('aria-label',veio?'Voltar para Minhas aventuras':'Voltar às minhas campanhas');
 voltar.title=veio?'Minhas aventuras':'Minhas campanhas';
}
async function soloAbrir(id,daBiblioteca=soloVeioDaBiblioteca){
 if(soloOcupado){if(daBiblioteca)soloEstado('Aguarde a ação em andamento e tente abrir a campanha novamente.',true);return;}
 const pedido=++soloPedidoAbrir, sessao=eu.perfilSessao;
 const atual=()=>eu.logado&&sessao===eu.perfilSessao&&pedido===soloPedidoAbrir&&mesaTelaVisivel==='solo';
 const entradaVisivel=!$('solo-entrada').hidden;
 soloEstado('');
 try{
  const r=await api('/api/solo/campanhas/'+encodeURIComponent(id));
  if(!atual())return;
  soloMarcarVoltaBiblioteca(daBiblioteca);soloCampanhaId=r.campanha.id;
  window.MesaImersao?.reset('solo');window.MesaImersao?.iniciar('solo',soloCampanhaId,'ia');
  soloMostrarEncerramento(r.campanha,r.fichaFinal);
  soloPreferenciasCampanha=r.campanha.recursos?.preferencias||null;
  soloPrimeiraAcao=!r.mensagens.some(m=>m.papel==='jogador'&&m.tipo!=='ajuste');
  soloPrimeiraRolagem=!r.mensagens.some(m=>m.papel==='jogador'&&(soloRolagemSalva(m.rolagem)||String(m.texto).startsWith('[Rolagem validada pelo servidor:')));
  $('solo-jogo-titulo').textContent=r.campanha.titulo;
  $('solo-mensagens').replaceChildren();soloDiarioIniciar(soloCampanhaId,r.diario);
  soloXPInicio(r);
  for(const msg of r.mensagens){
   if(msg.papel==='jogador'&&soloRolagemSalva(msg.rolagem)){soloMensagemRolagemSalva(msg.rolagem);continue;}
   const mestre=msg.papel==='mestre';
   const teste=mestre&&!soloCampanhaEncerrada&&Number(msg.numero)===Number(r.campanha.turno_atual)?msg.teste:null;
   const art=soloMensagem(msg.papel,msg.texto,msg.tipo,teste,msg.numero,false);
   if(!mestre)continue;
   window.MesaImersao?.narrar('solo',msg.texto,true);
   const g=r.ganhos?.find(g=>Number(g.chave)===Number(msg.numero));
   if(g)art.append(el('p','✦ +'+g.quantidade+' XP · '+g.categoria,'mesa-xp-recompensa'));
   if(Array.isArray(msg.recursos_evento))for(const ev of msg.recursos_evento)art.append(el('p',ev,'mesa-xp-recompensa'));
   const d=detectarCinema(msg.texto);
   if(d.efeito!=='nenhum')cinemaReplay(art,{...d,texto:d.trecho||msg.texto});
  }
  soloMostrarTrilha(r.campanha.genero,r.campanha.tom,r.campanha.trilha||'',r.campanha.titulo);
  soloFecharPaineis();$('solo-entrada').hidden=true;$('solo-jogo').hidden=false;soloAcessibilidadePosicao(true);soloEstado('');
  soloRascunhoRestaurar();soloFimLista($('solo-mensagens').lastElementChild);mesaSubirConteudo();
  if(entradaVisivel)$('solo-jogo-titulo').focus({preventScroll:true});
 }catch(e){if(atual())soloEstado(e.message,true);}
}
function soloMostrarEncerramento(campanha,ficha){
 soloCampanhaEncerrada=campanha.encerrada===true;
 $('solo-acao-form').hidden=soloCampanhaEncerrada;
 $('solo-preferencias-abrir').hidden=soloCampanhaEncerrada;
 $('solo-guia-preferencias').hidden=soloCampanhaEncerrada;
 const aviso=$('solo-jogo-concluida');
 aviso.hidden=!soloCampanhaEncerrada;
 aviso.textContent=soloCampanhaEncerrada?'Aventura concluída. Você pode reler a história e consultar a ficha final.':'';
 const painel=$('solo-ficha-final');
 painel.replaceChildren();
 painel.hidden=!ficha;
 if(!ficha)return;
 painel.append(el('h3',ficha.nome));
 for(const [rotulo,valor] of [['Classe',ficha.classe],['Espécie',ficha.especie],['Antecedente',ficha.antecedente],['Especialidade',ficha.especialidade],['Anotações',ficha.notas]]){
  if(valor)painel.append(el('p',rotulo+' · '+valor));
 }
 if(ficha.atributos){
  const atributos=Object.entries(ficha.atributos).map(([sigla,valor])=>sigla.toUpperCase()+' '+valor);
  painel.append(el('p',atributos.join(' · ')));
 }
}
$('solo-encerrar').onclick=async()=>{
 if(!soloCampanhaId||soloOcupado||soloCampanhaEncerrada)return;
 if(!confirm('Encerrar esta aventura? Você poderá reler a história e consultar a ficha final.'))return;
 const id=soloCampanhaId,botao=$('solo-encerrar'),chaveRascunho=soloRascunhoChave();
 soloOcupado=true;botao.disabled=true;
 try{
  await api('/api/solo/campanhas/'+id+'/encerrar','POST',{confirmar:true});
  soloRascunhoExcluir(chaveRascunho);
  soloFecharPaineis();
  soloMostrarEncerramento({encerrada:true});
  $('solo-mensagens').querySelectorAll('.solo-teste').forEach(teste=>teste.remove());
 }catch(e){
  $('solo-preferencias-status').textContent=e.message;
  return;
 }finally{soloOcupado=false;botao.disabled=false;}
 if(mesaTelaVisivel==='solo'&&soloCampanhaId===id)await soloAbrir(id);
};
function soloMostrarTrilha(genero,tom,sugestao='',titulo=''){$('solo-trilha').replaceChildren();musicaContextoHistoria(titulo,sugestao);playerDaHistoria($('solo-trilha'),genero,tom,sugestao,titulo);}
$('solo-voltar').onclick=()=>{
 if(soloOcupado)return;
 fecharCinema();
 if(soloVeioDaBiblioteca){bibliotecaAbaAtiva='solo';navegarMesa('historico',()=>$('biblioteca-tab-solo').focus());return;}
 soloAtualizarInicio();$('solo-biblioteca-titulo').focus();
};
function soloEstadoEnvio(mensagem='',erro=false){
 const status=$('solo-envio-status');
 status.textContent=mensagem;status.hidden=!mensagem;status.classList.toggle('erro',erro);
}
$('solo-form').onsubmit=async ev=>{
 ev.preventDefault();if(soloOcupado)return;
 const origem=$('solo-aventura').value,ideiaOriginal=$('solo-ideia').value.trim();
 const personagem=soloPersonagens.find(p=>String(p.id)===$('solo-personagem').value);
 const protagonista=personagem?'\n\n[Protagonista: '+JSON.stringify({nome:personagem.nome,classe:personagem.dados?.classe,cenario:personagem.dados?.cenario,nivel:personagem.dados?.nivel,especialidade:personagem.dados?.especialidade,historia:personagem.dados?.notas,habilidades:personagem.dados?.habilidades?.slice(0,8)?.map(h=>h.nome)}).slice(0,650)+'. Respeite a ficha e não controle o protagonista.]':'';
 const nivel=$('solo-experiencia').value,regras=$('solo-regras').value,guia=$('solo-guia').value;
 const evitar=[...document.querySelectorAll('input[name="solo-evitar"]:checked')].map(c=>c.value);
 const preferencias={experiencia:nivel,regras,guia,tema:$('solo-tema').value,dificuldade:$('solo-dificuldade').value,risco:$('solo-risco').value,narracao:$('solo-extensao').value,evitar};
 const pontoDePartida=ideiaOriginal||(!origem?soloTemas[preferencias.tema]:'');
 const ideia=pontoDePartida+protagonista;
 if(ideia.length>3000){soloEstadoEnvio('Sua ideia e a ficha vinculada ultrapassam o limite de 3.000 caracteres. Reduza um pouco o texto da ideia para continuar.',true);return;}
 soloOcupado=true;$('solo-criar').disabled=true;soloEstadoEnvio('O Mestre IA está preparando a primeira cena...');
 try{
  const r=await api('/api/solo/campanhas','POST',{
   titulo:$('solo-titulo-campanha').value.trim(),genero:$('solo-genero').value,
   tom:$('solo-tom').value,aventuraId:origem?Number(origem):null,personagemId:personagem?Number(personagem.id):null,progressao:$('solo-progressao').value,modoRecursos:$('solo-modo-recursos').value,ideia,preferencias
  });
  await soloAbrirDepoisCriar(r,preferencias);soloEstadoEnvio();
 }catch(e){soloEstadoEnvio(e.message,true);}
 finally{soloOcupado=false;$('solo-criar').disabled=false;}
};
async function soloAbrirDepoisCriar(r,preferencias){
 soloCampanhaId=r.campanha.id;
 window.MesaImersao?.reset('solo');window.MesaImersao?.iniciar('solo',soloCampanhaId,'ia');
 soloMostrarEncerramento(r.campanha);
 soloPreferenciasCampanha=preferencias;soloPrimeiraAcao=true;soloPrimeiraRolagem=true;
 $('solo-jogo-titulo').textContent=r.campanha.titulo;
 $('solo-mensagens').replaceChildren();soloDiarioIniciar(soloCampanhaId,r.diario);
 soloXPInicio(r);const art=soloMensagem('mestre',r.mestre,'inicio',r.teste,0);
  soloMostrarTrilha($('solo-genero').value,$('solo-tom').value,soloOrigens.find(a=>String(a.id)===$('solo-aventura').value)?.conteudo?.trilha||'',r.campanha.titulo);
 soloFecharPaineis();$('solo-entrada').hidden=true;$('solo-jogo').hidden=false;soloAcessibilidadePosicao(true);soloEstado('');
 soloRascunhoRestaurar();soloFimLista($('solo-mensagens').lastElementChild);mesaSubirConteudo();if(mesaTelaVisivel==='solo'){$('solo-jogo-titulo').focus({preventScroll:true});cinemaSolo(r.mestre,art);}
}
$('solo-acao-form').onsubmit=async ev=>{
 ev.preventDefault();if(soloOcupado||!soloCampanhaId||soloCampanhaEncerrada)return;
 const acao=$('solo-acao').value.trim(),tipo=$('solo-tipo').value,campanha=soloCampanhaId,chaveRascunho=soloRascunhoChave();
 if(!acao)return;
 soloOcupado=true;$('solo-enviar').disabled=true;$('solo-voltar').disabled=true;
 soloEstado('O Mestre IA está narrando a consequência...');
 const rascunho=soloMensagem('jogador',acao,tipo);
 const esperando=soloMensagem('mestre','Escrevendo a próxima cena...');esperando.classList.add('solo-escrevendo');
 $('solo-acao').readOnly=true;
 soloFimLista();
 try{
  const r=await api('/api/solo/campanhas/'+campanha+'/turnos','POST',{acao,tipo,uso:tipo==='acao'?$('solo-uso').value||null:null});
  soloRascunhoExcluir(chaveRascunho);
  if(campanha!==soloCampanhaId||!esperando.isConnected)return;
  if(tipo==='acao')soloPrimeiraAcao=false;
  for(const pendente of $('solo-mensagens').querySelectorAll('[data-solo-rolar]')){
   const anterior=pendente.closest('.solo-teste');
   anterior.querySelector('.solo-teste-primeiro').hidden=true;
   anterior.append(el('p','Este teste foi substituído pelo novo turno.','solo-teste-status'));pendente.remove();
  }
  const acompanhar=soloPertoDoFim();esperando.classList.remove('solo-escrevendo');esperando.querySelector('p').textContent=r.narracao;soloDiarioCena(esperando,r.numero);soloXP(r.xp,esperando);soloRecursos(r,esperando);
  if(mesaTelaVisivel==='solo')cinemaSolo(r.narracao,esperando);
  if(r.teste)soloAdicionarTeste(esperando,r.teste,r.numero);
  $('solo-acao').value='';soloRascunhoAvisar();soloEstado('');if(acompanhar)soloFimLista(esperando);else soloBotaoFim();
 }catch(e){
  rascunho.remove();esperando.remove();if(campanha===soloCampanhaId){soloEstado(e.message,true);soloBotaoFim();}
 }finally{soloOcupado=false;$('solo-enviar').disabled=false;$('solo-voltar').disabled=false;$('solo-acao').readOnly=false;soloAtualizarCompositor();}
};

// Animação compartilhada pelas ferramentas, sem compartilhar estado ou resultados.
// O número exibido ao final vem da rolagem já calculada (no Solo, pelo servidor).
function iniciarAnimacaoDado(alvo,lados,quantidade=1,estatico=false){
 const anterior=alvo._mesaAnimacao;
 if(anterior)anterior.cancelar();
 const reduz=estatico||acessibilidadeMovimentoReduzido();
 const formas={
  4:['65,7 115,109 15,109','65,7 65,109 15,109 65,7 115,109'],
  6:['65,10 117,38 117,91 65,119 13,91 13,38','65,10 65,64 117,38 65,64 65,119 65,64 13,38'],
  8:['65,6 117,62 65,119 13,62','65,6 65,119 13,62 117,62'],
  10:['65,6 113,44 104,91 65,120 26,91 17,44','65,6 65,120 17,44 65,6 113,44'],
  12:['65,6 96,15 118,41 118,82 91,112 65,121 39,112 12,82 12,41 34,15','65,6 65,121 12,41 118,82 12,82 118,41'],
  20:['65,5 103,17 122,63 104,104 65,121 26,104 8,63 27,17','65,5 65,121 8,63 122,63 27,17 104,104 103,17 26,104'],
  100:['65,4 101,15 125,49 119,87 90,116 43,116 12,86 5,49 29,15','65,4 65,116 5,49 125,49 29,15 90,116']
 };
 const shape=formas[lados]||formas[20];
 const container=el('div','','mesa-dado-palco');
 const svgNS='http://www.w3.org/2000/svg';
 const svg=document.createElementNS(svgNS,'svg');svg.setAttribute('viewBox','0 0 130 130');
 svg.setAttribute('aria-hidden','true');svg.classList.add('mesa-dado-svg','mesa-dado-d'+lados);
 const face=document.createElementNS(svgNS,'polygon');face.setAttribute('points',shape[0]);face.setAttribute('class','mesa-dado-face');
 const riscos=document.createElementNS(svgNS,'polyline');riscos.setAttribute('points',shape[1]);riscos.setAttribute('class','mesa-dado-facetas');
 const numero=document.createElementNS(svgNS,'text');numero.setAttribute('x','65');numero.setAttribute('y','74');numero.setAttribute('class','mesa-dado-numero');numero.setAttribute('text-anchor','middle');
 numero.textContent='?';svg.append(face,riscos,numero);
 const legenda=el('span',quantidade+'d'+lados+' · Rolando...','mesa-dado-legenda');
 const dado=el('div','','mesa-dado-objeto');dado.appendChild(svg);
 container.append(dado,legenda);
 alvo.replaceChildren(container);
 let token=0,interval=null,timeout=null;
 const gerarNumero=()=>1+Math.floor(Math.random()*lados);
 if(!reduz){
  dado.classList.add('girando');
  interval=setInterval(()=>{numero.textContent=String(gerarNumero());},75);
 }else numero.textContent='…';
 const limpar=()=>{if(interval!==null){clearInterval(interval);interval=null;}if(timeout!==null){clearTimeout(timeout);timeout=null;}};
 const api={
  concluir(valores){
   if(alvo._mesaAnimacao!==api)return;
   limpar();dado.classList.remove('girando');if(!reduz)dado.classList.add('concluido');
   const lista=Array.isArray(valores)?valores:[valores];
   const primeira=Number(lista[0]);numero.textContent=Number.isFinite(primeira)?String(primeira):'?';
   legenda.textContent=quantidade+'d'+lados+' · '+(lista.length>1?lista.join(' + '):'Resultado: '+primeira);
   container.setAttribute('aria-label',legenda.textContent);
  },
  cancelar(){
   limpar();if(alvo._mesaAnimacao===api)delete alvo._mesaAnimacao;
   dado.classList.remove('girando');
  }
 };
 alvo._mesaAnimacao=api;
 return api;
}

// ---- Dados e tutorial para iniciantes ----
$('abrir-guia-dados').onclick = () => {
  const painel = $('guia-dados');
  painel.hidden = !painel.hidden;
  $('abrir-guia-dados').setAttribute('aria-expanded', String(!painel.hidden));
  $('abrir-guia-dados').textContent = painel.hidden ? 'Ver tutorial dos dados ↓' : 'Fechar tutorial ↑';
};
// Os cálculos seguem o módulo puro MesaDiceRules e não modificam o RPG Solo.
const dadosRegras=window.MesaDiceRules;
const dadosBotoes=[];
function dadosTipoAtualizar(){
 const tipo=$('dados-tipo').value;
 const comExtras=['livre','dano','cura'].includes(tipo);
 $('dados-extras-campos').hidden=!comExtras;
 $('dados-critico-campo').hidden=tipo!=='dano';
 $('dados-vantagem-campo').hidden=!['ataque','teste'].includes(tipo);
 $('dados-defesas').hidden=tipo!=='dano';
 $('dados-preparar-dano').hidden=true;
 const d20=['ataque','teste'].includes(tipo);
 if(d20){$('qtd').value='1';$('qtd').disabled=true;}
 else $('qtd').disabled=false;
 for(const {lados,botao} of dadosBotoes){
  botao.disabled=d20&&lados!==20;
  botao.title=botao.disabled?'Para ataque ou teste, escolha d20.':'Rolar '+lados+' faces';
 }
 $('dados-modo-ativo').textContent='Modo: '+$('dados-tipo').selectedOptions[0].textContent;
 $('dados-calculadora-ajuda').textContent=tipo==='dano'
  ? 'Crítico em D&D 5e/2024: dobre os dados de dano (inclusive os adicionais), mas não os bônus fixos. Proficiência normalmente não entra no dano.'
  :tipo==='ataque'?'No ataque, 20 natural é acerto crítico e 1 natural é falha. Aplique proficiência quando tiver domínio da arma ou magia.'
  :tipo==='teste'?'Vantagem: usa o maior de 2d20. Desvantagem: usa o menor. Ajuste atributo, proficiência e outros bônus.'
  :tipo==='cura'?'Cura: some os dados e bônus; o total mostrado não fica abaixo de zero.'
  :'Rolagem livre: some dados, modificadores e dados adicionais.';
}
$('dados-tipo').onchange=dadosTipoAtualizar;
function dadosNumero(id,min,max){
 const raw=$(id).value.trim();
 const numero=raw===''?0:Number(raw);
 if(!Number.isInteger(numero)||numero<min||numero>max){
  throw new Error('Valor inválido em '+$(id).previousElementSibling?.textContent+'. Use um inteiro de '+min+' a '+max+'.');
 }
 return numero;
}
function dadosRolar(lados){
 const palco=$('dados-animacao'),preparar=$('dados-preparar-dano');
 palco._mesaAnimacao?.cancelar();palco.replaceChildren();
 const tipoDano=$('dados-tipo-dano').selectedOptions[0]?.textContent||'dano';
 preparar.hidden=true;
 try{
  const tipo=$('dados-tipo').value;
  const quantidade=dadosNumero('qtd',1,20);
  const atributo=dadosNumero('dados-modificador',-100,100);
  const proficiencia=dadosNumero('dados-proficiencia',-100,100);
  const outro=dadosNumero('dados-outro-bonus',-100,100);
  const extraQuantidade=['livre','dano','cura'].includes(tipo)?dadosNumero('dados-extra-quantidade',0,20):0;
  const extraLados=Number($('dados-extra-lados').value);
  const d20=tipo==='ataque'||tipo==='teste';
  const alvo=d20&&$('dados-alvo').value.trim()!==''?dadosNumero('dados-alvo',0,1000):null;
  const reducao=tipo==='dano'?dadosNumero('dados-reducao',0,300):0;
  const resistencia=tipo==='dano'&&$('dados-resistencia').checked;
  const vulnerabilidade=tipo==='dano'&&$('dados-vulnerabilidade').checked;
  const imunidade=tipo==='dano'&&$('dados-imunidade').checked;
  const resultado=dadosRegras.rolar({
   tipo,lados,quantidade,modificador:atributo+proficiencia+outro,
   extraQuantidade,extraLados,critico:tipo==='dano'&&$('dados-critico').checked,
   vantagem:d20?$('dados-vantagem').value:'normal',
   alvo,reducao,resistencia,vulnerabilidade,imunidade
  });
  const animacao=iniciarAnimacaoDado(palco,lados,resultado.valores.length);
  acessibilidadeSomDado();
  $('total').textContent='🎲';
  $('detalhe').textContent='Rolando '+resultado.expressao+'...';
  $('info-dados').textContent='';
  const finalizar=()=>{
   if(palco._mesaAnimacao!==animacao)return;
   animacao.concluir(resultado.valores);
   $('total').textContent=String(resultado.total);
   const principal=resultado.comparacao
    ?'2d20 ['+resultado.comparacao.primeiro+', '+resultado.comparacao.segundo+'] → '+resultado.comparacao.escolhido+' ('+resultado.vantagem+')'
    :resultado.valores.length+'d'+lados+' ['+resultado.valores.join(' + ')+']';
   const extras=resultado.adicionais.length?' + '+resultado.adicionais.length+'d'+extraLados+' ['+resultado.adicionais.join(' + ')+']':'';
   const bonus=[['atributo',atributo],['proficiência',proficiencia],['outros',outro]]
    .filter(([,v])=>v!==0).map(([nome,v])=>(v>=0?' + ':' - ')+Math.abs(v)+' ('+nome+')').join('');
   let conta=resultado.expressao+' = '+principal+extras+bonus+' = '+resultado.bruto;
   const notas=[];
   if(tipo==='dano'){
    if(resultado.bruto<0)conta+=' → mínimo 0';
    if(reducao)conta+=' → redução '+reducao+': '+resultado.aposReducao;
    if(resistencia)conta+=' → resistência ÷ 2 (arredonda para baixo): '+resultado.aposResistencia;
    if(vulnerabilidade)conta+=' → vulnerabilidade × 2: '+resultado.aposResistencia*2;
    if(imunidade)conta+=' → imunidade: 0';
    conta+=' = '+resultado.total+' de dano ('+tipoDano+')';
    if(resultado.critico)notas.push('🎯 Crítico: dados de dano e dados adicionais duplicados; bônus fixos aplicados uma só vez.');
    if(resistencia||vulnerabilidade||imunidade)notas.push('As proteções foram calculadas somente para este tipo de dano.');
   }else if(tipo==='cura'){
    if(resultado.bruto<0)conta+=' → mínimo 0';
    conta+=' = '+resultado.total+' de cura';
   }else{
    if(alvo!==null)conta+=' · '+(tipo==='ataque'?'CA ':'CD ')+alvo;
    if(resultado.passou===true)notas.push(tipo==='ataque'?'✅ Ataque acertou!':'✅ Teste bem-sucedido!');
    if(resultado.passou===false)notas.push(tipo==='ataque'?'❌ Ataque errou.':'❌ Teste falhou.');
    if(resultado.criticoNatural)notas.push('🎯 20 natural: acerto crítico! Prepare a rolagem de dano.');
    if(resultado.falhaNatural)notas.push('⚠️ 1 natural: ataque erra independentemente do bônus.');
    if(tipo==='teste'&&resultado.natural===20)notas.push('20 natural no teste não significa sucesso automático.');
    if(tipo==='teste'&&resultado.natural===1)notas.push('1 natural no teste não significa falha automática.');
    if(tipo==='ataque'&&resultado.passou===true){
     preparar.dataset.critico=String(resultado.criticoNatural);
     preparar.textContent=resultado.criticoNatural?'🎯 Preparar dano crítico':'⚔️ Preparar dano do ataque';
     preparar.hidden=false;
    }
   }
   $('detalhe').textContent=conta;
   $('info-dados').textContent=notas.join(' ');
  };
  if(acessibilidadeMovimentoReduzido())finalizar();
  else setTimeout(finalizar,950);
 }catch(e){
  $('total').textContent='–';
  $('detalhe').textContent=e.message;
  $('info-dados').textContent='Revise os campos e tente novamente.';
  $('dados-configuracao').open=true;
 }
}
$('dados-preparar-dano').onclick=()=>{
 const critico=$('dados-preparar-dano').dataset.critico==='true';
 $('dados-tipo').value='dano';
 dadosTipoAtualizar();
 $('dados-critico').checked=critico;
 $('dados-proficiencia').value='0'; // Em geral, proficiência não é somada ao dano.
 $('qtd').value='1';
 $('dados-calculadora-ajuda').textContent=critico
  ?'🎯 Crítico preparado. Escolha o dado da arma ou magia e role. Dados extras também são dobrados; bônus fixos entram uma vez.'
  :'⚔️ Dano preparado. Escolha o dado da arma ou magia e role. Proficiência foi retirada; confira os outros bônus.';
 $('dados-configuracao').open=true;
 $('dados-critico').focus();
};

[4,6,8,10,12,20,100].forEach(lados=>{
 const botao=el('button','d'+lados,'dado');botao.type='button';
 botao.onclick=async()=>{
  const quantidade=Number($('qtd').value),tipo=$('dados-tipo').value;
  const q=tipo==='dano'&&$('dados-critico').checked?quantidade*2:['ataque','teste'].includes(tipo)&&$('dados-vantagem').value!=='normal'?2:quantidade;
  if(window.MesaDadosGesto&&!(await window.MesaDadosGesto.preparar({faces:lados,quantidade:q,tipo:'Oráculo dos dados'})))return;
  if(mesaTelaVisivel==='dados'&&!botao.disabled)dadosRolar(lados);
 };
 dadosBotoes.push({lados,botao});$('dados').appendChild(botao);
});
dadosTipoAtualizar();

// ---- Minhas aventuras: histórias geradas e atalhos para campanhas Solo ----
const bibliotecaAbas=['geradas','solo'];
let bibliotecaAbaAtiva='geradas',bibliotecaVersao=0,bibliotecaSoloAntes=null;
function bibliotecaBotao(texto,classe,acao){
 const botao=el('button',texto,classe);
 botao.type='button';botao.onclick=acao;return botao;
}
function bibliotecaData(valor){
 const data=new Date(valor);
 return valor&&Number.isFinite(data.getTime())?data.toLocaleDateString('pt-BR'):'';
}
function bibliotecaNovaSolo(){
 soloOrigemPreferida=null;soloTituloPreferido='';soloPersonagemPreferido=null;
 soloAbrirCriacaoAoEntrar=true;navegarMesa('solo');
}
$('biblioteca-criar-gerada').onclick=()=>navegarMesa('gerador',()=>modoGeradorNPC(false));
$('biblioteca-criar-solo').onclick=bibliotecaNovaSolo;
$('biblioteca-ir-solo').onclick=()=>navegarMesa('solo',()=>{
 soloEntradaModo(false);
 const arquivo=$('v-solo').querySelector('.solo-arquivo');
 arquivo.open=true;arquivo.querySelector('summary').focus();
});
for(const [indice,aba] of bibliotecaAbas.entries()){
 const b=$('biblioteca-tab-'+aba);
 b.onclick=()=>{if(bibliotecaAbaAtiva!==aba){bibliotecaAbaAtiva=aba;bibliotecaAtualizar();}};
 b.onkeydown=ev=>{
  const alvo=ev.key==='Home'?0:ev.key==='End'?bibliotecaAbas.length-1:
   ev.key==='ArrowRight'?(indice+1)%bibliotecaAbas.length:
   ev.key==='ArrowLeft'?(indice+bibliotecaAbas.length-1)%bibliotecaAbas.length:-1;
  if(alvo<0)return;
  ev.preventDefault();const destino=$('biblioteca-tab-'+bibliotecaAbas[alvo]);destino.focus();destino.click();
 };
}
function bibliotecaAtual(){
 const versao=bibliotecaVersao,sessao=eu.perfilSessao;
 return ()=>mesaTelaVisivel==='historico'&&eu.logado&&sessao===eu.perfilSessao&&versao===bibliotecaVersao;
}
function bibliotecaAtualizar(){
 bibliotecaVersao++;
 for(const aba of bibliotecaAbas){
  const ativa=aba===bibliotecaAbaAtiva,b=$('biblioteca-tab-'+aba);
  b.setAttribute('aria-selected',String(ativa));b.tabIndex=ativa?0:-1;
  $('biblioteca-'+aba).hidden=!ativa;
 }
 $('saida-hist').replaceChildren();
 if(bibliotecaAbaAtiva==='solo'){
  $('biblioteca-lista-solo').replaceChildren();
  $('biblioteca-solo-mais').hidden=true;bibliotecaSoloAntes=null;
  bibliotecaCarregarSolo();
 }else carregarHistorico();
}
async function abrirHistoriaBusca(id){
 const atual=bibliotecaAtual(),saida=$('saida-hist');
 try{
  const [a]=await api('/api/aventuras?abrir='+encodeURIComponent(id));
  if(!atual())return;
  if(!a||String(a.id)!==String(id))throw Error('Esta história não está mais disponível.');
  pararJornada();desenharAventura(a.conteudo,saida,a.id,a.genero,a.tom);saida.focus();saida.scrollIntoView({block:'start'});
 }catch(e){if(atual())aviso(e.message,true);}
}
async function carregarHistorico(){
 const atual=bibliotecaAtual(),lista=$('lista'),status=$('biblioteca-status');
 lista.replaceChildren();$('saida-hist').replaceChildren();status.textContent='Carregando histórias…';
 try{
  const itens=await api('/api/aventuras');
  if(!atual())return;
  status.textContent='';
  if(!itens.length){lista.append(el('p','Você ainda não tem histórias salvas. Crie a primeira no Gerador.','biblioteca-vazio'));return;}
  for(const i of itens){
   const linha=el('article','','biblioteca-card');
   const titulo=i.conteudo?.titulo||'Aventura sem título',data=bibliotecaData(i.criado_em);
   const metadados=[i.genero,i.tom,data].filter(Boolean).join(' · ');
   const abrir=bibliotecaBotao('Abrir história','guia-abrir',()=>{
    pararJornada();const saida=$('saida-hist');desenharAventura(i.conteudo,saida,i.id,i.genero,i.tom);
    saida.focus();saida.scrollIntoView({block:'start'});
   });abrir.setAttribute('aria-label','Abrir história: '+titulo);
   const apagar=bibliotecaBotao('Apagar','apagar',async()=>{
    if(!confirm('Apagar esta aventura?'))return;
    apagar.disabled=true;
    try{await api('/api/aventuras/'+encodeURIComponent(i.id),'DELETE');if(atual())bibliotecaAtualizar();}
    catch(e){if(atual()){status.textContent='Não foi possível apagar esta história.';apagar.disabled=false;}}
   });apagar.setAttribute('aria-label','Apagar história: '+titulo);
   const acoes=el('div','','biblioteca-acoes');acoes.append(abrir,apagar);
   linha.append(el('h3',titulo),el('p',metadados,'biblioteca-meta'),acoes);lista.append(linha);
  }
 }catch(e){
  if(atual()){status.textContent='Não foi possível carregar as histórias.';lista.append(bibliotecaBotao('Tentar novamente','guia-abrir',bibliotecaAtualizar));}
 }
}
$('biblioteca-solo-mais').onclick=()=>bibliotecaCarregarSolo(bibliotecaSoloAntes);
async function bibliotecaCarregarSolo(antes=null){
 const atual=bibliotecaAtual(),status=$('biblioteca-status'),lista=$('biblioteca-lista-solo'),mais=$('biblioteca-solo-mais');
 mais.disabled=true;status.textContent='Carregando campanhas Solo…';
 try{
  const itens=await api('/api/solo/campanhas'+(antes===null?'':'?antes='+encodeURIComponent(antes)));
  if(!atual())return;
  const ativas=itens.filter(c=>!c.encerrada&&!c.encerradaEm);
  status.textContent='';
  if(!ativas.length&&antes===null)lista.append(el('p','Você ainda não tem campanhas Solo em andamento. Comece uma nova aventura ou releia as concluídas.','biblioteca-vazio'));
  for(const c of ativas){
   const card=el('article','','biblioteca-card biblioteca-card-solo'),titulo=c.titulo||'Campanha sem título';
   const data=bibliotecaData(c.atualizado_em),turno=Number(c.turno_atual)||0;
   const abrir=bibliotecaBotao('Retomar campanha','guia-abrir',()=>{
    abrir.disabled=true;navegarMesa('solo',()=>soloAbrir(c.id,true));
   });abrir.setAttribute('aria-label','Retomar campanha: '+titulo);
   card.append(el('span','Em andamento','biblioteca-selo'),el('h3',titulo),
    el('p',[c.genero,turno+' '+(turno===1?'turno':'turnos'),data&&'Atualizada em '+data].filter(Boolean).join(' · '),'biblioteca-meta'),abrir);
   lista.append(card);
  }
  bibliotecaSoloAntes=itens.length===40?itens.at(-1).id:null;
  mais.hidden=bibliotecaSoloAntes===null;
 }catch(e){
  if(atual()){
   status.textContent='Não foi possível carregar as campanhas Solo.';
   if(antes===null)lista.append(bibliotecaBotao('Tentar novamente','guia-abrir',bibliotecaAtualizar));
  }
 }finally{if(atual())mais.disabled=false;}
}

// Cenários e especialidades NARRATIVAS: não são classes, talentos ou proficiências oficiais.
const contextosDnd = {
  'Piratas e mares': {
    papeis: ['Capitão', 'Navegador', 'Artilheiro', 'Médico de bordo', 'Espião do porto', 'Caçador de tesouros'],
    dicas: {
      'Capitão': ['Bardo','Paladino','Guerreiro'], 'Navegador':['Patrulheiro','Druida','Ladino'],
      'Artilheiro':['Guerreiro','Patrulheiro'], 'Médico de bordo':['Clérigo','Druida','Bardo'],
      'Espião do porto':['Ladino','Bardo'], 'Caçador de tesouros':['Ladino','Patrulheiro']
    }, texto:'Uma tripulação pode contar com líder, navegação, combate, cura ou investigação. Essas funções são opções de história, não regras de classe.'
  },
  'Fantasia épica': {
    papeis:['Cavaleiro', 'Guardião', 'Batedor', 'Diplomata', 'Erudito arcano', 'Curandeiro itinerante'],
    dicas:{'Cavaleiro':['Paladino','Guerreiro'],'Guardião':['Guerreiro','Bárbaro'],'Batedor':['Patrulheiro','Ladino'],'Diplomata':['Bardo','Paladino'],'Erudito arcano':['Mago','Feiticeiro'],'Curandeiro itinerante':['Clérigo','Druida']},
    texto:'Escolha uma função no reino ou na jornada para dar personalidade ao herói.'
  },
  'Fantasia sombria': {
    papeis:['Caçador de monstros', 'Ocultista', 'Inquisidor', 'Sobrevivente', 'Médico de campanha', 'Investigador de maldições'],
    dicas:{'Caçador de monstros':['Patrulheiro','Guerreiro'],'Ocultista':['Bruxo','Mago'],'Inquisidor':['Clérigo','Paladino'],'Sobrevivente':['Ladino','Bárbaro'],'Médico de campanha':['Clérigo','Druida'],'Investigador de maldições':['Mago','Ladino']},
    texto:'A especialidade descreve o papel do personagem perante os perigos, não concede poderes extras.'
  },
  'Investigação': {
    papeis:['Detetive', 'Infiltrador', 'Perito', 'Interrogador', 'Pesquisador', 'Protetor da equipe'],
    dicas:{'Detetive':['Ladino','Patrulheiro'],'Infiltrador':['Ladino','Monge'],'Perito':['Mago','Ladino'],'Interrogador':['Bardo','Paladino'],'Pesquisador':['Mago','Clérigo'],'Protetor da equipe':['Guerreiro','Paladino']},
    texto:'Um mistério funciona melhor com perfis complementares de análise, exploração e negociação.'
  },
  'Terror': {
    papeis:['Sobrevivente', 'Especialista em rituais', 'Protetor', 'Investigador', 'Socorrista', 'Explorador de ruínas'],
    dicas:{'Sobrevivente':['Ladino','Patrulheiro'],'Especialista em rituais':['Clérigo','Mago'],'Protetor':['Guerreiro','Paladino'],'Investigador':['Ladino','Mago'],'Socorrista':['Clérigo','Bardo'],'Explorador de ruínas':['Patrulheiro','Druida']},
    texto:'Destaque o papel dramático de cada pessoa do grupo para criar tensão e cooperação.'
  },
  'Ficção científica': {
    papeis:['Piloto', 'Engenheiro', 'Diplomata', 'Batedor', 'Médico', 'Oficial de segurança'],
    dicas:{'Piloto':['Ladino','Patrulheiro'],'Engenheiro':['Mago','Ladino'],'Diplomata':['Bardo','Paladino'],'Batedor':['Patrulheiro','Monge'],'Médico':['Clérigo','Druida'],'Oficial de segurança':['Guerreiro','Paladino']},
    texto:'Tema futurista com adaptação narrativa de D&D 2024. Tecnologia, armas de fogo e veículos precisam de regras específicas aprovadas pelo mestre.'
  }
};
const kitsDnd={
'Bárbaro':['Arma marcial à escolha','Duas machadinhas ou arma simples','Mochila de aventureiro'],
'Bardo':['Instrumento musical','Arma simples','Armadura leve','Caderno de canções'],
'Bruxo':['Foco arcano ou bolsa de componentes','Arma simples','Armadura leve'],
'Clérigo':['Símbolo sagrado','Arma adequada à proficiência','Escudo se aplicável'],
'Druida':['Foco druídico','Cajado','Bolsa de ervas'],
'Feiticeiro':['Foco arcano ou componentes','Adaga','Bolsa de viagem'],
'Guerreiro':['Arma principal à escolha','Arma secundária','Armadura adequada à proficiência'],
'Ladino':['Arma de finesse ou à distância','Adaga','Ferramentas de ladrão','Armadura leve'],
'Mago':['Grimório','Foco arcano ou componentes','Adaga'],
'Monge':['Bastão ou arma simples apropriada','Roupas de viagem'],
'Paladino':['Arma marcial','Armadura adequada','Símbolo sagrado'],
'Patrulheiro':['Arma à distância ou duas armas leves','Armadura adequada','Kit de exploração']
};
const kitsPorPapel={
'Capitão':['Mapa náutico','Bússola','Luneta','Diário de bordo'],
'Navegador':['Bússola','Cartas náuticas','Sextante','Caderno de rotas'],
'Artilheiro':['Kit de manutenção de canhões','Ferramentas de carregamento','Caderno de munições'],
'Médico de bordo':['Estojo de primeiros socorros','Bandagens','Instrumentos médicos'],
'Espião do porto':['Documentos de cobertura','Kit de disfarce','Caderno codificado'],
'Caçador de tesouros':['Mapa antigo','Pá pequena','Corda e gancho'],
'Piloto':['Manual de navegação','Comunicador','Kit de emergência'],
'Engenheiro':['Ferramentas técnicas','Manual de manutenção','Peças de reposição'],
'Diplomata':['Credenciais','Comunicador ou pergaminhos','Caderno de acordos'],
'Batedor':['Binóculos','Mapa','Kit de sobrevivência'],
'Médico':['Estojo médico','Suprimentos de primeiros socorros'],
'Oficial de segurança':['Comunicador','Equipamento de proteção','Lanterna'],
'Detetive':['Bloco de anotações','Lupa','Lanterna'],
'Infiltrador':['Roupas discretas','Kit de disfarce'],
'Perito':['Maleta de análise','Luvas','Câmera'],
'Interrogador':['Gravador','Caderno de depoimentos'],
'Pesquisador':['Caderno de campo','Material de pesquisa'],
'Protetor da equipe':['Kit de proteção','Lanterna'],
'Sobrevivente':['Mochila de emergência','Cantil','Lanterna'],
'Especialista em rituais':['Anotações de símbolos','Velas','Kit de pesquisa'],
'Protetor':['Lanterna','Kit de sobrevivência'],
'Investigador':['Caderno de pistas','Equipamento fotográfico'],
'Socorrista':['Kit de primeiros socorros','Bolsa de suprimentos'],
'Explorador de ruínas':['Corda','Mapa','Lanterna'],
'Caçador de monstros':['Kit de rastreamento','Caderno de observações'],
'Ocultista':['Livro de símbolos','Kit de anotações'],
'Inquisidor':['Insígnia','Material de investigação'],
'Médico de campanha':['Bolsa de primeiros socorros','Bandagens'],
'Investigador de maldições':['Grimório de notas','Lanterna'],
'Cavaleiro':['Equipamento de montaria','Kit de manutenção'],
'Guardião':['Kit de vigia','Lanterna'],
'Erudito arcano':['Cadernos de estudo','Tinta e pena'],
'Curandeiro itinerante':['Bolsa de primeiros socorros','Ervas']
};
const kitPorCenario={
'Piratas e mares':['Cantil de água','Capa impermeável'],
'Fantasia épica':['Rações de viagem','Tocha ou lanterna'],
'Fantasia sombria':['Lanterna','Manta de viagem'],
'Investigação':['Bloco de pistas','Lanterna'],
'Terror':['Lanterna','Kit de emergência'],
'Ficção científica':['Comunicador do cenário','Identificação']
};
let sugestaoAtributosAplicada=false,kitInicialAplicado=false;
function sugerirEquipamentos(){
 const cenario=$('p-cenario').value, aventura=aventurasFicha.find(a=>String(a.id)===$('p-aventura').value);
 const nome=fichaNarrativa() ? $('p-especialidade').value : $('p-classe').value;
 const base=fichaNarrativa()?kitsPorPapel[nome]:kitsDnd[nome];
 if(!cenario || !base)return null;
 const itens=[...base,...(kitPorCenario[cenario]||[])];
 const local=aventura?.conteudo?.locais?.[0];
 if(typeof local==='string' && local.trim())itens.push('Anotações sobre '+local.trim().slice(0,70));
 return {itens:[...new Set(itens)],descricao:nome+' • '+cenario+(aventura?' • '+(aventura.conteudo?.titulo||'aventura'):'')};
}
function exigirPersonagemSalvo(){
  if(fichaAbertaId)return true;
  const mensagem='Selecione um personagem existente ou crie e salve uma ficha antes de modificar o inventário.';
  aviso(mensagem);
  if($('p-inventario-aviso')){
    $('p-inventario-aviso').hidden=false;
    $('p-inventario-aviso').textContent=mensagem;
  }
  return false;
}
function atualizarKit(){
 const kit=sugerirEquipamentos();
 const botao=$('p-gerar-kit');
 botao.disabled=kitInicialAplicado||!fichaAbertaId||!kit;
 botao.textContent=kitInicialAplicado?'✓ Equipamentos adicionados':'✦ Sugerir kit inicial';
 botao.classList.toggle('mesa-sugestao-aplicada',kitInicialAplicado);
 $('p-kit-origem').textContent=kitInicialAplicado?'Kit inicial adicionado a esta ficha. Você pode editar os itens manualmente. Salve a ficha para guardar as alterações.':!fichaAbertaId
 ? 'Selecione um personagem existente ou crie e salve uma ficha para editar o inventário.'
 : kit ? 'Sugestão para '+kit.descricao+'. Revise os itens com o mestre.'
 : 'Selecione cenário e classe ou especialidade para sugerir equipamentos.';
 if($('p-inventario-aviso'))$('p-inventario-aviso').hidden=Boolean(fichaAbertaId);
}

let aventurasFicha = [];
function definirOpcoes(select, valores, vazio) {
  select.replaceChildren(new Option(vazio,''));
  for (const valor of valores) select.appendChild(new Option(valor,valor));
}
contextosDnd['D&D clássico']=contextosDnd['Fantasia épica'];
definirOpcoes($('p-cenario'),['D&D clássico',...Object.keys(contextosDnd).filter(x=>x!=='D&D clássico')],'Escolha um cenário');$('p-cenario').value='D&D clássico';
function atualizarContextoDnd() {
  const contexto=contextosDnd[$('p-cenario').value];
  const atual=$('p-especialidade').value;
  definirOpcoes($('p-especialidade'),contexto?.papeis||[],'Escolha a especialidade');
  if (contexto?.papeis.includes(atual)) $('p-especialidade').value=atual;
  atualizarRecomendacaoNarrativa();
}
// Fantasia usa as classes e atributos D&D 2024. Outros gêneros usam só papel narrativo.
const generosNarrativos = new Set(['Piratas e mares','Investigação','Terror','Ficção científica']);
const fichaNarrativa = () => generosNarrativos.has($('p-cenario').value);
function atualizarModoFicha() {
  const narrativa=fichaNarrativa();
  const fantasia=['Fantasia épica','Fantasia sombria','D&D clássico'].includes($('p-cenario').value);
  for(const campo of document.querySelectorAll('.campo-dnd')) campo.hidden=!fantasia;
  $('p-regras-dnd').hidden=!fantasia;
  $('p-perfil-narrativo').hidden=!narrativa;
  $('p-dnd-ressalva').hidden=!fantasia;
  $('campo-especialidade').hidden=!narrativa;
  $('p-selecione-cenario').hidden=Boolean(fantasia||narrativa);
  $('campo-funcao').hidden=true;
  if(narrativa) {
    $('p-classe').value='';
    $('p-nivel').value=1;
    $('p-especie').value='';
    $('p-antecedente').value='';
  }
  atualizarSugestaoClasse();
  atualizarPontosDnd();
  atualizarKit();
}
function atualizarRecomendacaoNarrativa(){
  const contexto=contextosDnd[$('p-cenario').value];
  const especialidade=$('p-especialidade').value;
  const narrativa=fichaNarrativa();
  let texto=contexto?.texto||'Escolha uma aventura ou cenário para definir seu personagem.';
  if(narrativa) texto=especialidade
    ? 'Seu papel na história é '+especialidade+'. '+texto+' Esse papel não impõe uma classe de D&D.'
    : 'Escolha uma especialidade da história. '+texto;
  else if(contexto) texto='Esta aventura usa o caminho D&D 2024. Escolha sua classe acima; não precisa selecionar outra especialidade.';
  $('p-contexto').textContent=texto;
  atualizarKit();
  $('p-aplicar-contexto').hidden=true;
  $('p-aplicar-contexto').disabled=true;
  atualizarModoFicha();
}
$('p-cenario').onchange=atualizarContextoDnd;
$('p-especialidade').onchange=atualizarRecomendacaoNarrativa;
$('p-aventura').onchange=()=>{
  const a=aventurasFicha.find(x=>String(x.id)===$('p-aventura').value);
  if (a && contextosDnd[a.genero]) {
    $('p-cenario').value=a.genero;
    atualizarContextoDnd();
  }
  atualizarKit();
};
async function carregarAventurasDaFicha(){
  const op=$('p-aventura');
  const escolhido=op.value;
  try{
    aventurasFicha=await api('/api/aventuras');
    op.replaceChildren(new Option('Nenhuma aventura vinculada',''));
    for(const a of aventurasFicha) op.appendChild(new Option((a.conteudo?.titulo||a.genero||'Aventura').slice(0,70),String(a.id)));
    if([...op.options].some(o=>o.value===escolhido))op.value=escolhido;
  }catch(e){aventurasFicha=[];op.replaceChildren(new Option('Aventuras indisponíveis',''));}
}


const sons={
 floresta:['Medieval Dream','Frank Schröter','CC BY 4.0','Medieval_Dream_by_Frank_Schr%C3%B6ter.ogg'],
 taverna:['Medieval Story','Frank Schröter','CC BY 4.0','Medieval_Story_by_Frank_Schr%C3%B6ter.ogg'],
 jornada:['Chominciamento de Gioia','Ririkuku','CC BY-SA 4.0','Chominciamento_de_Gioia1.ogg'],
 misterio:['Snowdrop','Kevin MacLeod','CC BY 3.0 US','MacLeod%2C_Kevin_-_Snowdrop.ogg'],
 epico:['Firesong','Kevin MacLeod','CC BY 3.0 US','Firesong_%28MacLeod%2C_Kevin%29_%28ISRC_USUAN1100598%29.oga'],
 tensao:['Dark Times','Kevin MacLeod','CC BY 3.0','Dark_Times_%28ISRC_USUAN1100747%29.mp3'],
 terror:['Unseen Presence','Kevin MacLeod','CC BY 4.0','Spc_X2x_%28Unseen_Presence%29_by_Kevin_MacLeod.ogg'],
 futuro:['1984','Frank Schroeter','CC BY 4.0','1984_by_Frank_Schroeter.ogg'],
 frieren:['Frieren · trilha escolhida','YouTube','Player oficial','2E_qlyy5N-I','YouTube'],
 piratas:["He's a Pirate",'Klaus Badelt','Piratas do Caribe','BuYf0taXoNw','YouTube'],
 harrypotter:["Hedwig’s Theme",'John Williams','Harry Potter','wtHra9tFISY','YouTube'],
 starwars:['Main Title','John Williams','Star Wars: Uma Nova Esperança','e9lapdvLSGw','YouTube'],
 senhoraneis:['Concerning Hobbits','Howard Shore','O Senhor dos Anéis','CL_3mlOPnGI','YouTube'],
 got:['Main Title','Ramin Djawadi','Game of Thrones','eCemS3f-LDU','YouTube']
};
// A faixa global continua tocando ao navegar entre as telas, sem autoplay.
const musicaGlobal=new Audio();musicaGlobal.loop=true;musicaGlobal.preload='none';
const musicaUrl=v=>'https://commons.wikimedia.org/wiki/Special:Redirect/file/'+v[3];
const musicaFonteUrl=v=>'https://commons.wikimedia.org/wiki/File:'+v[3];
const musicaSelecionada=$('musica-faixa');
const musicaFaixaExterna=faixa=>faixa?.[4]==='YouTube';
const musicaNome=faixa=>musicaFaixaExterna(faixa)&&faixa[1]!=='YouTube'?faixa[2]+' · '+faixa[0]:faixa[0]+' · '+faixa[1];
const musicaGrupoLivre=el('optgroup'),musicaGrupoCinema=el('optgroup');
musicaGrupoLivre.label='Música ambiente · licenças abertas';
musicaGrupoCinema.label='Filmes, séries e anime · YouTube';
for(const [id,faixa] of Object.entries(sons))(musicaFaixaExterna(faixa)?musicaGrupoCinema:musicaGrupoLivre).append(new Option(musicaNome(faixa),id));
musicaSelecionada.append(musicaGrupoLivre,musicaGrupoCinema);
try{const escolhida=localStorage.getItem('mesa-faixa-preferida');if(escolhida&&Object.hasOwn(sons,escolhida))musicaSelecionada.value=escolhida;}catch{}
const musicaStatus=$('musica-estado'),musicaBotao=$('musica-tocar'),musicaVideo=$('musica-video'),musicaMini=$('musica-mini');
const musicaControleVolume=$('musica-volume'),musicaMiniVolume=$('musica-mini-volume'),musicaMiniStatus=$('musica-mini-status');
let musicaCompacto=false;
const musicaTelaLarga=matchMedia('(min-width:1100px)'),musicaMain=musicaMini.closest('main');
try{const v=localStorage.getItem('mesa-volume-musica');if(v!==null&&/^\d{1,3}$/.test(v)&&Number(v)<=100)musicaControleVolume.value=v;}catch{}
musicaMiniVolume.value=musicaControleVolume.value;
function mesaSubirConteudo(){
 window.scrollTo({top:0,left:0,behavior:'instant'});
 if(musicaMain.scrollTop)musicaMain.scrollTop=0;
}
function musicaReservarArea(){
 if(musicaMini.hidden)return;
 document.body.style.setProperty('--mesa-dock-altura',Math.ceil(musicaMini.getBoundingClientRect().height)+'px');
}
function musicaAtualizarMini(){
 const youtube=!musicaVideo.hidden,ativo=youtube||!musicaGlobal.paused;
 const fora=mesaTelaVisivel!=='musica',mini=fora||musicaCompacto;
 const anterior=document.body.dataset.mesaDockMusica;
 const dock=!ativo||!mini?'':youtube&&musicaTelaLarga.matches?'lateral':'inferior';
 const posicao=anterior==='inferior'?musicaMain.scrollTop:window.scrollY;
 musicaMini.hidden=!ativo;
 musicaMini.dataset.compacto=String(mini);
 musicaMini.classList.toggle('mesa-player-youtube',youtube);
 if(dock)document.body.dataset.mesaDockMusica=dock;else delete document.body.dataset.mesaDockMusica;
 $('musica-mini-tamanho').textContent=fora?'Abrir Música':musicaCompacto?'Ampliar':'Minimizar';
 const faixa=sons[musicaSelecionada.value];
 $('musica-mini-nome').textContent=musicaNome(faixa);
 const fonte=$('musica-mini-fonte');fonte.hidden=!youtube;if(youtube)fonte.href='https://www.youtube.com/watch?v='+faixa[3];
 musicaReservarArea();
 if(anterior!==dock){
  if(dock==='inferior'){window.scrollTo(0,0);musicaMain.scrollTop=posicao;}
  else if(anterior==='inferior'){musicaMain.scrollTop=0;window.scrollTo(0,posicao);}
 }
}
if(typeof ResizeObserver==='function')new ResizeObserver(musicaReservarArea).observe(musicaMini);
musicaTelaLarga.addEventListener('change',musicaAtualizarMini);
$('musica-mini-fonte').onclick=()=>{musicaParar();musicaStatus.textContent='Player do Mesa fechado. Continue no YouTube.';};
$('musica-mini-tamanho').onclick=()=>{
 if(mesaTelaVisivel!=='musica'){musicaCompacto=false;navegarMesa('musica');}
 else{musicaCompacto=!musicaCompacto;musicaAtualizarMini();}
};
$('musica-mini-fechar').onclick=()=>{
 musicaParar();musicaStatus.textContent='Reprodução encerrada.';
 if(mesaTelaVisivel==='musica')musicaBotao.focus({preventScroll:true});
};
function musicaFecharVideo(){
 mesaPlayerYouTube.fechar();
 musicaVideo.replaceChildren();
 musicaVideo.hidden=true;
 musicaCompacto=false;
 musicaMiniStatus.hidden=true;
 musicaAtualizarMini();
}
function musicaEYouTube(){return musicaFaixaExterna(sons[musicaSelecionada.value]);}
function musicaMostrarYouTube(){
 musicaFecharVideo();
 const faixa=sons[musicaSelecionada.value];
 // YouTube opera o reprodutor e as permissões da própria música; nenhum
 // arquivo com direitos de terceiros é baixado ou republicado pelo Mesa.
 const frame=document.createElement('iframe');
 const params=new URLSearchParams({rel:'0',playsinline:'1',enablejsapi:'1',origin:location.origin});
 frame.src='https://www.youtube-nocookie.com/embed/'+faixa[3]+'?'+params;
 frame.id='mesa-musica-youtube-iframe';
 frame.title=musicaNome(faixa)+' · reprodutor do YouTube';
 frame.allow='encrypted-media; picture-in-picture';
 frame.referrerPolicy='strict-origin-when-cross-origin';
 frame.setAttribute('allowfullscreen','');
 musicaVideo.appendChild(frame);musicaVideo.hidden=false;
 musicaMiniStatus.hidden=true;musicaAtualizarMini();
 mesaPlayerYouTube.vincular(frame,Number(musicaControleVolume.value),{
  falhou:msg=>{musicaMiniStatus.textContent=msg;musicaMiniStatus.hidden=false;},
  tocando:ativo=>$('musica-indicador').classList.toggle('tocando',ativo)
 });
 musicaBotao.textContent='■ Fechar player do YouTube';
 musicaStatus.textContent='Toque em reproduzir no vídeo. Minimizar separa o vídeo da leitura. Para fechar o vídeo no Mesa e continuar fora dele, use Abrir no YouTube.';
}
function musicaAtualizarFonte(){
 const v=sons[musicaSelecionada.value];
 $('musica-fonte').href=musicaEYouTube()?'https://www.youtube.com/watch?v='+v[3]:musicaFonteUrl(v);
 $('musica-fonte').textContent=musicaEYouTube()?'Abrir no YouTube ↗'+(v[1]!=='YouTube'?' · '+v[1]:''):'Fonte e licença: '+v[1]+' · '+v[2]+' ↗';
 if(musicaVideo.hidden&&musicaGlobal.paused)musicaBotao.textContent=musicaEYouTube()?'▶ Abrir player do YouTube':'▶ Tocar música';
 musicaControleVolume.title=musicaEYouTube()?'Volume do YouTube. Se o celular não aplicar, use os botões de volume do aparelho.':'Volume da música';
}
function musicaParar(){
 musicaGlobal.pause();musicaFecharVideo();musicaBotao.textContent=musicaEYouTube()?'▶ Abrir player do YouTube':'▶ Tocar música';
 $('musica-indicador').classList.remove('tocando');
}
musicaGlobal.onended=musicaParar;
$('musica-fechar').onclick=()=>navegarMesa(mesaAntesDaMusica);
musicaSelecionada.onchange=()=>{
 musicaParar();musicaGlobal.removeAttribute('src');musicaGlobal.load();
 musicaAtualizarFonte();musicaStatus.textContent=musicaEYouTube()?'Faixa do YouTube selecionada. Abra o player ou use o link abaixo.':'Faixa selecionada. Toque em Reproduzir.';
 try{localStorage.setItem('mesa-faixa-preferida',musicaSelecionada.value);}catch{}
};
function musicaMudarVolume(valor){
 musicaControleVolume.value=valor;musicaMiniVolume.value=valor;
 musicaGlobal.volume=Number(valor)/100;
 mesaPlayerYouTube.volume(Number(valor));
 try{localStorage.setItem('mesa-volume-musica',String(valor));}catch{}
}
musicaControleVolume.oninput=ev=>musicaMudarVolume(ev.target.value);
musicaMiniVolume.oninput=ev=>musicaMudarVolume(ev.target.value);
musicaBotao.onclick=async()=>{
 if(musicaEYouTube()){
  if(!musicaVideo.hidden){musicaParar();musicaStatus.textContent='Player do YouTube fechado.';return;}
  pararJornada();musicaGlobal.pause();musicaMostrarYouTube();return;
 }
 if(!musicaGlobal.paused){musicaParar();musicaStatus.textContent='Música pausada.';return;}
 // Não permite duas músicas simultâneas entre o player global e os cards da história.
 pararJornada();
 const faixa=sons[musicaSelecionada.value];
 if(!musicaGlobal.getAttribute('src'))musicaGlobal.src=musicaUrl(faixa);
 musicaGlobal.volume=Number($('musica-volume').value)/100;
 musicaBotao.disabled=true;musicaStatus.textContent='Carregando '+faixa[0]+'...';
 try{
  await musicaGlobal.play();
  musicaAtualizarMini();
  musicaBotao.textContent='❚❚ Pausar música';
  musicaStatus.textContent='Tocando '+faixa[0]+'. A música continua ao trocar de tela.';
  $('musica-indicador').classList.add('tocando');
 }catch{
  musicaParar();musicaStatus.textContent='Não foi possível tocar esta gravação. Use o link da fonte para ouvi-la.';
 }finally{musicaBotao.disabled=false;}
};
musicaAtualizarFonte();
// O botão Voltar e o menu controlam a página de música; Escape permanece reservado aos painéis.
const audioJornada=new Audio();audioJornada.loop=true;let tocadorJornada=null;
function pararJornada(){audioJornada.pause();audioJornada.removeAttribute('src');if(tocadorJornada){tocadorJornada.b.textContent='▶ Tocar';tocadorJornada.s.textContent='Pausado';}tocadorJornada=null;}
function musicaRecomendada(s){
 const t=String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 return /sci.fi|cyber|espac|space|futur|synth|electronic|tecnolog/.test(t)?'futuro':/terror|horror|eerie|macabr/.test(t)?'terror':/batalh|combat|battle|epic|epic[oa]|orquestr/.test(t)?'epico':/tens|suspense|dark|sombr/.test(t)?'tensao':/mist[eé]r|mystery|investig/.test(t)?'misterio':/tavern|taverna|alegr|folk/.test(t)?'taverna':/forest|florest|calm|relax/.test(t)?'floresta':'jornada';
}
function musicaSugestoes(alvo,sugestao){
 if(!sugestao)return;
 alvo.append(el('p','Sugestão da história: '+sugestao,'jornada-sugestao'));
 const termos=[...String(sugestao).matchAll(/["“]([^"”]{3,120})["”]/g)].map(x=>x[1]).slice(0,3);
 const buscas=termos.length?termos:[String(sugestao).slice(0,180)];
 const links=el('div','','mesa-musica-sugestoes');
 for(const termo of buscas){const a=el('a','Pesquisar: '+termo,'guia-abrir');a.href='https://www.youtube.com/results?search_query='+encodeURIComponent(termo);a.target='_blank';a.rel='noopener noreferrer';links.append(a);}
 alvo.append(links,el('p','Links de pesquisa, não faixas verificadas ou reprodução automática.','suave'));
}
function musicaContextoHistoria(titulo,sugestao){
 const box=$('musica-historia-contexto');box.replaceChildren();box.hidden=!String(sugestao||'').trim();if(box.hidden)return;
 box.append(el('h2','Trilha de '+(titulo||'sua história')));musicaSugestoes(box,sugestao);
 const id=musicaRecomendada(sugestao),b=el('button','Selecionar '+sons[id][0],'principal');b.type='button';b.onclick=()=>{musicaSelecionada.value=id;musicaSelecionada.onchange();};box.append(b,el('p','Faixa licenciada compatível com a atmosfera sugerida.','suave'));
}
function playerDaHistoria(alvo,genero='',tom='',sugestao='',titulo=''){
 const p=el('section','','jornada-player');p.append(el('span','♫ TRILHA DA JORNADA','sobretitulo'),el('h3','Música ambiente'));
 if(sugestao)musicaSugestoes(p,sugestao);
 p.append(el('p','Ouça uma das gravações licenciadas que combinam com o cenário. Não são necessariamente as faixas citadas pela IA.','suave'));
 const linha=el('div','','jornada-controles'),sel=document.createElement('select');sel.setAttribute('aria-label','Música da jornada');
 for(const [id,v] of Object.entries(sons))if(!musicaFaixaExterna(v))sel.add(new Option(v[0]+' · '+v[1],id));
 const texto=(genero+' '+tom+' '+sugestao).toLowerCase();
 sel.value=sugestao?musicaRecomendada(sugestao):'jornada';
 const b=el('button','▶ Tocar','guia-abrir');b.type='button';
 const volume=document.createElement('input');volume.type='range';volume.min=0;volume.max=100;volume.value=30;volume.setAttribute('aria-label','Volume');
 const estado=el('p','Pronto para tocar','suave'),fonte=el('a','','jornada-fonte');fonte.target='_blank';fonte.rel='noopener noreferrer';
 const url=(base,v)=>'https://commons.wikimedia.org/wiki/'+base+v[3];
 const atualiza=()=>{const v=sons[sel.value];fonte.href=url('File:',v);fonte.textContent=v[1]+' · '+v[2]+' · Fonte ↗';};atualiza();
 sel.onchange=()=>{if(tocadorJornada?.b===b)pararJornada();atualiza();};
 volume.oninput=()=>{if(tocadorJornada?.b===b)audioJornada.volume=Number(volume.value)/100;};
 b.onclick=async()=>{
  if(tocadorJornada?.b===b&&!audioJornada.paused){pararJornada();return;}
  musicaParar();pararJornada();const v=sons[sel.value];tocadorJornada={b,s:estado};audioJornada.src=url('Special:Redirect/file/',v);audioJornada.volume=Number(volume.value)/100;b.disabled=true;b.textContent='Carregando...';
  try{await audioJornada.play();b.textContent='❚❚ Pausar';estado.textContent='Tocando '+v[0];}
  catch{pararJornada();estado.textContent='Não foi possível carregar. Abra a fonte para ouvir.';}
  finally{b.disabled=false;}
 };
 linha.append(sel,b,volume);p.append(linha,estado,fonte);if(sugestao){const abrir=el('button','Abrir aba Música','guia-abrir');abrir.type='button';abrir.onclick=()=>{musicaContextoHistoria(titulo,sugestao);navegarMesa('musica');};p.append(abrir);}alvo.append(p);
}
window.addEventListener('pagehide',()=>{pararJornada();musicaParar();});
// ---- Fichas D&D 5e 2024: atributos-base e compra com 27 pontos ----
const atributosDnd = [['for','Força'],['des','Destreza'],['con','Constituição'],['int','Inteligência'],['sab','Sabedoria'],['car','Carisma']];
const custosDnd = {8:0,9:1,10:2,11:3,12:4,13:5,14:7,15:9};
let fichaAbertaId = null;
const pontosDnd = () => atributosDnd.reduce((s,[sigla]) => s + custosDnd[Number($('at-'+sigla).value)],0);
const modDnd = n => Math.floor((n - 10)/2);
// Dados de vida do D&D 5e revisado 2024 (classe única; avanço com valor fixo).
const classesVidaDnd = {
  'Bárbaro':[12,7], 'Guerreiro':[10,6], 'Paladino':[10,6], 'Patrulheiro':[10,6],
  'Bardo':[8,5], 'Clérigo':[8,5], 'Druida':[8,5], 'Monge':[8,5],
  'Ladino':[8,5], 'Bruxo':[8,5], 'Feiticeiro':[6,4], 'Mago':[6,4]
};
// Sugestões não obrigatórias: distribuição padrão da criação 2024 (15,14,13,12,10,8).
// Ordem: Força, Destreza, Constituição, Inteligência, Sabedoria, Carisma.
const sugestoesDnd = {
  'Bárbaro':   {valores:[15,13,14,10,12,8], dica:'Força para ataques e Constituição para resistência. Destreza também ajuda na defesa.'},
  'Bardo':     {valores:[8,14,12,13,10,15], dica:'Carisma melhora a conjuração e habilidades sociais. Destreza é útil para defesa.'},
  'Clérigo':   {valores:[14,8,13,10,15,12], dica:'Sabedoria alimenta suas magias. Força pode ajudar clérigos mais voltados ao combate físico.'},
  'Druida':    {valores:[8,12,14,13,15,10], dica:'Sabedoria impulsiona as magias; Constituição ajuda a suportar danos e a manter concentração.'},
  'Guerreiro': {valores:[15,14,13,8,10,12], dica:'Força favorece uma construção corpo a corpo; guerreiros de arco ou armas de Finesse podem preferir Destreza.'},
  'Monge':     {valores:[12,15,13,10,14,8], dica:'Destreza é central para ataques e defesa; Sabedoria também é importante para várias habilidades de monge.'},
  'Paladino':  {valores:[15,10,13,8,12,14], dica:'Força favorece combate com armas e Carisma sustenta suas habilidades mágicas.'},
  'Patrulheiro':{valores:[12,15,13,8,14,10], dica:'Destreza costuma ajudar nos ataques; Sabedoria apoia conjuração e percepção.'},
  'Ladino':    {valores:[12,15,13,14,10,8], dica:'Destreza facilita ataques com armas adequadas, furtividade e defesa. Inteligência ajuda em perícias investigativas.'},
  'Feiticeiro':{valores:[10,13,14,8,12,15], dica:'Carisma é o atributo mágico principal. Constituição ajuda a resistir e a manter a concentração.'},
  'Bruxo':     {valores:[8,14,13,12,10,15], dica:'Carisma é a principal escolha mágica. Destreza e Constituição contribuem para a sobrevivência.'},
  'Mago':      {valores:[8,12,13,15,14,10], dica:'Inteligência é essencial às magias de mago. Constituição e Destreza ajudam na sobrevivência.'}
};
function atualizarSugestaoClasse() {
  const classe = $('p-classe').value;
  const sugerida = sugestoesDnd[classe];
  const botao=$('p-aplicar-sugestao');
  botao.disabled=sugestaoAtributosAplicada||fichaNarrativa()||!sugerida;
  botao.textContent=sugestaoAtributosAplicada?'✓ Pontos distribuídos':'Aplicar sugestão de 27 pontos';
  botao.classList.toggle('mesa-sugestao-aplicada',sugestaoAtributosAplicada);
  $('p-recomendacao').textContent = sugestaoAtributosAplicada?'Os 27 pontos sugeridos foram distribuídos. Você ainda pode ajustar os atributos manualmente. Salve a ficha para guardar as alterações.':sugerida
    ? sugerida.dica+' A sugestão usa os 27 pontos e ainda não inclui bônus de antecedente. Você pode modificá-la.'
    : 'Escolha uma classe para ver os atributos que vale a pena priorizar.';
}
$('p-aplicar-sugestao').onclick = () => {
  const classe = $('p-classe').value;
  const sugerida = sugestoesDnd[classe];
  if (sugestaoAtributosAplicada || fichaNarrativa() || !sugerida) return;
  const atual = atributosDnd.map(([sigla]) => Number($('at-'+sigla).value));
  if (atual.some((valor,i) => valor !== 8 && valor !== sugerida.valores[i]) &&
      !confirm('Aplicar a sugestão substituirá os atributos atuais. Continuar?')) return;
  atributosDnd.forEach(([sigla],i) => { $('at-'+sigla).value = String(sugerida.valores[i]); });
  sugestaoAtributosAplicada=true;
  atualizarPontosDnd();atualizarSugestaoClasse();
  aviso('Os 27 pontos sugeridos foram distribuídos. Salve a ficha para confirmar.',true);
};
$('p-classe').addEventListener('change', atualizarSugestaoClasse);
function atualizarResumoDnd() {
  window.Mesa5eFicha?.pintar();
  const gastos = pontosDnd();
  $('p-gastos').textContent = gastos + ' / 27';
  const nivel = Number($('p-nivel').value);
  $('p-proficiencia').textContent = Number.isInteger(nivel) && nivel>=1 && nivel<=20
    ? '+' + (2 + Math.floor((nivel-1)/4)) : '—';
  const config = classesVidaDnd[$('p-classe').value];
  const pv = $('p-pv'), dado = $('p-dado-vida'), nota = $('p-pv-nota');
  if (!config || !Number.isInteger(nivel) || nivel<1 || nivel>20) {
    pv.textContent = 'Selecione classe e nível'; dado.textContent='—';
    nota.textContent = 'Escolha uma das classes disponíveis e um nível de 1 a 20.';
    return;
  }
  const [faces,fixo] = config;
  const resumo=window.Mesa5eFicha?.pintar();
  const con = resumo?.atributos.con??Number($('at-con').value);
  const mod = modDnd(con);
  const vidaInicial = Math.max(1,faces+mod);
  const porNivel = Math.max(1,fixo+mod);
  pv.textContent = String(resumo?.pv??vidaInicial + (nivel-1)*porNivel);
  dado.textContent='d'+faces;
  nota.textContent = 'PV: '+vidaInicial+' no nível 1 + '+(nivel-1)+' × '+porNivel+' por nível seguinte. CON '+con+' (modificador '+(mod>=0?'+':'')+mod+'). Inclui bônus de antecedente e espécie registrados; não inclui outros talentos, multiclasses ou rolagens de PV.';
}
$('p-classe').addEventListener('change',atualizarPontosDnd);
$('p-nivel').addEventListener('input',atualizarResumoDnd);
function atualizarPontosDnd() {
  const usados = pontosDnd();
  const restante = 27-usados;
  $('p-pontos').textContent = usados + ' gastos • ' + restante + ' restantes';
  $('p-pontos').classList.toggle('invalido', restante < 0);
  for(const [sigla] of atributosDnd) {
    const valor = Number($('at-'+sigla).value);
    const bonus=window.Mesa5eFicha?.ler().bonus[sigla]||0;const final=valor+bonus;
    $('mod-'+sigla).textContent = (bonus?'Final '+final+' · ':'')+'Mod. '+(modDnd(final)>=0?'+':'')+modDnd(final);
  }
  $('f-personagem').querySelector('button[type="submit"]').disabled = restante < 0 || !$('p-cenario').value || (!fichaNarrativa()&&(!$('p-classe').value||!window.Mesa5eFicha?.valida()));
  atualizarResumoDnd();
}
for (const [sigla,nome] of atributosDnd) {
  const item=el('div','','atributo-item');
  const rotulo=el('label',nome);
  rotulo.htmlFor='at-'+sigla;
  const campo=document.createElement('select');campo.id='at-'+sigla;
  for(let n=8;n<=15;n++){const opt=new Option(n+' • '+custosDnd[n]+' pt'+(custosDnd[n]!==1?'s':''),String(n));campo.appendChild(opt);}
  campo.value='8';campo.onchange=atualizarPontosDnd;
  const modificador=el('span','Mod. -1','atributo-mod');modificador.id='mod-'+sigla;
  item.append(rotulo,campo,modificador);$('p-atributos').appendChild(item);
}
// Avatares ficam em um bucket privado. Somente a própria conta pode carregá-los.
let avatarObjectUrl=null,avatarEnviando=false,avatarVersao=0;
function fecharAvatarAmpliado(){const d=$('p-avatar-dialog');if(d?.open)d.close();$('p-avatar-grande')?.removeAttribute('src');}
$('p-avatar-ampliar').onclick=()=>{const img=$('p-avatar-img');if(img.hidden||!avatarObjectUrl||!eu.logado||mesaTelaVisivel!=='personagens')return;$('p-avatar-grande').src=avatarObjectUrl;$('p-avatar-dialog').showModal();};
$('p-avatar-fechar').onclick=fecharAvatarAmpliado;$('p-avatar-dialog').addEventListener('close',()=>$('p-avatar-grande').removeAttribute('src'));$('p-avatar-dialog').addEventListener('click',e=>{if(e.target===$('p-avatar-dialog'))fecharAvatarAmpliado();});
let retratoIAArquivo=null,retratoIAUrl=null,retratoIAOcupado=false,retratoIAToken=0,retratoIASessao=null,retratoIAAtivo=false,retratoIAMotivo=null;
function retratoIALimpar(){
 retratoIAToken++;retratoIAOcupado=false;retratoIAArquivo=null;
 if(retratoIAUrl)URL.revokeObjectURL(retratoIAUrl);
 retratoIAUrl=null;
 $('p-avatar-ia').open=false;
 $('p-avatar-ia-img').removeAttribute('src');
 $('p-avatar-ia-preview').hidden=true;
 $('p-avatar-ia-descricao').value='';
 $('p-avatar-ia-estilo').value='ilustrado';
 $('p-avatar-ia-estado').textContent='';
}
async function retratoIAAtualizar(){
 const c=$('p-avatar-ia'),campos=$('p-avatar-ia-campos'),s=eu.perfilSessao;
 c.hidden=eu.papel!=='admin';
 if(c.hidden){campos.hidden=true;return;}
 if(retratoIASessao!==s){
  retratoIASessao=s;retratoIAAtivo=false;retratoIAMotivo=null;
  campos.hidden=true;$('p-avatar-ia-estado').textContent='Verificando disponibilidade…';
  try{
   const r=await api('/api/avatar-ia/status');
   if(eu.perfilSessao!==s)return;
   retratoIAAtivo=r?.habilitado===true;retratoIAMotivo=r?.motivo??null;
  }catch{retratoIASessao=null;if(eu.perfilSessao===s)$('p-avatar-ia-estado').textContent='Não foi possível verificar a geração de retratos.';return;}
 }
 if(retratoIAOcupado||retratoIAArquivo)return;
 campos.hidden=!retratoIAAtivo||!fichaAbertaId;
 $('p-avatar-ia-gerar').disabled=avatarEnviando;
 $('p-avatar-ia-estado').textContent=!retratoIAAtivo?(retratoIAMotivo==='saldo_insuficiente'?'Sem créditos para gerar retratos na Vercel. Nenhuma tentativa foi usada nesta verificação. O envio manual continua disponível.':retratoIAMotivo==='consulta_indisponivel'?'Não foi possível verificar o serviço de retratos. Atualize a página ou envie uma imagem manualmente.':'Geração de retratos ainda não ativada. O envio manual continua disponível.'):!fichaAbertaId?'Salve a ficha antes de gerar uma prévia.':'Piloto de até dois retratos por dia.';
}
$('p-avatar-ia-gerar').onclick=async()=>{
 if(!retratoIAAtivo||!fichaAbertaId||retratoIAOcupado||avatarEnviando)return;
 const descricao=$('p-avatar-ia-descricao').value.trim(),estilo=$('p-avatar-ia-estilo').value,id=fichaAbertaId,token=++retratoIAToken;
 const estado=$('p-avatar-ia-estado'),btn=$('p-avatar-ia-gerar');
 if(!descricao){estado.textContent='Descreva a aparência do personagem.';$('p-avatar-ia-descricao').focus();return;}
 if(retratoIAUrl)URL.revokeObjectURL(retratoIAUrl);
 retratoIAArquivo=null;retratoIAUrl=null;$('p-avatar-ia-img').removeAttribute('src');$('p-avatar-ia-preview').hidden=true;
 retratoIAOcupado=true;btn.disabled=true;estado.textContent='Gerando prévia. Seu retrato salvo não será alterado…';
 try{
  const r=await api('/api/personagens/'+id+'/avatar/gerar','POST',{descricao,estilo});
  if(retratoIAToken!==token||String(fichaAbertaId)!==String(id)||mesaTelaVisivel!=='personagens')return;
  if(typeof r.imagem!=='string'||r.imagem.length>524288)throw Error('O serviço não entregou um retrato válido.');
  retratoIAArquivo=new File([Uint8Array.from(atob(r.imagem),c=>c.charCodeAt(0))],'retrato-ia.webp',{type:'image/webp'});
  retratoIAUrl=URL.createObjectURL(retratoIAArquivo);
  $('p-avatar-ia-img').src=retratoIAUrl;$('p-avatar-ia-preview').hidden=false;
  estado.textContent='Prévia pronta. Use ou descarte antes de substituir o retrato salvo.';
 }catch(e){if(retratoIAToken===token)estado.textContent=e.message;}
 finally{if(retratoIAToken===token){retratoIAOcupado=false;btn.disabled=false;}}
};
$('p-avatar-ia-usar').onclick=async()=>{
 if(!retratoIAArquivo||!fichaAbertaId||retratoIAOcupado||avatarEnviando)return;
 const id=fichaAbertaId,token=retratoIAToken,estado=$('p-avatar-ia-estado'),fotoAnterior=avatarPendente,arquivo=retratoIAArquivo;
 $('p-avatar-ia-usar').disabled=true;$('p-avatar-ia-descartar').disabled=true;$('p-avatar-ia-gerar').disabled=true;
 try{
  const salvo=await enviarAvatar(arquivo,id);
  if(salvo&&String(fichaAbertaId)===String(id))retratoIAAtualizar();
  else if(retratoIAToken===token){
   if(avatarPendente===arquivo){avatarPendente=fotoAnterior;$('p-avatar-tentar').hidden=!avatarPendente;}
   estado.textContent='Não foi possível salvar a prévia. Tente usar novamente.';
  }
 }finally{
  $('p-avatar-ia-usar').disabled=false;$('p-avatar-ia-descartar').disabled=false;$('p-avatar-ia-gerar').disabled=false;
 }
};
$('p-avatar-ia-descartar').onclick=()=>{retratoIALimpar();retratoIAAtualizar();};
function limparPreviewAvatar(){
  retratoIALimpar();
  fecharAvatarAmpliado();$('p-avatar-ampliar').disabled=true;
  avatarVersao++;
  if(avatarObjectUrl)URL.revokeObjectURL(avatarObjectUrl);
  avatarObjectUrl=null;
  $('p-avatar-img').removeAttribute('src');
  $('p-avatar-img').hidden=true;
  $('p-avatar-vazio').hidden=false;
  $('p-avatar-remover').hidden=true;
}
let avatarPendente=null;
function atualizarEstadoAvatar(){
  const salvo=Boolean(fichaAbertaId);
  retratoIAAtualizar();
  $('p-avatar-file').disabled=avatarEnviando;$('p-avatar-escolher').disabled=avatarEnviando;
  $('p-avatar-tentar').hidden=!avatarPendente||!salvo||avatarEnviando;
  if(avatarPendente&&!salvo){
    $('p-avatar-info').textContent='Foto selecionada: '+avatarPendente.name+'. Clique em Salvar ficha ao final do formulário; o retrato será enviado automaticamente.';
    return;
  }
  $('p-avatar-info').textContent=salvo
    ? 'Escolha uma foto para esta ficha. O retrato fica privado na sua conta.'
    : 'Você pode escolher uma foto agora. Salve a ficha para enviar o retrato automaticamente.';
}
async function carregarAvatar(){
  limparPreviewAvatar();
  atualizarEstadoAvatar();
  if(!fichaAbertaId)return;
  const id=fichaAbertaId,versao=avatarVersao;
  try{
    const response=await fetch(API_BASE_URL+'/api/personagens/'+id+'/avatar',{credentials:'include',cache:'no-store'});
    if(response.status===404)return;
    if(!response.ok){const dados=await response.json().catch(()=>({}));throw new Error(dados.erro||'Não foi possível carregar o retrato salvo.');}
    const blob=await response.blob();
    if(String(fichaAbertaId)!==String(id)||versao!==avatarVersao)return;
    avatarObjectUrl=URL.createObjectURL(blob);
    $('p-avatar-img').src=avatarObjectUrl;
    $('p-avatar-img').hidden=false;$('p-avatar-ampliar').disabled=false;
    $('p-avatar-vazio').hidden=true;
    $('p-avatar-remover').hidden=false;
  }catch(e){
    if(String(fichaAbertaId)===String(id)&&versao===avatarVersao)$('p-avatar-info').textContent=e.message||'Não foi possível carregar a foto. Tente novamente.';
  }
}
async function prepararWebpAvatar(arquivo){
  const extensao=arquivo.name?.toLowerCase()||'';
  if(!arquivo.type.startsWith('image/')&&!/\.(jpg|jpeg|png|webp|heic|heif)$/.test(extensao))
    throw new Error('Escolha uma foto válida (JPG, PNG, WebP ou foto do celular).');
  if(arquivo.size>8*1024*1024)throw new Error('A foto tem mais de 8 MB. Escolha uma imagem menor.');
  const url=URL.createObjectURL(arquivo);
  try{
    const foto=new Image();
    try{await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Tempo de leitura excedido')),12000);foto.onload=()=>{clearTimeout(timer);resolve();};foto.onerror=()=>{clearTimeout(timer);reject(Error('Formato incompatível'));};foto.src=url;});}catch{throw new Error('Este formato não pôde ser aberto. No celular, salve a foto como JPG ou PNG e tente novamente.');}
    if(foto.width<32||foto.height<32)throw new Error('Imagem pequena demais.');
    const canvas=document.createElement('canvas');
    const ctx=canvas.getContext('2d');
    if(!ctx)throw new Error('Seu navegador não suporta o processamento desta imagem.');
    const recorte=Math.min(foto.width,foto.height);
    // Dimensões e qualidade adaptáveis, para caber no limite do bucket mesmo com fotos complexas.
    for(const tamanho of [400,320,256,192]){
      canvas.width=tamanho;canvas.height=tamanho;
      ctx.drawImage(foto,(foto.width-recorte)/2,(foto.height-recorte)/2,recorte,recorte,0,0,tamanho,tamanho);
      for(const qualidade of [.82,.67,.5]){
        const resultado=canvas.toDataURL('image/webp',qualidade);
        if(!resultado.startsWith('data:image/webp;base64,'))throw new Error('Seu navegador não conseguiu converter a foto para WebP.');
        const base64=resultado.slice('data:image/webp;base64,'.length);
        if(base64.length<=510000)return base64;
      }
    }
    throw new Error('Esta foto continua grande demais depois da otimização. Experimente uma imagem menor.');
  }finally{URL.revokeObjectURL(url);}
}
async function enviarAvatar(arquivo,id){
  if(avatarEnviando)return false;
  const campo=$('p-avatar-file');avatarEnviando=true;avatarPendente=arquivo;
  campo.disabled=true;$('p-avatar-escolher').disabled=true;$('p-avatar-tentar').hidden=true;
  $('p-avatar-info').textContent='Otimizando a foto e enviando...';
  try{
    const imagem=await prepararWebpAvatar(arquivo);
    if(String(fichaAbertaId)!==String(id))throw new Error('A ficha selecionada mudou. Abra o personagem e tente novamente.');
    await api('/api/personagens/'+id+'/avatar','POST',{imagem});
    if(String(fichaAbertaId)!==String(id))return true;
    avatarPendente=null;
    limparPreviewAvatar();
    avatarObjectUrl=URL.createObjectURL(new Blob([Uint8Array.from(atob(imagem),c=>c.charCodeAt(0))],{type:'image/webp'}));
    $('p-avatar-img').src=avatarObjectUrl;$('p-avatar-img').hidden=false;$('p-avatar-ampliar').disabled=false;$('p-avatar-vazio').hidden=true;$('p-avatar-remover').hidden=false;
    aviso('Retrato salvo com sucesso!',true);
    $('p-avatar-info').textContent='Retrato salvo! Você pode trocar a foto quando quiser.';
    return true;
  }catch(e){
    if(String(fichaAbertaId)===String(id)){$('p-avatar-info').textContent='Falha no envio: '+e.message;avatarPendente=arquivo;}
    aviso(e.message);return false;
  }finally{
    avatarEnviando=false;campo.value='';campo.disabled=false;$('p-avatar-escolher').disabled=false;
    $('p-avatar-tentar').hidden=!avatarPendente||!fichaAbertaId;
  }
}
$('p-avatar-escolher').onclick=()=>{if(!avatarEnviando){$('p-avatar-file').value='';$('p-avatar-file').click();}};
$('p-avatar-tentar').onclick=()=>{if(avatarPendente&&fichaAbertaId)enviarAvatar(avatarPendente,fichaAbertaId);};
$('p-avatar-file').onchange=async()=>{
  const arquivo=$('p-avatar-file').files?.[0];
  if(!arquivo||avatarEnviando)return;
  avatarPendente=arquivo;
  if(!fichaAbertaId){
    limparPreviewAvatar();
    avatarObjectUrl=URL.createObjectURL(arquivo);
    $('p-avatar-img').src=avatarObjectUrl;$('p-avatar-img').hidden=false;$('p-avatar-ampliar').disabled=false;$('p-avatar-vazio').hidden=true;
    atualizarEstadoAvatar();return;
  }
  await enviarAvatar(arquivo,fichaAbertaId);
};
$('p-avatar-remover').onclick=async()=>{
  if(avatarEnviando||!fichaAbertaId||!confirm('Remover o retrato desta personagem?'))return;
  try{
    await api('/api/personagens/'+fichaAbertaId+'/avatar','DELETE');
    avatarPendente=null;
    limparPreviewAvatar();
    atualizarEstadoAvatar();
    aviso('Retrato removido.',true);
  }catch(e){$('p-avatar-info').textContent='Não foi possível remover o retrato: '+e.message;aviso(e.message);}
};
// ---- Ficha em abas: preserva os campos e a compatibilidade com fichas antigas ----
const secoesFicha=['identidade','atributos','inventario','habilidades','historia'];
function abrirAbaFicha(nome){
  if(!secoesFicha.includes(nome))return;
  estadoNavegacao.gravar('aba-ficha',nome);
  for(const secao of secoesFicha){
    const ativo=secao===nome;
    $('painel-'+secao).hidden=!ativo;
    const botao=$('aba-'+secao);
    botao.classList.toggle('ativa',ativo);
    botao.setAttribute('aria-selected',String(ativo));
    botao.tabIndex=ativo?0:-1;
  }
}
for(const nome of secoesFicha){
  $('aba-'+nome).onclick=()=>abrirAbaFicha(nome);
  $('aba-'+nome).onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
    e.preventDefault();
    let pos=secoesFicha.indexOf(nome);
    if(e.key==='ArrowLeft')pos=(pos+secoesFicha.length-1)%secoesFicha.length;
    if(e.key==='ArrowRight')pos=(pos+1)%secoesFicha.length;
    if(e.key==='Home')pos=0;
    if(e.key==='End')pos=secoesFicha.length-1;
    abrirAbaFicha(secoesFicha[pos]);$('aba-'+secoesFicha[pos]).focus();
  };
}
const formularioFicha=$('f-personagem');
function moverPara(secao,elemento){if(elemento)$('painel-'+secao).appendChild(elemento);}
moverPara('identidade',formularioFicha.querySelector('.avatar-painel'));
moverPara('identidade',formularioFicha.querySelector('.cenario-ficha'));
moverPara('identidade',$('p-nome').closest('.grade'));
moverPara('atributos',$('p-regras-dnd'));
moverPara('atributos',$('p-perfil-narrativo'));
moverPara('atributos',$('p-dnd-ressalva'));
moverPara('inventario',formularioFicha.querySelector('.equipamento-ficha'));
moverPara('habilidades',$('p-habilidades-secao'));
moverPara('historia',$('p-evolucao-secao'));
moverPara('historia',formularioFicha.querySelector('label[for="p-notas"]'));
moverPara('historia',$('p-notas'));
formularioFicha.noValidate=true; // As abas ocultas têm campos; a validação será feita na tela correta.
abrirAbaFicha('identidade');

// O guia aponta para os campos do editor existente; nunca os preenche ou apaga.
let guiaFichaPasso=0;
const guiaFichaEtapas=[
 {titulo:'1 de 5 · Escolha o cenário',texto:'Em Tipo de história, escolha o mundo da sua aventura. Fantasia usa a ficha de D&D; os outros cenários usam um perfil narrativo.',aba:'identidade',campo:'p-cenario'},
 {titulo:'2 de 5 · Dê vida à personagem',texto:'Escolha um nome. Em fantasia, escolha também uma classe; nos outros cenários, escolha uma especialidade.',aba:'identidade',campo:'p-nome'},
 {titulo:'3 de 5 · Veja os atributos',texto:'Em fantasia, você pode usar a distribuição sugerida para sua classe ou ajustar os valores. Nas fichas narrativas, leia a explicação da aba.',aba:'atributos',campo:'atributos'},
 {titulo:'4 de 5 · Conte sua história',texto:'Se quiser, escreva um objetivo, uma lembrança ou um detalhe sobre sua personagem. Essa parte é opcional.',aba:'historia',campo:'p-notas'},
 {titulo:'5 de 5 · Revise e salve',texto:'Confira as escolhas. Depois selecione Salvar ficha; você poderá editar a personagem mais tarde.',aba:'identidade',campo:'salvar'}
];
function guiaFichaMostrar(){
 const etapa=guiaFichaEtapas[guiaFichaPasso];
 $('ficha-guia-passo').textContent=etapa.titulo;$('ficha-guia-texto').textContent=etapa.texto;$('ficha-guia-status').textContent='';
 $('ficha-guia-anterior').disabled=guiaFichaPasso===0;
 $('ficha-guia-proximo').textContent=guiaFichaPasso===guiaFichaEtapas.length-1?'Concluir guia':'Próximo';
 $('ficha-guia-campo').textContent=etapa.campo==='salvar'?'Ir para Salvar ficha':'Ir para esta parte da ficha';
 abrirAbaFicha(etapa.aba);
}
function guiaFichaAbrir(){guiaFichaPasso=0;$('ficha-guia').hidden=false;$('ficha-guia-abrir').setAttribute('aria-expanded','true');guiaFichaMostrar();}
function guiaFichaFechar(){$('ficha-guia').hidden=true;$('ficha-guia-abrir').setAttribute('aria-expanded','false');}
$('ficha-guia-abrir').onclick=guiaFichaAbrir;
$('ficha-guia-fechar').onclick=guiaFichaFechar;
$('ficha-guia-anterior').onclick=()=>{if(guiaFichaPasso>0){guiaFichaPasso--;guiaFichaMostrar();}};
$('ficha-guia-campo').onclick=()=>{
 const etapa=guiaFichaEtapas[guiaFichaPasso];abrirAbaFicha(etapa.aba);
 const campo=etapa.campo==='salvar'?formularioFicha.querySelector('button[type="submit"]'):etapa.campo==='atributos'?(fichaNarrativa()?$('aba-atributos'):$('p-aplicar-sugestao')):$(etapa.campo);
 if(campo&&!campo.disabled)campo.focus();else $('aba-'+etapa.aba).focus();
};
$('ficha-guia-proximo').onclick=()=>{
 if(guiaFichaPasso===0&&!$('p-cenario').value){$('ficha-guia-status').textContent='Escolha o tipo de história para continuar.';return;}
 if(guiaFichaPasso===1&&(!$('p-nome').value.trim()||(fichaNarrativa()?!$('p-especialidade').value:!$('p-classe').value))){$('ficha-guia-status').textContent='Preencha o nome e escolha uma classe ou especialidade para continuar.';return;}
 if(guiaFichaPasso===guiaFichaEtapas.length-1){guiaFichaFechar();formularioFicha.querySelector('button[type="submit"]').focus();return;}
 guiaFichaPasso++;guiaFichaMostrar();
};

// --- Inventário persistente e editável ---
const categoriasInventario=['Arma','Armadura','Consumível','Ferramenta','Exploração','Outros'];
let inventarioFicha=[],habilidadesFicha=[],evolucaoFicha=[];
const textoLimitado=(valor,max)=>typeof valor==='string'?valor.trim().slice(0,max):'';
function normalizarInventario(dados){
  if(Array.isArray(dados.inventario))
    return dados.inventario.slice(0,32).filter(x=>x&&typeof x.nome==='string').map(x=>({
      nome:textoLimitado(x.nome,80),
      tipo:categoriasInventario.includes(x.tipo)?x.tipo:'Outros',
      quantidade:Math.max(1,Math.min(99,Math.round(Number(x.quantidade)||1))),
      equipado:Boolean(x.equipado),
      descricao:textoLimitado(x.descricao,120)
    })).filter(x=>x.nome);
  return String(dados.equipamentos||'').split('\n').map(x=>x.trim()).filter(Boolean).slice(0,32)
    .map(nome=>({nome:nome.slice(0,80),tipo:'Outros',quantidade:1,equipado:false,descricao:''}));
}
function sincronizarInventario(){
  // Compatível com fichas anteriores: o texto antigo continua preservado.
  $('p-equipamentos').value=inventarioFicha.map(x=>x.nome).join('\n').slice(0,1800);
  $('p-inventario-resumo').textContent=inventarioFicha.length+' itens · '+inventarioFicha.reduce((n,x)=>n+x.quantidade,0)+' unidades · '+inventarioFicha.filter(x=>x.equipado).length+' equipados';
}
function pintarInventario(){
  const lista=$('p-inventario-lista');lista.replaceChildren();
  if(!inventarioFicha.length)lista.appendChild(el('p','Sua mochila ainda está vazia. Adicione itens ou gere um kit inicial.','suave'));
  inventarioFicha.forEach((item,i)=>{
    const card=el('div','','item-ficha');
    const titulo=el('strong',item.nome),linha=el('div','','item-ficha-linha');
    const tipo=document.createElement('select');tipo.setAttribute('aria-label','Categoria de '+item.nome);
    categoriasInventario.forEach(t=>tipo.add(new Option(t,t)));tipo.value=item.tipo;
    tipo.onchange=()=>{item.tipo=tipo.value;};
    const quantidade=document.createElement('input');
    quantidade.type='number';quantidade.min='1';quantidade.max='99';quantidade.value=item.quantidade;
    quantidade.setAttribute('aria-label','Quantidade de '+item.nome);
    quantidade.onchange=()=>{item.quantidade=Math.min(99,Math.max(1,Math.round(Number(quantidade.value)||1)));quantidade.value=item.quantidade;sincronizarInventario();};
    const equipado=document.createElement('label');equipado.className='item-ficha-equipado';
    const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.checked=item.equipado;
    checkbox.onchange=()=>{item.equipado=checkbox.checked;sincronizarInventario();};
    equipado.append(checkbox,document.createTextNode(' Equipado'));
    const remover=el('button','Remover','link');remover.type='button';remover.onclick=()=>{inventarioFicha.splice(i,1);pintarInventario();};
    const desc=document.createElement('input');desc.type='text';desc.maxLength=120;
    desc.placeholder='Observações (opcional)';desc.value=item.descricao;
    desc.setAttribute('aria-label','Descrição de '+item.nome);desc.oninput=()=>{item.descricao=desc.value;};
    linha.append(tipo,quantidade,equipado,remover);
    const regras=el('div','','item-ficha-linha'),nivel=el('input'),mana=el('input'),ativa=el('input');
    nivel.type='number';nivel.min=1;nivel.max=20;nivel.value=h.nivelMin||1;nivel.setAttribute('aria-label','Nível mínimo');nivel.onchange=()=>{h.nivelMin=Math.max(1,Math.min(20,Math.trunc(Number(nivel.value)||1)));nivel.value=h.nivelMin;};
    mana.type='number';mana.min=0;mana.max=20;mana.value=h.mana||0;mana.setAttribute('aria-label','Custo de mana');mana.onchange=()=>{h.mana=Math.max(0,Math.min(20,Math.trunc(Number(mana.value)||0)));mana.value=h.mana;};
    ativa.type='checkbox';ativa.checked=h.treinavel!==false;ativa.onchange=()=>{h.treinavel=ativa.checked;};
    const ln=el('label','Nível mínimo'),lm=el('label','Mana (regra alternativa)'),la=el('label','Habilitada para prática');ln.append(nivel);lm.append(mana);la.prepend(ativa);regras.append(ln,lm);
    card.append(titulo,linha,desc,regras,la);lista.appendChild(card);
  });
  sincronizarInventario();
}
function adicionarItemFicha(nome,tipo='Outros'){
  if(!exigirPersonagemSalvo())return;
  const titulo=textoLimitado(nome,80);
  if(!titulo){aviso('Informe o nome do item.');return;}
  if(inventarioFicha.length>=32){aviso('Sua ficha atingiu o limite de 32 tipos de itens.');return;}
  inventarioFicha.push({nome:titulo,tipo,quantidade:1,equipado:false,descricao:''});
  $('p-item-nome').value='';pintarInventario();
}
$('p-item-adicionar').onclick=()=>adicionarItemFicha($('p-item-nome').value,$('p-item-tipo').value);
$('p-item-nome').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('p-item-adicionar').click();}};
$('p-gerar-kit').onclick=()=>{
 if(kitInicialAplicado||!exigirPersonagemSalvo())return;
 const kit=sugerirEquipamentos();if(!kit)return;
 const existentes=new Set(inventarioFicha.map(i=>i.nome.trim().toLowerCase()));
 const faltantes=kit.itens.map(nome=>textoLimitado(nome,80)).filter(nome=>{const k=nome.toLowerCase();if(existentes.has(k))return false;existentes.add(k);return true;});
 if(inventarioFicha.length+faltantes.length>32){aviso('Não há espaço para o kit completo. Libere espaço no inventário antes de aplicar a sugestão.');return;}
 for(const nome of faltantes)inventarioFicha.push({nome,tipo:'Outros',quantidade:1,equipado:false,descricao:''});
 kitInicialAplicado=true;pintarInventario();atualizarKit();
 aviso(faltantes.length?faltantes.length+' equipamentos adicionados. Salve a ficha para confirmar.':'Os equipamentos sugeridos já estavam no inventário.',true);
};

// --- Habilidades sugeridas como temas, nunca poder concedido automaticamente ---
const categoriasHabilidade=['Característica','Perícia','Magia','Talento','Narrativa'];
const temasHabilidades={
 'Bárbaro':['Resistência em campo','Intimidação'],
 'Bardo':['Performance','Diplomacia'],
 'Bruxo':['Pacto e conhecimento oculto','Investigação arcana'],
 'Clérigo':['Tradições religiosas','Apoio ao grupo'],
 'Druida':['Conhecimento natural','Sobrevivência'],
 'Feiticeiro':['Controle narrativo de magia','História da origem mágica'],
 'Guerreiro':['Tática de combate','Treinamento com armas'],
 'Ladino':['Furtividade','Percepção de armadilhas'],
 'Mago':['Pesquisa arcana','Leitura de grimórios'],
 'Monge':['Disciplina','Acrobacia'],
 'Paladino':['Juramento e valores','Liderança'],
 'Patrulheiro':['Rastreamento','Sobrevivência'],
 'Capitão':['Comando da tripulação','Navegação'],
 'Navegador':['Cartografia','Orientação'],
 'Artilheiro':['Manutenção de equipamentos','Precisão'],
 'Detetive':['Dedução','Entrevista'],
 'Piloto':['Navegação espacial','Manobras'],
 'Engenheiro':['Manutenção técnica','Análise de sistemas'],
 'Médico':['Primeiros socorros','Diagnóstico']
};
function pintarHabilidades(){
  const lista=$('p-habilidades-lista');lista.replaceChildren();
  if(!habilidadesFicha.length)lista.appendChild(el('p','Nenhuma habilidade cadastrada. Adicione uma aprovada pelo mestre.','suave'));
  habilidadesFicha.forEach((h,i)=>{
    const card=el('div','','item-ficha');
    const titulo=el('strong',h.nome);
    const linha=el('div','','item-ficha-linha');
    const tipo=document.createElement('select');tipo.setAttribute('aria-label','Tipo de '+h.nome);
    categoriasHabilidade.forEach(t=>tipo.add(new Option(t,t)));tipo.value=h.tipo;
    tipo.onchange=()=>{h.tipo=tipo.value;};
    const remover=el('button','Remover','link');remover.type='button';remover.onclick=()=>{habilidadesFicha.splice(i,1);pintarHabilidades();};
    linha.append(tipo,remover);
    const desc=document.createElement('textarea');desc.rows=2;desc.maxLength=200;desc.placeholder='Descrição, requisitos, usos ou referência às regras';desc.value=h.descricao;
    desc.setAttribute('aria-label','Descrição da habilidade '+h.nome);
    desc.oninput=()=>{h.descricao=desc.value;};
    card.append(titulo,linha,desc);lista.appendChild(card);
  });
}
$('p-habilidade-adicionar').onclick=()=>{
  const nome=textoLimitado($('p-habilidade-nome').value,80);
  if(!nome){aviso('Dê um nome à habilidade.');return;}
  if(habilidadesFicha.length>=24){aviso('Limite de 24 habilidades por ficha.');return;}
  if(habilidadesFicha.some(h=>h.nome.trim().toLowerCase()===nome.trim().toLowerCase())){aviso('Essa habilidade já está cadastrada.');return;}
  habilidadesFicha.push({nome,tipo:$('p-habilidade-tipo').value,descricao:'',nivelMin:1,mana:0,treinavel:true});
  $('p-habilidade-nome').value='';pintarHabilidades();
};
$('p-habilidade-nome').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('p-habilidade-adicionar').click();}};
$('p-sugerir-habilidades').onclick=()=>{
  const nome=fichaNarrativa() ? $('p-especialidade').value : $('p-classe').value;
  if(!nome){aviso('Selecione antes uma classe ou especialidade na aba Identidade.');abrirAbaFicha('identidade');return;}
  const sugestoes=temasHabilidades[nome]||['Conhecimento do cenário','Trabalho em equipe'];
  const disponiveis=sugestoes.filter(x=>!habilidadesFicha.some(y=>y.nome===x));
  if(!disponiveis.length){aviso('As sugestões já estão na ficha.');return;}
  if(!confirm('Adicionar temas para revisar com seu mestre? Isso não concede poderes nem proficiências automaticamente.'))return;
  for(const titulo of disponiveis.slice(0,Math.max(0,24-habilidadesFicha.length))){
    habilidadesFicha.push({nome:titulo,tipo:'Narrativa',descricao:'Ideia narrativa para discutir com o mestre; efeitos e permissões ainda não definidos.',nivelMin:1,mana:0,treinavel:false});
  }
  pintarHabilidades();
};

// --- Diário permanente de conquistas ---
function pintarEvolucao(){
  const lista=$('p-evolucao-lista');lista.replaceChildren();
  if(!evolucaoFicha.length)lista.appendChild(el('p','Nenhuma conquista registrada ainda.','suave'));
  evolucaoFicha.forEach((e,i)=>{
    const card=el('div','','evolucao-item');
    card.append(el('strong','Nível '+e.nivel+' · '+e.data),el('p',e.nota));
    const remover=el('button','Excluir registro','link');remover.type='button';
    remover.onclick=()=>{evolucaoFicha.splice(i,1);pintarEvolucao();};
    card.appendChild(remover);lista.appendChild(card);
  });
}
$('p-evolucao-adicionar').onclick=()=>{
  const nota=textoLimitado($('p-evolucao-nota').value,160);
  if(!nota){aviso('Escreva o que aconteceu com o personagem.');return;}
  if(evolucaoFicha.length>=30){aviso('Limite de 30 registros de evolução por ficha.');return;}
  evolucaoFicha.push({nota,nivel:fichaNarrativa()?1:Math.min(20,Math.max(1,Number($('p-nivel').value)||1)),data:new Date().toISOString().slice(0,10)});
  $('p-evolucao-nota').value='';pintarEvolucao();
};
$('p-evolucao-nota').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('p-evolucao-adicionar').click();}};
function restaurarExtrasFicha(d){
  sugestaoAtributosAplicada=d?.sugestaoAtributosAplicada===true;
  kitInicialAplicado=d?.kitInicialAplicado===true;
  inventarioFicha=normalizarInventario(d||{});
  habilidadesFicha=Array.isArray(d?.habilidades)?d.habilidades.slice(0,24).filter(x=>x&&typeof x.nome==='string').map(x=>({
    nome:textoLimitado(x.nome,80),tipo:categoriasHabilidade.includes(x.tipo)?x.tipo:'Narrativa',descricao:textoLimitado(x.descricao,200),nivelMin:Math.max(1,Math.min(20,Math.trunc(Number(x.nivelMin)||1))),mana:Math.max(0,Math.min(20,Math.trunc(Number(x.mana)||0))),treinavel:x.treinavel??!String(x.descricao||'').startsWith('Ideia narrativa para discutir com o mestre;')
  })).filter(x=>x.nome):[];
  evolucaoFicha=Array.isArray(d?.evolucao)?d.evolucao.slice(0,30).filter(x=>x&&typeof x.nota==='string').map(x=>({
    nota:textoLimitado(x.nota,160),nivel:Math.max(1,Math.min(20,Number(x.nivel)||1)),
    data:/^\d{4}-\d{2}-\d{2}$/.test(x.data)?x.data:new Date().toISOString().slice(0,10)
  })).filter(x=>x.nota):[];
  pintarInventario();pintarHabilidades();pintarEvolucao();
}
function limparFicha(){
 guiaFichaFechar();
 $('ficha-xp').hidden=true;$('ficha-aquisicoes').hidden=true;$('p-nivel').readOnly=false;
  avatarPendente=null;
  fichaAbertaId=null;
  estadoNavegacao.gravar('personagem',null);
  destacarPersonagemSelecionado();
  limparPreviewAvatar();
  atualizarEstadoAvatar();
  $('f-personagem').reset();
  window.Mesa5eFicha?.restaurar();
  restaurarExtrasFicha({});
  abrirAbaFicha('identidade');
  atributosDnd.forEach(([sigla])=>$('at-'+sigla).value='8');
  $('ficha-form-titulo').textContent='Nova personagem';
  $('p-remover').hidden=true;
  atualizarPontosDnd();
  atualizarSugestaoClasse();
  $('p-cenario').value='D&D clássico';atualizarContextoDnd();$('p-aventura').value='';$('p-funcao').value='';
  atualizarKit();
}
$('nova-ficha').onclick=limparFicha;
function destacarPersonagemSelecionado(){
  document.querySelectorAll('#personagens-lista .personagem-item').forEach(botao=>{
    const ativo=Boolean(fichaAbertaId)&&Number(botao.dataset.personagemId)===Number(fichaAbertaId);
    botao.classList.toggle('personagem-selecionado',ativo);
    botao.setAttribute('aria-pressed',String(ativo));
    botao.setAttribute('aria-current',ativo?'true':'false');
  });
}
async function carregarPersonagens(origensProntas=Promise.resolve(),fichaBusca=null){
  const lista=$('personagens-lista');lista.replaceChildren();
  try{
    const sessao=eu.perfilSessao;
    const [itens]=await Promise.all([api('/api/personagens'+(fichaBusca?'?abrir='+encodeURIComponent(fichaBusca):'')),origensProntas]);
    if(sessao!==eu.perfilSessao)return;
    if(mesaTelaVisivel!=='personagens')return;
    if(!itens.length){
      if(fichaAbertaId||estadoNavegacao.ler('personagem'))limparFicha();
      lista.appendChild(el('p','Nenhuma ficha salva ainda. Comece criando sua primeira personagem.','suave'));
      atualizarKit();
      return;
    }
    for(const item of itens) {
      const botao=el('button',(item.nome||'Personagem')+(item.dados.metodo==='livre'?' · '+(item.dados.especialidade||'Narrativa'):' · Nível '+item.dados.nivel),'personagem-item');
      botao.type='button';
      botao.dataset.personagemId=String(item.id);
      botao.setAttribute('aria-pressed','false');
      botao.onclick=(evento)=>{
        guiaFichaFechar();
        const restaurando=evento?.restaurar===true;
        const abaRestaurada=restaurando?estadoNavegacao.ler('aba-ficha'):null;
        avatarPendente=null;
        fichaAbertaId=item.id;
        estadoNavegacao.gravar('personagem',item.id);
        destacarPersonagemSelecionado();
        carregarAvatar();
        const d=item.dados;
        $('p-nome').value=d.nome||'';
        $('p-classe').value=d.classe||'';
        $('p-especie').value=d.especie||'';
        $('p-antecedente').value=d.antecedente||'';
        $('p-nivel').value=d.nivel||1;$('p-nivel').readOnly=Boolean(item.progressao?.ativo&&item.progressao.nivel!==null);
        const ganhos=$('ficha-aquisicoes');ganhos.hidden=false;ganhos.replaceChildren(el('h3','Conquistas e domínio de habilidades'));listarAquisicoes(ganhos,{...item.aquisicoes_rpg,habilidades:item.habilidadesDisponiveis||item.aquisicoes_rpg?.habilidades},item.progressao?.nivel??Math.min(20,1+Math.floor(Math.sqrt((item.progressao?.total||0)/100))));
        const alvo=$('ficha-xp');alvo.hidden=false;pintarXP(alvo,item.progressao);api('/api/personagens/'+item.id+'/xp').then(r=>{if(String(fichaAbertaId)!==String(item.id))return;pintarXP(alvo,r.xp);const h=el('details');h.append(el('summary','Histórico de experiência'));for(const g of r.historico)h.append(el('p','+'+g.quantidade+' XP · '+g.categoria+' · '+new Date(g.criado_em).toLocaleDateString('pt-BR'),'suave'));if(!r.historico.length)h.append(el('p','Nenhuma recompensa registrada.','suave'));alvo.append(h);}).catch(()=>{});
        $('p-notas').value=d.notas||'';
        restaurarExtrasFicha(d);
        abrirAbaFicha(abaRestaurada&&secoesFicha.includes(abaRestaurada)?abaRestaurada:'identidade');
        $('p-cenario').value=contextosDnd[d.cenario]?d.cenario:'';
        atualizarContextoDnd();
        $('p-especialidade').value=contextosDnd[d.cenario]?.papeis.includes(d.especialidade)?d.especialidade:'';
        $('p-funcao').value=d.funcao||'';
        $('p-aventura').value=String(d.aventuraId||'');
        atualizarRecomendacaoNarrativa();
        atualizarKit();
        for(const [sigla] of atributosDnd) $('at-'+sigla).value=String(d.atributos?.[sigla]||8);
        window.Mesa5eFicha?.restaurar(d.regras5e);
        $('ficha-form-titulo').textContent='Editar personagem';
        $('p-remover').hidden=false;
        atualizarPontosDnd();
        atualizarSugestaoClasse();
        atualizarKit();
        if(!restaurando)$('f-personagem').scrollIntoView({behavior:mesaMovimentoReduzido()?'instant':'smooth',block:'start'});
      };
      lista.appendChild(botao);
    }
    const idAnterior=fichaBusca||fichaAbertaId||Number(estadoNavegacao.ler('personagem'));
    if(idAnterior){
      const botao=[...lista.querySelectorAll('[data-personagem-id]')].find(b=>Number(b.dataset.personagemId)===Number(idAnterior));
      if(botao){botao.onclick({restaurar:!fichaBusca});if(fichaBusca)$('p-nome').focus({preventScroll:true});}
      else {limparFicha();if(fichaBusca)aviso('Esta ficha não está mais disponível.');}
    }
    destacarPersonagemSelecionado();
    atualizarKit();
  }catch(e){aviso(e.message);}
}
$('f-personagem').onsubmit=async ev=>{
  ev.preventDefault();
  const narrativa=fichaNarrativa();
  if(!$('p-nome').value.trim()){aviso('Informe o nome da personagem.');abrirAbaFicha('identidade');$('p-nome').focus();return;}
  if(!$('p-cenario').value){aviso('Escolha primeiro o cenário da personagem.');abrirAbaFicha('identidade');return;}
  if(!narrativa && pontosDnd()>27){aviso('Você ultrapassou 27 pontos. Ajuste os atributos.');abrirAbaFicha('atributos');return;}
  if(narrativa && !$('p-especialidade').value){aviso('Selecione a especialidade da personagem neste cenário.');abrirAbaFicha('identidade');return;}
  const dados={
    edicao:narrativa?'narrativo':'2024',metodo:narrativa?'livre':'compra27',
    nome:$('p-nome').value.trim(),classe:narrativa?'':$('p-classe').value.trim(),
    especie:narrativa?'':$('p-especie').value.trim(),antecedente:narrativa?'':$('p-antecedente').value.trim(),
    nivel:narrativa?1:Number($('p-nivel').value),notas:$('p-notas').value.trim(),
    equipamentos:$('p-equipamentos').value.trim(),
    sugestaoAtributosAplicada,kitInicialAplicado,
    inventario:inventarioFicha.map(x=>({...x})),
    habilidades:habilidadesFicha.map(x=>({...x})),
    evolucao:evolucaoFicha.map(x=>({...x})),
    cenario:$('p-cenario').value,especialidade:narrativa?$('p-especialidade').value:'',
    funcao:'',aventuraId:$('p-aventura').value?Number($('p-aventura').value):null
  };
  if(!narrativa){
    if(!$('p-classe').value||!window.Mesa5eFicha.valida()){aviso('Confira os bônus de antecedente e opções de defesa.');abrirAbaFicha('atributos');return;}
    dados.regras5e=window.Mesa5eFicha.ler();
    if(dados.regras5e.origem)dados.antecedente=window.Mesa5e.origens[dados.regras5e.origem].nome;
    if(dados.regras5e.especie)dados.especie=window.Mesa5e.especies[dados.regras5e.especie].nome;
    dados.atributos={};
    for(const [sigla] of atributosDnd)dados.atributos[sigla]=Number($('at-'+sigla).value);
  }
  const botao=$('f-personagem').querySelector('button[type="submit"]');botao.disabled=true;
  try{
    const abaAtual=estadoNavegacao.ler('aba-ficha')||'identidade';
    const resposta=await api(fichaAbertaId?'/api/personagens/'+fichaAbertaId:'/api/personagens',fichaAbertaId?'PUT':'POST',{dados});
    if(!fichaAbertaId&&resposta?.id)fichaAbertaId=resposta.id;
    const fotoAEnviar=avatarPendente;
    avatarPendente=null;
    estadoNavegacao.gravar('personagem',fichaAbertaId);
    estadoNavegacao.gravar('aba-ficha',abaAtual);
    await carregarPersonagens();
    abrirAbaFicha(abaAtual);
    aviso('Ficha salva com sucesso! O personagem continua selecionado.',true);
    if(fotoAEnviar&&fichaAbertaId){const enviado=await enviarAvatar(fotoAEnviar,fichaAbertaId);if(!enviado){abrirAbaFicha('identidade');return;}}
    if(soloRetomarFicha){soloRetomarFicha=false;soloPersonagemPreferido=fichaAbertaId;soloAbrirCriacaoAoEntrar=true;navegarMesa('solo');}
  }catch(e){aviso(e.message);}
  finally{botao.disabled=false;}
};
$('p-remover').onclick=async()=>{
  if(!fichaAbertaId || !confirm('Excluir permanentemente esta ficha?'))return;
  try{await api('/api/personagens/'+fichaAbertaId,'DELETE');limparFicha();await carregarPersonagens();aviso('Ficha excluída.',true);}
  catch(e){aviso(e.message);}
};
atualizarPontosDnd();
atualizarSugestaoClasse();
atualizarContextoDnd();
restaurarExtrasFicha({});
// ---- Tutor com IA, sem execução automática de mudanças nas fichas ----
$('f-ajuda-dnd').onsubmit=async ev=>{
  ev.preventDefault();
  const botao=$('ajuda-enviar');botao.disabled=true;
  const alvo=$('resposta-dnd');alvo.textContent='Consultando o tutor...';
  try{
    const r=await api('/api/dnd/ajuda','POST',{pergunta:$('pergunta-dnd').value.trim()});
    alvo.textContent=r.resposta;
  }catch(e){alvo.textContent=e.message;}
  finally{botao.disabled=false;}
};

// Perfil privado, com cota consultada diretamente no servidor.
let perfilFotoUrl=null,perfilRequisicao=0,perfilSessaoCarregada=null;
function perfilControles(habilitar){for(const campo of $('perfil-form').querySelectorAll('input,textarea,select,button'))campo.disabled=!habilitar;$('perfil-arquivo').disabled=!habilitar;}
function perfilLimparCampos(){perfilRequisicao++;perfilSessaoCarregada=null;limparFotoPerfil();for(const id of ['perfil-nome','perfil-email','perfil-apelido','perfil-bio','perfil-arquivo'])$(id).value='';$('perfil-tratamento').value='neutro';$('perfil-encontravel').checked=false;$('perfil-cota').textContent='';$('perfil-progresso').hidden=true;$('perfil-status').textContent='';perfilControles(false);}
function perfilAtual(token,sessao){return token===perfilRequisicao&&eu.logado&&mesaTelaVisivel==='perfil'&&Boolean(sessao)&&sessao===eu.perfilSessao;}
function limparFotoPerfil(){
 if(perfilFotoUrl)URL.revokeObjectURL(perfilFotoUrl);
 perfilFotoUrl=null;$('perfil-foto').removeAttribute('src');$('perfil-foto').hidden=true;$('perfil-foto-vazio').hidden=false;$('perfil-remover').disabled=true;
}
async function carregarMeuPerfil(){
 perfilLimparCampos();const token=perfilRequisicao,sessao=eu.perfilSessao;
 $('perfil-cota').textContent='Consultando limite diário...';
 try{
  const p=await api('/api/conta/perfil');
  if(!perfilAtual(token,sessao))return;
  if(p.email!==eu.email){perfilLimparCampos();location.replace('/');return;}
  $('perfil-nome').value=p.nome;$('perfil-email').value=p.email;$('perfil-tratamento').value=p.tratamento||'neutro';$('perfil-apelido').value=p.apelido||'';$('perfil-bio').value=p.bio||'';$('perfil-encontravel').checked=!!p.encontravel;perfilSessaoCarregada=sessao;perfilControles(true);
  $('perfil-cota').textContent=p.limite===null?'Sua conta possui gerações de IA ilimitadas.':p.restantes+' de '+p.limite+' gerações disponíveis hoje.';
  if(p.limite!==null){$('perfil-progresso').max=p.limite;$('perfil-progresso').value=p.restantes;$('perfil-progresso').hidden=false;}
  if(p.temFoto){
   const resp=await fetch(API_BASE_URL+'/api/conta/perfil/foto',{credentials:'include',cache:'no-store',headers:{'X-Mesa-Perfil-Sessao':sessao}});
   if(resp.status===409){perfilLimparCampos();location.replace('/');return;}if(!resp.ok)throw Error('Não foi possível carregar a foto.');
   const blob=await resp.blob();if(!perfilAtual(token,sessao))return;
   perfilFotoUrl=URL.createObjectURL(blob);$('perfil-foto').src=perfilFotoUrl;$('perfil-foto').hidden=false;$('perfil-foto-vazio').hidden=true;$('perfil-remover').disabled=false;
  }
 }catch(e){if(token===perfilRequisicao)$('perfil-status').textContent=e.message;}
}
$('perfil-form').onsubmit=async ev=>{
 ev.preventDefault();const token=perfilRequisicao,sessao=perfilSessaoCarregada;if(!perfilAtual(token,sessao))return;const b=ev.currentTarget.querySelector('button');b.disabled=true;
 try{await api('/api/conta/perfil','POST',{nome:$('perfil-nome').value,tratamento:$('perfil-tratamento').value,...($('perfil-apelido').value?{apelido:$('perfil-apelido').value.trim()}:{}),bio:$('perfil-bio').value,encontravel:$('perfil-encontravel').checked});if(perfilAtual(token,sessao)){await atualizarEu();if(perfilAtual(token,sessao))$('perfil-status').textContent='Perfil salvo.';}}
 catch(e){if(perfilAtual(token,sessao))$('perfil-status').textContent=e.message;}finally{if(perfilAtual(token,sessao))b.disabled=false;}
};
$('perfil-arquivo').onchange=async()=>{
 const campo=$('perfil-arquivo'),arquivo=campo.files?.[0],token=perfilRequisicao,sessao=perfilSessaoCarregada;if(!arquivo||!perfilAtual(token,sessao))return;
 campo.disabled=true;$('perfil-status').textContent='Otimizando e enviando foto...';
 try{if(!['image/jpeg','image/png','image/webp'].includes(arquivo.type))throw Error('Escolha JPG, PNG ou WebP.');
 const imagem=await prepararWebpAvatar(arquivo);if(!perfilAtual(token,sessao))return;await api('/api/conta/perfil/foto','POST',{imagem});if(perfilAtual(token,sessao))await carregarMeuPerfil();}
 catch(e){if(perfilAtual(token,sessao))$('perfil-status').textContent=e.message;}finally{if(perfilAtual(token,sessao)){campo.value='';campo.disabled=false;}}
};
$('perfil-remover').onclick=async()=>{const token=perfilRequisicao,sessao=perfilSessaoCarregada;if(!perfilAtual(token,sessao))return;const b=$('perfil-remover');b.disabled=true;try{await api('/api/conta/perfil/foto','DELETE');if(perfilAtual(token,sessao)){limparFotoPerfil();$('perfil-status').textContent='Foto removida.';}}catch(e){if(perfilAtual(token,sessao)){b.disabled=false;$('perfil-status').textContent=e.message;}}};
$('perfil-opcoes').onclick=()=>navegarMesa('opcoes');
// Preferências locais, sem alterar ou restringir as opções assistivas.
const mesaPreferencias={ortografia:true,fonte:'padrao',tema:'claro'};
const temaSistema=matchMedia('(prefers-color-scheme: dark)');
const fontesMesa=['padrao','serifada','simples','mono'];
try{const p=JSON.parse(localStorage.getItem('mesa-preferencias-v1')||'{}');mesaPreferencias.ortografia=p.ortografia!==false;if(fontesMesa.includes(p.fonte))mesaPreferencias.fonte=p.fonte;if(['claro','escuro','sistema'].includes(p.tema))mesaPreferencias.tema=p.tema;}catch{}
function mesaAplicarOrtografia(raiz=document){
 const seletor='textarea,input:not([type]),input[type="text"],input[type="search"],[contenteditable="true"]';
 const campos=raiz.matches?.(seletor)?[raiz]:[...raiz.querySelectorAll(seletor)];
 for(const campo of campos){if(campo.closest('#v-conta')||campo.id==='perfil-nome')continue;campo.spellcheck=mesaPreferencias.ortografia;campo.lang='pt-BR';}
}
function mesaAplicarPreferencias(salvar=false){
 document.body.dataset.mesaFonte=mesaPreferencias.fonte;
 document.body.dataset.mesaTema=mesaPreferencias.tema==='sistema'?(temaSistema.matches?'escuro':'claro'):mesaPreferencias.tema;$('opcoes-tema').value=mesaPreferencias.tema;
 $('opcoes-ortografia').checked=mesaPreferencias.ortografia;$('opcoes-fonte').value=mesaPreferencias.fonte;
 mesaAplicarOrtografia();
 if(salvar){try{localStorage.setItem('mesa-preferencias-v1',JSON.stringify(mesaPreferencias));}catch{}$('opcoes-status').textContent='Preferências atualizadas neste navegador.';}
}
$('opcoes-ortografia').onchange=()=>{mesaPreferencias.ortografia=$('opcoes-ortografia').checked;mesaAplicarPreferencias(true);};
$('opcoes-fonte').onchange=()=>{mesaPreferencias.fonte=$('opcoes-fonte').value;mesaAplicarPreferencias(true);};
$('opcoes-tema').onchange=()=>{mesaPreferencias.tema=$('opcoes-tema').value;mesaAplicarPreferencias(true);};temaSistema.addEventListener('change',()=>{if(mesaPreferencias.tema==='sistema')mesaAplicarPreferencias();});
$('opcoes-restaurar').onclick=()=>{mesaPreferencias.ortografia=true;mesaPreferencias.fonte='padrao';mesaPreferencias.tema='claro';mesaAplicarPreferencias(true);};
document.addEventListener('focusin',e=>{if(e.target instanceof Element)mesaAplicarOrtografia(e.target);});
mesaAplicarPreferencias();
// Comunidade: o nome social é sempre o apelido, sem @.
let amigosVersao=0,amigosIdentidadeSessao=null,amigosIdentidadeInicial=true;
function amigosIdentidadeBloquear(v){for(const x of $('amigos-identidade-form').querySelectorAll('input,button'))x.disabled=v;}
function amigosLimpar(){
 amigosVersao++;
 for(const id of ['amigos-resultados','amigos-recebidas','amigos-enviadas','amigos-lista','amigos-bloqueados'])$(id).replaceChildren();
 $('amigos-termo').value='';$('amigos-status').textContent='';amigosIdentidadeSessao=null;amigosIdentidadeInicial=true;$('amigos-meu-apelido').value='';$('amigos-visivel').checked=false;$('amigos-identidade-status').textContent='';amigosIdentidadeBloquear(true);
}
let denunciaAlvo=null;
function abrirDenuncia(apelido,mensagemId=null){
 denunciaAlvo={apelido,mensagemId};$('mesa-denuncia-form').reset();
 $('mesa-denuncia-alvo').textContent='Denunciar '+apelido+(mensagemId?' — mensagem recebida':'');
 $('mesa-denuncia-status').textContent='';$('mesa-denuncia-dialog').showModal();
}
$('mesa-denuncia-cancelar').onclick=()=>$('mesa-denuncia-dialog').close();
$('mesa-denuncia-dialog').addEventListener('close',()=>{denunciaAlvo=null;$('mesa-denuncia-form').reset();});
$('mesa-denuncia-form').onsubmit=async ev=>{
 ev.preventDefault();if(!denunciaAlvo)return;
 const b=ev.currentTarget.querySelector('button[type="submit"]');b.disabled=true;
 try{
 const r=await api('/api/comunidade/denuncias','POST',{...denunciaAlvo,motivo:$('mesa-denuncia-motivo').value,detalhes:$('mesa-denuncia-detalhes').value.trim()});
 $('mesa-denuncia-dialog').close();aviso(r.repetida?'Esta denúncia já foi registrada.':'Denúncia encaminhada à moderação.',true);
 }catch(e){$('mesa-denuncia-status').textContent=e.message;}finally{b.disabled=false;}
};
function amigoLinha(alvo,apelido,acoes){
 const linha=el('div','','mesa-amigo-linha');linha.append(el('strong',apelido));
 const botoes=el('div','','mesa-amigo-acoes');
 for(const [texto,acao] of acoes){const b=el('button',texto);b.type='button';b.onclick=async()=>{
 if(['bloquear','remover'].includes(acao)&&!confirm(texto+' '+apelido+'?'))return;
 b.disabled=true;
 try{await api('/api/comunidade/amizade','POST',{apelido,acao});await carregarAmigos();notificacoesAtualizar(true);$('amigos-resultados').replaceChildren();$('amigos-status').textContent='Operação concluída.';}catch(e){$('amigos-status').textContent=e.message;}finally{b.disabled=false;}
 };botoes.append(b);}
 const denunciar=el('button','Denunciar');denunciar.type='button';denunciar.onclick=()=>abrirDenuncia(apelido);botoes.append(denunciar);
 linha.append(botoes);alvo.append(linha);
}
async function carregarAmigos(){
 const versao=++amigosVersao;
 try{
 const sessao=eu.perfilSessao;amigosIdentidadeBloquear(true);
 const identidade=await api('/api/conta/perfil/social');
 if(versao!==amigosVersao||mesaTelaVisivel!=='amigos'||eu.perfilSessao!==sessao)return;
 $('amigos-meu-apelido').value=identidade.apelido;$('amigos-visivel').checked=identidade.encontravel;amigosIdentidadeSessao=sessao;amigosIdentidadeBloquear(false);$('amigos-copiar-apelido').disabled=!identidade.apelido;if(amigosIdentidadeInicial){$('amigos-identidade-detalhes').open=!identidade.apelido||!identidade.encontravel;amigosIdentidadeInicial=false;}
 $('amigos-identidade-status').textContent=!identidade.apelido?'Defina seu apelido para participar da comunidade.':identidade.encontravel?'Seu apelido pode ser encontrado por outros jogadores.':'Seu apelido está oculto na busca. Marque a opção acima se quiser receber novas solicitações.';
 if(!identidade.apelido){for(const id of ['amigos-recebidas','amigos-enviadas','amigos-lista','amigos-bloqueados'])$(id).replaceChildren(el('p','Configure seu apelido primeiro.','suave'));return;}
 const [amigos,bloqueados]=await Promise.all([api('/api/comunidade/amigos'),api('/api/comunidade/bloqueados')]);
 if(versao!==amigosVersao||mesaTelaVisivel!=='amigos'||!eu.logado)return;
 const grupos={'amigos-recebidas':amigos.filter(a=>a.estado==='pendente'&&!a.enviada),'amigos-enviadas':amigos.filter(a=>a.estado==='pendente'&&a.enviada),'amigos-lista':amigos.filter(a=>a.estado==='aceita'),'amigos-bloqueados':bloqueados};
 for(const [id,lista] of Object.entries(grupos)){
 const alvo=$(id);alvo.replaceChildren();
 if(!lista.length)alvo.append(el('p','Nenhum registro.','suave'));
 for(const a of lista){
 const acoes=id==='amigos-recebidas'?[['Aceitar','aceitar'],['Recusar','remover'],['Bloquear','bloquear']]:id==='amigos-enviadas'?[['Cancelar','remover']]:id==='amigos-lista'?[['Remover','remover'],['Bloquear','bloquear']]:[['Desbloquear','desbloquear']];
 amigoLinha(alvo,a.apelido,acoes);
 }}
 }catch(e){if(versao===amigosVersao)$('amigos-status').textContent=e.message;}
}
$('amigos-identidade-form').onsubmit=async ev=>{ev.preventDefault();const sessao=amigosIdentidadeSessao;if(!sessao||sessao!==eu.perfilSessao||mesaTelaVisivel!=='amigos')return;const status=$('amigos-identidade-status'),apelido=$('amigos-meu-apelido').value.trim(),encontravel=$('amigos-visivel').checked;amigosIdentidadeBloquear(true);try{await api('/api/conta/perfil/social','PATCH',{apelido,encontravel});if(eu.perfilSessao===sessao&&mesaTelaVisivel==='amigos'){await carregarAmigos();if(encontravel)$('amigos-identidade-detalhes').open=false;status.textContent=encontravel?'Apelido salvo e visível para outros jogadores.':'Apelido salvo. Seu perfil permanece oculto na busca.';}}catch(e){if(eu.perfilSessao===sessao&&mesaTelaVisivel==='amigos'){status.textContent=e.message;amigosIdentidadeBloquear(false);}}};
$('amigos-copiar-apelido').onclick=async()=>{try{await navigator.clipboard.writeText($('amigos-meu-apelido').value.trim());$('amigos-identidade-status').textContent='Apelido copiado. Compartilhe com quem quiser adicionar.';}catch{$('amigos-meu-apelido').select();$('amigos-identidade-status').textContent='Selecione e copie seu apelido.';}};
$('amigos-atualizar').onclick=carregarAmigos;
$('amigos-busca').onsubmit=async ev=>{
 ev.preventDefault();const b=ev.currentTarget.querySelector('button');b.disabled=true;
 const versao=amigosVersao,alvo=$('amigos-resultados');alvo.replaceChildren();
 try{const lista=await api('/api/comunidade/buscar?apelido='+encodeURIComponent($('amigos-termo').value.trim()));
 if(versao!==amigosVersao||mesaTelaVisivel!=='amigos')return;
 if(!lista.length)alvo.append(el('p','Nenhum jogador encontrado. Confira o apelido e peça à pessoa para salvar o apelido e permitir ser encontrada na aba Amigos.','suave'));
 for(const a of lista){const acoes=a.estado==='aceita'?[['Remover amizade','remover']]:a.estado==='pendente'?(a.enviada?[['Cancelar solicitação','remover']]:[['Aceitar','aceitar'],['Recusar','remover']]):[['Adicionar','solicitar'],['Bloquear','bloquear']];amigoLinha(alvo,a.apelido,acoes);}
 }catch(e){if(versao===amigosVersao)$('amigos-status').textContent=e.message;}finally{b.disabled=false;}
};
let compartilhadasVersao=0;
function limparCompartilhadas(){
 compartilhadasVersao++;
 for(const id of ['compartilhar-personagem','compartilhar-amigo','fichas-enviadas','fichas-recebidas'])$(id).replaceChildren();
 $('fichas-compartilhadas-status').textContent='';
}
async function carregarCompartilhadas(){
 const v=++compartilhadasVersao;
 try{
 const [fichas,amigos,proprias]=await Promise.all([api('/api/comunidade/fichas'),api('/api/comunidade/amigos'),api('/api/personagens')]);
 if(v!==compartilhadasVersao||mesaTelaVisivel!=='compartilhadas'||!eu.logado)return;
 const ps=$('compartilhar-personagem'),as=$('compartilhar-amigo');
 ps.replaceChildren(new Option('Selecione um personagem',''));as.replaceChildren(new Option('Selecione um amigo',''));
 for(const f of proprias)ps.append(new Option(f.nome,String(f.id)));
 for(const a of amigos.filter(a=>a.estado==='aceita'))as.append(new Option(a.apelido,a.apelido));
 const env=$('fichas-enviadas'),rec=$('fichas-recebidas');env.replaceChildren();rec.replaceChildren();
 if(!fichas.enviadas.length)env.append(el('p','Nenhuma ficha compartilhada.','suave'));
 if(!fichas.recebidas.length)rec.append(el('p','Nenhuma ficha recebida.','suave'));
 for(const f of fichas.enviadas){
 const linha=el('div','','mesa-amigo-linha');linha.append(el('strong',f.personagem+' · '+f.apelido));
 const b=el('button','Revogar acesso');b.type='button';b.onclick=async()=>{
 if(!confirm('Revogar acesso a esta ficha?'))return;
 b.disabled=true;
 try{await api('/api/comunidade/fichas','POST',{id:f.id,apelido:f.apelido,acao:'revogar'});await carregarCompartilhadas();}catch(e){$('fichas-compartilhadas-status').textContent=e.message;}finally{b.disabled=false;}
 };linha.append(b);env.append(linha);}
 for(const f of fichas.recebidas){
 const art=el('article','','folha');art.append(el('h3',f.personagem),el('p','Compartilhada por '+f.apelido+' · Somente visualização','suave'));
 for(const [k,n] of [['classe','Classe'],['raca','Raça'],['nivel','Nível'],['cenario','Cenário'],['especialidade','Especialidade']]){
 const valor=f.ficha?.[k];if(typeof valor==='string'||typeof valor==='number')art.append(el('p',n+': '+valor));
 }rec.append(art);}
 if(fichas.recebidas.length){await api('/api/comunidade/fichas/vistas','POST',{ids:fichas.recebidas.map(f=>String(f.id))});notificacoesAtualizar(true);}
 }catch(e){if(v===compartilhadasVersao)$('fichas-compartilhadas-status').textContent=e.message;}
}
$('fichas-compartilhadas-atualizar').onclick=carregarCompartilhadas;
$('compartilhar-ficha-form').onsubmit=async ev=>{
 ev.preventDefault();const b=ev.currentTarget.querySelector('button');b.disabled=true;
 try{await api('/api/comunidade/fichas','POST',{id:$('compartilhar-personagem').value,apelido:$('compartilhar-amigo').value,acao:'compartilhar'});await carregarCompartilhadas();$('fichas-compartilhadas-status').textContent='Ficha compartilhada para visualização.';}catch(e){$('fichas-compartilhadas-status').textContent=e.message;}finally{b.disabled=false;}
};
// Conversas privadas: consultas periódicas somente com a aba ativa.
let msgDestino='',msgVersao=0,msgTimer=null,msgOcupado=false,msgHistorico=[],msgMais=false,msgPendente=null,msgLidaAte=0n,msgConversasHash=null;
function limparMensagens(){
 clearInterval(msgTimer);msgTimer=null;msgVersao++;msgDestino='';msgHistorico=[];msgMais=false;msgPendente=null;msgOcupado=false;msgLidaAte=0n;msgConversasHash=null;
 $('mensagens-amigos').replaceChildren();$('mensagens-historico').replaceChildren();$('mensagens-texto').value='';
 $('mensagens-ir-fim').hidden=true;$('mensagens-destino').textContent='Escolha um amigo';$('mensagens-form').hidden=true;$('mensagens-antigas').hidden=true;$('mensagens-status').textContent='';
}
const mensagemHistorico=$('mensagens-historico');
const mensagensPertoDoFim=()=>mensagemHistorico.scrollHeight-mensagemHistorico.scrollTop-mensagemHistorico.clientHeight<=36;
function mensagensBotaoFim(){ $('mensagens-ir-fim').hidden=!msgDestino||mensagensPertoDoFim(); }
$('mensagens-ir-fim').onclick=()=>{
 mensagemHistorico.scrollTop=mensagemHistorico.scrollHeight;
 mensagemHistorico.focus({preventScroll:true});
 mensagensBotaoFim();
};
mensagemHistorico.addEventListener('scroll',mensagensBotaoFim,{passive:true});
function mensagemBolha(m){
 const linha=el('article','','mesa-chat-bolha'+(m.minha?' minha':''));
 linha.append(el('strong',m.minha?'Você':msgDestino),el('p',m.texto),el('small',new Date(m.criado_em).toLocaleString('pt-BR')));
 if(!m.minha){
  const destino=msgDestino,b=el('button','Denunciar mensagem','link');
  b.type='button';b.onclick=()=>abrirDenuncia(destino,m.id);linha.append(b);
 }
 return linha;
}
function pintarMensagens(dados,antigas=false,primeira=false,seguirEnvio=false){
 const h=mensagemHistorico,altura=h.scrollHeight,pos=h.scrollTop,acompanhar=mensagensPertoDoFim();
 if(primeira){
  h.replaceChildren(...dados.map(mensagemBolha));
  if(!dados.length)h.append(el('p','Nenhuma mensagem ainda.','suave'));
 }else if(antigas)h.prepend(...dados.map(mensagemBolha));
 else h.append(...dados.map(mensagemBolha));
 if(antigas)h.scrollTop=pos+Math.max(0,h.scrollHeight-altura);
 else if(primeira||acompanhar||seguirEnvio)h.scrollTop=h.scrollHeight;
 $('mensagens-antigas').hidden=!msgMais;
 mensagensBotaoFim();
}
async function atualizarConversas(){
 const v=msgVersao;
 const lista=await api('/api/comunidade/conversas');
 if(v!==msgVersao||mesaTelaVisivel!=='mensagens'||!eu.logado)return;
 const alvo=$('mensagens-amigos'),hash=JSON.stringify(lista);
 if(msgConversasHash!==hash){
  msgConversasHash=hash;
  const atuais=new Map([...alvo.querySelectorAll('button')].map(b=>[b.dataset.apelido,b]));
  if(!lista.length)alvo.replaceChildren(el('p','Adicione amigos para começar uma conversa.','suave'));
  else {
   alvo.querySelector('p')?.remove();
   for(const [i,a] of lista.entries()){
    const b=atuais.get(a.apelido)||el('button','','mesa-chat-amigo');
    atuais.delete(a.apelido);
    b.type='button';b.dataset.apelido=a.apelido;b.onclick=()=>abrirConversa(a.apelido);
    const rotulo=a.apelido+(a.nao_lidas?' · '+a.nao_lidas+' não lidas':'');
    if(b.textContent!==rotulo)b.textContent=rotulo;
    if(alvo.children[i]!==b)alvo.insertBefore(b,alvo.children[i]||null);
   }
   for(const b of atuais.values())b.remove();
  }
 }
 if(msgDestino&&!lista.some(a=>a.apelido===msgDestino)){
  msgVersao++;msgDestino='';msgHistorico=[];msgPendente=null;msgOcupado=false;
  mensagemHistorico.replaceChildren();$('mensagens-form').hidden=true;
  $('mensagens-antigas').hidden=true;$('mensagens-destino').textContent='Conversa indisponível';$('mensagens-texto').value='';
 }
 for(const b of alvo.querySelectorAll('button'))b.setAttribute('aria-pressed',String(msgDestino===b.dataset.apelido));
 mensagensBotaoFim();
}
async function buscarMensagens(antigas=false,seguirEnvio=false){
 if(!msgDestino||msgOcupado)return;
 const v=msgVersao,destino=msgDestino,antes=antigas?msgHistorico[0]?.id:null;
 if(antigas&&!antes)return;
 msgOcupado=true;
 try{
 const d=await api('/api/comunidade/mensagens?apelido='+encodeURIComponent(destino)+(antes?'&antes='+encodeURIComponent(antes):''));
 if(v!==msgVersao||destino!==msgDestino||mesaTelaVisivel!=='mensagens')return;
 const anteriores=msgHistorico.length;
 const conhecidos=new Set(msgHistorico.map(m=>String(m.id)));
 const novos=d.mensagens.filter(m=>!conhecidos.has(String(m.id)));
 const comparar=(a,b)=>BigInt(a.id)<BigInt(b.id)?-1:BigInt(a.id)>BigInt(b.id)?1:0;
 novos.sort(comparar);
 // Páginas antigas vêm antes do primeiro ID; o polling acrescenta somente novas mensagens.
 // Se uma resposta vier fora de ordem, converta em uma lista ordenada completa.
 const reordenar=!antigas&&novos.length&&anteriores&&comparar(novos[0],msgHistorico.at(-1))<0;
 msgHistorico=antigas?[...novos,...msgHistorico]:[...msgHistorico,...novos];
 if(antigas||!anteriores)msgMais=d.mais;
 if(reordenar){msgHistorico.sort(comparar);pintarMensagens(msgHistorico,false,true);}
 else if(novos.length||!anteriores)pintarMensagens(novos,antigas,!anteriores,seguirEnvio);
 $('mensagens-antigas').hidden=!msgMais;
 const ultima=d.mensagens.filter(m=>!m.minha).sort(comparar).at(-1);
 if(ultima&&!document.hidden&&!antigas&&BigInt(ultima.id)>msgLidaAte){
  await api('/api/comunidade/mensagens/lidas','POST',{apelido:destino,ate:ultima.id});
  if(v===msgVersao){msgLidaAte=BigInt(ultima.id);notificacoesAtualizar();}
 }

 }catch(e){if(v===msgVersao)$('mensagens-status').textContent=e.message;}finally{if(v===msgVersao)msgOcupado=false;}
}
async function abrirConversa(apelido){
 if(msgDestino===apelido)return;
 if($('mensagens-texto').value.trim()&&!confirm('Trocar de conversa e descartar o texto não enviado?'))return;
 msgVersao++;msgDestino=apelido;msgHistorico=[];msgMais=false;msgOcupado=false;msgPendente=null;msgLidaAte=0n;
 $('mensagens-texto').value='';$('mensagens-status').textContent='';$('mensagens-destino').textContent=apelido;$('mensagens-form').hidden=false;pintarMensagens([],false,true);
 for(const b of $('mensagens-amigos').querySelectorAll('button'))b.setAttribute('aria-pressed',String(msgDestino===b.dataset.apelido));
 await buscarMensagens();await atualizarConversas().catch(()=>{});
}
async function atualizarMensagens(){
 if(mesaTelaVisivel!=='mensagens'||document.hidden||!navigator.onLine)return;
 try{await atualizarConversas();await buscarMensagens();}catch(e){if(mesaTelaVisivel==='mensagens')$('mensagens-status').textContent=e.message;}
}
function iniciarMensagens(){
 if(!msgTimer)msgTimer=setInterval(atualizarMensagens,12000);
 atualizarMensagens();
}
$('mensagens-atualizar').onclick=atualizarMensagens;
$('mensagens-antigas').onclick=()=>buscarMensagens(true);
$('mensagens-form').onsubmit=async ev=>{
 ev.preventDefault();if(!msgDestino)return;
 const texto=$('mensagens-texto').value.trim(),destino=msgDestino,v=msgVersao,b=ev.currentTarget.querySelector('button');
 if(!texto)return;
 if(!msgPendente||msgPendente.texto!==texto||msgPendente.apelido!==destino)msgPendente={apelido:destino,texto,chave:crypto.randomUUID()};
 const envio=msgPendente;b.disabled=true;
 try{
 await api('/api/comunidade/mensagens','POST',envio);
 if(v!==msgVersao)return;
 if($('mensagens-texto').value.trim()===texto)$('mensagens-texto').value='';
 msgPendente=null;$('mensagens-status').textContent='Mensagem enviada.';await buscarMensagens(false,true);await atualizarConversas();
 }catch(e){if(v===msgVersao)$('mensagens-status').textContent=e.message;}finally{b.disabled=false;}
};
// Campanhas compartilhadas e biblioteca audiovisual local.
let campanhaId=null,campanhaVersao=0,campanhaTimer=null,campanhaCursor=null,campanhaCarregando=false,campanhaMestre=false,campanhaEncerrada=false,campanhaPendente=null,cinemaTimer=null,cinemaAudio=null,cinemaNos=[];
const campanhaBase='/api/comunidade/campanhas';
const mesaXPPendente=new Map();
const campanhaStatus=t=>{$('campanha-status').textContent=t;};
const cinemaDuracoes={dragao:8000,dragao_fogo:10000,trovao:6500,explosao:7000,magia:7500,tempestade:8500};
const cinemaTitulos={dragao:'Aparição de dragão',dragao_fogo:'Sopro de fogo',trovao:'Trovão',explosao:'Explosão',magia:'Manifestação mágica',tempestade:'Tempestade'};
let cinemaFila=[],cinemaAtual=null,cinemaGeracao=0,cinemaRestante=0,cinemaInicio=0,cinemaFoco=null;
function cinemaPreferencia(tipo,tela=mesaTelaVisivel){return $(tela==='solo'?'solo-cinema-'+tipo:'campanha-'+tipo).checked;}
function cinemaPararSom(){for(const n of cinemaNos){try{n.stop();}catch{}try{n.disconnect();}catch{}}cinemaNos=[];}
function cinemaLimpar(){clearTimeout(cinemaTimer);cinemaTimer=null;cinemaGeracao++;cinemaInicio=0;cinemaPararSom();$('campanha-cinema').hidden=true;$('campanha-cinema-arte').replaceChildren();cinemaAtual=null;cinemaRestante=0;}
function cinemaRestaurarFoco(){if(cinemaFoco?.isConnected&&!cinemaFoco.closest('[hidden]')){try{cinemaFoco.focus({preventScroll:true});}catch{}}cinemaFoco=null;}
function fecharCinema(){cinemaFila=[];cinemaLimpar();cinemaRestaurarFoco();}
function cinemaProximo(){cinemaLimpar();if(cinemaFila.length&&!document.hidden)cinemaIniciar(cinemaFila.shift());else if(!cinemaFila.length)cinemaRestaurarFoco();}
$('campanha-cinema-fechar').onclick=cinemaProximo;
$('campanha-cinema-pular-todos').onclick=fecharCinema;
for(const id of ['campanha-visual','solo-cinema-visual'])$(id).onchange=()=>{if(!$(id).checked)fecharCinema();};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('campanha-cinema').hidden){e.preventDefault();fecharCinema();}});
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&cinemaAtual){if(cinemaInicio)cinemaRestante=Math.max(0,cinemaRestante-(performance.now()-cinemaInicio));clearTimeout(cinemaTimer);cinemaTimer=null;cinemaInicio=0;cinemaGeracao++;cinemaPararSom();$('campanha-cinema').classList.add('cinema-pausado');}
 else if(!document.hidden&&cinemaAtual){$('campanha-cinema').classList.remove('cinema-pausado');cinemaAgendar();}
 else if(!document.hidden&&cinemaFila.length)cinemaProximo();
});
for(const id of ['campanha-som','solo-cinema-som'])$(id).onchange=async()=>{if(!$(id).checked){cinemaPararSom();return;}try{cinemaAudio=cinemaAudio||new(window.AudioContext||window.webkitAudioContext)();await cinemaAudio.resume();aviso('Sons cinematográficos ativados.',true);}catch{$(id).checked=false;aviso('Não foi possível ativar o áudio.');}};
function cinemaReplay(art,e){if(!art||!Object.hasOwn(cinemaDuracoes,e.efeito))return;const b=el('button','▶ Rever cena · '+cinemaTitulos[e.efeito],'solo-cinema-replay');b.type='button';b.onclick=()=>{if(!cinemaPreferencia('visual')&&!cinemaPreferencia('som')){aviso('Ative os efeitos em Som e efeitos para rever a cena.');return;}exibirCinema(e);};art.append(b);}
function cinemaSolo(texto,art=null){if(typeof texto!=='string')return;window.MesaImersao?.narrar('solo',texto);const d=detectarCinema(texto);if(d.efeito!=='nenhum'){const e={...d,texto:d.trecho||texto};cinemaReplay(art,e);exibirCinema(e);}}
function somCinema(efeito){
 if(!$(mesaTelaVisivel==='solo'?'solo-cinema-som':'campanha-som').checked||!cinemaAudio||cinemaAudio.state!=='running')return;
 const ctx=cinemaAudio,t=ctx.currentTime;
 const dur=efeito==='dragao_fogo'?4.6:efeito==='dragao'?3:efeito==='tempestade'?4:efeito==='magia'?3.2:2.3;
 const gain=ctx.createGain();gain.gain.setValueAtTime(.001,t);gain.gain.exponentialRampToValueAtTime(.13,t+.09);gain.gain.exponentialRampToValueAtTime(.001,t+dur);gain.connect(ctx.destination);
 const buf=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*dur),ctx.sampleRate),arr=buf.getChannelData(0);for(let i=0;i<arr.length;i++)arr[i]=Math.random()*2-1;
 const noise=ctx.createBufferSource();noise.buffer=buf;
 const filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.setValueAtTime(efeito==='dragao_fogo'?1500:efeito==='magia'?2400:240,t);filter.frequency.exponentialRampToValueAtTime(efeito==='dragao_fogo'?300:80,t+dur);noise.connect(filter);filter.connect(gain);noise.start(t);noise.onended=()=>{try{noise.disconnect();filter.disconnect();}catch{}};cinemaNos.push(noise);
 const osc=ctx.createOscillator();osc.type=efeito==='magia'?'sine':'sawtooth';osc.frequency.setValueAtTime(efeito==='magia'?280:95,t);osc.frequency.exponentialRampToValueAtTime(efeito==='magia'?880:35,t+dur);const g=ctx.createGain();g.gain.value=.15;osc.connect(g);g.connect(gain);osc.start(t);osc.stop(t+dur);osc.onended=()=>{try{osc.disconnect();g.disconnect();gain.disconnect();}catch{}};cinemaNos.push(osc);
}
function arteDragao(cor,fogo){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 600 300');svg.setAttribute('class','mesa-dragao');
 const paleta={vermelho:'#bd4936',verde:'#4d9862',azul:'#477bc4',preto:'#45465b',branco:'#e6e6e1',dourado:'#cba652'},base=paleta[cor]||paleta.vermelho;
 function path(d,fill,classe){const p=document.createElementNS(ns,'path');p.setAttribute('d',d);p.setAttribute('fill',fill);p.setAttribute('stroke','#1d242a');p.setAttribute('stroke-width','3');if(classe)p.setAttribute('class',classe);svg.append(p);}
 path('M280 154 Q185 38 85 30 L116 90 68 96 150 136 124 169 270 193Z',base,'mesa-asa');
 path('M310 160 Q392 28 491 26 L462 86 512 105 432 143 455 167 320 194Z',base,'mesa-asa direita');
 path('M220 202 Q147 217 74 178 Q34 164 24 202 Q74 240 144 241 L260 229Z',base);
 path('M160 213 Q185 151 272 151 Q324 144 346 111 L361 69 392 61 420 83 447 99 430 118 389 124 Q380 185 341 215 L350 263 318 261 296 219 249 225 228 262 194 260 204 223Z',base);
 path('M354 75 L349 39 376 63 391 39 398 66Z','#e3c68e');
 path('M402 93 L418 96 408 102Z','#ffe984');
 path('M390 120 L429 118 410 129Z','#25252b');
 if(fogo){path('M433 118 Q477 82 526 122 L591 112 548 145 588 163 Q503 180 433 130Z','#ea7332','mesa-fogo');path('M439 123 Q478 109 545 139 Q501 154 439 129Z','#ffe090','mesa-fogo nucleo');}
 return svg;
}
function arteFenomeno(efeito){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 600 320');svg.setAttribute('class','mesa-fenomeno');
 function add(tag,attr){const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attr))n.setAttribute(k,v);svg.append(n);return n;}
 if(efeito==='trovao'||efeito==='tempestade'){
  for(const [cx,cy,rx,ry] of [[150,92,106,40],[245,66,120,55],[360,85,125,47],[456,109,95,43]])add('ellipse',{cx,cy,rx,ry,fill:'#536479',class:'cinema-nuvem'});
  for(const [i,d] of ['M285 100 L235 198 290 183 255 283 370 155 302 170 335 100Z','M440 116 L405 179 437 168 410 231 485 145 450 156Z'].entries())add('path',{d,fill:'#d1ebff',stroke:'#92caff','stroke-width':3,class:'cinema-raio cinema-raio-'+i});
  if(efeito==='tempestade')for(let i=0;i<26;i++)add('line',{x1:90+i*17,y1:125+(i%4)*15,x2:70+i*17,y2:160+(i%4)*15,stroke:'#a4d2ef','stroke-width':2,'stroke-linecap':'round',class:'cinema-chuva'});
 }else if(efeito==='magia'){
  for(const rad of [62,94,132])add('circle',{cx:300,cy:160,r:rad,fill:'none',stroke:rad===94?'#c5b1ff':'#e9d49c','stroke-width':3,'stroke-dasharray':rad===94?'10 8':'none',class:'cinema-runa'});
  add('path',{d:'M300 32 L411 224 189 224 Z M300 288 L189 96 411 96 Z',fill:'none',stroke:'#d0bcff','stroke-width':3,class:'cinema-runa'});
  add('path',{d:'M300 105 Q310 145 355 160 Q310 174 300 215 Q287 174 245 160 Q287 145 300 105Z',fill:'#fff4cf',class:'cinema-nucleo'});
 }else{
  for(let i=0;i<12;i++){const t=i*Math.PI/6;add('ellipse',{cx:300+Math.cos(t)*62,cy:160+Math.sin(t)*62,rx:48,ry:22,fill:i%2?'#ed833d':'#d65a29',transform:'rotate('+i*30+' '+(300+Math.cos(t)*62)+' '+(160+Math.sin(t)*62)+')',class:'cinema-brasa'});}
  for(const [rad,cor] of [[84,'#ffb052'],[53,'#f8d57b'],[25,'#fff4d6']])add('circle',{cx:300,cy:160,r:rad,fill:cor,class:'cinema-nucleo'});
  add('circle',{cx:300,cy:160,r:126,fill:'none',stroke:'#e7a56b','stroke-width':6,class:'cinema-onda'});
 }
 return svg;
}
function cinemaAgendar(){
 if(!cinemaAtual||document.hidden)return;
 const token=++cinemaGeracao;cinemaInicio=0;
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
  if(token!==cinemaGeracao||!cinemaAtual||document.hidden)return;
  cinemaInicio=performance.now();
  cinemaTimer=setTimeout(()=>{if(token===cinemaGeracao)cinemaProximo();},Math.max(150,cinemaRestante));
 }));
}
function cinemaIniciar(e){
 if(e.tela!==mesaTelaVisivel||(!cinemaPreferencia('visual',e.tela)&&!cinemaPreferencia('som',e.tela))){cinemaProximo();return;}
 cinemaAtual=e;cinemaRestante=cinemaDuracoes[e.efeito]||7000;
 const painel=$('campanha-cinema'),arte=$('campanha-cinema-arte');
 if(cinemaPreferencia('visual',e.tela)){
  painel.className='mesa-cinema efeito-'+e.efeito+((mesaMovimentoReduzido()||acessibilidadeMovimentoReduzido())?' sem-movimento':'');
  painel.style.setProperty('--cinema-duracao',cinemaRestante+'ms');
  arte.replaceChildren(e.efeito.startsWith('dragao')?arteDragao(e.cor,e.efeito==='dragao_fogo'):arteFenomeno(e.efeito));
  $('campanha-cinema-titulo').textContent=cinemaTitulos[e.efeito]||'Evento cinematográfico';
  $('campanha-cinema-texto').textContent=String(e.texto||'').slice(0,360);
  $('campanha-cinema-pular-todos').hidden=cinemaFila.length===0;
  painel.hidden=false;$('campanha-cinema-fechar').focus({preventScroll:true});
 }else cinemaRestante=5000;
 try{somCinema(e.efeito);}catch(err){console.warn('Mesa: efeito sonoro indisponível',err.name);}
 cinemaAgendar();
}
function exibirCinema(e){
 if(!Object.hasOwn(cinemaDuracoes,e.efeito)||!['solo','campanhas'].includes(mesaTelaVisivel))return;
 if(!cinemaPreferencia('visual')&&!cinemaPreferencia('som'))return;
 const novo={...e,tela:mesaTelaVisivel};
 if(cinemaAtual||document.hidden){if(cinemaFila.length<8)cinemaFila.push(novo);$('campanha-cinema-pular-todos').hidden=!cinemaFila.length;return;}
 cinemaFoco=document.activeElement;cinemaIniciar(novo);
}
function detectarCinema(texto){
 const trechos=String(texto||'').split(/(?<=[.!?])\s+|\n+/).filter(Boolean);
 const normal=t=>t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 const cores=[['vermelh','vermelho'],['verd','verde'],['azul','azul'],['negr|pret','preto'],['branc','branco'],['dourad','dourado']];
 const candidatos=[];
 for(let i=0;i<trechos.length;i++){
  const t=normal(trechos[i]);if(/\b(nao ha|nao havia|nenhum|nenhuma|sem sinal de|historia de|lenda de|imagin[ao]|sonh[ao])\b.{0,45}\b(dragao|dragoes|explosao|tempestade|trovao|magia|feitico)\b/.test(t))continue;
  const dragao=/\bdrag(?:ao|oes)\b/.test(t),fogo=/\b(cosp\w*|sopr\w*|lanc\w*|expel\w*|exal\w*|vomit\w*)\b.{0,65}\b(fogo|chamas|labaredas)\b/.test(t);
  const contexto=normal(trechos[i-1]||'');
  const ativo=/\b(surg\w*|aparec\w*|emerg\w*|aterriss\w*|rug\w*|vo[ao]\w*|pous\w*|desc\w*|avanc\w*|abre|abriu|ergu\w*|enorm\w*|gigant\w*|asas|sobrevo\w*)\b/.test(t);
  let efeito='nenhum',prioridade=0;
  if(fogo&&(dragao||/\bdrag(?:ao|oes)\b/.test(contexto))){efeito='dragao_fogo';prioridade=6;}
  else if(dragao&&ativo){efeito='dragao';prioridade=5;}
  else if(/\b(explos(?:ao|oes)|explod\w*|detona\w*)\b/.test(t)){efeito='explosao';prioridade=4;}
  else if(/\btempestade\b/.test(t)&&!/\bprevisao\b/.test(t)){efeito='tempestade';prioridade=3;}
  else if(/\b(trov(?:ao|oes)|relampag\w*|raio)\b/.test(t)){efeito='trovao';prioridade=2;}
  else if(/\b(magia|feitico|encantamento|energia arcana)\b/.test(t)&&/\b(conjur\w*|brilh\w*|lanc\w*|invoc\w*|eman\w*|surg\w*|manifest\w*|explod\w*|ativ\w*)\b/.test(t)){efeito='magia';prioridade=1;}
  if(prioridade){const cor=cores.find(([k])=>new RegExp(k).test(t+' '+contexto))?.[1]||'vermelho';candidatos.push({efeito,cor,trecho:trechos[i],prioridade});}
 }
 candidatos.sort((a,b)=>b.prioridade-a.prioridade);
 return candidatos[0]||{efeito:'nenhum',cor:'vermelho'};
}
function limparCampanha(){
 clearInterval(campanhaTimer);campanhaTimer=null;$('campanha-membros').replaceChildren();delete $('campanha-membros')._mesaHash;campanhaVersao++;campanhaId=null;campanhaCursor=null;campanhaCarregando=false;campanhaPendente=null;campanhaPersonagemAtual='';campanhaIA=false;campanhaIABusy=false;campanhaBloqueada=false;campanhaRodadaDados=null;campanhaAutoChave='';campanhaIniciada=false;campanhaEnviando=false;delete $('campanha-hud').dataset.hash;delete $('campanha-rodada-lista').dataset.hash;$('campanha-hud').replaceChildren();$('campanha-rodada-lista').replaceChildren();campanhaGrupoCache='';campanhaGrimorioCache='';campanhaTrilhaCache='';$('campanha-historia-base').hidden=true;$('campanha-historia-base-texto').replaceChildren();delete $('campanha-historia-base-texto').dataset.hash;$('campanha-grupo-lista').replaceChildren();$('campanha-grimorio').replaceChildren();$('campanha-trilha').replaceChildren();$('campanha-ficha-dialog').close();$('campanha-compartilhar').checked=false;delete $('campanha-uso').dataset.hash;$('campanha-personagem').replaceChildren(new Option('Sem personagem vinculado',''));
 fecharCinema();mesaPainelMestre.limpar();mesaCampanhaSessao.limpar();mesaQuadroPistas.limpar();mesaMapaZonas.limpar();mesaDiscordVoz.limpar();mesaComunicacao.limpar();campanhaHistoricoLimpar();campanhaListaHash=null;campanhaListaDados=[];$('campanha-historico').replaceChildren();$('campanha-membros').replaceChildren();$('campanha-amigo').replaceChildren();$('campanhas-lista').replaceChildren();$('campanha-texto').value='';$('campanha-sala').hidden=true;$('campanhas-lobby').hidden=false;campanhaStatus('');mesaComunicacao.atualizar();
}
let campanhaListaDados=[],campanhaFiltro='ativas',campanhaListaHash=null,campanhaListaCarregando=false,campanhaListaUltima=0;
const campanhaFiltros={ativas:['Em jogo','Nenhuma mesa em jogo. Crie uma campanha ou aceite um convite.'],convites:['Convites','Nenhum convite pendente.'],arquivo:['Arquivo','Nenhuma mesa encerrada.']};
const campanhaCategoria=s=>s.estado==='convidado'&&!s.encerrada?'convites':s.encerrada?'arquivo':'ativas';
function campanhaPintarLista(){
 const alvo=$('campanhas-lista'),foco=document.activeElement?.dataset.campanhaListaAcao;
 for(const b of document.querySelectorAll('[data-campanha-filtro]')){
  const k=b.dataset.campanhaFiltro;b.setAttribute('aria-pressed',String(k===campanhaFiltro));
  b.textContent=campanhaFiltros[k][0]+' · '+campanhaListaDados.filter(x=>campanhaCategoria(x)===k).length;
 }
 const lista=campanhaListaDados.filter(x=>campanhaCategoria(x)===campanhaFiltro);
 alvo.replaceChildren();
 if(!lista.length)alvo.append(el('p',campanhaFiltros[campanhaFiltro][1],'campanha-vazio'));
 for(const mesa of lista){
  const card=el('article','','campanha-cartao'),info=el('div'),acoes=el('div','','campanha-cartao-acoes');
  const convite=mesa.estado==='convidado',modo=mesa.modo_mestre==='ia'?'Mestre IA':'Mestre humano';
  info.append(el('span',modo+' · '+(mesa.minha?'Sua mesa':'Anfitrião: '+mesa.mestre),'campanha-legenda'),el('h3',mesa.titulo));
  if(mesa.descricao)info.append(el('p',mesa.descricao));
  const botao=(rotulo,k,fn)=>{
   const b=el('button',rotulo,k==='abrir'?'principal':'');b.type='button';b.dataset.campanhaListaAcao=mesa.id+':'+k;
   b.onclick=async()=>{
    if(b.disabled||campanhaId)return;
    const v=campanhaVersao;for(const x of acoes.children)x.disabled=true;
    try{await fn(()=>v===campanhaVersao&&mesaTelaVisivel==='campanhas');}
    catch(e){if(v===campanhaVersao)campanhaStatus(e.message);}
    finally{for(const x of acoes.children)x.disabled=x===acoes.firstChild&&convite&&mesa.encerrada;}
   };acoes.append(b);return b;
  };
  const abrir=botao(convite?'Aceitar convite':mesa.encerrada?'Rever história':'Abrir mesa','abrir',async atual=>{
   if(convite)await api(campanhaBase+'/'+mesa.id+'/membros','POST',{acao:'aceitar'});
   if(atual())await abrirCampanha(mesa.id);
   if(convite)notificacoesAtualizar(true);
  });
  abrir.disabled=convite&&mesa.encerrada;
  if(convite)botao('Recusar','recusar',async atual=>{await api(campanhaBase+'/'+mesa.id+'/membros','POST',{acao:'sair'});if(atual())await carregarCampanhas();notificacoesAtualizar(true);});
  card.append(info,acoes);alvo.append(card);
 }
 if(foco){
  const novo=[...alvo.querySelectorAll('button')].find(b=>b.dataset.campanhaListaAcao===foco);
  (novo||[...document.querySelectorAll('[data-campanha-filtro]')].find(b=>b.dataset.campanhaFiltro===campanhaFiltro))?.focus({preventScroll:true});
 }
}
for(const b of document.querySelectorAll('[data-campanha-filtro]'))b.onclick=()=>{campanhaFiltro=b.dataset.campanhaFiltro;campanhaPintarLista();};
async function carregarCampanhas(){
 if(campanhaListaCarregando)return;
 const v=campanhaVersao,alvo=$('campanhas-lista');campanhaListaCarregando=true;campanhaListaUltima=Date.now();
 try{
  const lista=await api(campanhaBase);if(v!==campanhaVersao||mesaTelaVisivel!=='campanhas'||campanhaId)return;
  const hash=JSON.stringify(lista);
  if(campanhaListaHash!==hash){campanhaListaHash=hash;campanhaListaDados=lista;campanhaPintarLista();}
 }catch(e){
  if(v===campanhaVersao){
   if(campanhaListaHash===null)alvo.replaceChildren(el('p','Não foi possível carregar as mesas. Use Atualizar para tentar de novo.','campanha-vazio'));
   campanhaStatus(e.message);
  }
 }finally{campanhaListaCarregando=false;alvo.setAttribute('aria-busy','false');}
}
let campanhaPersonagemAtual='',campanhaFichas=[],campanhaIA=false,campanhaIABusy=false,campanhaIaLocal=false,campanhaOrigemDados=[],campanhaGrupoCache='',campanhaGrimorioCache='',campanhaFichaRetorno=null,campanhaTrilhaCache='',campanhaBloqueada=false,campanhaRodadaDados=null,campanhaAutoChave='',campanhaIniciada=false,campanhaEnviando=false;
const campanhaAbas={mestre:'campanha-mestre-painel',conversa:'campanha-chat',narrativa:'campanha-narrativa-painel',grupo:'campanha-grupo',som:'campanha-som-painel',mesa:'campanha-config',pistas:'campanha-pistas',zonas:'campanha-zonas'};
function campanhaAba(k){for(const [n,id] of Object.entries(campanhaAbas))$(id).hidden=n!==k;for(const b of document.querySelectorAll('[data-campanha-aba]'))b.setAttribute('aria-pressed',String(b.dataset.campanhaAba===k));mesaComunicacao.atualizar();if(k==='mestre')mesaPainelMestre.abrir();if(k==='pistas')mesaQuadroPistas.abrir();if(k==='zonas')mesaMapaZonas.abrir();}
for(const b of document.querySelectorAll('[data-campanha-aba]'))b.onclick=()=>{campanhaAba(b.dataset.campanhaAba);if(b.dataset.campanhaAba==='narrativa'){if(campanhaSeguir)campanhaIrFim();else campanhaPintarHistorico();if($('campanha-sala').dataset.sessaoFoco==='true')$('sessao-foco').focus({preventScroll:true});}};
$('pistas-mestre-atalho').onclick=()=>{$('campanha-pistas-aba').click();$('pistas-titulo').focus();};
$('zonas-mestre-atalho').onclick=()=>{$('campanha-zonas-aba').click();$('zonas-titulo').focus({preventScroll:true});};
$('campanha-som-painel').append($('campanha-efeitos-controles'));
for(const g of GENEROS)$('campanha-genero').add(new Option(g,g,g==='D&D clássico',g==='D&D clássico'));for(const t of TONS)$('campanha-tom').add(new Option(t,t));for(const c of Object.keys(classesVidaDnd))$('campanha-ficha-classe').add(new Option(c,c));
async function campanhaCarregarOrigens(){const v=campanhaVersao,sel=$('campanha-origem'),ant=sel.value;const a=await api('/api/aventuras');if(v!==campanhaVersao||mesaTelaVisivel!=='campanhas')return;campanhaOrigemDados=a;sel.replaceChildren(new Option('Criar nova jornada',''));for(const x of a)sel.add(new Option(x.conteudo?.titulo||'Aventura '+x.id,String(x.id)));if([...sel.options].some(o=>o.value===ant))sel.value=ant;}
$('campanha-origem').onchange=()=>{const a=campanhaOrigemDados.find(x=>String(x.id)===$('campanha-origem').value);if(a){$('campanha-nome').value=String(a.conteudo?.titulo||'').slice(0,100);$('campanha-genero').value=a.genero;$('campanha-tom').value=a.tom;}};
function campanhaPintarHUD(d){
 const p=(d.grupo||[]).find(x=>x.eu);window.MesaImersao?.vida('campanha',p?.pv,campanhaCursor!==null&&!d.encerrada);const alvo=$('campanha-hud'),hash=JSON.stringify(p||null);if(alvo.dataset.hash===hash)return;alvo.dataset.hash=hash;alvo.hidden=!p;alvo.replaceChildren();if(!p)return;
 const topo=el('div','','campanha-hud-topo'),info=el('div');info.append(el('strong',p.nome),el('small','Nível '+p.nivel+' · '+(p.classe||'Narrativo')));const exp=el('div','','campanha-hud-xp');exp.append(el('strong',Number(p.xp).toLocaleString('pt-BR')+' XP'));if(p.progresso?.proximo!=null){const b=el('progress');b.max=Math.max(1,p.progresso.proximo-p.progresso.base);b.value=Math.max(0,p.xp-p.progresso.base);b.setAttribute('aria-label','Experiência até o próximo nível');exp.append(b);}topo.append(info,exp);alvo.append(topo);
 const barra=(nome,v,max,k)=>{const bloco=el('div','','solo-hud-recurso '+k),linha=el('div','','solo-hud-valores'),p=el('progress');linha.append(el('strong',nome),el('span',v+'/'+max));p.max=max;p.value=v;p.setAttribute('aria-label',nome);if(k==='pv')bloco.dataset.vida=v/max<=.25?'critica':v/max<=.5?'baixa':'normal';bloco.append(linha,p);alvo.append(bloco);};barra('Vida (PV)',p.pv,p.pvMax,'pv');if(p.manaMax)barra('Mana (MP)',p.mana,p.manaMax,'mana');
}
function campanhaPintarRodada(d){
 campanhaRodadaDados=d.rodada;campanhaIniciada=d.iaIniciada;const r=d.rodada,euRodada=r?.jogadores.find(x=>x.eu),ocupada=d.encerrada||d.iaOcupada||campanhaIaLocal||campanhaEnviando;
 $('campanha-rodada').hidden=!campanhaIA||!r;$('campanha-dados-livres').hidden=campanhaIA||d.encerrada;
 campanhaBloqueada=campanhaIA&&(!d.iaIniciada||ocupada||r?.fase!=='acoes'||!euRodada?.precisa||euRodada.feito);
 $('campanha-teste-ia').hidden=!campanhaIA||!d.iaIniciada||!euRodada?.teste||euRodada.feito||d.encerrada;
 mesaCampanhaSessao.atualizarAtalhos();
 if(!campanhaIA||!r){$('campanha-passar').hidden=true;return;}
 const a=$('campanha-rodada-lista'),hash=JSON.stringify([r,d.minha,ocupada]);if(a.dataset.hash!==hash){a.dataset.hash=hash;a.replaceChildren();for(const j of r.jogadores){const linha=el('div','','campanha-rodada-jogador'),s=j.feito?(j.passou?'Passou a vez':'Confirmado'):!j.precisa?(r.fase==='testes'?'Sem teste':'Ausente'):(r.fase==='testes'?'Aguardando teste':'Aguardando ação');linha.append(el('strong',j.apelido+(j.eu?' (você)':'')),el('span',s,'campanha-jogador-estado'+(j.feito?' campanha-confirmado':'')));if(d.minha&&!j.eu&&!j.feito&&(r.fase==='acoes'||(j.precisa&&j.disponivel))&&!ocupada){const b=el('button',j.disponivel?'Marcar ausente':'Marcar disponível');b.type='button';b.onclick=()=>campanhaDisponibilidade(!j.disponivel,j.apelido);linha.append(b);}a.append(linha);}}
 const titulo=!d.iaIniciada?'Preparando a mesa':(r.fase==='testes'?'Testes da rodada':'Ações da rodada');
 const tituloEl=$('campanha-rodada-titulo'),tituloTexto=titulo+' · '+r.prontos+'/'+r.total;
 if(tituloEl.textContent!==tituloTexto)tituloEl.textContent=tituloTexto;
 const progresso=$('campanha-rodada-progresso');progresso.hidden=!d.iaIniciada||r.total===0;progresso.max=Math.max(1,r.total);progresso.value=r.prontos;
 $('campanha-rodada').dataset.fase=d.encerrada?'arquivo':ocupada?'ocupada':r.pronta&&d.iaIniciada?'pronta':!d.iaIniciada?'preparo':r.fase;
 $('campanha-disponibilidade').textContent=euRodada?.disponivel?'Estou ausente':'Estou disponível';$('campanha-disponibilidade').disabled=ocupada||!euRodada||euRodada.feito||(r.fase==='testes'&&(!euRodada.precisa||!euRodada.disponivel));
 $('campanha-passar').hidden=!d.iaIniciada||r.fase!=='acoes';$('campanha-passar').disabled=campanhaBloqueada;
 const faltam=r.jogadores.filter(j=>j.precisa&&!j.feito&&!j.eu).map(j=>j.apelido), nom= faltam.slice(0,3).join(', ')+(faltam.length>3?' e mais '+(faltam.length-3):'');
 const estado=d.encerrada?'Mesa encerrada. O histórico continua disponível.':d.iaOcupada||campanhaIaLocal?'Mestre IA narrando…':!d.iaIniciada?'Convide os amigos na aba Mesa. Quando estiverem prontos, inicie a aventura.':r.total===0?'Ninguém disponível. Abra as confirmações para mudar a presença.':r.pronta?'Todos confirmaram. A rodada está pronta para narrar.':euRodada?.precisa&&!euRodada.feito?(r.fase==='testes'?'Sua vez: role o teste solicitado.':'Sua vez: confirme uma ação ou passe a vez.'):(euRodada?.feito?'Você já confirmou. ':'')+(nom?'Aguardando: '+nom+'.':'Aguardando o grupo.');
 const status=$('campanha-ia-status');if(status.textContent!==estado)status.textContent=estado;
 $('campanha-narrar-ia').hidden=d.encerrada||(d.iaIniciada&&!r.pronta&&!d.iaOcupada&&!campanhaIaLocal);
 $('campanha-narrar-ia').disabled=ocupada||(d.iaIniciada?!r.pronta:r.total===0);$('campanha-narrar-ia').textContent=d.iaIniciada?'Narrar rodada':'Iniciar narração';
 $('campanha-evento').hidden=d.encerrada||!d.iaIniciada||r.fase!=='acoes'||!euRodada?.precisa||euRodada.feito;
 $('campanha-evento').querySelector('button[type=submit]').textContent='Confirmar minha ação';$('campanha-evento').querySelector('button[type=submit]').disabled=campanhaBloqueada;
 if(euRodada?.teste){const t=euRodada.teste,c=t.config,formato=n=>n>0?' + '+n:n<0?' − '+Math.abs(n):'';$('campanha-teste-nome').textContent=t.nome;$('campanha-teste-calculo').textContent=(c.critico?'Crítico: ':'')+(c.quantidade*(c.critico?2:1))+'d'+c.lados+(c.extraQuantidade?' + '+(c.extraQuantidade*(c.critico?2:1))+'d'+c.extraLados:'')+formato(c.modificador)+(c.alvo!==null?' · CD/CA '+c.alvo:'')+(c.vantagem!=='normal'?' · '+c.vantagem:'');$('campanha-teste-rolar').disabled=ocupada||euRodada.feito;}
}
async function campanhaDisponibilidade(disponivel,apelido){const id=campanhaId,v=campanhaVersao;if(!id)return;if(!disponivel&&(apelido||campanhaRodadaDados?.fase==='testes')&&!confirm('Marcar '+(apelido||'você')+' como ausente? '+(campanhaRodadaDados?.fase==='testes'?'O teste pendente será dispensado sem recompensa.':'A rodada não aguardará esta pessoa.')))return;try{await api(campanhaBase+'/'+id+'/disponibilidade','POST',{disponivel,...(apelido?{apelido}:{})});if(v!==campanhaVersao)return;await atualizarCampanha();if(campanhaIniciada&&campanhaRodadaDados?.pronta&&!campanhaIABusy)await campanhaNarrar();}catch(e){if(v===campanhaVersao)campanhaStatus(e.message);}}
$('campanha-disponibilidade').onclick=()=>{const j=campanhaRodadaDados?.jogadores.find(x=>x.eu);if(j)campanhaDisponibilidade(!j.disponivel);};
$('campanha-passar').onclick=()=>{if(!campanhaBloqueada&&confirm('Confirmar que você passa a vez nesta rodada?'))enviarEventoCampanha({tipo:'acao',texto:'Passou a vez.',passouVez:true});};
$('campanha-teste-rolar').onclick=async()=>{
 const j=campanhaRodadaDados?.jogadores.find(x=>x.eu),id=campanhaId,v=campanhaVersao,b=$('campanha-teste-rolar');
 if(!j?.teste||j.feito||campanhaIABusy||campanhaEnviando||b.disabled||!id)return;
 const c=j.teste.config,assinatura=JSON.stringify(j.teste),fase=campanhaRodadaDados.fase;
 if(window.MesaDadosGesto&&!(await window.MesaDadosGesto.preparar({faces:c.lados,quantidade:c.vantagem!=='normal'?2:c.quantidade*(c.critico?2:1),rotulo:$('campanha-teste-calculo').textContent,tipo:'Teste da campanha'})))return;
 const atual=campanhaRodadaDados?.jogadores.find(x=>x.eu);
 if(id!==campanhaId||v!==campanhaVersao||mesaTelaVisivel!=='campanhas'||campanhaEncerrada||campanhaIABusy||campanhaEnviando||b.disabled||!atual?.teste||atual.feito||campanhaRodadaDados.fase!==fase||JSON.stringify(atual.teste)!==assinatura){if(id===campanhaId)campanhaStatus('O teste mudou. Confira o teste atual antes de rolar.');return;}
 enviarEventoCampanha({tipo:'dado',faces:c.lados});
};
function campanhaFichaPrevia(){const classe=$('campanha-ficha-classe').value,s=sugestoesDnd[classe],cenario=$('campanha-ficha-cenario').value,alvo=$('campanha-ficha-previa');alvo.replaceChildren();if(!s)return;const a=s.valores,vida=classesVidaDnd[classe][0]+Math.floor((a[2]-10)/2);alvo.append(el('strong','Nível 1 · '+vida+' PV · 0 XP'),el('p',atributosDnd.map(([k,n],i)=>n+' '+a[i]).join(' · ')),el('strong','Inventário inicial'));for(const item of [...new Set([...(kitsDnd[classe]||[]),...(kitPorCenario[cenario]||[])])])alvo.append(el('p','• '+item));}
$('campanha-ficha-classe').onchange=campanhaFichaPrevia;$('campanha-ficha-cenario').onchange=campanhaFichaPrevia;
function campanhaPintarGrupo(d){
 const cache=JSON.stringify([d.grupo||[],d.encerrada]);if(cache!==campanhaGrupoCache){campanhaGrupoCache=cache;const alvo=$('campanha-grupo-lista'),abertos=new Set([...alvo.querySelectorAll('details[open]')].map(x=>x.dataset.apelido));alvo.replaceChildren();for(const p of d.grupo||[]){const card=el('details','','solo-ficha-item');card.dataset.apelido=p.apelido;card.open=abertos.has(p.apelido)||p.eu;card.append(el('summary',p.nome+' · '+p.apelido+' · nível '+p.nivel),el('p',(p.classe||'Narrativo')+' · '+p.xp+' XP','suave'));barraRecurso(card,'Vida',p.pv,p.pvMax,'mesa-vida');if(p.manaMax)barraRecurso(card,'Mana',p.mana,p.manaMax,'mesa-mana');if(p.progresso?.proximo!=null){const x=el('div');pintarXP(x,p.progresso);card.append(x);}if(p.regras)card.append(el('p','CA '+p.regras.ca+' · Iniciativa '+(p.regras.iniciativa>=0?'+':'')+p.regras.iniciativa+' · Percepção passiva '+p.regras.percepcaoPassiva+(p.regras.magia?' · CD de magia '+p.regras.magia.cd:'')));if(Object.keys(p.atributos||{}).length)card.append(el('p',Object.entries(p.atributos).map(([k,v])=>k.toUpperCase()+' '+v).join(' · ')));if(p.eu&&!campanhaIA&&!d.encerrada){const b=el('button','Ajustar meus recursos','guia-abrir');b.type='button';b.onclick=async()=>{const pv=prompt('PV atuais (0 a '+p.pvMax+')',String(p.pv));if(pv===null)return;const mana=p.manaMax?prompt('Mana atual (0 a '+p.manaMax+')',String(p.mana)):'0';if(mana===null)return;try{await api(campanhaBase+'/'+campanhaId+'/recursos','POST',{pv:Number(pv),mana:Number(mana)});await atualizarCampanha();}catch(e){campanhaStatus(e.message);}};card.append(b);}for(const [k,n] of [['inventario','Inventário'],['feiticos','Magias'],['habilidades','Habilidades']]){const sub=el('details');sub.append(el('summary',n+' ('+(p[k]?.length||0)+')'));for(const h of p[k]||[])sub.append(el('p',h.nome+(h.quantidade!==undefined?' ×'+h.quantidade:'')+(h.preparada===true?' · Preparada':'')+(h.descricao?' — '+h.descricao:'')));if(!p[k]?.length)sub.append(el('p','Sem registros.','suave'));card.append(sub);}alvo.append(card);}if(!alvo.children.length)alvo.append(el('p','Vincule sua ficha e autorize a visualização para compartilhar com o grupo.','suave'));}
 const g=d.grimorio,hash=JSON.stringify([g,d.encerrada,d.iaOcupada]);if(hash!==campanhaGrimorioCache){campanhaGrimorioCache=hash;const alvo=$('campanha-grimorio');alvo.replaceChildren();if(g&&!d.encerrada){montarPreparacaoMagias(alvo,g,async ids=>{await api(campanhaBase+'/'+campanhaId+'/preparar-magias','POST',{magias:ids});await atualizarCampanha();},()=>d.iaOcupada||d.encerrada);if(!campanhaIA){const texto=el('p','Registre o descanso somente depois da confirmação do mestre.','suave');alvo.append(texto);for(const tipo of ['curto','longo']){const b=el('button','Registrar descanso '+tipo);b.type='button';b.onclick=async()=>{if(!confirm('O mestre confirmou o descanso '+tipo+'?'))return;b.disabled=true;try{await api(campanhaBase+'/'+campanhaId+'/descanso-magias','POST',{tipo});await atualizarCampanha();}catch(e){texto.textContent=e.message;}finally{b.disabled=false;}};alvo.append(b);}}}}
}
function campanhaPintarUso(d){const sel=$('campanha-uso'),ant=sel.value,ops=(d.opcoes||[]).filter(x=>campanhaIA||x.id.startsWith('magia:')),hash=JSON.stringify(ops);if(sel.dataset.hash===hash)return;sel.dataset.hash=hash;sel.replaceChildren(new Option('Sem recurso',''));for(const x of ops)sel.add(new Option(x.nome,x.id));if([...sel.options].some(o=>o.value===ant))sel.value=ant;}
$('campanha-criar-ficha').onclick=()=>{campanhaFichaPrevia();$('campanha-ficha-dialog').showModal();};$('campanha-ficha-fechar').onclick=()=>$('campanha-ficha-dialog').close();$('campanha-ficha-editor').onclick=()=>{campanhaFichaRetorno={id:campanhaId,sessao:eu.perfilSessao};$('campanha-ficha-dialog').close();navegarMesa('personagens',()=>{limparFicha();});};
$('campanha-ficha-nova').onsubmit=async ev=>{ev.preventDefault();const b=ev.currentTarget.querySelector('button[type=submit]'),nome=$('campanha-ficha-nome').value.trim(),classe=$('campanha-ficha-classe').value,id=campanhaId,v=campanhaVersao;b.disabled=true;try{await api(campanhaBase+'/'+id+'/ficha-nova','POST',{dados:{nome,classe,especie:$('campanha-ficha-especie').value.trim(),antecedente:$('campanha-ficha-antecedente').value.trim(),cenario:$('campanha-ficha-cenario').value},compartilhar:$('campanha-ficha-publica').checked});if(v!==campanhaVersao)return;$('campanha-ficha-dialog').close();await atualizarCampanha();await carregarPersonagensCampanha();campanhaStatus('Ficha criada e vinculada.');}catch(e){if(v===campanhaVersao)campanhaStatus(e.message);}finally{b.disabled=false;}};
async function campanhaNarrar(){if(!campanhaId||campanhaEncerrada||!campanhaIA||campanhaIaLocal||campanhaIABusy||(campanhaIniciada&&!campanhaRodadaDados?.pronta))return;const id=campanhaId,v=campanhaVersao;campanhaIaLocal=true;$('campanha-narrar-ia').disabled=true;campanhaStatus('Mestre IA narrando para o grupo...');try{await api(campanhaBase+'/'+id+'/narrar','POST',{});if(v===campanhaVersao)campanhaStatus('');}catch(e){if(v===campanhaVersao)campanhaStatus(e.message);}finally{campanhaIaLocal=false;if(v===campanhaVersao){await atualizarCampanha();}}}
$('campanha-narrar-ia').onclick=campanhaNarrar;
function pintarPraticaCampanha(){const sel=$('campanha-pratica'),ant=sel.value,f=campanhaFichas.find(x=>String(x.id)===String(campanhaPersonagemAtual));sel.replaceChildren(new Option('Sem prática',''));const nivel=f?.progressao?.nivel??Math.min(20,1+Math.floor(Math.sqrt((f?.progressao?.total||0)/100)));for(const h of f?.habilidadesDisponiveis||[]){const o=new Option(h.nome+' · '+dominioHabilidade(h).grau,h.id);o.disabled=nivel<h.nivelMin;sel.add(o);}if([...sel.options].some(o=>o.value===ant&&!o.disabled))sel.value=ant;$('campanha-pratica-campo').hidden=campanhaIA||campanhaMestre||$('campanha-tipo').value!=='acao'||!f;}
async function carregarPersonagensCampanha(){
 const v=campanhaVersao,lista=await api('/api/personagens');
 if(v!==campanhaVersao)return;
 const sel=$('campanha-personagem');sel.replaceChildren(new Option('Sem personagem vinculado',''));
 for(const f of lista)sel.append(new Option(f.nome,String(f.id)));
 sel.value=campanhaPersonagemAtual;campanhaFichas=lista;pintarPraticaCampanha();
}
$('campanha-personagem-form').onsubmit=async ev=>{
 ev.preventDefault();if(!campanhaId)return;const v=campanhaVersao,b=ev.currentTarget.querySelector('button');b.disabled=true;
 try{await api(campanhaBase+'/'+campanhaId+'/personagem','POST',{personagem:$('campanha-personagem').value||null,compartilhar:$('campanha-compartilhar').checked});if(v!==campanhaVersao)return;await atualizarCampanha();await carregarPersonagensCampanha();campanhaStatus('Personagem vinculado.');}catch(e){if(v===campanhaVersao)campanhaStatus(e.message);}finally{b.disabled=false;}
};
async function preencherConvites(){
 const v=campanhaVersao;const lista=await api('/api/comunidade/amigos');if(v!==campanhaVersao)return;
 const sel=$('campanha-amigo');sel.replaceChildren(new Option('Escolha um amigo',''));for(const a of lista.filter(a=>a.estado==='aceita'))sel.append(new Option(a.apelido,a.apelido));
}
function atualizarTipoCampanha(){$('campanha-efeitos').hidden=campanhaIA||!campanhaMestre||$('campanha-tipo').value!=='narracao';$('campanha-uso-campo').hidden=$('campanha-tipo').value!=='acao'||!campanhaPersonagemAtual||(!campanhaIA&&$('campanha-uso').options.length<=1);pintarPraticaCampanha();}
$('campanha-tipo').onchange=atualizarTipoCampanha;
let campanhaSeguir=true,campanhaNovas=0;
function campanhaPintarHistorico(){
 const b=$('campanha-ir-fim');b.hidden=campanhaSeguir&&!campanhaNovas;
 b.textContent=campanhaNovas?'↓ '+campanhaNovas+(campanhaNovas===1?' nova entrada':' novas entradas'):'↓ Ir para o fim';
}
function campanhaHistoricoLimpar(){
 campanhaSeguir=true;campanhaNovas=0;$('campanha-evento-status').textContent='';$('campanha-historico-aviso').textContent='';$('campanha-historico-vazio').hidden=true;campanhaPintarHistorico();
}
function campanhaIrFim(){
 const h=$('campanha-historico');h.scrollTop=h.scrollHeight;campanhaSeguir=true;campanhaNovas=0;$('campanha-historico-aviso').textContent='';campanhaPintarHistorico();
}
$('campanha-historico').addEventListener('scroll',()=>{
 if($('campanha-narrativa-painel').hidden)return;
 const h=$('campanha-historico');campanhaSeguir=h.scrollHeight-h.scrollTop-h.clientHeight<56;
 if(campanhaSeguir){campanhaNovas=0;$('campanha-historico-aviso').textContent='';}
 campanhaPintarHistorico();
},{passive:true});
$('campanha-ir-fim').onclick=()=>{$('campanha-historico').focus({preventScroll:true});campanhaIrFim();};
async function abrirCampanha(id){
 campanhaVersao++;$('campanha-membros').replaceChildren();delete $('campanha-membros')._mesaHash;mesaPainelMestre.limpar();mesaCampanhaSessao.limpar();mesaQuadroPistas.limpar();mesaMapaZonas.limpar();mesaDiscordVoz.limpar();mesaComunicacao.limpar();campanhaAutoChave='';campanhaRodadaDados=null;campanhaIniciada=false;campanhaEnviando=false;delete $('campanha-hud').dataset.hash;delete $('campanha-rodada-lista').dataset.hash;campanhaGrupoCache='';campanhaGrimorioCache='';campanhaTrilhaCache='';delete $('campanha-uso').dataset.hash;campanhaAba('narrativa');$('campanha-rodada-detalhes').open=false;$('campanha-dados-livres').open=false;campanhaHistoricoLimpar();$('campanha-rodada').hidden=true;$('campanha-hud').hidden=true;$('campanha-evento').hidden=true;$('campanha-teste-ia').hidden=true;$('campanha-dados-livres').hidden=true;$('campanha-sala-titulo').textContent='Abrindo mesa…';$('campanha-modo-label').textContent='';$('campanha-tipo').value='acao';campanhaId=String(id);campanhaCursor=null;campanhaPendente=null;campanhaCarregando=false;$('campanha-historico').replaceChildren();$('campanha-texto').value='';$('campanhas-lobby').hidden=true;$('campanha-sala').hidden=false;
 campanhaStatus('');mesaComunicacao.atualizar();$('campanha-sala-titulo').focus({preventScroll:true});await atualizarCampanha();if(campanhaId===String(id)){await carregarPersonagensCampanha().catch(e=>campanhaStatus(e.message));if(campanhaMestre&&!campanhaEncerrada)await preencherConvites().catch(e=>campanhaStatus(e.message));}
}
async function atualizarCampanha(){
 if(!campanhaId||campanhaCarregando||document.hidden||!navigator.onLine)return;
 const v=campanhaVersao,id=campanhaId,cursor=campanhaCursor;
 campanhaCarregando=true;let atualizada=false;
 try{
 const d=await api(campanhaBase+'/'+id+'?'+mesaComunicacao.consulta(cursor));
 if(v!==campanhaVersao||mesaTelaVisivel!=='campanhas')return;
 window.MesaImersao?.iniciar('campanha',id,d.modoMestre);
 mesaComunicacao.receber(d.conversa,d.encerrada);
 mesaDiscordVoz.mostrar({id,link:d.discordVoz,anfitriao:d.minha,encerrada:d.encerrada,salvar:link=>api(campanhaBase+'/'+id+'/discord-voz','PATCH',{link})});
 mesaQuadroPistas.sala({chave:v,humana:d.modoMestre==='humano',api:(m,b)=>api(campanhaBase+'/'+id+'/pistas',m,b)});
 mesaMapaZonas.sala({chave:v,humana:d.modoMestre==='humano',api:(m,b)=>api(campanhaBase+'/'+id+'/mapa',m,b)});
 mesaCampanhaSessao.mostrar({id,escopo:v,dados:d.sessao,editar:d.minha&&d.modoMestre==='humano',arquivada:d.encerrada,
  segue:()=>campanhaSeguir,irFim:campanhaIrFim,atualizar:atualizarCampanha,
  salvar:(k,corpo)=>api(campanhaBase+'/'+id+'/sessao/'+k,'PATCH',corpo),
  abrirAba:k=>{const b=document.querySelector('[data-campanha-aba="'+k+'"]');b?.click();if(k==='zonas')$('zonas-titulo').focus({preventScroll:true});else b?.focus();},
  nomeTrilha:k=>k&&Object.hasOwn(sons,k)&&!musicaFaixaExterna(sons[k])?sons[k][0]:null,
  tocar:async k=>{
   if(musicaBotao.disabled)return 'Aguarde a música atual carregar.';
   if(musicaSelecionada.value===k&&!musicaGlobal.paused)return 'Esta trilha já está tocando.';
   if(musicaSelecionada.value!==k){musicaSelecionada.value=k;musicaSelecionada.onchange();}
   await musicaBotao.onclick();
   return musicaGlobal.paused?musicaStatus.textContent:'';
  }
 });

 campanhaMestre=d.minha;campanhaEncerrada=d.encerrada;campanhaIA=d.modoMestre==='ia';mesaPainelMestre.sala(id,d.minha&&d.modoMestre==='humano',d.encerrada);campanhaIABusy=d.iaOcupada;campanhaBloqueada=false;$('campanha-modo-label').textContent=(campanhaIA?'Mestre IA':'Mestre humano')+' · '+(d.modoRecursos==='mana'?'Mana':'Recursos padrão')+(d.encerrada?' · Arquivo':' · Mesa privada');
 const base=$('campanha-historia-base');base.hidden=campanhaIA||!d.minha||!d.origem?.titulo;const origemTexto=$('campanha-historia-base-texto'),historia=JSON.stringify(d.origem||{});if(origemTexto.dataset.hash!==historia){origemTexto.dataset.hash=historia;origemTexto.replaceChildren();if(!base.hidden){origemTexto.append(el('h3',d.origem.titulo),el('p',d.origem.gancho||''));for(const l of d.origem.locais||[])origemTexto.append(el('p',l));for(const n of d.origem.npcs||[])origemTexto.append(el('p',n.nome+' — '+n.descricao));if(d.origem.vilao)origemTexto.append(el('p','Vilão: '+d.origem.vilao));}}
 const trilha=JSON.stringify([d.titulo,d.origem?.trilha]);if(trilha!==campanhaTrilhaCache){campanhaTrilhaCache=trilha;$('campanha-trilha').replaceChildren();playerDaHistoria($('campanha-trilha'),'','',d.origem?.trilha||'',d.titulo);}
 $('campanha-sala-titulo').textContent=d.titulo;$('campanha-sala-desc').textContent=d.descricao;
 $('campanha-convidar').hidden=!d.minha||d.encerrada;$('campanha-evento').hidden=d.encerrada;$('campanha-rolar').disabled=d.encerrada||campanhaBloqueada;$('campanha-evento').querySelector('button[type=submit]').disabled=campanhaBloqueada||campanhaEnviando;
 $('campanha-sair').textContent=d.minha?'Encerrar campanha':'Sair da campanha';$('campanha-sair').disabled=d.minha&&d.encerrada;
 $('campanha-narracao').disabled=campanhaIA||!d.minha;if((campanhaIA||!d.minha)&&$('campanha-tipo').value==='narracao')$('campanha-tipo').value='acao';atualizarTipoCampanha();
 const membros=$('campanha-membros'),membrosHash=JSON.stringify([id,d.minha,d.encerrada,campanhaIA,d.membros]);
 $('campanha-personagem-form').hidden=d.encerrada;const anteriorFicha=campanhaPersonagemAtual;campanhaPersonagemAtual=d.membros.find(m=>m.eu)?.personagem_id||'';if(anteriorFicha!==campanhaPersonagemAtual||!cursor){$('campanha-compartilhar').checked=d.compartilhar===true;if([...$('campanha-personagem').options].some(o=>o.value===campanhaPersonagemAtual))$('campanha-personagem').value=campanhaPersonagemAtual;}$('campanha-criar-ficha').hidden=!!campanhaPersonagemAtual;campanhaPintarGrupo(d);campanhaPintarHUD(d);campanhaPintarUso(d);campanhaPintarRodada(d);atualizarTipoCampanha();if(!campanhaIA)$('campanha-evento').querySelector('button[type=submit]').textContent='Enviar para a mesa';
 if(membros._mesaHash!==membrosHash){membros._mesaHash=membrosHash;membros.replaceChildren();
 for(const m of d.membros){const linha=el('div','','mesa-amigo-linha');linha.append(el('strong',m.apelido+(m.personagem?' · '+m.personagem:'')+(m.mestre?(campanhaIA?' · Anfitrião':' · Mestre'):m.estado==='convidado'?' · Convidado':'')));
 if(!campanhaIA&&d.minha&&!m.eu&&!d.encerrada&&m.estado==='ativo'&&m.personagem){const xp=el('button','Conceder XP');xp.type='button';xp.onclick=async()=>{const id=campanhaId,entrada=prompt('XP para '+m.personagem+' (1 a 1000):');if(entrada===null)return;const quantidade=Number(entrada);if(!Number.isInteger(quantidade)||quantidade<1||quantidade>1000){campanhaStatus('Informe um XP inteiro de 1 a 1000.');return;}const a=id+':'+m.apelido+':'+quantidade;const chave=mesaXPPendente.get(a)||crypto.randomUUID();mesaXPPendente.set(a,chave);xp.disabled=true;try{const r=await api(campanhaBase+'/'+id+'/xp','POST',{apelido:m.apelido,quantidade,chave});mesaXPPendente.delete(a);campanhaStatus(r.duplicado?'Recompensa já registrada.':r.ganho+' XP concedido.');}catch(e){campanhaStatus(e.message);}finally{xp.disabled=false;}};linha.append(xp);}
 if(d.minha&&!m.eu&&!d.encerrada){const b=el('button','Remover');b.type='button';b.onclick=()=>acaoMembroCampanha('remover',m.apelido);linha.append(b);}membros.append(linha);}}
 const h=$('campanha-historico'),primeira=cursor===null,seguir=primeira||campanhaSeguir;const nomes={narracao:'Narração',acao:'Ação',fala:'Fala',dado:'Dado'};
 const cinema=[];
 for(const e of d.eventos){if(e.tipo==='narracao')window.MesaImersao?.narrar('campanha',e.texto,primeira);if(!primeira&&e.tipo==='dado'&&/ · 20 natural$/.test(e.texto))window.MesaImersao?.dado('campanha',true,false);const item=el('article','','mesa-chat-bolha');item.dataset.tipo=e.tipo;item.append(el('strong',e.apelido+(e.personagem_nome?' · '+e.personagem_nome:'')+' · '+nomes[e.tipo]),el('p',e.texto),el('small',new Date(e.criado_em).toLocaleTimeString('pt-BR')));if(e.pratica){const status=el('p','Prática: '+e.pratica.nome+' · '+({pendente:'aguardando mestre',aprovada:'aprovada',recusada:'recusada',limite:'limite atingido'}[e.pratica.status]||e.pratica.status),'suave');item.append(status);if(d.minha&&!d.encerrada&&e.pratica.status==='pendente'){const controles=el('div','','item-ficha-linha');for(const aprovar of [true,false]){const b=el('button',aprovar?'Aprovar +5':'Recusar');b.type='button';b.onclick=async()=>{for(const x of controles.querySelectorAll('button'))x.disabled=true;try{const r=await api(campanhaBase+'/'+id+'/pratica','POST',{evento:e.id,aprovar});status.textContent='Prática: '+e.pratica.nome+' · '+r.status;controles.remove();campanhaStatus(r.ganho?'Proficiência concedida.':'Prática avaliada.');await atualizarCampanha();}catch(err){campanhaStatus(err.message);for(const x of controles.querySelectorAll('button'))x.disabled=false;}};controles.append(b);}item.append(controles);}}h.append(item);campanhaCursor=e.id;
 for(const x of e.resultados||[])item.append(el('p',x,'mesa-xp-recompensa'));const efeito=e.narrador_ia?{...e,...detectarCinema(e.texto)}:e;if(efeito.efeito!=='nenhum'&&Object.hasOwn(cinemaDuracoes,efeito.efeito)){cinemaReplay(item,efeito);if(cursor)cinema.push(efeito);}}
 // Uma sala vazia não deve reproduzir efeitos históricos ao entrar.
 if(!campanhaCursor)campanhaCursor='0';
 for(const e of cinema)exibirCinema(e);
  $('campanha-historico-vazio').hidden=!!h.childElementCount;
 if(d.eventos.length){
  while(h.children.length>(seguir?300:500))h.firstChild.remove();
  if(seguir){campanhaSeguir=true;if(!$('campanha-narrativa-painel').hidden)campanhaIrFim();}
  else{campanhaNovas+=d.eventos.length;$('campanha-historico-aviso').textContent=campanhaNovas+' novas entradas no histórico da mesa.';campanhaPintarHistorico();}
 }
 atualizada=true;
 }catch(e){if(v===campanhaVersao){campanhaStatus(e.message);if([403,404].includes(e.status)){limparCampanha();campanhaStatus(e.message);iniciarCampanhas();}}}
 finally{if(v===campanhaVersao){campanhaCarregando=false;const r=campanhaRodadaDados;if(atualizada&&campanhaIA&&campanhaIniciada&&r?.pronta&&r.souUltimo&&!campanhaIaLocal&&!campanhaIABusy&&!campanhaEnviando&&!campanhaEncerrada&&campanhaAutoChave!==r.chave){campanhaAutoChave=r.chave;campanhaNarrar();}}}
}
async function acaoMembroCampanha(acao,apelido){
 if(!campanhaId)return;if(['sair','remover','encerrar'].includes(acao)&&!confirm('Confirma '+acao+'?'))return;
 try{await api(campanhaBase+'/'+campanhaId+'/membros','POST',{acao,apelido});if(acao==='sair'||acao==='encerrar'){limparCampanha();iniciarCampanhas();}else await atualizarCampanha();campanhaStatus('Operação concluída.');}catch(e){campanhaStatus(e.message);}
}
async function enviarEventoCampanha(d){
 if(!campanhaId||campanhaEncerrada||campanhaEnviando)return;
 const id=campanhaId,v=campanhaVersao,assinatura=JSON.stringify(d),status=$('campanha-evento-status');campanhaEnviando=true;
 const textoNoCompositor=d.tipo!=='dado'&&!d.passouVez;if(textoNoCompositor)status.textContent='Enviando…';
 if(!campanhaPendente||campanhaPendente.assinatura!==assinatura)campanhaPendente={assinatura,corpo:{...d,chave:crypto.randomUUID()}};
 try{await api(campanhaBase+'/'+id+'/eventos','POST',campanhaPendente.corpo);if(v!==campanhaVersao)return;campanhaPendente=null;if(d.usoRecurso)$('campanha-uso').value='';if(d.tipo!=='dado'&&!d.passouVez&&$('campanha-texto').value.trim()===d.texto)$('campanha-texto').value='';status.textContent='';campanhaStatus('');if(d.tipo==='dado'){acessibilidadeSomDado();window.MesaImersao?.dado('campanha');}}catch(e){if(v===campanhaVersao){if(textoNoCompositor)status.textContent=e.message;else campanhaStatus(e.message);}}finally{if(v===campanhaVersao){campanhaEnviando=false;await atualizarCampanha();}}
}
$('campanhas-criar').onsubmit=async ev=>{ev.preventDefault();const b=ev.currentTarget.querySelector('button');b.disabled=true;try{const s=await api(campanhaBase,'POST',{titulo:$('campanha-nome').value.trim(),descricao:$('campanha-desc').value.trim(),aventuraId:$('campanha-origem').value||null,genero:$('campanha-genero').value,tom:$('campanha-tom').value,modoMestre:$('campanha-mestre-modo').value,modoRecursos:$('campanha-modo-recursos').value});ev.target.reset();$('campanha-criacao').open=false;await abrirCampanha(s.id);}catch(e){campanhaStatus(e.message);}finally{b.disabled=false;}};
$('campanha-convidar').onsubmit=ev=>{ev.preventDefault();acaoMembroCampanha('convidar',$('campanha-amigo').value);};
$('campanha-sair').onclick=()=>acaoMembroCampanha(campanhaMestre?'encerrar':'sair');
$('campanha-voltar').onclick=()=>{limparCampanha();iniciarCampanhas();$('campanhas-titulo').focus({preventScroll:true});};
$('campanhas-atualizar').onclick=carregarCampanhas;
$('campanha-evento').onsubmit=async ev=>{ev.preventDefault();if(campanhaIA&&campanhaBloqueada)return;const b=ev.currentTarget.querySelector('button[type=submit]'),campo=$('campanha-texto'),texto=campo.value.trim();if(!texto)return;campo.readOnly=true;b.disabled=true;const tipo=$('campanha-tipo').value,det=detectarCinema(texto),efeito=tipo==='narracao'?($('campanha-efeito').value==='auto'?det.efeito:$('campanha-efeito').value):'nenhum',cor=$('campanha-cor').value==='auto'?det.cor:$('campanha-cor').value;try{await enviarEventoCampanha({tipo,texto,efeito,cor,habilidadeId:tipo==='acao'&&!campanhaMestre&&!campanhaIA?$('campanha-pratica').value||null:null,usoRecurso:tipo==='acao'?$('campanha-uso').value||null:null});}finally{campo.readOnly=false;b.disabled=campanhaEncerrada||campanhaBloqueada;}};
$('campanha-rolar').onclick=async()=>{
 const b=$('campanha-rolar'),id=campanhaId,v=campanhaVersao;
 if(campanhaIA||campanhaEncerrada||campanhaEnviando||!id||b.disabled)return;
 const d={tipo:'dado',faces:Number($('campanha-dado').value),quantidade:Number($('campanha-dado-quantidade').value),modificador:Number($('campanha-dado-modificador').value)};
 if(window.MesaDadosGesto&&!(await window.MesaDadosGesto.preparar({faces:d.faces,quantidade:d.quantidade,rotulo:d.quantidade+'d'+d.faces+(d.modificador?' '+(d.modificador>0?'+':'−')+' '+Math.abs(d.modificador):''),tipo:'Rolagem para a mesa'})))return;
 if(id!==campanhaId||v!==campanhaVersao||mesaTelaVisivel!=='campanhas'||campanhaIA||campanhaEncerrada||campanhaEnviando||b.disabled)return;
 b.disabled=true;try{await enviarEventoCampanha(d);}finally{if(v===campanhaVersao)b.disabled=campanhaEncerrada||campanhaBloqueada;}
};
function iniciarCampanhas(){if(campanhaFichaRetorno){const r=campanhaFichaRetorno;campanhaFichaRetorno=null;if(r.sessao===eu.perfilSessao)abrirCampanha(r.id).catch(e=>campanhaStatus(e.message));}if(!campanhaTimer)campanhaTimer=setInterval(()=>{if(mesaTelaVisivel!=='campanhas'||document.hidden||!navigator.onLine)return;if(campanhaId){if(!campanhaEncerrada){atualizarCampanha();mesaQuadroPistas.atualizar();mesaMapaZonas.atualizar();}}else if(Date.now()-campanhaListaUltima>=20000)carregarCampanhas();},5000);if(!campanhaId){carregarCampanhas();campanhaCarregarOrigens().catch(e=>campanhaStatus(e.message));}}
// ---- Conta e recuperação de acesso ----
const formulariosConta = ['f-login','f-cadastro','f-recuperar','f-redefinir'];
// Feedback de formato local, sem enviar o endereço enquanto a pessoa digita.
for(const id of ['l-email','c-email','r-email']){
 const campo=$(id),status=el('p','','mesa-email-feedback');
 status.id=id+'-feedback';status.setAttribute('aria-live','polite');status.setAttribute('aria-atomic','true');
 campo.maxLength=254;campo.setAttribute('aria-describedby',status.id);
 campo.after(status);
 let timer;
 function validar(exibir){
  const valor=campo.value.trim();
  const valido=valor!==''&&campo.validity.typeMismatch===false&&
   (typeof window.mesaEmailValido==='function'?window.mesaEmailValido(valor):/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor));
  const mensagem=valor&&!valido?'Informe um e-mail válido.':'';
  campo.setCustomValidity(mensagem);
  campo.setAttribute('aria-invalid',String(Boolean(mensagem)));
  if(exibir){
   status.textContent=valor?(valido?'Formato de e-mail válido.':mensagem):'';
   status.classList.toggle('email-erro',Boolean(mensagem));
   status.classList.toggle('email-ok',valido);
  }
 }
 campo.addEventListener('input',()=>{validar(false);clearTimeout(timer);timer=setTimeout(()=>validar(true),450);});
 campo.addEventListener('blur',()=>{clearTimeout(timer);validar(true);});
 campo.addEventListener('change',()=>validar(true));
 campo.addEventListener('invalid',()=>validar(true));
 campo.form?.addEventListener('submit',ev=>{validar(true);if(!campo.checkValidity()){ev.preventDefault();ev.stopImmediatePropagation();campo.reportValidity();}},{capture:true});
}

function abrirFormularioConta(id) {
  formulariosConta.forEach(chave => { $(chave).hidden = chave !== id; });
}
function limparRedefinicao() {
 tokenRecuperacao = null;
 $('f-redefinir').reset();
 $('redefinir-status').textContent = '';
}
function abrirRecuperacao(mensagem = '') {
 limparRedefinicao();
 $('r-email').value = $('l-email').value;
 $('recuperar-status').textContent = mensagem;
 $('recuperar-ajuda').hidden = true;
 abrirFormularioConta('f-recuperar');
 aviso('');
 $('r-email').focus();
}
function abrirRedefinicaoInicial() {
 mostrar('conta');
 if (!/^[a-f0-9]{64}$/.test(tokenRecuperacao)) {
  abrirRecuperacao('Este link é inválido. Solicite outro.');
  return;
 }
 abrirFormularioConta('f-redefinir');
 $('nova-senha').focus();
}
$('voltar-inicio').onclick = () => { limparRedefinicao(); abrirFormularioConta('f-login'); navegarMesa('gerador'); };
$('ir-cadastro').onclick = () => abrirFormularioConta('f-cadastro');
$('ir-login').onclick = () => abrirFormularioConta('f-login');
$('ir-recuperar').onclick = () => abrirRecuperacao();
$('recuperar-voltar').onclick = () => { abrirFormularioConta('f-login'); aviso(''); $('ir-recuperar').focus(); };
$('redefinir-voltar').onclick = () => { limparRedefinicao(); abrirFormularioConta('f-login'); aviso(''); $('l-email').focus(); };
$('redefinir-novo-link').onclick = () => abrirRecuperacao();
$('f-recuperar').onsubmit = async ev => {
  ev.preventDefault();
  const botao = $('f-recuperar').querySelector('button[type="submit"]');
  const status = $('recuperar-status');
  botao.disabled = true;
  status.textContent = 'Enviando solicitação…';
  $('recuperar-ajuda').hidden = true;
  try {
    const resultado = await api('/api/senha/solicitar', 'POST', { email: $('r-email').value.trim() });
    status.textContent = resultado.mensagem || 'Se o e-mail estiver cadastrado, você receberá um link. Confira também o spam.';
  } catch (e) {
    status.textContent = e.message;
    $('recuperar-ajuda').hidden = e.status !== 503;
  } finally { botao.disabled = false; }
};
$('f-redefinir').onsubmit = async ev => {
  ev.preventDefault();
  const status = $('redefinir-status');
  if ($('nova-senha').value !== $('nova-senha-confirmacao').value) {
    status.textContent = 'As senhas digitadas não coincidem.';
    $('nova-senha-confirmacao').focus();
    return;
  }
  const botao = $('f-redefinir').querySelector('button[type="submit"]');
  botao.disabled = true;
  status.textContent = 'Salvando nova senha…';
  try {
    await api('/api/senha/redefinir', 'POST', { token: tokenRecuperacao, senha: $('nova-senha').value });
    limparRedefinicao();
    eu = { logado: false };
    montarNav();
    notificacoesSessao();
    mostrar('conta', true);
    abrirFormularioConta('f-login');
    $('l-senha').value = '';
    $('l-email').focus();
    aviso('Senha atualizada. Entre com sua nova senha.', true);
  } catch (e) {
    if (e.dados?.codigo === 'link_invalido') abrirRecuperacao(e.message);
    else status.textContent = e.message;
  } finally { botao.disabled = false; }
};
function mesaSaudacao(){
 const t=$('mesa-inicio-titulo');if(!t)return;
 const frases={masculino:'Bem-vindo, aventureiro!',feminino:'Bem-vinda, aventureira!',nao_binario:'Boas-vindas, aventureire!',neutro:'Que bom ter você aqui!'};
 const nomes={masculino:'Bem-vindo',feminino:'Bem-vinda',nao_binario:'Boas-vindas',neutro:'Que bom ter você aqui'};
 t.textContent=eu.logado?(eu.nome?((nomes[eu.tratamento]||nomes.neutro)+', '+eu.nome+'!'):(frases[eu.tratamento]||frases.neutro)):'Sua próxima aventura começa aqui.';
}
async function entrar(url, email, senha, tokenBootstrap, manterConectado = false, aceiteTermos = false) {
  try {
    await api(url, 'POST', { email, senha, manterConectado, aceiteTermos, ...(url==='/api/cadastro'?{tratamento:$('c-tratamento').value,nome:$('c-nome').value.trim(),apelido:$('c-apelido').value.trim()}:{}), ...(tokenBootstrap ? { tokenBootstrap } : {}) });
    await atualizarEu(); mostrar('inicio'); aviso('Sua próxima aventura começa agora.', true);
  }
  catch (e) { aviso(e.message); }
  finally { if (tokenBootstrap) $('c-token-bootstrap').value = ''; }
}
$('f-login').onsubmit = (ev) => { ev.preventDefault(); entrar('/api/login', $('l-email').value, $('l-senha').value, undefined, $('l-manter').checked); };
$('f-cadastro').onsubmit = (ev) => { ev.preventDefault(); if(!$('c-aceite-termos').checked){aviso('Leia e aceite os Termos de Uso para criar sua conta.');return;} entrar('/api/cadastro', $('c-email').value, $('c-senha').value, $('c-token-bootstrap').value, false, true); };

// ---- Painel do dono ----
// Central do Mestre. Texto remoto sempre tratado como texto, nunca como HTML.
let adminSecao='geral';
const adminData={};
function add(t,pai,valor,classe){const n=el(t,valor,classe);pai.append(n);return n;}
function mensagemAdmin(msg,erro=false){const n=$('admin-feedback');n.textContent=msg;n.className=erro?'admin-erro':'admin-ok';}
function adminLinha(pai,...valores){const row=add('div',pai,'','admin-linha');valores.forEach(x=>add('span',row,String(x??'—')));return row;}
function adminTitulo(pai,titulo,descricao){add('h2',pai,titulo);if(descricao)add('p',pai,descricao,'suave');}
function dataBR(iso){return iso?new Date(iso).toLocaleDateString('pt-BR'):'Nunca';}
function campoAdmin(form,nome,tipo,valor='',opcoes){
  const label=add('label',form,nome);
  const campo=opcoes?document.createElement('select'):document.createElement(tipo==='longo'?'textarea':'input');
  if(tipo!=='longo'&&!opcoes)campo.type=tipo==='check'?'checkbox':(tipo||'text');
  if(opcoes)opcoes.forEach(([valor,rotulo])=>{const opt=document.createElement('option');opt.value=valor;opt.textContent=rotulo;campo.append(opt);});
  if(tipo==='longo')campo.rows=4;
  if(tipo==='check'){campo.checked=Boolean(valor);}else campo.value=String(valor??'');
  label.append(campo);return campo;
}
function botaoAdmin(pai,rotulo,acao,classe='guia-abrir'){
  const b=add('button',pai,rotulo,classe);b.type='button';b.onclick=acao;return b;
}
async function acaoAdmin(fn,ok){
 try{await fn();mensagemAdmin(ok);await carregarResumo();}catch(e){mensagemAdmin(e.message,true);}
}
function desenharBarras(alvo,dados,chave,rotulo){
 const valores=dados.map(x=>Number(x[chave])||0),max=Math.max(1,...valores);
 if(!dados.length){add('p',alvo,'Sem dados para mostrar.','suave');return;}
 const area=add('div',alvo,'','admin-grafico');
 dados.forEach((item,i)=>{
  const linha=add('div',area,'','admin-barra-linha');
  add('span',linha,String(item[rotulo]).slice(0,35));
  const trilho=add('div',linha,'','admin-barra-trilho');
  const barra=add('div',trilho,'','admin-barra-valor');barra.style.width=(valores[i]/max*100)+'%';
  add('strong',linha,String(valores[i]));
 });
}
async function adminExibirGeral(alvo){
 const r=await api('/api/admin/dashboard');
 adminTitulo(alvo,'Visão geral','Indicadores reais da plataforma, atualizados sob demanda.');
 const grade=add('div',alvo,'','admin-indicadores');
 [['Usuários',r.indicadores.usuarios],['Aventuras',r.indicadores.aventuras],['Personagens',r.indicadores.personagens],['Aventuras hoje',r.indicadores.aventuras_hoje],['Chamados pendentes',r.indicadores.chamados_abertos]].forEach(([titulo,numero])=>{
  const card=add('div',grade,'','admin-indicador');add('small',card,titulo);add('strong',card,String(numero));
 });
 adminTitulo(alvo,'Atividade recente','Aventuras salvas nos últimos 14 dias (UTC).');
 desenharBarras(alvo,r.serie,'total','dia');
}
async function adminExibirRelatorios(alvo){
 const r=await api('/api/admin/dashboard');
 adminTitulo(alvo,'Relatórios e tendências','Estatísticas agregadas, sem expor histórias privadas.');
 add('h3',alvo,'Aventuras nos últimos 14 dias');
 desenharBarras(alvo,r.serie,'total','dia');
 add('h3',alvo,'Gêneros mais utilizados');
 desenharBarras(alvo,r.cenarios,'total','genero');
 botaoAdmin(alvo,'Exportar dados agregados (CSV)',()=>{
  const linhas=[['tipo','nome','total'],...r.serie.map(x=>['dia',x.dia,x.total]),...r.cenarios.map(x=>['genero',x.genero,x.total])];
  const csv=linhas.map(a=>a.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(',')).join('\r\n');
  const arquivo=new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(arquivo),a=document.createElement('a');
  a.href=url;a.download='mesa-relatorios.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
 });
}
async function adminExibirPrivilegios(alvo,pagina=1,busca=''){
 adminTitulo(alvo,'Privilégios individuais','Autorize ou revogue gerações de IA ilimitadas sem conceder acesso administrativo. O consumo do provedor continua sujeito aos limites e custos externos.');
 const form=add('form',alvo,'','admin-busca'),input=campoAdmin(form,'Buscar por e-mail','search',busca),submit=add('button',form,'Buscar','principal');submit.type='submit';form.onsubmit=e=>{e.preventDefault();const termo=input.value;alvo.replaceChildren();adminExibirPrivilegios(alvo,1,termo).catch(x=>mensagemAdmin(x.message,true));};
 const r=await api('/api/admin/usuarios?pagina='+pagina+'&busca='+encodeURIComponent(busca));if(adminSecao!=='privilegios')return;
 for(const u of r.usuarios){const card=add('article',alvo,'','admin-registro');add('strong',card,u.email);add('p',card,u.papel==='admin'?'Administrador · já ilimitado':u.ia_ilimitada?'IA ilimitada ativa':'Limites padrão','suave');if(u.papel==='admin')continue;
 const b=botaoAdmin(card,u.ia_ilimitada?'Revogar IA ilimitada':'Conceder IA ilimitada',async()=>{if(!confirm((u.ia_ilimitada?'Revogar':'Conceder')+' gerações ilimitadas para '+u.email+'?'))return;b.disabled=true;try{await api('/api/admin/usuarios/'+u.id+'/privilegios','PATCH',{iaIlimitada:!u.ia_ilimitada});mensagemAdmin('Privilégio atualizado.');alvo.replaceChildren();await adminExibirPrivilegios(alvo,pagina,busca);}catch(e){mensagemAdmin(e.message,true);b.disabled=false;}});}
 if(!r.usuarios.length)add('p',alvo,'Nenhuma conta encontrada.');const paginas=Math.max(1,Math.ceil(r.total/20));add('p',alvo,'Página '+pagina+' de '+paginas,'suave');if(pagina>1)botaoAdmin(alvo,'Anterior',()=>{alvo.replaceChildren();adminExibirPrivilegios(alvo,pagina-1,busca).catch(e=>mensagemAdmin(e.message,true));});if(pagina<paginas)botaoAdmin(alvo,'Próxima',()=>{alvo.replaceChildren();adminExibirPrivilegios(alvo,pagina+1,busca).catch(e=>mensagemAdmin(e.message,true));});
}
async function adminExibirUsuarios(alvo,pagina=1,busca=''){
 adminTitulo(alvo,'Gerenciamento de usuários','Consulte contas e aplique suspensões temporárias. Contas administrativas são protegidas.');
 const buscaForm=add('form',alvo,'','admin-busca');const buscaInput=campoAdmin(buscaForm,'Buscar por e-mail','search',busca);const submit=add('button',buscaForm,'Buscar','principal');submit.type='submit';
 buscaForm.onsubmit=e=>{e.preventDefault();const termo=buscaInput.value;alvo.replaceChildren();adminExibirUsuarios(alvo,1,termo).catch(x=>mensagemAdmin(x.message,true));};
 const r=await api('/api/admin/usuarios?pagina='+pagina+'&busca='+encodeURIComponent(busca));
 const box=add('div',alvo,'','admin-lista');
 if(!r.usuarios.length)add('p',box,'Nenhuma conta encontrada.');
 r.usuarios.forEach(u=>{
  const card=add('article',box,'','admin-registro');
  add('strong',card,u.email);
  add('p',card,'Tipo: '+u.papel+' · Cadastro: '+dataBR(u.criado_em)+' · Último login: '+dataBR(u.ultimo_login_em),'suave');
  if(u.bloqueado_ate&&new Date(u.bloqueado_ate)>new Date())add('p',card,'Suspenso até '+dataBR(u.bloqueado_ate),'admin-atencao');
  if(u.papel!=='admin'){
   const controles=add('div',card,'','admin-registro-acoes');
   const prazo=campoAdmin(controles,'Suspensão','select','1',[['0','Reativar'],['1','1 dia'],['7','7 dias'],['30','30 dias']]);
   const botao=botaoAdmin(controles,'Aplicar',()=>{const dias=Number(prazo.value);if(!confirm('Confirma '+(dias?'suspensão por '+dias+' dia(s)':'reativação')+' da conta '+u.email+'?'))return;acaoAdmin(()=>api('/api/admin/usuarios/'+u.id+'/suspensao','PATCH',{dias}),'Conta atualizada.');});
  }
 });
 const paginas=Math.max(1,Math.ceil(r.total/20));
 add('p',alvo,'Página '+r.pagina+' de '+paginas+' · '+r.total+' contas','suave');
 const nav=add('div',alvo,'','admin-registro-acoes');
 if(pagina>1)botaoAdmin(nav,'← Anterior',()=>{alvo.replaceChildren();adminExibirUsuarios(alvo,pagina-1,busca).catch(x=>mensagemAdmin(x.message,true));});
 if(pagina<paginas)botaoAdmin(nav,'Próxima →',()=>{alvo.replaceChildren();adminExibirUsuarios(alvo,pagina+1,busca).catch(x=>mensagemAdmin(x.message,true));});
}
function adminEditor(alvo,item,tipo){
 const corpoMax=tipo==='conteudos'?5000:3000;
 const form=add('form',alvo,'','admin-editor');
 add('h3',form,item?'Editar publicação':'Nova publicação');
 const titulo=campoAdmin(form,'Título','text',item?.titulo||'');
 const corpo=campoAdmin(form,'Texto','longo',item?.corpo||'');corpo.maxLength=corpoMax;
 const lista=tipo==='conteudos'?[['tutorial','Tutorial'],['faq','Perguntas frequentes'],['exemplo','Exemplo']]:[['novidade','Novidade'],['aviso','Aviso'],['manutencao','Manutenção']];
 const categoria=campoAdmin(form,'Categoria','select',item?.tipo||item?.categoria||lista[0][0],lista);
 const publicado=campoAdmin(form,'Publicar agora','check',item?.publicado||false);
 const btn=add('button',form,item?'Salvar alterações':'Criar publicação','principal');btn.type='submit';
 form.onsubmit=e=>{e.preventDefault();
  const payload={titulo:titulo.value.trim(),corpo:corpo.value.trim(),publicado:publicado.checked,[tipo==='conteudos'?'tipo':'categoria']:categoria.value};
  const prefixo='/api/admin/'+tipo;
  if(!payload.titulo||!payload.corpo)return mensagemAdmin('Preencha o título e o texto.',true);
  acaoAdmin(()=>api(prefixo+(item?'/'+item.id:''),item?'PATCH':'POST',payload),'Publicação salva.');
 };
}
async function adminExibirPublicacoes(alvo,tipo){
 const conteudo=tipo==='conteudos';
 adminTitulo(alvo,conteudo?'Conteúdos e tutorial':'Central de novidades',conteudo?'Gerencie artigos adicionais, exemplos e perguntas frequentes. Os capítulos do tutorial principal ficam disponíveis no aplicativo.':'Publique novidades e avisos visíveis para os jogadores.');
 const r=await api('/api/admin/'+tipo);
 adminEditor(alvo,null,tipo);
 const area=add('div',alvo,'','admin-lista');
 r.forEach(item=>{
  const art=add('article',area,'','admin-registro');
  add('h3',art,item.titulo);
  add('p',art,(item.publicado?'Publicado':'Rascunho')+' · '+(item.tipo||item.categoria)+' · '+dataBR(item.atualizado_em),'suave');
  add('p',art,item.corpo.length>230?item.corpo.slice(0,230)+'…':item.corpo);
  botaoAdmin(art,'Editar',()=>{
   area.querySelector('.admin-editor-aberto')?.remove();
   const editor=add('div',art,'','admin-editor-aberto');adminEditor(editor,item,tipo);
  });
 });
}
async function adminExibirSuporte(alvo){
 adminTitulo(alvo,'Suporte e feedback','Mensagens enviadas pelos jogadores, com estado e resposta.');
 const chamados=await api('/api/admin/chamados');
 if(!chamados.length)add('p',alvo,'Nenhum chamado recebido ainda.','suave');
 const area=add('div',alvo,'','admin-lista');
 chamados.forEach(c=>{
  const card=add('article',area,'','admin-registro');add('h3',card,c.assunto);
  add('p',card,c.email+' · '+dataBR(c.criado_em));
  add('p',card,c.mensagem);
  const f=add('form',card,'','admin-editor');
  const status=campoAdmin(f,'Estado','select',c.status,[['aberto','Aberto'],['analise','Em análise'],['resolvido','Resolvido']]);
  const resposta=campoAdmin(f,'Resposta','longo',c.resposta||'');resposta.maxLength=2000;
  const b=add('button',f,'Salvar resposta','principal');b.type='submit';
  f.onsubmit=e=>{e.preventDefault();acaoAdmin(()=>api('/api/admin/chamados/'+c.id,'PATCH',{status:status.value,resposta:resposta.value}),'Chamado atualizado.');};
 });
}
async function adminExibirConfig(alvo){
 adminTitulo(alvo,'Configurações do sistema','Comunicado global e estado de manutenção. O modo de manutenção pausa novas solicitações ao gerador e ao tutor.');
 const r=await api('/api/admin/config'),conf=Object.fromEntries(r.map(x=>[x.chave,x.valor]));
 const form=add('form',alvo,'','admin-editor');
 const aviso=campoAdmin(form,'Aviso visível no site','longo',conf.aviso_site||'');aviso.maxLength=1000;
 const manutencao=campoAdmin(form,'Ativar manutenção','check',conf.modo_manutencao==='true');
 const b=add('button',form,'Salvar configurações','principal');b.type='submit';
 form.onsubmit=e=>{e.preventDefault();if(!confirm('Salvar configurações do site?'))return;acaoAdmin(()=>api('/api/admin/config','PUT',{aviso_site:aviso.value,modo_manutencao:manutencao.checked}),'Configurações salvas.');};
}
async function adminExibirAuditoria(alvo){
 adminTitulo(alvo,'Segurança e auditoria','Últimas 100 ações administrativas registradas. Nenhuma senha é armazenada neste histórico.');
 const limpeza=add('section',alvo,'','admin-editor');
 add('h3',limpeza,'Limpeza de avatares pendentes');
 const contador=add('p',limpeza,'Consultando pendências...','suave');
 const refazer=add('button',limpeza,'Tentar limpar até 3 avatares','principal');
 refazer.type='button';
 const retorno=add('p',limpeza,'','suave');
 const consultar=async()=>{
  const dados=await api('/api/admin/manutencao/avatares-pendentes');
  contador.textContent='Arquivos aguardando exclusão: '+dados.pendentes;
  refazer.disabled=!dados.pendentes;
 };
 refazer.onclick=async()=>{
  refazer.disabled=true;retorno.textContent='Verificando arquivos no Storage...';
  try{
   const dados=await api('/api/admin/manutencao/limpar-avatares','POST',{});
   retorno.textContent='Removidos: '+dados.removidos+' · Falhas: '+dados.falhas+'.';
   await consultar();
  }catch(e){retorno.textContent='Não foi possível concluir: '+e.message;refazer.disabled=false;}
 };
 try{await consultar();}catch(e){contador.textContent='Não foi possível consultar as pendências.';refazer.disabled=true;}
 const r=await api('/api/admin/auditoria');
 if(!r.length)add('p',alvo,'Ainda não há ações administrativas registradas.');
 const area=add('div',alvo,'','admin-lista');
 r.forEach(item=>{const art=add('article',area,'','admin-registro');add('strong',art,item.acao);add('p',art,(item.administrador||'Administrador removido')+' · '+new Date(item.criado_em).toLocaleString('pt-BR')+' · '+(item.alvo_tipo||'sistema')+' #'+(item.alvo_id||'—'),'suave');});
}
async function adminExibirModeracao(alvo){
 adminTitulo(alvo,'Moderação da comunidade','Denúncias são analisadas individualmente. Apenas a mensagem explicitamente denunciada é exibida, não a conversa inteira.');
 const lista=await api('/api/admin/denuncias');
 if(!lista.length)add('p',alvo,'Nenhuma denúncia registrada.','suave');
 const rotulos={assedio:'Assédio',ameaca:'Ameaça',spam:'Spam',discriminacao:'Discriminação',outro:'Outro'};
 for(const d of lista){
 const art=add('article',alvo,'','admin-registro');
 add('h3',art,'#'+d.id+' · '+(rotulos[d.motivo]||d.motivo));
 add('p',art,'Denunciado: '+d.denunciado+' · Denunciante: '+d.denunciante+' · Estado: '+d.estado);
 add('p',art,new Date(d.criado_em).toLocaleString('pt-BR'),'suave');
 if(d.detalhes)add('p',art,'Detalhes: '+d.detalhes);
 if(d.mensagem)add('p',art,'Mensagem denunciada: '+d.mensagem,'mesa-denuncia-evidencia');
 if(d.estado==='pendente'){
 for(const estado of ['procedente','improcedente'])botaoAdmin(art,estado==='procedente'?'Considerar procedente':'Considerar improcedente',()=>acaoAdmin(async()=>{
 if(!confirm('Registrar decisão '+estado+'?'))return;
 await api('/api/admin/denuncias/'+d.id,'PATCH',{estado});await carregarResumo();
 },'Decisão registrada.'));
 }
 }
}
async function carregarResumo(){
 const alvo=$('resumo');alvo.replaceChildren();
 if(eu.papel!=='admin')return;
 $('admin-abas').querySelectorAll('button[data-admin]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.admin===adminSecao)));
 try{
  if(adminSecao==='geral')await adminExibirGeral(alvo);
  else if(adminSecao==='relatorios')await adminExibirRelatorios(alvo);
  else if(adminSecao==='usuarios')await adminExibirUsuarios(alvo);
  else if(adminSecao==='privilegios')await adminExibirPrivilegios(alvo);
  else if(adminSecao==='novidades'||adminSecao==='conteudos')await adminExibirPublicacoes(alvo,adminSecao==='novidades'?'comunicados':'conteudos');
  else if(adminSecao==='suporte')await adminExibirSuporte(alvo);
  else if(adminSecao==='moderacao')await adminExibirModeracao(alvo);
  else if(adminSecao==='config')await adminExibirConfig(alvo);
  else if(adminSecao==='auditoria')await adminExibirAuditoria(alvo);
 }catch(e){add('p',alvo,'Não foi possível carregar esta seção: '+e.message,'admin-atencao');}
}
$('admin-abas').querySelectorAll('button[data-admin]').forEach(btn=>btn.onclick=()=>{adminSecao=btn.dataset.admin;mensagemAdmin('');carregarResumo();});
// Os avisos globais continuam disponíveis na entrada. Monte cartões só na aba que os usa.
let mesaPublicacoes={sessao:null,dados:null,ate:0,carregando:null};
function mesaListaStatus(id,texto){const status=$(id);status.textContent=texto;status.hidden=!texto;}
function pintarPublicacoes(alvo,dados,livre){
 const lista=$(alvo);
 if(lista._mesaPublicacoes===dados)return;
 lista._mesaPublicacoes=dados;
 lista.replaceChildren();
 if(!dados.length){lista.append(el('p',livre?'Ainda não há artigos adicionais.':'Ainda não há comunicados publicados.','suave'));return;}
 const categorias={novidade:'Atualização',aviso:'Aviso',manutencao:'Manutenção',artigo:'Artigo',faq:'Pergunta frequente',exemplo:'Exemplo'};
 for(const [i,x] of dados.entries()){
  const card=el('details','','admin-registro mesa-publicacao');
  card.open=i===0&&!livre;
  const resumo=el('summary'),meta=el('span',categorias[x.categoria||x.tipo]||(x.categoria||x.tipo||'Publicação'),'sobretitulo');
  const data=bibliotecaData(x.criado_em);
  if(data){const tempo=el('time',data);tempo.dateTime=x.criado_em;meta.append(' · ',tempo);}
  const titulo=el('strong',x.titulo);
  resumo.append(meta,titulo);
  card.append(resumo,el('p',x.corpo,'mesa-publicacao-texto'));lista.append(card);
 }
}
async function noticiasMesa(forcar=false){
 if(!eu.logado)return;
 const sessao=eu.perfilSessao||'';
 if(mesaPublicacoes.sessao!==sessao)mesaPublicacoes={sessao,dados:null,ate:0,carregando:null};
 const cache=mesaPublicacoes;
 const pintar=()=>{
  if(!cache.dados)return;
  if(mesaTelaVisivel==='novidades')pintarPublicacoes('lista-novidades',cache.dados.avisos,false);
  if(mesaTelaVisivel==='tutorial')pintarPublicacoes('conteudos-publicos',cache.dados.conteudos,true);
 };
 pintar();
 if(!forcar&&cache.ate>Date.now())return;
 if(cache.carregando)return cache.carregando;
 $('novidades-atualizar').disabled=true;
 $('tutorial-publicos-atualizar').hidden=true;
 mesaListaStatus('novidades-status',cache.dados?'':'Carregando comunicados…');
 mesaListaStatus('tutorial-publicos-status',cache.dados?'':'Carregando artigos…');
 cache.carregando=(async()=>{
  try{
   const dados=await api('/api/publico/informacoes');
   if(!eu.logado||(eu.perfilSessao||'')!==sessao)return;
   // Preserve os itens abertos e o foco se a resposta não mudou.
   const anterior=cache.dados||{};
   for(const k of ['avisos','conteudos'])if(JSON.stringify(anterior[k])===JSON.stringify(dados[k]))dados[k]=anterior[k];
   cache.dados=dados;cache.ate=Date.now()+60000;
   const box=$('aviso-publico'),texto=dados.config?.aviso_site,manutencao=dados.config?.modo_manutencao==='true';
   box.hidden=!texto&&!manutencao;
   box.textContent=(manutencao?'Mesa em manutenção: o gerador e o tutor estão pausados. ':'')+(texto||'');
   mesaListaStatus('novidades-status','');
   mesaListaStatus('tutorial-publicos-status','');
   pintar();
  }catch{
   mesaListaStatus('novidades-status','Não foi possível atualizar os comunicados. Use Atualizar para tentar de novo.');
   mesaListaStatus('tutorial-publicos-status','Não foi possível carregar os artigos. O tutorial principal continua disponível.');
   $('tutorial-publicos-atualizar').hidden=false;
  }finally{cache.carregando=null;$('novidades-atualizar').disabled=false;}
 })();
 return cache.carregando;
}
$('novidades-atualizar').onclick=()=>(noticiasMesa(true));
$('tutorial-publicos-atualizar').onclick=()=>(noticiasMesa(true));

let suporteCarregando=false;
async function suporteListar(){
 if(suporteCarregando)return;
 suporteCarregando=true;
 const alvo=$('suporte-meus-chamados'),status=$('suporte-lista-status');
 $('suporte-atualizar').disabled=true;mesaListaStatus(status.id,'Carregando chamados…');
 try{
  const dados=await api('/api/suporte');
  if(mesaTelaVisivel!=='suporte'||!eu.logado)return;
  pintarPublicacoesSuporte(alvo,dados);
  mesaListaStatus(status.id,'');
 }catch(e){mesaListaStatus(status.id,e.message);}
 finally{suporteCarregando=false;$('suporte-atualizar').disabled=false;}
}
function pintarPublicacoesSuporte(alvo,dados){
 const hash=JSON.stringify(dados);
 if(alvo._mesaConteudo===hash)return;
 alvo._mesaConteudo=hash;alvo.replaceChildren();
 if(!dados.length){alvo.append(el('p','Nenhum chamado enviado ainda.','suave'));return;}
 for(const [i,c] of dados.entries()){
  const art=el('details','','admin-registro mesa-publicacao'),resumo=el('summary');
  art.open=i===0;
  const estado=({aberto:'Aberto',respondido:'Respondido',fechado:'Fechado',resolvido:'Resolvido',em_andamento:'Em andamento'})[c.status]||c.status;
  resumo.append(el('span',[estado,bibliotecaData(c.criado_em)].filter(Boolean).join(' · '),'sobretitulo'),el('strong',c.assunto));
  art.append(resumo,el('p',c.mensagem,'mesa-publicacao-texto'));
  if(c.resposta){const resposta=el('div','','mesa-suporte-resposta');resposta.append(el('strong','Resposta do Mesa'),el('p',c.resposta));art.append(resposta);}
  alvo.append(art);
 }
}
$('suporte-atualizar').onclick=suporteListar;
$('form-suporte').onsubmit=async ev=>{
 ev.preventDefault();try{
  await api('/api/suporte','POST',{assunto:$('suporte-assunto').value,mensagem:$('suporte-mensagem').value});
  $('form-suporte').reset();aviso('Mensagem enviada com sucesso!',true);suporteListar();
 }catch(e){aviso(e.message);}
};

// PWA instalável: o navegador decide quando a instalação direta está disponível.
let mesaInstalacaoPendente=null;
const botaoInstalar=$('instalar-mesa-botao');
const statusInstalar=$('instalar-mesa-status');
const mesaStandalone=()=>window.matchMedia('(display-mode: standalone)').matches||window.navigator.standalone===true;
function mesaAtualizarInstalacao(){
 if(mesaStandalone()){
  botaoInstalar.hidden=true;
  statusInstalar.textContent='O Mesa já está instalado neste aparelho. Você pode abri-lo pela lista de aplicativos.';
 }else if(mesaInstalacaoPendente){
  botaoInstalar.hidden=false;
  statusInstalar.textContent='Seu navegador permite instalar o Mesa agora, gratuitamente.';
 }else{
  botaoInstalar.hidden=true;
  statusInstalar.textContent='Siga as instruções abaixo para instalar pelo menu do seu navegador. A instalação direta depende do aparelho e do navegador.';
 }
}
window.addEventListener('beforeinstallprompt',event=>{
 event.preventDefault();mesaInstalacaoPendente=event;mesaAtualizarInstalacao();
});
window.addEventListener('appinstalled',()=>{
 mesaInstalacaoPendente=null;mesaAtualizarInstalacao();
});
botaoInstalar.onclick=async()=>{
 if(!mesaInstalacaoPendente)return;
 const convite=mesaInstalacaoPendente;mesaInstalacaoPendente=null;
 try{
  await convite.prompt();
  const resultado=await convite.userChoice;
  statusInstalar.textContent=resultado?.outcome==='accepted'?'Instalação solicitada! Procure o Mesa entre os aplicativos.':'Instalação cancelada. Você pode tentar novamente pelo navegador.';
 }catch{statusInstalar.textContent='Não foi possível iniciar a instalação. Utilize o menu do navegador.';}
 botaoInstalar.hidden=true;
};
mesaAtualizarInstalacao();
if('serviceWorker' in navigator&&window.isSecureContext){
 window.addEventListener('load',()=>{
  navigator.serviceWorker.register('/sw.js',{scope:'/'}).catch(()=>{/* Instalação é opcional; website continua acessível. */});
 });
}


/* Aviso informativo, não consentimento fictício: somente cookie de sessão
   e armazenamento técnico já usados pelo serviço. Não instala rastreadores. */
// LGPD: exportação individual de dados não sensíveis da conta autenticada.
// O navegador não guarda o arquivo no cache do PWA; o usuário escolhe onde salvá-lo.
$('mesa-exportar-btn').onclick=async()=>{
 const btn=$('mesa-exportar-btn'),estado=$('mesa-exportar-status');
 btn.disabled=true;estado.textContent='Preparando seu arquivo...';
 try{
  const r=await fetch(API_BASE_URL+'/api/conta/meus-dados',{method:'GET',credentials:'include',cache:'no-store'});
  if(!r.ok){
   const erro=await r.json().catch(()=>({erro:'Falha na exportação.'}));
   throw new Error(erro.erro||'Não foi possível exportar seus dados.');
  }
  const blob=await r.blob(),url=URL.createObjectURL(blob),link=document.createElement('a');
  link.href=url;link.download='mesa-meus-dados.json';
  document.body.appendChild(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),3000);
  estado.textContent='Arquivo preparado. Armazene-o em local seguro, pois contém dados privados.';
 }catch(e){estado.textContent=e.message||'Erro ao preparar arquivo.';}
 finally{btn.disabled=false;}
};


// Solicitação expressa de exclusão: exige senha e frase de confirmação.
$('mesa-exclusao-form').onsubmit=async e=>{
 e.preventDefault();
 const senha=$('mesa-exclusao-senha').value;
 const confirmacao=$('mesa-exclusao-confirmacao').value.trim();
 const status=$('mesa-exclusao-status'),botao=$('mesa-exclusao-botao');
 if(confirmacao!=='EXCLUIR MINHA CONTA'){
  status.textContent='Digite EXCLUIR MINHA CONTA exatamente como indicado.';return;
 }
 if(!eu.logado){status.textContent='Entre na sua conta para concluir esta solicitação.';return;}
 if(eu.papel==='admin'){status.textContent='A exclusão de conta administrativa exige contato com o suporte.';return;}
 if(!window.confirm('Esta ação excluirá permanentemente sua conta e os registros vinculados. Deseja continuar?'))return;
 botao.disabled=true;status.textContent='Processando exclusão...';
 try{
  const r=await api('/api/conta/excluir','POST',{senha,confirmacao});
  $('mesa-exclusao-senha').value='';$('mesa-exclusao-confirmacao').value='';
  status.textContent=r.observacao||'Conta excluída.';
  await atualizarEu();
  mostrar('gerador');
  aviso(r.arquivosPendentes?'Conta excluída. Alguns avatares exigem limpeza adicional pelo suporte.':'Sua conta foi excluída.');
 }catch(err){status.textContent=err.message||'Não foi possível excluir sua conta.';}
 finally{botao.disabled=false;}
};

/* Acessibilidade opcional, por conta do navegador e sem microfone. */
const mesaA11y={fonte:false,contraste:false,movimento:false,velocidade:1,token:0,audio:null};
function acessibilidadeAplicar(){
 document.body.classList.toggle('mesa-fonte-grande',mesaA11y.fonte);
 document.body.classList.toggle('mesa-alto-contraste',mesaA11y.contraste);
 document.documentElement.classList.toggle('mesa-movimento-reduzido',mesaA11y.movimento);
 for(const [id,chave] of [['mesa-fonte-grande','fonte'],['mesa-alto-contraste','contraste'],['mesa-reduzir-movimento','movimento']])$(id).checked=mesaA11y[chave];
 $('mesa-velocidade-voz').value=String(mesaA11y.velocidade);
}
function acessibilidadeSalvar(){
 acessibilidadeAplicar();
 try{localStorage.setItem('mesa-a11y-v1',JSON.stringify({fonte:mesaA11y.fonte,contraste:mesaA11y.contraste,movimento:mesaA11y.movimento,velocidade:mesaA11y.velocidade}));}catch{}
 $('mesa-acessibilidade-status').textContent='Preferências salvas neste dispositivo.';
}
function acessibilidadeMovimentoReduzido(){
 return mesaA11y.movimento||window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
function acessibilidadeParar(){
 mesaA11y.token++;
 if('speechSynthesis' in window)window.speechSynthesis.cancel();
}
function acessibilidadeLer(valor){
 const status=$('mesa-acessibilidade-status');
 if(!('speechSynthesis' in window)||!('SpeechSynthesisUtterance' in window)){
  status.textContent='Leitura por voz indisponível neste navegador. Use o leitor de tela do dispositivo.';return;
 }
 const texto=String(valor||'').replace(/\s+/g,' ').trim().slice(0,20000);
 if(!texto){status.textContent='Não há texto disponível.';return;}
 acessibilidadeParar();
 const token=mesaA11y.token;
 const partes=texto.match(/.{1,180}(?:[.!?;](?=\s|$)|\s|$)/g)||[texto];
 let indice=0;
 const proximo=()=>{
  if(token!==mesaA11y.token)return;
  if(indice>=partes.length){status.textContent='Leitura concluída.';return;}
  const fala=new SpeechSynthesisUtterance(partes[indice++].trim());
  fala.lang='pt-BR';fala.rate=mesaA11y.velocidade;
  fala.onend=proximo;
  fala.onerror=()=>{if(token===mesaA11y.token)status.textContent='A leitura foi interrompida.';};
  try{speechSynthesis.speak(fala);}catch{status.textContent='Não foi possível ler este texto.';}
 };
 status.textContent='Lendo em voz alta. Você pode parar a leitura a qualquer momento.';proximo();
}
function acessibilidadeBotaoLer(alvo,conteudo){
 const b=el('button','🔊 Ouvir texto','mesa-ler-trecho');b.type='button';
 b.setAttribute('aria-label','Ler este trecho em voz alta');
 b.onclick=()=>acessibilidadeLer(typeof conteudo==='function'?conteudo():conteudo);
 alvo.appendChild(b);
}
// Navegadores móveis só liberam Web Audio após um gesto do usuário.
// Mantemos o mesmo AudioContext para a rolagem e seu resultado final.
// Reproduz o áudio de dados enviado pelo usuário. O arquivo compactado é
// carregado no navegador com a página; não depende de serviços externos.
function acessibilidadeSomDado(final=false,forcar=false){
 if(final)return Promise.resolve(false);
 try{
  const clip=window.MESA_DICE_AUDIO;
  if(typeof clip!=='string'||!clip.startsWith('data:audio/mpeg;base64,')){
   if(forcar)$('mesa-acessibilidade-status').textContent='O arquivo de áudio não carregou. Atualize o Mesa e tente novamente.';
   return Promise.resolve(false);
  }
  if(mesaA11y.audio&&typeof mesaA11y.audio.pause==='function'){
   mesaA11y.audio.pause();
   mesaA11y.audio.currentTime=0;
  }
  const audio=new Audio(clip);
  audio.preload='auto';
  audio.volume=.95;
  mesaA11y.audio=audio;
  // A reprodução é iniciada no clique do jogador para respeitar o bloqueio
  // de autoplay dos navegadores, especialmente no Android.
  return audio.play().then(()=>true).catch(()=>{
   if(forcar)$('mesa-acessibilidade-status').textContent='O navegador bloqueou o som. Toque em Testar som e verifique o volume de mídia.';
   return false;
  });
 }catch{
  if(forcar)$('mesa-acessibilidade-status').textContent='Não foi possível reproduzir o áudio enviado.';
  return Promise.resolve(false);
 }
}

try{
 const dados=JSON.parse(localStorage.getItem('mesa-a11y-v1')||'{}');
 for(const k of ['fonte','contraste','movimento'])mesaA11y[k]=dados[k]===true;
 if([.75,1,1.25].includes(Number(dados.velocidade)))mesaA11y.velocidade=Number(dados.velocidade);
}catch{}
acessibilidadeAplicar();
$('mesa-acessibilidade-abrir').onclick=()=>{
 const p=$('mesa-acessibilidade-painel'),aberto=p.hidden;
 p.hidden=!aberto;$('mesa-acessibilidade-abrir').setAttribute('aria-expanded',String(aberto));
 if(aberto)$('mesa-acessibilidade-fechar').focus();
};
$('mesa-acessibilidade-fechar').onclick=()=>{
 $('mesa-acessibilidade-painel').hidden=true;$('mesa-acessibilidade-abrir').setAttribute('aria-expanded','false');
 $('mesa-acessibilidade-abrir').focus();
};
for(const [id,chave] of [['mesa-fonte-grande','fonte'],['mesa-alto-contraste','contraste'],['mesa-reduzir-movimento','movimento']]){
 $(id).onchange=()=>{mesaA11y[chave]=$(id).checked;acessibilidadeSalvar();};
}
$('mesa-velocidade-voz').onchange=()=>{mesaA11y.velocidade=Number($('mesa-velocidade-voz').value);acessibilidadeSalvar();};
$('mesa-parar-leitura').onclick=()=>{acessibilidadeParar();$('mesa-acessibilidade-status').textContent='Leitura parada.';};
$('mesa-ler-pagina').onclick=()=>{
 const secao=[...document.querySelectorAll('section[id^="v-"]')].find(v=>!v.hidden);
 if(!secao)return;
 const texto=secao.cloneNode(true);
 texto.querySelectorAll('button,form,input,textarea,select,[hidden],svg,nav').forEach(e=>e.remove());
 acessibilidadeLer(texto.textContent);
};
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!$('mesa-acessibilidade-painel').hidden)$('mesa-acessibilidade-fechar').click();
});

(function informarCookies(){
 const caixa=$('mesa-cookies-aviso'),btn=$('mesa-cookies-entendi');
 let lido=false;try{lido=localStorage.getItem('mesa-aviso-privacidade-v1')==='1';}catch{}
 caixa.hidden=lido;
 btn.onclick=()=>{caixa.hidden=true;try{localStorage.setItem('mesa-aviso-privacidade-v1','1');}catch{}};
})();

atualizarEu().then(() => {
  if(eu.logado)noticiasMesa();
  if (tokenRecuperacao !== null) {
    abrirRedefinicaoInicial();
  } else {
    const pedida=new URL(location.href).searchParams.get('tela');
    const anterior=history.state?.mesaTela || estadoNavegacao.ler('tela');
    mostrar(!eu.logado?(['termos','privacidade'].includes(pedida)?pedida:'conta'):!history.state?.mesaTela&&TELAS.includes(pedida)?pedida:TELAS.includes(anterior)&&anterior!=='conta'?anterior:'inicio');
    if(mesaTelaVisivel==='gerador'&&estadoNavegacao.ler('modo-gerador')==='npc')modoGeradorNPC(true);
  }
}).catch((e) => {
  // Um erro de rede/banco na inicialização não significa que o usuário saiu.
  // Mantemos o contexto visual e pedimos que tente novamente.
  montarNav();
  if (tokenRecuperacao !== null) {
    abrirRedefinicaoInicial();
  } else {
    const pedida=new URL(location.href).searchParams.get('tela');
    mostrar(['termos','privacidade'].includes(pedida)?pedida:'conta');
  }
  aviso('Não foi possível verificar a sessão com o servidor agora. Sua conta pode continuar conectada. Atualize a página e tente novamente. Detalhes: '+e.message);
});


// Mantém a barra nativa; altera apenas sua aparência durante a rolagem.
(function mesaBarrasDinamicas(){
 const raiz=document.documentElement;
 const seletor='.topo,.solo-mensagens,.notificacoes-painel,.mesa-acessibilidade-painel';
 const temporizadores=new WeakMap();
 function mostrarBarra(alvo){
  if(alvo===document || alvo===window || alvo===document.body || alvo===raiz)alvo=raiz;
  if(!(alvo instanceof Element)|| (alvo!==raiz&&!alvo.matches(seletor)))return;
  alvo.classList.add('mesa-rolando');
  clearTimeout(temporizadores.get(alvo));
  temporizadores.set(alvo,setTimeout(()=>{alvo.classList.remove('mesa-rolando');temporizadores.delete(alvo);},1000));
 }
 document.addEventListener('scroll',e=>mostrarBarra(e.target),{capture:true,passive:true});
 raiz.classList.add('mesa-scroll-dinamico');
})();
