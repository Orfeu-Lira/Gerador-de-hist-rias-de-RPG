/* Mesa — cálculos de referência 5e revisada; código e interface independentes.
 * This work includes material from the System Reference Document 5.2.1 (“SRD 5.2.1”) by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.
 */
(function(root,factory){const api=factory(typeof module==='object'&&module.exports?require('./mesa-5e-catalogo'):root.Mesa5eCatalogo);if(typeof module==='object'&&module.exports)module.exports=api;else root.Mesa5e=api;})(globalThis,function(catalogo){
'use strict';
const atributos={for:'Força',des:'Destreza',con:'Constituição',int:'Inteligência',sab:'Sabedoria',car:'Carisma'};
const pericias={acrobacia:['Acrobacia','des'],arcanismo:['Arcanismo','int'],atletismo:['Atletismo','for'],atuacao:['Atuação','car'],enganacao:['Enganação','car'],furtividade:['Furtividade','des'],historia:['História','int'],intimidacao:['Intimidação','car'],intuicao:['Intuição','sab'],investigacao:['Investigação','int'],animais:['Lidar com Animais','sab'],medicina:['Medicina','sab'],natureza:['Natureza','int'],percepcao:['Percepção','sab'],persuasao:['Persuasão','car'],prestidigitacao:['Prestidigitação','des'],religiao:['Religião','int'],sobrevivencia:['Sobrevivência','sab']};
const classes={
 'Bárbaro':{vida:12,saves:['for','con']},Bardo:{vida:8,saves:['des','car'],magia:'car'},Bruxo:{vida:8,saves:['sab','car'],magia:'car'},Clérigo:{vida:8,saves:['sab','car'],magia:'sab'},Druida:{vida:8,saves:['int','sab'],magia:'sab'},Feiticeiro:{vida:6,saves:['con','car'],magia:'car'},Guerreiro:{vida:10,saves:['for','con']},Ladino:{vida:8,saves:['des','int']},Mago:{vida:6,saves:['int','sab'],magia:'int'},Monge:{vida:8,saves:['for','des']},Paladino:{vida:10,saves:['sab','car'],magia:'car'},Patrulheiro:{vida:10,saves:['for','des'],magia:'sab'}
};
const armaduras={nenhuma:['Sem armadura',10,'livre'],acolchoada:['Acolchoada',11,'livre'],couro:['Couro',11,'livre'],couroRebitado:['Couro rebitado',12,'livre'],gibao:['Gibão de peles',12,'limite'],camisao:['Camisão de malha',13,'limite'],escamas:['Cota de escamas',14,'limite'],peitoral:['Peitoral',14,'limite'],meiaPlaca:['Meia armadura',15,'limite'],aneis:['Cota de anéis',14,'zero'],cotaMalha:['Cota de malha',16,'zero'],talas:['Armadura de talas',17,'zero'],placas:['Armadura de placas',18,'zero']};
const origens={
 acolito:{nome:'Acólito',atributos:['int','sab','car'],pericias:['intuicao','religiao'],talento:'Magic Initiate (Cleric)'},
 criminoso:{nome:'Criminoso',atributos:['des','con','int'],pericias:['prestidigitacao','furtividade'],talento:'Alert'},
 sabio:{nome:'Sábio',atributos:['con','int','sab'],pericias:['arcanismo','historia'],talento:'Magic Initiate (Wizard)'},
 soldado:{nome:'Soldado',atributos:['for','des','con'],pericias:['atletismo','intimidacao'],talento:'Savage Attacker'}
};
const especies={
 draconato:{nome:'Draconato',mov:30,tamanho:'Médio'},anao:{nome:'Anão',mov:30,tamanho:'Médio',pvNivel:1},elfo:{nome:'Elfo',mov:30,tamanho:'Médio'},gnomo:{nome:'Gnomo',mov:30,tamanho:'Pequeno'},golias:{nome:'Golias',mov:35,tamanho:'Médio'},halfling:{nome:'Halfling',mov:30,tamanho:'Pequeno'},humano:{nome:'Humano',mov:30,tamanho:'Pequeno ou médio'},orc:{nome:'Orc',mov:30,tamanho:'Médio'},tiefling:{nome:'Tiefling',mov:30,tamanho:'Pequeno ou médio'}
};
const own=(o,k)=>Object.hasOwn(o,k),int=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b,keys=Object.keys(atributos);
const mod=n=>Math.floor((n-10)/2),prof=n=>2+Math.floor((n-1)/4);
const vazio=()=>({bonus:{},pericias:{},armadura:'nenhuma',escudo:false,defesa:'normal',caExtra:0,iniciativaExtra:0,origem:'',especie:''});
function objeto(o){return !!o&&typeof o==='object'&&!Array.isArray(o);}
function validar(r,classe){
 if(!objeto(r)||Object.keys(r).some(k=>!own(vazio(),k))||!objeto(r.bonus)||!objeto(r.pericias))return false;
 if(r.origem!==undefined&&r.origem!==''&&!own(origens,r.origem)||r.especie!==undefined&&r.especie!==''&&!own(especies,r.especie))return false;
 const b=Object.entries(r.bonus),s=b.reduce((a,[,v])=>a+v,0);
 if(b.some(([k,v])=>!own(atributos,k)||!int(v,1,2))||![0,3].includes(s))return false;
 if(r.origem&&(s!==3||b.some(([k])=>!origens[r.origem].atributos.includes(k))))return false;
 if(Object.entries(r.pericias).some(([k,v])=>!own(pericias,k)||![1,2].includes(v)))return false;
 if(!own(armaduras,r.armadura)||typeof r.escudo!=='boolean'||!['normal','barbaro','monge'].includes(r.defesa)||!int(r.caExtra,-10,20)||!int(r.iniciativaExtra,-10,20))return false;
 if(r.defesa!=='normal'&&(r.armadura!=='nenhuma'||(r.defesa==='barbaro'&&classe!=='Bárbaro')||(r.defesa==='monge'&&(classe!=='Monge'||r.escudo))))return false;
 return true;
}
function atributosFinais(d){
 const a=d?.atributos;if(!objeto(a))return a;
 const b=validar(d.regras5e,d.classe)?d.regras5e.bonus:{};
 return Object.fromEntries(keys.filter(k=>Number.isInteger(a[k])).map(k=>[k,a[k]+(b[k]||0)]));
}
function progressao(classe,nivel){return int(nivel,1,20)?catalogo.classes[classe]?.niveis[nivel-1]||null:null;}
function espacos(classe,nivel){
 const p=progressao(classe,nivel);
 return p?.espacos?{tipo:classe==='Bruxo'?'pacto':'normal',max:p.espacos.slice()}:null;
}
function resumo(d,nivel=d?.nivel){
 if(!own(classes,d?.classe)||!int(nivel,1,20))return null;
 const a=atributosFinais(d);if(!a||keys.some(k=>!int(a[k],1,30)))return null;
 const c=classes[d.classe],r=validar(d.regras5e,d.classe)?d.regras5e:vazio(),p=prof(nivel),m=Object.fromEntries(keys.map(k=>[k,mod(a[k])]));
 const [,base,tipo]=armaduras[r.armadura];
 const dest=tipo==='zero'?0:tipo==='limite'?Math.min(2,m.des):m.des;
 let ca=base+dest;
 if(r.defesa==='barbaro')ca=10+m.des+m.con;
 if(r.defesa==='monge')ca=10+m.des+m.sab;
 ca+=Number(r.escudo)*2+r.caExtra;
 const origem=origens[r.origem],especie=especies[r.especie];
 const skills=Object.fromEntries(Object.entries(pericias).map(([k,[,at]])=>[k,m[at]+p*Math.max(r.pericias[k]||0,origem?.pericias.includes(k)?1:0)]));
 const saves=Object.fromEntries(keys.map(k=>[k,m[k]+(c.saves.includes(k)?p:0)]));
 return {atributos:a,modificadores:m,proficiencia:p,pv:Math.max(1,c.vida+m.con)+(nivel-1)*Math.max(1,c.vida/2+1+m.con)+(especie?.pvNivel||0)*nivel,dadoVida:c.vida,ca,pericias:skills,resistencias:saves,iniciativa:m.des+r.iniciativaExtra+(r.origem==='criminoso'?p:0),origem:origem?.nome||null,talentoOrigem:origem?.talento||null,especie:especie?.nome||null,deslocamento:especie?.mov||30,tamanho:especie?.tamanho||null,percepcaoPassiva:10+skills.percepcao,magia:c.magia?{atributo:c.magia,ataque:m[c.magia]+p,cd:8+m[c.magia]+p,espacos:espacos(d.classe,nivel)}:null};
}
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
function bonusTeste(nome,d,nivel){
 if(!validar(d?.regras5e,d?.classe))return null;
 const r=resumo(d,nivel);if(!r)return null;
 const original=norm(nome),n=original.replace(/^teste (?:de atributo |de pericia |de )/,'');
 for(const [k,[label]] of Object.entries(pericias))if(n===norm(label))return r.pericias[k];
 for(const [k,label] of Object.entries(atributos))if(['salvaguarda de ','resistencia de ','teste de resistencia de '].some(prefix=>original===prefix+norm(label))||n==='resistencia de '+norm(label))return r.resistencias[k];
 return null;
}
// Controle local de encontro. Não altera a ficha persistida nem o estado compartilhado.
function participante({id,nome,pv,iniciativa,ca,deslocamento=30}){
 if(typeof id!=='string'||!id||typeof nome!=='string'||!nome.trim()||nome.length>100||!int(pv,1,9999)||!int(iniciativa,-20,100)||!int(ca,0,100)||!int(deslocamento,0,300))throw Error('Informe nome, PV, CA, iniciativa e deslocamento válidos.');
 return {id,nome:nome.trim(),pv,pvMax:pv,temporarios:0,iniciativa,ca,deslocamento,movimento:deslocamento,acao:false,bonus:false,reacao:false,sucessos:0,falhas:0,estavel:false,morto:false};
}
function dano(p,valor,critico=false){
 if(!int(valor,0,9999)||p.morto)throw Error('Dano inválido ou alvo morto.');
 if(!valor)return p;
 const absorvido=Math.min(p.temporarios,valor),restante=valor-absorvido,q={...p,temporarios:p.temporarios-absorvido};
 if(!restante)return q;
 if(restante-p.pv>=p.pvMax)return {...q,pv:0,morto:true,estavel:false};
 if(!p.pv){q.estavel=false;q.falhas=Math.min(3,p.falhas+(critico?2:1));q.morto=q.falhas===3;}
 else q.pv=Math.max(0,p.pv-restante);
 return q;
}
function cura(p,valor){if(!int(valor,1,9999)||p.morto)throw Error('Cura inválida ou alvo morto.');return {...p,pv:Math.min(p.pvMax,p.pv+valor),falhas:0,sucessos:0,estavel:false};}
function morte(p,rolagem){
 if(p.pv||p.morto||p.estavel||!int(rolagem,1,20))throw Error('Teste de morte indisponível.');
 if(rolagem===20)return cura(p,1);
 const sucessos=Math.min(3,p.sucessos+(rolagem>=10?1:0)),falhas=Math.min(3,p.falhas+(rolagem===1?2:rolagem<10?1:0));
 return {...p,sucessos:sucessos===3?0:sucessos,falhas:sucessos===3?0:falhas,estavel:sucessos===3,morto:falhas===3};
}
function temporarios(p,valor){if(!int(valor,0,9999)||p.morto)throw Error('PV temporários inválidos.');return {...p,temporarios:valor};}
const concentracao=dano=>{if(!int(dano,1,9999))throw Error('Informe o dano recebido.');return Math.min(30,Math.max(10,Math.floor(dano/2)));};
function proximo(encontro){
 if(!encontro.ordem.length)return encontro;
 const i=(encontro.vez+1)%encontro.ordem.length,ordem=encontro.ordem.map((p,j)=>i===j?{...p,movimento:p.deslocamento,acao:false,bonus:false,reacao:false}:p);
 return {...encontro,ordem,vez:i,rodada:encontro.rodada+(i===0?1:0)};
}
return Object.freeze({catalogo,progressao,origens,especies,atributos,pericias,classes,armaduras,mod,prof,vazio,validar,atributosFinais,resumo,espacos,bonusTeste,participante,dano,cura,morte,temporarios,concentracao,proximo});
});
