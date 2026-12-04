const test=require('node:test'),assert=require('node:assert/strict');
const {resumir}=require('../public/mesa-retomar');
const backup=require('../public/mesa-extras-backup');
const ritmo=require('../public/mesa-extras-ritmo');
const viagem=require('../public/mesa-extras-viagem');
const jogador=require('../public/mesa-extras-jogador');
const t=Date.parse('2026-12-03T23:00:00Z');
const bastidores={eventos:[{id:'id-1',titulo:'Cerco',data:'Ano do sol',ordem:-50,descricao:''}],locais:[],relacoes:[]};
test('Início pega as mais recentes do Solo, não mostra arquivo e preserva ID como string',()=>{
 const v=resumir('solo',[{id:'90071992547409999',titulo:'Antiga',atualizado_em:'2026-01-01',turno_atual:2},
  {id:13,titulo:'Nova',atualizado_em:'2026-11-23',turno_atual:5},{id:18,titulo:'Encerrada',encerradaEm:'2026-11-24'},
  {id:'../teste',titulo:'Invalida'}]);
 assert.deepEqual(v.map(x=>x.id),['13','90071992547409999']);
});
test('Início exclui convites, arquivos e duplicatas da lista online',()=>{
 const v=resumir('online',[{id:1,titulo:'convite',estado:'convidado'},{id:2,titulo:'arquivo',estado:'ativo',encerrada:true},
  {id:3,titulo:'segue',estado:'ativo',modo_mestre:'ia'},{id:3,titulo:'duplicada',estado:'ativo'}]);
 assert.deepEqual(v.map(x=>[x.titulo,x.ia]),[['segue',true]]);
});
test('exporta os quatro modelos reais, guarda relógios pausados e não altera originais',()=>{
 const r=ritmo.normalizar(null,t);
 r.sessao.inicio=t-1000;r.intervalo.fim=t+3000;
 const m=backup.montarArquivo({ritmo:r,jogador:jogador.ler(),viagem:viagem.dados(),bastidores},t);
 assert.deepEqual(backup.ler(JSON.stringify(m)),m);
 assert.deepEqual(m.areas.ritmo.sessao,{tempo:1000,inicio:null});
 assert.equal(m.areas.ritmo.intervalo.restante,3000);
 assert.equal(r.sessao.inicio,t-1000);
 assert.equal(m.areas.bastidores.eventos[0].data,'Ano do sol');
});
test('rejeita arquivos sem esquema, versões alteradas, objetos desconhecidos e campos a mais',()=>{
 const m=backup.montarArquivo({bastidores},t);
 for(const v of [null,{}, {...m,versao:2},{...m,email:'privado'},{...m,areas:{outro:m.areas.bastidores}},
  {...m,areas:{bastidores:{...bastidores,eventos:[{...bastidores.eventos[0],ordem:'-50'}]}}},
  {...m,areas:{bastidores:{...bastidores,eventos:[{...bastidores.eventos[0],senha:'extra'}]}}}])
  assert.throws(()=>backup.ler(JSON.stringify(v)));
 assert.throws(()=>backup.ler('x'.repeat(backup.limite+1)));
 assert.throws(()=>backup.montarArquivo({ritmo:{}},t));
 assert.throws(()=>backup.montarArquivo({},t));
});
