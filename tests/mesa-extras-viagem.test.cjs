'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { dados, numero, provisoes, rota, escala, nomes, repartir, tempo } = require('../public/mesa-extras-viagem');

test('soma etapas e deriva horas e dias de marcha de ritmos informados', () => {
  const etapas = [{ nome: 'Aldeia → Ponte', distancia: 12 }, { nome: 'Ponte → Ruínas', distancia: 28 }];
  assert.deepEqual(rota(etapas, 4, 5), { km: 40, horas: 10, dias: 2 });
  assert.deepEqual(rota([], 8, 10), { km: 0, horas: 0, dias: 0 });
  assert.equal(rota([{ distancia: 1 }], 2, 5).dias, 0.1);
});

test('calcula provisões iguais por pessoa, aceita consumo zerado e dias fracionados', () => {
  assert.deepEqual(provisoes(4, 2.5, 1.5, 2), {
    comidaTotal: 15, aguaTotal: 20, comidaPessoa: 3.75, aguaPessoa: 5
  });
  assert.equal(provisoes(5, 2, 0, 1).comidaTotal, 0);
});

test('monta vigília em rodízio e encurta plantão final', () => {
  const roster = 'Lua, Bento\nLua\nNara\n ';
  assert.deepEqual(nomes(roster), ['Lua', 'Bento', 'Nara']);
  assert.deepEqual(escala(roster, 7, 100), [
    { nome: 'Lua', desde: 0, ate: 100 },
    { nome: 'Bento', desde: 100, ate: 200 },
    { nome: 'Nara', desde: 200, ate: 300 },
    { nome: 'Lua', desde: 300, ate: 400 },
    { nome: 'Bento', desde: 400, ate: 420 }
  ]);
  assert.equal(escala('', 7, 100), null);
  assert.equal(escala(Array.from({ length: 21 }, (_, i) => 'J' + i).join(','), 7, 100), null);
  assert.equal(tempo(100), '1h 40min');
  assert.equal(tempo(0), '0min');
  assert.equal(tempo(180), '3h');
});

test('divide cada moeda por igual sem misturar denominações e preserva restos', () => {
  const moedas = { cobre: 9, prata: 8, ouro: 3, platina: 0 };
  const r = repartir(moedas, 4);
  assert.deepEqual(r, {
    cobre: { cada: 2, resto: 1 }, prata: { cada: 2, resto: 0 },
    ouro: { cada: 0, resto: 3 }, platina: { cada: 0, resto: 0 }
  });
  for (const k of Object.keys(r)) assert.equal(r[k].cada * 4 + r[k].resto, moedas[k]);
});

test('trata números e dados locais inválidos sem propagar campos inesperados', () => {
  for (const v of [null, undefined, false, {}, ' ', '1.1.1', Infinity, -1, '1e9']) {
    assert.equal(numero(v, 0, 100), null);
  }
  assert.equal(numero('2,5', 0, 100), 2.5);
  assert.equal(numero('2.5', 0, 100, true), null);
  const s = dados({
    etapas: [{ nome: '', distancia: 6 }, { nome: ' A ', distancia: '2,5' }, null, { nome: 'b', distancia: -1 }],
    pessoas: 0, ritmo: Infinity, moedas: { ouro: 3.4, prata: '22' }, campoInesperado: 'nunca'
  });
  assert.deepEqual(s.etapas, [{ nome: 'A', distancia: 2.5 }]);
  assert.equal(s.pessoas, 4);
  assert.equal(s.ritmo, 4);
  assert.equal(s.moedas.ouro, 0);
  assert.equal(s.moedas.prata, 22);
  assert.equal(s.campoInesperado, undefined);
  assert.equal(dados({ etapas: Array.from({ length: 40 }, () => ({ nome: 'A', distancia: 1 })) }).etapas.length, 30);
});
