(() => {
 'use strict';
 const SESSAO_MAX = 30 * 24 * 3600000, MIN = 60000, AGENDA_MAX = 24;
 const tarefas = Object.freeze({
  antes: [['resumo', 'Revisar o resumo anterior'], ['preparo', 'Separar mapas, fichas e referências'], ['combinados', 'Confirmar horário e combinados da mesa']],
  depois: [['decisoes', 'Anotar as decisões e pistas descobertas'], ['recompensas', 'Conferir XP, itens e outros prêmios'], ['proximo', 'Combinar a próxima sessão']]
 });
 const chaves = Object.values(tarefas).flat().map(([id]) => id);
 const inteiro = (valor, minimo, maximo, padrao) => Number.isSafeInteger(valor) && valor >= minimo && valor <= maximo ? valor : padrao;
 const titulo = valor => typeof valor === 'string' ? valor.trim().replace(/\s+/gu,' ').slice(0,120) : '';
 function normalizar(raw, agora = Date.now()) {
  const minutos = inteiro(raw?.intervalo?.minutos, 1, 90, 5);
  const base = minutos * MIN;
  const fim = inteiro(raw?.intervalo?.fim, 1, agora + base, null);
  const vistos = new Set();
  const pauta = (Array.isArray(raw?.pauta) ? raw.pauta.slice(0, AGENDA_MAX) : []).flatMap(item => {
   const id = inteiro(item?.id, 1, Number.MAX_SAFE_INTEGER - 1, null);
   const texto = titulo(item?.texto);
   if (!id || !texto || vistos.has(id)) return [];
   vistos.add(id);
   return [{id, texto, feito: item.feito === true}];
  });
  return {
   sessao: {tempo: inteiro(raw?.sessao?.tempo, 0, SESSAO_MAX, 0), inicio: inteiro(raw?.sessao?.inicio, 1, agora, null)},
   intervalo: {minutos, fim, restante: inteiro(raw?.intervalo?.restante, 0, base, base)},
   checklist: Object.fromEntries(chaves.map(k => [k, raw?.checklist?.[k] === true])),
   pauta
  };
 }
 function tempoSessao(s, agora) {
  return Math.min(SESSAO_MAX, s.tempo + (s.inicio === null ? 0 : Math.max(0, agora - s.inicio)));
 }
 function tempoIntervalo(s, agora) {
  return s.fim === null ? s.restante : Math.min(s.minutos * MIN, Math.max(0,s.fim - agora));
 }
 function formatar(ms, arredondar = false) {
  const secs = (arredondar ? Math.ceil : Math.floor)(ms / 1000);
  const campos = [Math.floor(secs / 3600), Math.floor(secs / 60) % 60, secs % 60];
  return campos.map(i => String(i).padStart(2,'0')).join(':');
 }
 function alterarSessao(s, acao, agora) {
  if (acao === 'zerar') return {tempo: 0, inicio: null};
  if (acao === 'pausar' && s.inicio !== null) return {tempo: tempoSessao(s, agora), inicio: null};
  if (acao === 'iniciar' && s.inicio === null && s.tempo < SESSAO_MAX) return {...s, inicio: agora};
  return s;
 }
 function alterarIntervalo(s, acao, agora, minutos) {
  if (acao === 'preparar') {
   const duracao = inteiro(minutos, 1, 90, null);
   if (duracao === null) return s;
   return {minutos: duracao, fim: null, restante: duracao * MIN};
  }
  if (acao === 'reiniciar') return {minutos: s.minutos, fim: null, restante: s.minutos * MIN};
  if ((acao === 'pausar' || acao === 'terminar') && s.fim !== null) return {...s, fim: null, restante: tempoIntervalo(s, agora)};
  if (acao === 'iniciar' && s.fim === null) return {...s, fim: agora + (s.restante || s.minutos * MIN)};
  return s;
 }
 function ordenar(items, id, delta) {
  if (delta !== -1 && delta !== 1) return items;
  const i = items.findIndex(item => item.id === id), outro = i + delta;
  if (i < 0 || outro < 0 || outro >= items.length) return items;
  const novo = items.slice();
  [novo[i], novo[outro]] = [novo[outro], novo[i]];
  return novo;
 }
 function novoId(items) {
  const usados = new Set(items.map(item => item.id));
  for (let i = 1; i <= AGENDA_MAX + 1; i++) if (!usados.has(i)) return i;
 }

 function montar(root, store) {
  const doc = root.ownerDocument, win = doc.defaultView;
  const criar = (tag, texto, classe) => {
   const el = doc.createElement(tag);
   if (texto) el.textContent = texto;
   if (classe) el.className = classe;
   return el;
  };
  const add = (parent, tag, texto, classe) => {
   const el = criar(tag, texto, classe);
   parent.append(el);
   return el;
  };
  const botao = (parent, texto, click, principal = false) => {
   const b = add(parent, 'button', texto, principal ? 'principal' : '');
   b.type = 'button';
   b.onclick = click;
   return b;
  };
  const status = (p) => {
   const n = add(p,'p','','mx-muted');
   n.setAttribute('role','status');
   return n;
  };
  const topo = (p,nome,descricao) => {
   const card = add(p,'section','','mx-card');
   add(card,'h3',nome);
   add(card,'p',descricao,'mx-muted');
   return card;
  };
  const relogio = (card, rotulo) => {
   const n = add(card,'p','00:00:00','mx-tempo');
   n.setAttribute('role','timer');
   n.setAttribute('aria-label',rotulo);
   return n;
  };
  let raw, erroPersistencia = false;
  try { raw = store.load(null); } catch { erroPersistencia = true; }
  let estado = normalizar(raw);
  const grid = add(root,'div','','mx-grid');
  const aviso = status(root);
  if (erroPersistencia) aviso.textContent = 'Não foi possível ler os dados deste navegador.';
  let tick = null;
  function salvar() {
   try {
    if (store.save(estado) === false) throw Error();
    aviso.textContent = '';
   } catch {
    aviso.textContent = 'A alteração vale nesta tela, mas não pôde ser salva neste navegador.';
   }
  }

  const sessao = topo(grid,'Relógio da sessão','Acompanhe o tempo de jogo. Pause quando a mesa parar.');
  const relSessao = relogio(sessao,'Tempo de sessão');
  const estadoSessao = status(sessao);
  const botoesSessao = add(sessao,'div','','mx-row');
  const iniciarSessao = botao(botoesSessao,'Iniciar sessão',() => mudarSessao(estado.sessao.inicio === null ? 'iniciar' : 'pausar'),true);
  const zerarSessao = botao(botoesSessao,'Zerar relógio',() => mudarSessao('zerar'));
  function mudarSessao(acao) {
   estado.sessao = alterarSessao(estado.sessao,acao,Date.now());
   salvar();
   atualizarTempo();
  }

  const intervalo = topo(grid,'Temporizador de intervalo','Conte o tempo da pausa. O fim é sinalizado somente nesta tela.');
  const relIntervalo = relogio(intervalo,'Tempo restante do intervalo');
  const estadoIntervalo = status(intervalo);
  const duracoes = add(intervalo,'div','','mx-row');
  duracoes.setAttribute('role','group');
  duracoes.setAttribute('aria-label','Duração do intervalo');
  const presets = [3,5,10,15].map(n => [n,botao(duracoes,n+' min',() => mudarIntervalo('preparar',n))]);
  const botoesIntervalo = add(intervalo,'div','','mx-row');
  const iniciarIntervalo = botao(botoesIntervalo,'Iniciar intervalo',() => mudarIntervalo(estado.intervalo.fim === null ? 'iniciar' : 'pausar'),true);
  const zerarIntervalo = botao(botoesIntervalo,'Reiniciar intervalo',() => mudarIntervalo('reiniciar'));
  function mudarIntervalo(acao,minutos) {
   estado.intervalo = alterarIntervalo(estado.intervalo,acao,Date.now(),minutos);
   salvar();
   atualizarTempo();
  }
  function saida(el, texto) {
   if (el.textContent !== texto) el.textContent = texto;
  }
  function atualizarTempo() {
   const agora = Date.now();
   let s = estado.sessao, p = estado.intervalo;
   const rodou = tempoSessao(s,agora), falta = tempoIntervalo(p,agora);
   let mudou = false;
   if (s.inicio !== null && rodou === SESSAO_MAX) {
    s = estado.sessao = alterarSessao(s,'pausar',agora);
    mudou = true;
   }
   if (p.fim !== null && falta === 0) {
    p = estado.intervalo = alterarIntervalo(p,'terminar',agora);
    mudou = true;
   }
   if (mudou) salvar();
   const joga = s.inicio !== null, pausa = p.fim !== null, base = p.minutos * MIN;
   saida(relSessao,formatar(rodou));
   saida(estadoSessao,joga ? 'Sessão em andamento.' : rodou ? 'Relógio pausado.' : 'Relógio pronto.');
   saida(iniciarSessao,joga ? 'Pausar sessão' : s.tempo ? 'Retomar sessão' : 'Iniciar sessão');
   iniciarSessao.disabled = rodou >= SESSAO_MAX && !joga;
   zerarSessao.disabled = !joga && !rodou;
   saida(relIntervalo,formatar(falta,true));
   saida(estadoIntervalo,pausa ? 'Intervalo em andamento.' : falta === 0 ? 'Intervalo encerrado. Hora de voltar à mesa!' : falta < base ? 'Intervalo pausado.' : 'Intervalo pronto.');
   saida(iniciarIntervalo,pausa ? 'Pausar intervalo' : falta === 0 ? 'Começar novo intervalo' : falta < base ? 'Retomar intervalo' : 'Iniciar intervalo');
   zerarIntervalo.disabled = !pausa && falta === base;
   for (const [n,b] of presets) {
    b.disabled = pausa;
    b.setAttribute('aria-pressed',String(p.minutos === n));
   }
   const emAndamento = joga || pausa;
   if (emAndamento && tick === null) tick = win.setInterval(atualizarTempo,250);
   if (!emAndamento && tick !== null) { win.clearInterval(tick); tick = null; }
  }

  const check = topo(grid,'Checklist da sessão','Use a lista antes de jogar e no encerramento.');
  const checkLinhas = [];
  const progresso = status(check);
  for (const [chave,nome] of [['antes','Antes da sessão'],['depois','Depois da sessão']]) {
   const grupo = add(check,'fieldset');
   add(grupo,'legend',nome);
   const lista = add(grupo,'ul','','mx-list');
   for (const [id,texto] of tarefas[chave]) {
    const item = add(lista,'li');
    const label = add(item,'label');
    const caixa = add(label,'input');
    caixa.type = 'checkbox';
    caixa.onchange = () => {
     estado.checklist[id] = caixa.checked;
     salvar();
     atualizarChecklist();
    };
    label.append(doc.createTextNode(' '+texto));
    checkLinhas.push([id,caixa]);
   }
  }
  const limpar = botao(check,'Desmarcar todos',() => {
   for (const id of chaves) estado.checklist[id] = false;
   salvar();
   atualizarChecklist();
  });
  function atualizarChecklist() {
   for (const [id,caixa] of checkLinhas) caixa.checked = estado.checklist[id];
   const total = Object.values(estado.checklist).filter(Boolean).length;
   progresso.textContent = total+' de '+chaves.length+' tarefas concluídas.';
   limpar.disabled = !total;
  }

  const cardPauta = topo(grid,'Pauta de sessão','Defina a ordem dos assuntos de hoje e marque o que já foi discutido.');
  const form = add(cardPauta,'form');
  const label = add(form,'label','Assunto');
  const entrada = add(label,'input');
  entrada.type = 'text';
  entrada.setAttribute('aria-label','Assunto da pauta');
  entrada.maxLength = 120;
  entrada.required = true;
  entrada.placeholder = 'Ex.: escolher a próxima rota';
  const botoesPauta = add(form,'div','','mx-row');
  const adicionar = add(botoesPauta,'button','Adicionar à pauta','principal');
  adicionar.type = 'submit';
  const cancelar = botao(botoesPauta,'Cancelar edição',() => {
   editar = null;
   entrada.value = '';
   atualizarPauta();
   entrada.focus();
  });
  const progressoPauta = status(cardPauta);
  const erroPauta = status(cardPauta);
  const listaPauta = add(cardPauta,'ol','','mx-list');
  let editar = null;
  form.onsubmit = ev => {
   ev.preventDefault();
   const texto = titulo(entrada.value);
   if (!texto) { erroPauta.textContent = 'Escreva um assunto.'; entrada.focus(); return; }
   if (editar === null) {
    if (estado.pauta.length >= AGENDA_MAX) return;
    estado.pauta.push({id:novoId(estado.pauta),texto,feito:false});
   } else estado.pauta.find(i => i.id === editar).texto = texto;
   editar = null;
   entrada.value = '';
   erroPauta.textContent = '';
   salvar();
   atualizarPauta();
   if (entrada.disabled) listaPauta.querySelector('input')?.focus();
   else entrada.focus();
  };
  entrada.oninput = () => { erroPauta.textContent = ''; };
  function atualizarPauta(focoId = null,focoTipo) {
   listaPauta.replaceChildren();
   const total = estado.pauta.length;
   progressoPauta.textContent = !total ? 'Nenhum assunto adicionado.' : estado.pauta.filter(i => i.feito).length+' de '+total+' assuntos concluídos.';
   cancelar.hidden = editar === null;
   adicionar.textContent = editar === null ? 'Adicionar à pauta' : 'Salvar assunto';
   entrada.disabled = adicionar.disabled = editar === null && total >= AGENDA_MAX;
   if (entrada.disabled) erroPauta.textContent = 'Limite de '+AGENDA_MAX+' assuntos. Remova um para incluir outro.';
   else if (erroPauta.textContent.startsWith('Limite')) erroPauta.textContent = '';
   let alvo;
   estado.pauta.forEach((item, indice) => {
    const li = add(listaPauta,'li');
    const labelItem = add(li,'label');
    const feita = add(labelItem,'input');
    feita.type = 'checkbox';
    feita.checked = item.feito;
    labelItem.append(doc.createTextNode(' '+item.texto));
    feita.onchange = () => {
     item.feito = feita.checked;
     progressoPauta.textContent = estado.pauta.filter(i => i.feito).length+' de '+total+' assuntos concluídos.';
     salvar();
    };
    const ac = add(li,'div','','mx-row');
    function controle(texto,click) {
     const b = botao(ac,texto,click);
     b.setAttribute('aria-label',texto+': '+item.texto);
     if (focoId === item.id && focoTipo === texto) alvo = [b,feita];
     return b;
    }
    controle('Subir',() => mover(-1,'Subir')).disabled = indice === 0;
    controle('Descer',() => mover(1,'Descer')).disabled = indice === total - 1;
    controle('Editar',() => {
     editar = item.id;
     entrada.disabled = adicionar.disabled = false;
     entrada.value = item.texto;
     cancelar.hidden = false;
     adicionar.textContent = 'Salvar assunto';
     erroPauta.textContent = '';
     entrada.focus();
     entrada.select();
    });
    controle('Remover',() => {
     if (editar === item.id) { editar = null; entrada.value = ''; }
     estado.pauta = estado.pauta.filter(i => i.id !== item.id);
     salvar();
     atualizarPauta();
     entrada.focus();
    });
    function mover(delta, acao) {
     estado.pauta = ordenar(estado.pauta,item.id,delta);
     salvar();
     atualizarPauta(item.id,acao);
    }
   });
   if (alvo) (alvo[0].disabled ? alvo[1] : alvo[0]).focus();
  }
  atualizarTempo();
  atualizarChecklist();
  atualizarPauta();
  return () => { if (tick !== null) win.clearInterval(tick); };
 }
 if (typeof module !== 'undefined' && module.exports) {
  module.exports = {normalizar,tempoSessao,tempoIntervalo,alterarSessao,alterarIntervalo,formatar,ordenar,novoId,montar};
 }
 if (typeof window !== 'undefined') {
  window.MesaExtrasModules ??= {};
  window.MesaExtrasModules.ritmo = montar;
 }
})();
