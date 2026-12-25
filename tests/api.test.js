'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { validAnswers, report } = require('../server/report');
test('unchanged deterministic algorithm and all 12 roles reachable', () => {
  for (const [value, code] of [[0,'TURBO'],[1,'WANDER'],[2,'ZEN']]) {
    assert.equal(report(Array(20).fill(value)).code, code);
  }
  let seed = 12345;
  const codes = new Set();
  for (let i = 0; i < 10000; i++) {
    const answers = Array.from({ length: 20 }, () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed % 3;
    });
    const a = report(answers);
    assert.deepEqual(a, report(answers));
    assert.equal(Object.values(a.dimension_scores).reduce((a,b) => a+b,0),20);
    codes.add(a.code);
  }
  assert.equal(codes.size, 12);
  for (const bad of [null,[],Array(19).fill(0),Array(20).fill(3),Array(20).fill('0')]) assert.equal(validAnswers(bad),false);
});
test('HTTP validates input, rebuilds forged fields, handles conflict and hides errors', async () => {
  let saved;
  let failure;
  require.cache[require.resolve('../server/db')] = { exports: {
    initDB() {}, checkReady: async () => { if (failure) throw failure; },
    saveResult: async value => { if (failure) throw failure; saved = value; return 42; },
    getStats: async () => { if (failure) throw failure; return { total: 0, by_code: {}, percentages: {} }; },
  }};
  const app = require('../server/app');
  const server = app.listen(0,'127.0.0.1');
  await new Promise(resolve => server.once('listening',resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = value => fetch(base+'/api/save',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)});
  try {
    assert.equal((await post({code:'FAKE'})).status,400);
    assert.equal((await post({answers:Array(20).fill(0),submission_id:'bad'})).status,400);
    const answers = Array(20).fill(0);
    const submission_id = randomUUID();
    assert.equal((await post({answers,submission_id,code:'FAKE',dimension_scores:{evil:99}})).status,200);
    assert.equal(saved.code,'TURBO');
    assert.deepEqual(saved.dimension_scores,report(answers).dimension_scores);
    failure = Object.assign(new Error('private database details'),{code:'SUBMISSION_CONFLICT'});
    assert.equal((await post({answers,submission_id})).status,409);
    failure = new Error('private database details');
    const bad = await post({answers,submission_id});
    assert.equal(bad.status,503);
    assert.equal((await bad.text()).includes('private'),false);
    assert.equal((await fetch(base+'/api/health')).status,200);
    assert.equal((await fetch(base+'/api/ready')).status,503);
    for (const route of ['/data/results.db','/.env','/server/db.js']) assert.equal((await fetch(base+route)).status,404);
    const malformed = await fetch(base+'/api/save',{method:'POST',headers:{'Content-Type':'application/json'},body:'{'});
    assert.equal(malformed.status,400);
  } finally { await new Promise(resolve => server.close(resolve)); }
});
