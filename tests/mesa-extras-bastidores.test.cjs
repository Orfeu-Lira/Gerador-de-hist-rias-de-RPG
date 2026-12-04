'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {test}=require('node:test');
const vm=require('node:vm');
const code=fs.readFileSync(path.join(__dirname,'../public/mesa-extras-bastidores.js'),'utf8');

class Elemento {
 constructor(tag) { Object.assign(this,{tag,children:[],listeners:{},attributes:{},value:'',hidden:false}); }
 append(...els) { this.children.push(...els);if(this.tag==='select'&&!this.value)this.value=els[0]?.value; }
 replaceChildren(...els) { this.children=[];this.append(...els); }
 setAttribute(k,v) { this.attributes[k]=v; }
 addEventListener(k,fn) { this.listeners[k]=fn; }
 focus() { this.focado=true; }
 dispara(k) { this.listeners[k]?.({preventDefault(){}}); }
 *walk() { yield this;for(const e of this.children)yield* e.walk(); }
 busca(fn) { return [...this.walk()].find(fn); }
}
function mesa(dados, persiste=true){
 let salvo=dados,seq=0,escritas=0;
 const document={createElement:t=>new Elemento(t)},window={confirm:()=>true};
 vm.runInNewContext(code,{window,document,crypto:{randomUUID:()=>String(++seq)}});
 const root=new Elemento('main');
 window.MesaExtrasModules.bastidores(root,{load:f=>dados??f,save:v=>{salvo=v;escritas++;return persiste;}});
 const id=k=>root.busca(e=>e.id==='mx-bastidores-'+k);
 const botao=n=>root.busca(e=>e.tag==='button'&&e.textContent===n);
 const acao=(n,t)=>root.busca(e=>e.attributes['aria-label']===n+': '+t).dispara('click');
 const envia=(chave,valores)=>{
  const sec=id(chave),card=root.busca(e=>e.children.includes(sec));
  for(const [k,v] of Object.entries(valores))id(chave+'-'+k).value=v;
  card.children.find(e=>e.tag==='form').dispara('submit');
 };
 return {root,id,botao,acao,envia,salvo:()=>JSON.parse(JSON.stringify(salvo)),escritas:()=>escritas};
}

test('Relações: valida, cadastra, edita e remove sem HTML gerado',()=>{
 const m=mesa();
 m.envia('relacoes',{origem:' ',destino:'Ordem',tipo:'Aliados'});
 assert.equal(m.escritas(),0);
 m.envia('relacoes',{origem:'<Lira>',tipo:'Dívida',destino:'Ordem',descricao:'Um favor.'});
 assert.equal(m.salvo().relacoes[0].origem,'<Lira>');
 m.acao('Editar','<Lira> → Ordem');
 assert.equal(m.id('relacoes-descricao').value,'Um favor.');
 m.envia('relacoes',{tipo:'Aliança'});
 assert.equal(m.salvo().relacoes[0].tipo,'Aliança');
 m.acao('Remover','<Lira> → Ordem');
 assert.deepEqual(m.salvo().relacoes,[]);
});

test('Cronologia exibe a ordem escolhida sem interpretar calendário fictício',()=>{
 const m=mesa();
 m.envia('eventos',{titulo:'Depois',data:'Ciclo rubro',ordem:'20'});
 m.envia('eventos',{titulo:'Antes',data:'Um eclipse',ordem:'-1'});
 let exibidos=[...m.root.walk()].filter(e=>e.tag==='strong').map(e=>e.textContent);
 assert.deepEqual(exibidos,['Antes','Depois']);
 m.acao('Editar','Depois');
 m.envia('eventos',{ordem:'-10'});
 exibidos=[...m.root.walk()].filter(e=>e.tag==='strong').map(e=>e.textContent);
 assert.deepEqual(exibidos,['Depois','Antes']);
 assert.equal(m.salvo().eventos[0].data,'Ciclo rubro');
});

test('Locais encontram termos sem acento em etiquetas e descrição',()=>{
 const m=mesa();
 m.envia('locais',{nome:'Ponte',etiquetas:'Ruínas, Litoral',descricao:'Criatura à espreita'});
 m.envia('locais',{nome:'Campina',etiquetas:'Rural'});
 const busca=m.id('locais-busca');busca.value='ruinas criatura';busca.dispara('input');
 const exibidos=[...m.root.walk()].filter(e=>e.tag==='strong').map(e=>e.textContent);
 assert.deepEqual(exibidos,['Ponte']);
});

test('Gerador local retorna cinco nomes distintos e não grava nenhum dado',()=>{
 const m=mesa(),input=m.id('estilo');
 const nomes=()=>m.root.busca(e=>e.attributes['aria-label']==='Nomes gerados').children.map(e=>e.textContent);
 input.value='locais';m.botao('Gerar nomes').dispara('click');
 assert.equal(new Set(nomes()).size,5);
 assert.ok(nomes().every(n=>n.includes(' ')));
 input.value='pessoas';m.botao('Gerar nomes').dispara('click');
 assert.ok(nomes().every(n=>!n.includes(' ')));
 assert.equal(m.escritas(),0);
});

test('Fallback sem armazenamento permite uso e informa perda ao recarregar',()=>{
 const m=mesa(undefined,false);
 m.envia('locais',{nome:'Bosque'});
 assert.ok(m.root.busca(e=>e.attributes.role==='status'&&(e.textContent||'').includes('apenas nesta visita')));
 assert.ok(m.root.busca(e=>e.tag==='strong'&&e.textContent==='Bosque'));
});
