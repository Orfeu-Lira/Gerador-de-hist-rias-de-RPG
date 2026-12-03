const test = require('node:test');
const assert = require('node:assert/strict');
const vinculo = require('./ficha-vinculo');

function banco({ficha={id:1,dados:{}}, solo=false, grupo=false, compartilhadoExiste=true}={}) {
  const chamadas=[];
  return { chamadas, async query(sql,args) {
    chamadas.push({sql,args});
    if(sql.includes('FROM public.personagens_dnd')) return {rows:ficha?[ficha]:[],rowCount:ficha?1:0};
    if(sql.includes('FROM public.mesa_solo_campanhas')) return {rows:solo?[{}]:[],rowCount:solo?1:0};
    if(sql.includes('to_regclass')) return {rows:[{nome:compartilhadoExiste?'mesa_campanha_membros':null}],rowCount:1};
    if(sql.includes('FROM public.mesa_campanha_membros')) return {rows:grupo?[{}]:[],rowCount:grupo?1:0};
    if(sql.startsWith('UPDATE public.personagens_dnd')) return {rows:[],rowCount:1};
    throw Error('Consulta inesperada no teste');
  }};
}
const contexto={personagemId:1,usuarioId:4,destino:{tipo:'solo',id:9}};

test('nova ficha pode ser reservada e marcada para uma aventura', async()=>{
  const db=banco();
  assert.equal((await vinculo.reservar(db,contexto)).status,200);
  assert.match(db.chamadas[0].sql,/FOR UPDATE/);
  assert.deepEqual(db.chamadas[0].args,[1,4]);
  await vinculo.marcar(db,1,4,contexto.destino);
  assert.deepEqual(JSON.parse(db.chamadas.at(-1).args[2]),{tipo:'solo',id:'9'});
});
test('não permite nova aventura com marcador nem com vínculo legado',async()=>{
  for(const db of [banco({ficha:{id:1,dados:{_mesaVinculoAventura:{tipo:'solo',id:'10'}}}}),banco({solo:true}),banco({grupo:true})]) {
    const resultado=await vinculo.reservar(db,contexto);
    assert.equal(resultado.status,409);
    assert.match(resultado.erro,/outra aventura/);
  }
});
test('permite voltar ao mesmo destino e não exige tabela compartilhada em instalação antiga',async()=>{
  const db=banco({ficha:{id:1,dados:{_mesaVinculoAventura:{tipo:'solo',id:'9'}}},compartilhadoExiste:false});
  assert.equal((await vinculo.reservar(db,contexto)).status,200);
  assert.equal(db.chamadas.some(c=>c.sql.includes('FROM public.mesa_campanha_membros')),false);
});
test('não revela nem vincula ficha de outra conta e ignora marcador enviado pelo cliente',async()=>{
  assert.equal((await vinculo.reservar(banco({ficha:null}),contexto)).status,404);
  const dados={nome:'Lira',_mesaVinculoAventura:{tipo:'solo',id:'2'}};
  assert.deepEqual(vinculo.dadosPublicos(dados),{nome:'Lira'});
  assert.ok(dados._mesaVinculoAventura);
});
test('detecta mudanças da ficha durante a preparação da aventura',()=>{
  const antes={nome:'Lira',dados:{atributos:{for:12,des:14}},xp:50,aquisicoes_rpg:{itens:[{nome:'Lanterna'}]}};
  const mesma={nome:'Lira',dados:{atributos:{des:14,for:12}},xp:50,aquisicoes_rpg:{itens:[{nome:'Lanterna'}]}};
  assert.equal(vinculo.mesmoEstado(antes,mesma),true);
  assert.equal(vinculo.mesmoEstado(antes,{...mesma,nome:'Outra'}),false);
  assert.equal(vinculo.mesmoEstado(antes,{...mesma,dados:{atributos:{for:10,des:14}}}),false);
  assert.equal(vinculo.mesmoEstado(antes,{...mesma,xp:51}),false);
  assert.equal(vinculo.mesmoEstado(antes,{...mesma,aquisicoes_rpg:{itens:[]}}),false);
});
