'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),R=require('./public/mesa-5e'),recursos=require('./recursos-rpg'),solo=require('./solo-testes'),rodadas=require('./rodadas-rpg');
const ficha=(override={})=>({edicao:'2024',nivel:5,classe:'Mago',atributos:{for:8,des:14,con:13,int:15,sab:12,car:10},regras5e:{...R.vazio(),bonus:{int:2,con:1},pericias:{arcanismo:2,percepcao:1},...override}});
test('ficha com bônus de origem, perícias e salvaguardas',()=>{
 const d=ficha(),r=R.resumo(d);a.equal(r.atributos.con,14);a.equal(r.atributos.int,17);a.equal(r.pv,32);a.equal(r.ca,12);a.equal(r.proficiencia,3);a.equal(r.pericias.arcanismo,9);a.equal(r.resistencias.int,6);a.equal(r.percepcaoPassiva,14);a.equal(r.magia.cd,14);a.deepEqual(r.magia.espacos.max,[4,3,2]);
 a.equal(recursos.estado({dados:d}).pvMax,32);
 a.equal(solo.corrigirTeste({tipo:'teste',dado:20,quantidade:1,nome:'Arcanismo',modificador:0},{dados:d}).modificador,9);
 a.equal(solo.corrigirTeste({tipo:'teste',dado:20,quantidade:1,nome:'Teste de resistência de Inteligência',modificador:0},{dados:d}).modificador,6);
 a.equal(rodadas.teste({nome:'Arcanismo',tipo:'teste',dado:20,quantidade:1,modificador:0,dificuldade:15,atributo:'int'},{dados:d,usuario_id:1}).config.modificador,9);
});
test('valida origem, armadura, defesa alternativa e ajustes',()=>{
 a.equal(R.validar(ficha({bonus:{for:2,des:2}}).regras5e,'Mago'),false);
 a.equal(R.validar(ficha({pericias:{fake:2}}).regras5e,'Mago'),false);
 a.equal(R.validar(ficha({defesa:'monge'}).regras5e,'Mago'),false);
 a.equal(R.resumo(ficha({armadura:'placas',escudo:true})).ca,20);
 a.equal(R.resumo(ficha({armadura:'meiaPlaca'})).ca,17);
 const m={...ficha({defesa:'monge'}),classe:'Monge'};a.equal(R.resumo(m).ca,13);
 a.equal(R.validar({...m.regras5e,escudo:true},'Monge'),false);
 a.equal(R.resumo({...ficha(),regras5e:undefined}).atributos.con,13);
});
test('espaços de magia para classe única e magia de pacto',()=>{
 a.deepEqual(R.espacos('Paladino',1).max,[2]);a.deepEqual(R.espacos('Patrulheiro',9).max,[4,3,2]);a.deepEqual(R.espacos('Bruxo',17),{tipo:'pacto',max:[0,0,0,0,4]});a.equal(R.espacos('Ladino',3),null);
});
test('dano, temporários, testes de morte, cura e dano maciço',()=>{
 let p=R.participante({id:'a',nome:'A',pv:10,ca:15,iniciativa:12});
 p=R.temporarios(p,4);p=R.dano(p,9);a.equal(p.pv,5);a.equal(p.temporarios,0);
 p=R.dano(p,5);a.equal(p.pv,0);p=R.morte(p,1);a.equal(p.falhas,2);p=R.morte(p,20);a.equal(p.pv,1);a.equal(p.falhas,0);
 p=R.dano(p,20);a.equal(p.morto,true);
 let q=R.participante({id:'b',nome:'B',pv:10,ca:15,iniciativa:12});q=R.dano(q,10);for(let i=0;i<3;i++)q=R.morte(q,10);a.equal(q.estavel,true);a.equal(q.sucessos,0);q=R.dano(q,1,true);a.equal(q.falhas,2);a.equal(q.estavel,false);a.equal(R.cura(q,2).falhas,0);
});
test('avanço de iniciativa, reset no início do turno e CD de concentração',()=>{
 let p=R.participante({id:'a',nome:'A',pv:10,ca:15,iniciativa:12});let q={...p,id:'b',acao:true,reacao:true,movimento:0};let e=R.proximo({ordem:[p,q],vez:0,rodada:1});a.equal(e.vez,1);a.equal(e.ordem[1].acao,false);a.equal(e.ordem[1].movimento,30);a.equal(R.proximo(e).rodada,2);a.equal(R.concentracao(21),10);a.equal(R.concentracao(35),17);a.equal(R.concentracao(100),30);
});

test('catálogo SRD contém 12 classes, vinte níveis, uma subclasse por classe e magias únicas',()=>{
 const R=require('./public/mesa-5e');
 a.equal(Object.keys(R.catalogo.classes).length,12);
 a.equal(R.catalogo.magias.length,342);
 a.equal(new Set(R.catalogo.magias.map(m=>m.id)).size,342);
 for(const c of Object.keys(R.classes)){
  a.equal(R.catalogo.classes[c].niveis.length,20);
  a.ok(R.catalogo.classes[c].subclasse.nome);
  for(let n=1;n<=20;n++)a.equal(R.progressao(c,n).nivel,n);
 }
});
test('origem estruturada restringe bônus, adiciona perícias e não duplica proficiência',()=>{
 const R=require('./public/mesa-5e'),regras={...R.vazio(),origem:'criminoso',especie:'anao',bonus:{des:2,con:1},pericias:{furtividade:1}};
 const d={classe:'Ladino',nivel:3,atributos:{for:10,des:15,con:13,int:10,sab:10,car:10},regras5e:regras};
 const r=R.resumo(d);a.equal(r.iniciativa,5);a.equal(r.pericias.furtividade,5);a.equal(r.pericias.prestidigitacao,5);a.equal(r.pv,27);
 a.equal(R.validar({...regras,bonus:{for:2,con:1}},d.classe),false);
});
