/* Interface própria do Mesa, sem dependência de IA; cálculos compartilhados com o servidor. */
(function(){
'use strict';
const R=window.Mesa5e,$=id=>document.getElementById(id);
const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
const button=(text,fn,cls)=>{const b=node('button',text,cls);b.type='button';b.onclick=fn;return b;};
const field=(label,input)=>{const l=node('label',label,'mesa5e-field');l.append(input);return l;};
const select=(opts)=>{const s=node('select');for(const [v,t] of opts)s.add(new Option(t,v));return s;};
const num=(min,max,value)=>{const input=node('input');input.type='number';input.min=min;input.max=max;input.value=value;input.step='1';input.required=true;return input;};
const signed=n=>n>=0?'+'+n:String(n);
function makeFicha(){
 const target=$('mesa5e-ficha');if(!target)return;
 const bonus={},skill={};
 const origem=select([['','Personalizado / legado'],...Object.entries(R.origens).map(([k,v])=>[k,v.nome])]),especie=select([['','Personalizada / legado'],...Object.entries(R.especies).map(([k,v])=>[k,v.nome])]);
 origem.onchange=()=>{if(origem.value){$('p-antecedente').value=R.origens[origem.value].nome;for(const [k,e] of Object.entries(bonus))if(!R.origens[origem.value].atributos.includes(k))e.value='0';}if(typeof atualizarPontosDnd==='function')atualizarPontosDnd();};
 especie.onchange=()=>{if(especie.value)$('p-especie').value=R.especies[especie.value].nome;if(typeof atualizarPontosDnd==='function')atualizarPontosDnd();};
 const details=node('details');details.append(node('summary','Atributos finais e proficiências'));
 const grid=node('div',undefined,'mesa5e-grid');
 for(const [k,label] of Object.entries(R.atributos)){const s=select([['0','Sem bônus'],['1','+1'],['2','+2']]);bonus[k]=s;grid.append(field(label,s));}
 const status=node('p','','suave');status.setAttribute('role','status');
 details.append(field('Antecedente SRD',origem),field('Espécie SRD',especie),node('p','Distribua os bônus permitidos pelo seu antecedente: +2/+1 ou +1 em três atributos diferentes. Deixe sem bônus se ainda não definiu o antecedente.'),grid,status);
 const skills=node('div',undefined,'mesa5e-grid');
 for(const [k,[label,at]] of Object.entries(R.pericias)){const s=select([['0','Sem proficiência'],['1','Proficiente'],['2','Especialização']]);skill[k]=s;skills.append(field(label+' ('+R.atributos[at]+')',s));}
 details.append(node('h4','Perícias'),node('p','Registre somente as proficiências e especializações concedidas pela classe, antecedente ou outras características. A seleção é conferida pelo mestre.'),skills);
 const armor=node('details');armor.append(node('summary','Defesa e iniciativa'));
 const armadura=select(Object.entries(R.armaduras).map(([k,[label]])=>[k,label])),defesa=select([['normal','Normal'],['barbaro','Defesa sem armadura — Bárbaro'],['monge','Defesa sem armadura — Monge']]),escudo=node('input'),caExtra=num(-10,20,0),iniciativaExtra=num(-10,20,0);escudo.type='checkbox';
 const armGrid=node('div',undefined,'mesa5e-grid');armGrid.append(field('Armadura usada',armadura),field('Cálculo de defesa',defesa),field('Escudo equipado (+2 CA)',escudo),field('Ajuste de CA autorizado',caExtra),field('Ajuste de iniciativa autorizado',iniciativaExtra));
 armor.append(node('p','Configure a armadura realmente equipada. Requisitos de força, treinamento e efeitos especiais devem ser conferidos pelo grupo.'),armGrid);
 const cards=node('div',undefined,'mesa5e-metrics');cards.setAttribute('aria-live','polite');
 const resist=node('details');const summary=node('summary','Bônus de salvaguardas e perícias');const table=node('div',undefined,'mesa5e-stats');resist.append(summary,table);
 target.append(node('h3','Ficha de regras 5e'),cards,details,armor,resist);
 function ler(){return {origem:origem.value,especie:especie.value,bonus:Object.fromEntries(Object.entries(bonus).map(([k,e])=>[k,Number(e.value)]).filter(([,v])=>v)),pericias:Object.fromEntries(Object.entries(skill).map(([k,e])=>[k,Number(e.value)]).filter(([,v])=>v)),armadura:armadura.value,defesa:defesa.value,escudo:escudo.checked,caExtra:caExtra.value===''?NaN:Number(caExtra.value),iniciativaExtra:iniciativaExtra.value===''?NaN:Number(iniciativaExtra.value)};}
 function restaurar(d){const r=d||R.vazio();origem.value=r.origem||'';especie.value=r.especie||'';for(const [k,e] of Object.entries(bonus))e.value=String(r.bonus?.[k]||0);for(const [k,e] of Object.entries(skill))e.value=String(r.pericias?.[k]||0);armadura.value=r.armadura||'nenhuma';defesa.value=r.defesa||'normal';escudo.checked=r.escudo===true;caExtra.value=r.caExtra??0;iniciativaExtra.value=r.iniciativaExtra??0;}
 function dados(){return {edicao:'2024',classe:$('p-classe').value,nivel:Number($('p-nivel').value),atributos:Object.fromEntries(Object.keys(R.atributos).map(k=>[k,Number($('at-'+k)?.value)])),regras5e:ler()};}
 function pintar(){const d=dados(),r=d.regras5e,valid=R.validar(r,d.classe),soma=Object.values(r.bonus).reduce((a,b)=>a+b,0);for(const [k,e] of Object.entries(bonus))e.disabled=!!origem.value&&!R.origens[origem.value].atributos.includes(k);status.textContent=valid?'Bônus de antecedente: '+soma+'/3.':'Configuração inválida. Distribua exatamente três pontos entre os atributos permitidos pelo antecedente e confira a defesa.';cards.replaceChildren();table.replaceChildren();if(!valid)return null;const resumo=R.resumo(d);if(!resumo){cards.append(node('p','Selecione a classe e o nível para calcular a ficha.','suave'));return null;}
 const metric=(title,val)=>{const a=node('div');a.append(node('span',title),node('strong',String(val)));return a;};
 for(const [k,v] of [['PV máximos',resumo.pv],['CA',resumo.ca],['Deslocamento',resumo.deslocamento+' pés'],['Iniciativa',signed(resumo.iniciativa)],['Percepção passiva',resumo.percepcaoPassiva],...(resumo.magia?[['Ataque mágico',signed(resumo.magia.ataque)],['CD de magia',resumo.magia.cd]]:[])])cards.append(metric(k,v));
 if(resumo.magia?.espacos){const magia=resumo.magia.espacos;const tip=node('p','Espaços máximos ('+(magia.tipo==='pacto'?'Magia de Pacto':'conjuração')+'): '+magia.max.map((v,i)=>v?((i+1)+'º círculo: '+v):null).filter(Boolean).join(' · ')+'. Valores de classe única; o grimório controla espaços e truques.','suave');cards.append(tip);}
 if(resumo.talentoOrigem)cards.append(node('p','Talento de origem: '+resumo.talentoOrigem+'. Efeitos específicos devem ser conferidos pelo mestre.','suave'));
 for(const [k,n] of Object.entries(R.atributos))table.append(metric(n+' · salvaguarda',signed(resumo.resistencias[k])));
 for(const [k,[n]] of Object.entries(R.pericias))table.append(metric(n,signed(resumo.pericias[k])));
 return resumo;
 }
 target.addEventListener('input',()=>{if(typeof atualizarPontosDnd==='function')atualizarPontosDnd();else pintar();});
 window.Mesa5eFicha={ler,restaurar,pintar,dados,valida:()=>R.validar(ler(),$('p-classe').value)};
}
function makeCompendio(){
 const target=$('mesa5e-compendio');if(!target)return;
 const entries=[
 ['Fundamentos','Testes de d20','Role 1d20 e some o modificador necessário; adicione proficiência quando aplicável. Compare o total com CD ou CA. Em ataques, 20 natural acerta criticamente e 1 natural erra; nos testes comuns, compare o total.'],
 ['Fundamentos','Vantagem e desvantagem','Role dois d20 e use o maior ou o menor conforme a situação. Vantagens e desvantagens simultâneas se cancelam; múltiplas fontes iguais não acumulam dados.'],
 ['Personagens','Atributos e proficiência','Os seis atributos definem os modificadores. A proficiência cresce de +2 a +6 entre níveis 1 e 20; especialização dobra o bônus de proficiência de uma perícia, não seu modificador de atributo.'],
 ['Personagens','Origem e evolução','Combine classe, espécie, antecedente, talento de origem, atributos e equipamentos. Aplique os bônus permitidos pelo antecedente. Consulte a tabela da classe a cada nível: características e magias não surgem apenas da narração.'],
 ['Combate','Iniciativa e rodada','Registre a iniciativa e organize do maior total para o menor, resolvendo empates com o mestre. Cada participante atua no próprio turno; mantenha movimento, ação, ação bônus se disponível e reação até o início do próximo turno.'],
 ['Combate','Ações e movimento','Ataque, faça uma magia, dispare, desengaje, esquive, ajude, esconda-se, prepare uma ação, procure, estude, influencie ou utilize um objeto conforme as regras. Movimento depende do deslocamento e do terreno.'],
 ['Combate','Dano, cura e defesa','A CA determina se um ataque atinge. Dano crítico dobra os dados, não os bônus fixos. Aplique modificadores, resistência, vulnerabilidade e imunidade conforme a situação; PV temporários são consumidos antes dos PV reais.'],
 ['Combate','Zero PV','Para uma criatura que faz testes de morte, três sucessos estabilizam e três falhas matam; 1 natural equivale a duas falhas e 20 natural recupera 1 PV. Dano em zero PV traz falhas adicionais; dano maciço pode matar instantaneamente.'],
 ['Magia','Espaços e preparação','Espaços por círculo limitam conjuração; truques não gastam espaços. A classe define escolhas disponíveis, preparo, recuperação e atributo mágico. Alguns efeitos usam concentração, componentes e tempo de conjuração.'],
 ['Magia','Concentração','Só mantenha um efeito de concentração por vez. Ao sofrer dano, faça salvaguarda de Constituição com CD 10 ou metade do dano (arredondado para baixo), o maior valor, limitado a 30.'],
 ['Exploração','Descansos','Descanso curto: pelo menos uma hora; o personagem pode gastar dados de vida para se curar. Descanso longo: recuperação segundo as regras, incluindo PV e dados de vida; confira interrupções, requisitos e frequência.'],
 ['Exploração','Interação e condições','O mestre define qual teste é necessário. Considere visibilidade, cobertura, terreno, deslocamento, condições, percepção passiva e consequências sociais; registre os efeitos temporários.'],
 ];
 for(const o of Object.values(R.origens))entries.push(['Origens',o.nome,'Atributos: '+o.atributos.map(k=>R.atributos[k]).join(', ')+'; perícias: '+o.pericias.map(k=>R.pericias[k][0]).join(', ')+'; talento: '+o.talento+'.']);
 for(const e of Object.values(R.especies))entries.push(['Espécies',e.nome,'Tamanho: '+e.tamanho+'; deslocamento base: '+e.mov+' pés.'+(e.pvNivel?' PV extra por nível: '+e.pvNivel+'.':'')]);
 const search=node('input');search.type='search';search.placeholder='Buscar regra, por exemplo: concentração';search.setAttribute('aria-label','Buscar regras');
 const category=select([['','Todas as categorias'],...Array.from(new Set(entries.map(x=>x[0]))).map(x=>[x,x])]);category.setAttribute('aria-label','Categoria de regras');
 const list=node('div',undefined,'mesa5e-rule-grid'),count=node('p','','suave');count.setAttribute('role','status');
 const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 function render(){const q=norm(search.value.trim()),items=entries.filter(x=>(!category.value||x[0]===category.value)&&norm(x.join(' ')).includes(q));list.replaceChildren();count.textContent=items.length+' tópicos';for(const [cat,title,body] of items){const a=node('article',undefined,'folha mesa5e-rule');a.append(node('small',cat,'suave'),node('h3',title),node('p',body));list.append(a);}if(!items.length)list.append(node('p','Nenhuma regra encontrada.','suave'));}
 const filters=node('div',undefined,'mesa5e-grid');filters.append(search,category);target.append(filters,count,list);search.oninput=category.onchange=render;render();
 const refs=node('div',undefined,'folha mesa5e-source'),cls=select(Object.keys(R.classes).map(x=>[x,x])),level=num(1,20,1),result=node('p','','suave');result.setAttribute('role','status');
 const progress=node('div',undefined,'mesa5e-stats'),subclasse=node('p','','suave');
 const damage=num(1,9999,12),conc=node('p','','suave');conc.setAttribute('role','status');
 function renderClass(){const c=R.classes[cls.value],n=Number(level.value),slots=R.espacos(cls.value,n);result.textContent=n>=1&&n<=20?'Dado de vida d'+c.vida+' · Salvaguardas: '+c.saves.map(k=>R.atributos[k]).join(' e ')+' · Proficiência '+signed(R.prof(n))+(c.magia?' · Magia: '+R.atributos[c.magia]:'')+(slots?' · '+(slots.tipo==='pacto'?'Pacto: ':'Espaços: ')+slots.max.map((v,i)=>v?((i+1)+'º: '+v):'').filter(Boolean).join(' / '):''):'Informe um nível de 1 a 20.';const p=R.progressao(cls.value,n);progress.replaceChildren();if(p){for(const f of p.caracteristicas)progress.append(node('p',f));for(const [k,v] of Object.entries(p.recursos))if(v!=='-')progress.append(node('p',k+': '+v));if(p.preparadas!==undefined)progress.append(node('p','Preparadas: '+p.preparadas+' · Truques: '+p.truques));const sc=R.catalogo.classes[cls.value].subclasse;subclasse.textContent='Subclasse de referência (SRD): '+sc.nome+(n>=3?' · '+sc.caracteristicas.filter(x=>x.nivel<=n).map(x=>'Nível '+x.nivel+': '+x.nome).join(' · '):' · disponível no nível 3');}}
 function renderConc(){try{conc.textContent='CD da salvaguarda de Constituição: '+R.concentracao(Number(damage.value));}catch(e){conc.textContent=e.message;}}
 const g=node('div',undefined,'mesa5e-grid');g.append(field('Classe',cls),field('Nível',level));refs.append(node('h2','Referência rápida por classe'),g,result,node('h3','Características do nível'),progress,subclasse,node('h3','Teste de concentração'),field('Dano recebido',damage),conc);target.append(refs);cls.onchange=level.oninput=renderClass;damage.oninput=renderConc;renderClass();renderConc();
 const spells=node('section',undefined,'folha mesa5e-source'),spellSearch=node('input'),spellClass=select([['','Todas as classes'],...Object.keys(R.classes).filter(x=>R.classes[x].magia).map(x=>[x,x])]),spellLevel=select([['','Todos os círculos'],...Array.from({length:10},(_,n)=>[String(n),n?n+'º círculo':'Truques'])]),spellList=node('div',undefined,'mesa5e-rule-grid'),spellCount=node('p','','suave');
 spellSearch.type='search';spellSearch.placeholder='Nome original da magia';spellSearch.setAttribute('aria-label','Buscar magia');spellClass.setAttribute('aria-label','Classe da magia');spellLevel.setAttribute('aria-label','Círculo da magia');spellCount.setAttribute('role','status');
 function renderSpells(){const q=norm(spellSearch.value.trim()),all=R.catalogo.magias.filter(m=>(!spellClass.value||m.classes.includes(spellClass.value))&&(spellLevel.value===''||m.circulo===Number(spellLevel.value))&&norm(m.nome).includes(q));spellCount.textContent=all.length+' magias'+(all.length>48?' · exibindo 48; refine a busca':'');spellList.replaceChildren();for(const m of all.slice(0,48)){const a=node('article',undefined,'folha mesa5e-rule');a.append(node('h3',m.nome),node('p',(m.circulo?m.circulo+'º círculo':'Truque')+' · '+m.escola),node('p',m.classes.join(', '),'suave'),node('p',[m.concentracao?'Concentração':'',m.ritual?'Ritual':'',m.material?'Componente material específico':''].filter(Boolean).join(' · '),'suave'));spellList.append(a);}}
 const sf=node('div',undefined,'mesa5e-grid');sf.append(spellSearch,spellClass,spellLevel);spells.append(node('h2','Catálogo de magia (SRD 5.2.1)'),node('p','Nomes originais do SRD, escola, círculo e classes. Consulte o texto de cada efeito na referência oficial.','suave'),sf,spellCount,spellList);target.append(spells);spellSearch.oninput=spellClass.onchange=spellLevel.onchange=renderSpells;renderSpells();
}
function makeCombate(){
 const target=$('mesa5e-combate');if(!target)return;
 let state={ordem:[],vez:0,rodada:1},started=false,seq=0;
 const form=node('form',undefined,'formulario mesa5e-combat-add');
 const nome=node('input');nome.required=true;nome.maxLength=100;nome.placeholder='Nome do combatente';
 const pv=num(1,9999,10),ca=num(0,100,12),ini=num(-20,100,10),des=num(0,300,30);
 const fields=node('div',undefined,'mesa5e-grid');fields.append(field('Combatente',nome),field('PV máximos',pv),field('CA',ca),field('Iniciativa total',ini),field('Deslocamento (pés)',des));
 const add=node('button','Adicionar combatente','principal');add.type='submit';form.append(fields,button('Rolar iniciativa (d20 sem bônus)',()=>{ini.value=window.MesaDiceRules.rolar({tipo:'livre',lados:20,quantidade:1,modificador:0}).total;}),add);
 const status=node('p','','suave');status.setAttribute('role','status');
 const title=node('h3','Preparação'),list=node('div',undefined,'mesa5e-combat-list'),controls=node('div',undefined,'mesa5e-actions');
 const start=button('Iniciar combate',()=>{if(!state.ordem.length)return;state.ordem.sort((a,b)=>b.iniciativa-a.iniciativa);state.rodada=1;state.vez=0;started=true;render();},'principal');
 const next=button('Próximo turno',()=>{state=R.proximo(state);render();},'principal');
 const reset=button('Limpar encontro',()=>{if(state.ordem.length&&!confirm('Limpar todos os combatentes e o progresso deste encontro local?'))return;state={ordem:[],vez:0,rodada:1};started=false;render();});
 controls.append(start,next,reset);
 form.onsubmit=e=>{e.preventDefault();try{if(started||state.ordem.length>=30)throw Error('Encerre o encontro antes de adicionar combatentes ou limite a 30.');state.ordem.push(R.participante({id:String(++seq),nome:nome.value,pv:Number(pv.value),ca:Number(ca.value),iniciativa:Number(ini.value),deslocamento:Number(des.value)}));nome.value='';status.textContent='Combatente adicionado.';render();}catch(err){status.textContent=err.message;}};
 function change(p,fn){try{state.ordem=state.ordem.map(q=>q.id===p.id?fn(q):q);status.textContent='Estado atualizado.';render(p.id);}catch(e){status.textContent=e.message;}}
 function render(focus){title.textContent=started?'Rodada '+state.rodada+' · Turno de '+state.ordem[state.vez]?.nome:'Preparação do encontro';start.hidden=started;start.disabled=!state.ordem.length;next.hidden=!started;form.hidden=started;list.replaceChildren();if(!state.ordem.length)list.append(node('p','Adicione personagens, aliados ou inimigos.','suave'));
 for(const [index,p] of state.ordem.entries()){
 const a=node('article',undefined,'folha mesa5e-combat-card');a.dataset.combatente=p.id;if(started&&index===state.vez)a.classList.add('mesa5e-turno');
 a.append(node('h4',p.nome+(started&&index===state.vez?' · turno atual':'')),node('p','Iniciativa '+p.iniciativa+' · CA '+p.ca+' · PV '+p.pv+'/'+p.pvMax+(p.temporarios?' (+'+p.temporarios+' temporários)':'')));
 const bar=node('progress');bar.max=p.pvMax;bar.value=p.pv;bar.setAttribute('aria-label','Pontos de vida de '+p.nome);a.append(bar);
 if(!started){a.append(button('Remover',()=>{state.ordem=state.ordem.filter(x=>x.id!==p.id);render();}));list.append(a);continue;}
 const hp=num(0,9999,1),critical=node('input');critical.type='checkbox';const hpActions=node('div',undefined,'mesa5e-actions');
 hpActions.append(field('Quantidade',hp),field('Dano crítico',critical),button('Dano',()=>change(p,q=>R.dano(q,Number(hp.value),critical.checked))),button('Cura',()=>change(p,q=>R.cura(q,Number(hp.value)))),button('Definir PV temporários',()=>change(p,q=>R.temporarios(q,Number(hp.value)))));
 a.append(hpActions);
 if(p.morto)a.append(node('strong','Morto — consulte o mestre.'));
 else if(!p.pv){a.append(node('p',p.estavel?'Estável em 0 PV':'Testes de morte: '+p.sucessos+' sucessos · '+p.falhas+' falhas'));if(!p.estavel)a.append(button('Rolar teste de morte',()=>change(p,q=>{const r=window.MesaDiceRules.rolar({tipo:'livre',lados:20,quantidade:1,modificador:0}).total;const updated=R.morte(q,r);queueMicrotask(()=>{status.textContent='Teste de morte de '+p.nome+': '+r+' no d20.'});return updated;})));}
 else {const acts=node('div',undefined,'mesa5e-actions');for(const [k,label] of [['acao','Ação'],['bonus','Ação bônus'],['reacao','Reação']]){const b=button(label+(p[k]?' utilizada':' disponível'),()=>change(p,q=>({...q,[k]:!q[k]})));b.setAttribute('aria-pressed',String(p[k]));b.disabled=index!==state.vez&&k!=='reacao';acts.append(b);}const movement=num(0,p.movimento,Math.min(5,p.movimento));acts.append(field('Movimento ('+p.movimento+' pés restantes)',movement),button('Mover',()=>change(p,q=>{const n=Number(movement.value);if(!Number.isInteger(n)||n<0||n>q.movimento||index!==state.vez)throw Error('Movimento indisponível.');return {...q,movimento:q.movimento-n};})));a.append(acts);}
 list.append(a);
 }
 if(focus)list.querySelector('[data-combatente="'+focus+'"] button')?.focus({preventScroll:true});
 }
 target.append(form,controls,title,status,list);render();
 window.Mesa5eCombate={limpar:()=>{state={ordem:[],vez:0,rodada:1};started=false;render();}};
}
makeFicha();makeCompendio();makeCombate();
})();
