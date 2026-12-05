'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createHash } = require('node:crypto');
const { configurar, criar, tokenValido } = require('./mesa-recuperacao');

const env = { RESEND_API_KEY: 'chave-teste', RESET_EMAIL_FROM: 'Mesa <mesa@example.test>', PASSWORD_RESET_URL:'https://mesa.example.test/' };
test('recuperação exige remetente, chave e origem HTTPS sem credenciais, consulta ou fragmento', () => {
  assert.equal(configurar(env).url, env.PASSWORD_RESET_URL);
  for (const url of ['http://mesa.example.test', 'https://u:p@mesa.example.test', 'https://mesa.example.test/?x=1', 'https://mesa.example.test/#x','inválida']) {
    assert.equal(configurar({ ...env, PASSWORD_RESET_URL: url }), null);
  }
  assert.equal(configurar({ ...env, RESET_EMAIL_FROM: ' ' }), null);
  assert.equal(tokenValido('a'.repeat(64)), true);
  assert.equal(tokenValido(null), false);
  assert.equal(tokenValido('a'.repeat(64) + '!'), false);
});

function simularBanco(conta, recente = false) {
  const operacoes = [];
  const cliente = {
    async query(sql, args) {
      operacoes.push({ sql, args });
      if (/SELECT id,email/.test(sql)) return { rows: conta ? [conta] : [] };
      if (/SELECT 1 FROM/.test(sql)) return { rowCount: Number(recente) };
      return { rows: [], rowCount: 1 };
    },
    release() {},
  };
  return { operacoes, pool: { connect: async () => cliente, query: cliente.query } };
}

test('link de uso único leva o token no fragmento e o banco recebe apenas seu hash', async () => {
  const conta = { id: 1, email: 'mesa@example.test' };
  const { operacoes, pool } = simularBanco(conta);
  let envio;
  const recuperacao = criar({ pool, fetcher: async (_, req) => { envio = JSON.parse(req.body); return { ok:true }; } });
  await recuperacao.solicitar(conta.email, configurar(env));
  const url = new URL(envio.text.split('\n\n')[1]);
  const token = new URLSearchParams(url.hash.slice(1)).get('reset_token');
  assert.equal(url.search, '');
  assert.equal(url.origin, 'https://mesa.example.test');
  assert.equal(tokenValido(token), true);
  assert.deepEqual(envio.to, [conta.email]);
  const gravacao = operacoes.find(o => o.sql.startsWith('INSERT INTO public.redefinicoes_senha'));
  assert.deepEqual(gravacao.args, [createHash('sha256').update(token).digest('hex'), 1, 20]);
  assert.equal(JSON.stringify(operacoes).includes(token), false);
});

test('conta inexistente ou solicitação recente não gera envio', async () => {
  for (const conta of [null, { id: 1, email: 'mesa@example.test' }]) {
    const { operacoes, pool } = simularBanco(conta, true);
    await criar({ pool, fetcher: async () => assert.fail('Enviou sem necessidade') }).solicitar('mesa@example.test', configurar(env));
    assert.equal(operacoes.some(o => o.sql.startsWith('INSERT')), false);
  }
});

test('recusa do provedor remove o link e não registra e-mail ou token no log', async () => {
  const { operacoes, pool } = simularBanco({ id: 1, email: 'mesa@example.test' });
  const logs = [];
  await criar({ pool, log: msg => logs.push(msg), fetcher: async () => ({ ok:false, status:403 }) })
    .solicitar('mesa@example.test', configurar(env));
  assert.ok(operacoes.at(-1).sql.includes('WHERE token_hash=$1'));
  assert.equal(logs.length, 1);
  assert.match(logs[0], /403/);
  assert.doesNotMatch(logs[0], /example|[a-f0-9]{64}/);
});

const envBrevo = {
  RESET_EMAIL_PROVIDER:'brevo', BREVO_API_KEY:'brevo-teste',
  BREVO_RESET_FROM:'remetente@example.test', PASSWORD_RESET_URL:env.PASSWORD_RESET_URL,
};
test('Brevo é opcional, exige configuração explícita e não reaproveita credenciais Resend', () => {
  assert.equal(configurar(envBrevo).provedor, 'brevo');
  assert.equal(configurar({ ...envBrevo, ...env, BREVO_API_KEY: '' }), null);
  assert.equal(configurar({ ...envBrevo, BREVO_RESET_FROM:'Mesa <mesa@example.test>' }), null);
  assert.equal(configurar({ ...env, RESET_EMAIL_PROVIDER:'desconhecido' }), null);
  assert.equal(configurar({ ...envBrevo, RESET_EMAIL_PROVIDER: undefined }), null);
  assert.equal(configurar(env).provedor, 'resend');
});

test('Brevo recebe mensagem de redefinição sem âncora rastreável e com consentimento desativado', async () => {
  const conta = { id: 1, email: 'jogador@example.test' };
  const { pool } = simularBanco(conta);
  let pedido;
  const rec = criar({ pool, fetcher: async (url, opcoes) => { pedido = { url, opcoes }; return { ok: true }; } });
  await rec.solicitar(conta.email, configurar(envBrevo));
  assert.equal(pedido.url, 'https://api.brevo.com/v3/smtp/email');
  assert.equal(pedido.opcoes.headers['api-key'], envBrevo.BREVO_API_KEY);
  assert.equal(pedido.opcoes.headers.Authorization, undefined);
  const corpo = JSON.parse(pedido.opcoes.body);
  assert.deepEqual(corpo.sender, { name: 'Mesa', email: envBrevo.BREVO_RESET_FROM });
  assert.deepEqual(corpo.to, [{ email: conta.email, contactPixelTrackingConsent: false }]);
  assert.doesNotMatch(corpo.htmlContent, /<a\b|<img\b/);
  const url = new URL(corpo.textContent.split('\n\n')[1]);
  assert.equal(url.origin, 'https://mesa.example.test');
  assert.match(url.hash, /^#reset_token=[a-f0-9]{64}$/);
  assert.ok(corpo.htmlContent.includes(url.href));
  assert.equal(JSON.stringify(corpo).includes(envBrevo.BREVO_API_KEY), false);
});

test('piloto da Brevo bloqueia outros endereços antes de consultar o banco', async () => {
  const cfg = configurar({ ...envBrevo, RESET_EMAIL_PROVIDER:undefined, RESET_EMAIL_PILOT_EMAIL:'  Mesa@example.test  ' });
  assert.equal(cfg.provedor, 'brevo');
  assert.equal(cfg.piloto, 'mesa@example.test');
  const pool = { connect: () => assert.fail('Piloto não deve consultar outra conta') };
  await criar({ pool }).solicitar('outra@example.test', cfg);
});
