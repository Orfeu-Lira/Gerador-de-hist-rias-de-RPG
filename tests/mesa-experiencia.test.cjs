const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const script=readFileSync(require('node:path').join(__dirname,'../public/mesa-experiencia.js'),'utf8');

function fixture(inicial){
 const stored=new Map([['mesa-leitura-confortavel-v1',inicial]]);
 const classes=new Set();
 const elements=new Map();
 const ids=['mesa-leitura-confortavel','mesa-a11y-restaurar','mesa-acessibilidade-status','mesa-fonte-grande','mesa-alto-contraste','mesa-reduzir-movimento','mesa-velocidade-voz'];
 for(const id of ids){
  const listeners={};
  elements.set(id,{checked:false,value:'1.25',textContent:'',addEventListener:(name,fn)=>listeners[name]=fn,
   dispatchEvent(event){listeners[event.type]?.();this.dispatched=event.type;},click(){listeners.click?.();}});
 }
 const body={classList:{toggle(name,on){on?classes.add(name):classes.delete(name);}}};
 const storage={getItem:key=>stored.get(key),setItem:(key,value)=>stored.set(key,value)};
 runInNewContext(script,{document:{body,getElementById:id=>elements.get(id)},localStorage:storage,window:{matchMedia:()=>({matches:false})},Event:class{constructor(type){this.type=type;}}});
 return {elements,stored,classes};
}
test('leitura confortável é restaurada do dispositivo e pode ser desativada',()=>{
 const {elements,stored,classes}=fixture('1');
 const leitura=elements.get('mesa-leitura-confortavel');
 assert.equal(leitura.checked,true);
 assert.ok(classes.has('mesa-leitura-confortavel'));
 leitura.checked=false;
 leitura.dispatchEvent({type:'change'});
 assert.equal(stored.get('mesa-leitura-confortavel-v1'),'0');
 assert.ok(!classes.has('mesa-leitura-confortavel'));
});
test('restaurar preferências usa os eventos nativos dos controles existentes',()=>{
 const {elements,stored}=fixture('1');
 for(const id of ['mesa-fonte-grande','mesa-alto-contraste','mesa-reduzir-movimento'])elements.get(id).checked=true;
 elements.get('mesa-a11y-restaurar').click();
 for(const id of ['mesa-fonte-grande','mesa-alto-contraste','mesa-reduzir-movimento']){
  assert.equal(elements.get(id).checked,false);
  assert.equal(elements.get(id).dispatched,'change');
 }
 assert.equal(elements.get('mesa-leitura-confortavel').checked,false);
 assert.equal(elements.get('mesa-velocidade-voz').value,'1');
 assert.equal(stored.get('mesa-leitura-confortavel-v1'),'0');
});
