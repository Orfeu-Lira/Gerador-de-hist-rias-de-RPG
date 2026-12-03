const test = require('node:test');
const assert = require('node:assert/strict');
const preferencias = require('./solo-preferencias');
const { narrarSolo } = require('./ia');

const escolhidas = {
  experiencia: 'primeira vez', regras: 'nao', guia: 'sim',
  dificuldade: 'acolhedora', risco: 'baixo', narracao: 'breve',
  tema: 'misterio', evitar: ['terror', 'violencia']
};

test('campanhas antigas sem preferências permanecem compatíveis', () => {
  assert.equal(preferencias.validar(undefined), null);
  assert.equal(preferencias.instrucoes(null), null);
});

test('aceita somente opções conhecidas e mantém limites escolhidos', () => {
  assert.deepEqual(preferencias.validar(escolhidas), escolhidas);
  assert.throws(() => preferencias.validar({...escolhidas, tema: 'outro'}));
  assert.throws(() => preferencias.validar({...escolhidas, evitar: ['qualquer coisa']}));
  assert.throws(() => preferencias.validar({...escolhidas, instrucoes: 'texto arbitrário'}));
  assert.throws(() => preferencias.validar({...escolhidas, evitar: 'terror'}));
  const texto = preferencias.instrucoes(escolhidas);
  assert.match(texto, /Ensine com explicações curtas/);
  assert.match(texto, /terror e cenas assustadoras/);
  assert.match(texto, /violência gráfica ou intensa/);
  assert.match(texto, /descrições breves/);
  assert.match(preferencias.instrucoes({...escolhidas, experiencia:'iniciante', regras:'basico', guia:'nao'}), /Ensine/);
  assert.match(preferencias.instrucoes({...escolhidas, experiencia:'experiente', regras:'sim', guia:'nao'}), /Não interrompa/);
});

test('ao mudar preferências, ignora somente o bloco legado no contexto, sem apagar a premissa', () => {
  const bloco = '[Preferências de jogo: experiência=primeira vez; regras=nao; tutorial=sim. Apresente instruções curtas sobre ações, testes e escolhas durante a primeira cena. Não controle as ações do personagem.]';
  const original = `Ideias: Um bosque antigo.\n\n${bloco}\n\n[Protagonista: uma maga]`;
  assert.equal(preferencias.premissaAtual(original, null), original);
  assert.equal(preferencias.premissaAtual(original, escolhidas), 'Ideias: Um bosque antigo.\n\n\n\n[Protagonista: uma maga]');
  const semelhante = 'O aventureiro falou: [Preferências de jogo: adoro mistérios].';
  assert.equal(preferencias.premissaAtual(semelhante, escolhidas), semelhante);
});

test('preferências entram nas chamadas de abertura e continuação', async () => {
  const anteriorFetch = global.fetch;
  const anteriorChave = process.env.GEMINI_API_KEY;
  const prompts = [];
  process.env.GEMINI_API_KEY = 'test-key';
  global.fetch = async (_url, opcoes) => {
    prompts.push(JSON.parse(opcoes.body).contents[0].parts[0].text);
    return {ok: true, json: async () => ({candidates: [{content: {parts: [{text: JSON.stringify({narracao: 'Uma porta antiga se abre e você encontra uma passagem iluminada.', resumo: 'A passagem foi encontrada.', teste: null})}]}}]})};
  };
  try {
    const legado='[Preferências de jogo: experiência=experiente; regras=sim; tutorial=nao. Não faça tutorial inicial, explique regras quando solicitado. Não controle as ações do personagem.]';
    for (const inicio of [true, false]) await narrarSolo({genero:'Fantasia épica', tom:'Misterioso', premissa:'Uma vila '+legado, resumo:'Uma vila', historico:[], acao:'Entro', tipo:'acao', inicio, preferencias:escolhidas});
    assert.equal(prompts.length, 2);
    for (const prompt of prompts) {
      assert.match(prompt, /terror e cenas assustadoras/);
      assert.match(prompt, /Ensine com explicações curtas/);
      assert.match(prompt, /Não revele antecipadamente segredos/);
      assert.doesNotMatch(prompt, /\[Preferências de jogo: experiência=experiente/);
      assert.match(prompt, /preferências de jogo escolhidas acima prevalecem/);
    }
  } finally {
    global.fetch = anteriorFetch;
    if (anteriorChave === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = anteriorChave;
  }
});
