'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {normalizarLink, podeEditar, salvar} = require('./discord-voz');

test('voz Discord: aceita apenas convites do Discord e canais de servidor', () => {
  assert.equal(normalizarLink(' https://DISCORD.com/invite/Y9_rPg/ '), 'https://discord.gg/Y9_rPg');
  assert.equal(normalizarLink('https://discord.gg/RPG-2024'), 'https://discord.gg/RPG-2024');
  assert.equal(normalizarLink('https://discord.com/channels/1123456789012345678/1123456789012345679/'),
    'https://discord.com/channels/1123456789012345678/1123456789012345679');
  assert.equal(normalizarLink(null), null);
  for (const valor of [undefined, '', 7, {}, 'http://discord.gg/RPG', 'https://discord.gg@exemplo.org/RPG',
    'https://exemplo.org/discord.gg/RPG', 'https://discord.com.evil.example/invite/RPG',
    'https://discord.com:443/invite/RPG', 'https://discord.gg/A?dados=123', 'https://discord.gg/RPG#abc',
    'https://discord.gg/RPG%2Fabc', 'https://discord.com/api/webhooks/123/segredo',
    'https://discord.com/channels/@me/1123456789012345679', 'https://discord.com/channels/1/2',
    'https://discord.com/channels/99999999999999999999/1123456789012345679', 'javascript:alert(1)']) {
    assert.throws(() => normalizarLink(valor), TypeError, String(valor));
  }
});

test('voz Discord: só anfitrião ativo, sem bloqueio, edita mesas em andamento', () => {
  const valida = {estado:'ativo',minha:true,encerrada:false};
  assert.equal(podeEditar(valida, false), true);
  assert.equal(podeEditar({...valida, minha:false}, false), false);
  assert.equal(podeEditar({...valida, estado:'convidado'}, false), false);
  assert.equal(podeEditar({...valida, encerrada:true}, false), false);
  assert.equal(podeEditar(valida, true), false);
  assert.equal(podeEditar(null), false);
});

test('voz Discord: salva e remove na mesa autorizada usando parâmetros SQL', async () => {
  const chamadas = [];
  const client = {query:(...args)=>chamadas.push(args)};
  await salvar(client, '42', 'https://discord.com/invite/RPG');
  await salvar(client, '42', null);
  await assert.rejects(salvar(client, '42', 'https://example.org/RPG'));
  assert.deepEqual(chamadas.map(x=>x[1]), [['42','https://discord.gg/RPG'],['42',null]]);
});

test('voz Discord: a rota valida entrada e aplica autorização antes de atualizar', async () => {
  const {rota} = require('./discord-voz');
  const chamadas = [];
  let sala = {id:'57',estado:'ativo',minha:false,encerrada:false};
  let corpo;
  const res = {status(c){this.codigo=c;return this;},json(d){corpo=d;return this;}};
  const patch = rota(async (req,res,fn) => fn({query:(...args)=>chamadas.push(args)},sala,{id:'9'},false));
  await patch({body:{link:'https://discord.gg/mesa'}},res).then(r=>assert.equal(r.status,403));
  assert.equal(chamadas.length,0);
  await patch({body:{link:'https://outro.example/invite'}},res);
  assert.equal(res.codigo,400);assert.match(corpo.erro,/Discord/);
  assert.equal(chamadas.length,0);
  sala={...sala,minha:true};
  await patch({body:{link:'https://discord.com/invite/mesa'}},res).then(r=>assert.deepEqual(r.dados,{link:'https://discord.gg/mesa'}));
  assert.deepEqual(chamadas[0][1],['57','https://discord.gg/mesa']);
});
