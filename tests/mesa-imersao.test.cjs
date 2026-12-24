const test=require('node:test'),assert=require('node:assert/strict'),m=require('../public/mesa-imersao');
test('preferências optativas e limites seguros',()=>{
 assert.deepEqual(m.preferencias(null),{visual:'completo',vibracao:false,solo:'auto',volume:35});
 assert.deepEqual(m.preferencias({visual:'invalido',vibracao:'sim',solo:'x',volume:105}),{visual:'completo',vibracao:false,solo:'auto',volume:100});
 assert.equal(m.preferencias({visual:'leve',solo:'castelo',volume:-1}).visual,'leve');
});
test('narração muda decoração, sem dados ou efeitos inventados',()=>{
 let s=m.inferir('Ao entrar na taverna, a chuva começa. É noite.');
 assert.equal(s.cenario,'taverna');assert.equal(s.clima,'chuva');assert.equal(s.periodo,'noite');
 s=m.inferir('A guardiã aparece. O combate começa.',s);
 assert.equal(s.cenario,'taverna');assert.equal(s.clima,'chuva');assert.equal(s.evento,'combate');
 s=m.inferir('Você segue para a floresta. A chuva cessa; amanhece.\nMira: “Olá, aventureiro!”',s);
 assert.equal(s.cenario,'floresta');assert.equal(s.clima,'limpo');assert.equal(s.periodo,'dia');assert.equal(s.personagem,'Mira');assert.equal(s.evento,'nenhum');
});
test('metadados são normalizados e texto é limitado',()=>{
 const v=m.normalizar({cenario:'<script>',clima:'tempestade',periodo:'noite',evento:'chefe',personagem:'a'.repeat(500),expressao:'surpresa'});
 assert.equal(v.cenario,'neutro');assert.equal(v.personagem.length,80);assert.equal(v.evento,'chefe');assert.equal(v.expressao,'surpresa');
});
test('ignora menção negativa simples',()=>{assert.equal(m.inferir('O jardim está sem chuva.').clima,'limpo');});
