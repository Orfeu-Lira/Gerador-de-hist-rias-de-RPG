const test = require('node:test');
const assert = require('node:assert/strict');
const createStore = require('../session-store');
const senhaValida = require('../senha');
const database = require('./session-db-helper.cjs');

function call(store, method, ...args) {
  return new Promise((resolve, reject) => store[method](...args, (err, value) => err ? reject(err) : resolve(value)));
}

test('revoked session is not recreated by a concurrent touch or modified save', async () => {
  const db = database();
  const Store = createStore(class {}, db.query);
  const first = new Store(), second = new Store();
  const cookie = {expires: new Date(Date.now() + 60000), originalMaxAge: 60000};
  await call(first, 'set', 'sid', {userId: 7, cookie});
  const staleTouch = await call(first, 'get', 'sid');
  const staleSave = await call(second, 'get', 'sid');
  await call(second, 'destroy', 'sid');
  await call(first, 'touch', 'sid', staleTouch);
  staleSave.anyChange = true;
  await assert.rejects(call(second, 'set', 'sid', staleSave), {code: 'MESA_SESSION_UNAVAILABLE'});
  assert.equal(await call(first, 'get', 'sid'), null);
});

test('older sessions can be loaded and touched without overwriting other data', async () => {
  const db = database();
  db.rows.set('old', {sessao: {userId: 2, cookie: {}}, expira: Date.now() + 60000});
  const Store = createStore(class {}, db.query), store = new Store();
  const loaded = await call(store, 'get', 'old');
  db.rows.get('old').sessao.otherUpdate = true;
  await call(store, 'touch', 'old', loaded);
  assert.equal((await call(store, 'get', 'old')).otherUpdate, true);
  loaded.example = 1;
  await call(store, 'set', 'old', loaded);
  assert.equal((await call(store, 'get', 'old')).example, 1);
});

test('new and expired sessions do not overwrite existing sessions', async () => {
  const db = database();
  const Store = createStore(class {}, db.query), store = new Store();
  const cookie = {expires: new Date(Date.now() + 60000)};
  await call(store, 'set', 'sid', {userId: 1, cookie});
  await assert.rejects(call(store, 'set', 'sid', {userId: 2, cookie}), {code: 'MESA_SESSION_UNAVAILABLE'});
  assert.equal((await call(store, 'get', 'sid')).userId, 1);
  const expired = await call(store, 'get', 'sid');
  db.rows.get('sid').expira = Date.now() - 1;
  await assert.rejects(call(store, 'set', 'sid', expired), {code: 'MESA_SESSION_UNAVAILABLE'});
  assert.equal(await call(store, 'get', 'sid'), null);
});

test('new passwords respect bcrypt byte limit for ASCII and UTF-8', () => {
  assert.equal(senhaValida('a'.repeat(72)), true);
  assert.equal(senhaValida('a'.repeat(73)), false);
  assert.equal(senhaValida('á'.repeat(36)), true);
  assert.equal(senhaValida('á'.repeat(37)), false);
  assert.equal(senhaValida('short'), false);
  assert.equal(senhaValida(null), false);
});
