'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {estado,validar,rota}=require('./campanha-sessao');
const cena={titulo:' Cripta do Rei ',texto:' O portão se abriu. ',arte:'cripta',trilha:'misterio'};
const resumo={decisoes:'Entrar na cripta',pistas:'O brasão dourado',pendencias:'Encontrar a chave'};
test('valida limites, tipos e biblioteca local; não aceita URLs nem campos de bastidores',()=>{
 assert.deepEqual(validar('cena',{revisao:0,conteudo:{...cena,notas:'segredo'}}),{revisao:0,conteudo:{...cena,titulo:'Cripta do Rei',texto:'O portão se abriu.'}});
 for(const c of [{...cena,arte:'https://example.test/track.svg'},{...cena,trilha:'piratas'},{...cena,texto:'x'.repeat(451)},{...cena,titulo:'  '},{...cena,texto:'\0'}]){
  assert.equal(validar('cena',{revisao:0,conteudo:c}),null);
 }
 assert.equal(validar('__proto__',{revisao:0,conteudo:null}),null);
 assert.equal(validar('cena',{revisao:-1,conteudo:null}),null);
 assert.equal(validar('resumo',{revisao:0,conteudo:{decisoes:' ',pistas:'',pendencias:''}}),null);
 assert.deepEqual(validar('resumo',{revisao:7,conteudo:null}),{revisao:7,conteudo:null});
});
test('somente os cartões explícitos entram na resposta da sala',()=>{
 const s=estado({painel_mestre:{notas:'segredo'},sessao_compartilhada:{cena:{revisao:1,conteudo:{...cena,notas:'segredo'}},resumo:{revisao:9,conteudo:{...resumo,email:'oculto'}},notas:'privadas'}});
 assert.deepEqual(Object.keys(s),['cena','resumo']);
 for(const palavra of ['segredo','notas','oculto','privadas'])assert.ok(!JSON.stringify(s).includes(palavra));
 assert.deepEqual(estado({}),{cena:{revisao:0,conteudo:null},resumo:{revisao:0,conteudo:null}});
});
function fixture(){
 let dados;const chamadas=[];
 const editar=(s,opt={})=>{
  const {bloqueado=false,tipo='cena',revisao=0,conteudo=cena}=opt;
  const res={set:(...x)=>chamadas.push(x),status:n=>({json:dados=>({status:n,dados})})};
  return rota(async(_req,_res,fn)=>fn({query:async(sql,[id,json])=>{chamadas.push([sql,id]);dados=JSON.parse(json);}},
   {id:'17',estado:'ativo',minha:true,modo_mestre:'humano',sessao_compartilhada:dados,...s},null,bloqueado))({params:{tipo},body:{revisao,conteudo}},res);
 };
 return {editar,chamadas};
}
test('jogador, convidado, bloqueado e anfitrião de Mestre IA não conseguem publicar',async()=>{
 const f=fixture();
 for(const [s,opt] of [[{minha:false},{}],[{estado:'convidado'},{}],[{}, {bloqueado:true}],[{modo_mestre:'ia'},{}]]){
  const r=await f.editar(s,opt);assert.equal(r.status,403);
 }
 assert.equal((await f.editar({encerrada:true})).status,409);
 assert.equal(f.chamadas.filter(c=>c[0].startsWith('UPDATE')).length,0);
});
test('mestre publica, preserva o outro cartão, rejeita conflito e pode retirar só um',async()=>{
 const f=fixture(),publicada=await f.editar({});
 assert.equal(publicada.dados.cena.revisao,1);
 const proximos=await f.editar({},{tipo:'resumo',conteudo:resumo});
 assert.deepEqual(proximos.dados.cena,publicada.dados.cena);
 assert.deepEqual(proximos.dados.resumo.conteudo,resumo);
 assert.equal((await f.editar({})).status,409);
 const retirada=await f.editar({},{revisao:1,conteudo:null});
 assert.deepEqual(retirada.dados.cena,{revisao:2,conteudo:null});
 assert.deepEqual(retirada.dados.resumo,proximos.dados.resumo);
 assert.equal(f.chamadas.filter(c=>c[0].startsWith('UPDATE')).length,3);
 assert.deepEqual(f.chamadas[0],['Cache-Control','private, no-store']);
});

const imersao={cenario:'cripta',clima:'neblina',periodo:'noite',evento:'chefe',personagem:' Guardiã ',expressao:'ameacadora'};
test('direção é opcional, limitada a opções locais e não expõe outros campos',()=>{
 const c=validar('cena',{revisao:3,conteudo:{...cena,imersao:{...imersao,painelPrivado:'segredo'}}});
 assert.deepEqual(c.conteudo.imersao,{...imersao,personagem:'Guardiã'});
 for(const d of [[],{},'cripta',{...imersao,cenario:'https://example.test/image.webp'},{...imersao,clima:'qualquer'},
  {...imersao,periodo:10},{...imersao,evento:'<script>'},{...imersao,expressao:'unicornio'},
  {...imersao,personagem:'x'.repeat(81)},{...imersao,personagem:'abc\0x'}]){
  assert.equal(validar('cena',{revisao:3,conteudo:{...cena,imersao:d}}),null);
 }
 assert.equal(validar('cena',{revisao:0,conteudo:{...cena,imersao:null}}).conteudo.imersao,undefined);
 const legado=estado({sessao_compartilhada:{cena:{revisao:7,conteudo:{...cena,imersao:{cenario:'inválido'}}}}});
 assert.equal(legado.cena.revisao,7);
 assert.equal(legado.cena.conteudo.titulo,'Cripta do Rei');
 assert.equal(legado.cena.conteudo.imersao,undefined);
});
test('somente o mestre humano dirige cenas e a direção é preservada entre revisões do resumo',async()=>{
 const f=fixture();
 const c={...cena,imersao};
 assert.equal((await f.editar({minha:false},{conteudo:c})).status,403);
 assert.equal((await f.editar({modo_mestre:'ia'},{conteudo:c})).status,403);
 const r=await f.editar({},{conteudo:c});
 assert.deepEqual(r.dados.cena.conteudo.imersao,{...imersao,personagem:'Guardiã'});
 const atualizado=await f.editar({},{tipo:'resumo',conteudo:resumo});
 assert.deepEqual(atualizado.dados.cena,r.dados.cena);
 const limpo=await f.editar({},{revisao:1,conteudo:cena});
 assert.equal(limpo.dados.cena.conteudo.imersao,undefined);
});
