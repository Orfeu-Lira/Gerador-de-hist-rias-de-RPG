const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const {Duplex} = require('node:stream');
const express = require('express');
const session = require('express-session');
const createStore = require('../session-store');
const database = require('./session-db-helper.cjs');

// Exercise real Express and express-session without opening a network port.
function request(app, path, cookie = '') {
  const chunks = [];
  const socket = new Duplex({read() {}, write(chunk, encoding, cb) { chunks.push(Buffer.from(chunk)); cb(); }});
  socket.remoteAddress = '127.0.0.1';
  const req = new http.IncomingMessage(socket);
  req.method = 'GET'; req.url = path; req.headers = cookie ? {cookie} : {};
  const res = new http.ServerResponse(req);
  res.assignSocket(socket);
  return new Promise((resolve, reject) => {
    res.once('finish', () => {
      const raw = Buffer.concat(chunks).toString();
      resolve({status: res.statusCode, cookie: res.getHeader('set-cookie')?.[0]?.split(';')[0], body: raw.split('\r\n\r\n').slice(1).join('\r\n\r\n')});
      socket.destroy();
    });
    res.once('error', reject);
    app.handle(req, res);
  });
}

function makeApp(db) {
  const app = express();
  const Store = createStore(session.Store, db.query);
  app.use(session({name: 'mesa.sid', secret: 's'.repeat(40), store: new Store(), resave: false, saveUninitialized: false, rolling: true, cookie: {maxAge: 60000}}));
  app.get('/login', (req, res, next) => req.session.regenerate(err => {
    if (err) return next(err);
    req.session.userId = 7;
    req.session.save(err2 => err2 ? next(err2) : res.end('ok'));
  }));
  app.get('/me', (req, res) => res.end(String(req.session.userId || 'anonymous')));
  app.get('/logout', (req, res, next) => req.session.destroy(err => err ? next(err) : res.end('ok')));
  app.use((err, req, res, next) => res.status(500).end(err.code || 'error'));
  return app;
}

test('real express-session login, regenerate, persist and logout', async () => {
  const db = database(), app = makeApp(db);
  const first = await request(app, '/login');
  assert.equal(first.status, 200);
  assert.ok(first.cookie);
  assert.equal((await request(app, '/me', first.cookie)).body, '7');
  const second = await request(app, '/login', first.cookie);
  assert.ok(second.cookie);
  assert.notEqual(second.cookie, first.cookie);
  assert.equal((await request(app, '/me', first.cookie)).body, 'anonymous');
  assert.equal((await request(app, '/me', second.cookie)).body, '7');
  await request(app, '/logout', second.cookie);
  assert.equal((await request(app, '/me', second.cookie)).body, 'anonymous');
});

for (const mode of ['save', 'touch']) {
  test(`concurrent express ${mode} cannot restore a revoked session`, async () => {
    const db = database();
    const app = express();
    const Store = createStore(session.Store, db.query);
    app.use(session({secret: 's'.repeat(40), store: new Store(), resave: false, saveUninitialized: false, rolling: true, cookie: {maxAge: 60000}}));
    let started, release;
    const begun = new Promise(resolve => { started = resolve; });
    const proceed = new Promise(resolve => { release = resolve; });
    app.get('/login', (req, res, next) => req.session.regenerate(err => {
      if (err) return next(err);
      req.session.userId = 9;
      req.session.save(e => e ? next(e) : res.end('ok'));
    }));
    app.get('/stale', async (req, res) => {
      if (mode === 'save') req.session.changed = true;
      started();
      await proceed;
      if (mode === 'save') req.session.save(err => res.end(err?.code || 'unexpected success'));
      else res.end('ok');
    });
    app.get('/logout', (req, res, next) => req.session.destroy(err => err ? next(err) : res.end('ok')));
    app.get('/me', (req, res) => res.end(String(req.session.userId || 'anonymous')));
    const login = await request(app, '/login');
    const stale = request(app, '/stale', login.cookie);
    await begun;
    await request(app, '/logout', login.cookie);
    release();
    assert.equal((await stale).body, mode === 'save' ? 'MESA_SESSION_UNAVAILABLE' : 'ok');
    assert.equal((await request(app, '/me', login.cookie)).body, 'anonymous');
  });
}
