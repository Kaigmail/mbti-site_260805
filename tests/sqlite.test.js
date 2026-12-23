'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hikembti-sqlite-'));
process.env.DB_TYPE = 'sqlite';
process.env.SQLITE_PATH = path.join(dir, 'results.db');
const app = require('../server/app');
const db = require('../server/db');

test('real SQLite HTTP submission, retry, conflict, aggregation and restart persistence', async () => {
  const server = app.listen(0,'127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  const post = (route, data) => fetch(base+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  const stats = () => fetch(base+'/api/stats').then(r=>r.json());
  try {
    assert.equal((await fetch(base+'/api/ready')).status,200);
    assert.equal((await stats()).total,0);
    const answers = Array(20).fill(0);
    const submission_id = randomUUID();
    const result = await post('/api/result',{answers});
    assert.equal(result.status,200);
    assert.equal((await result.json()).code,'TURBO');
    const first = await (await post('/api/save',{answers,submission_id,code:'FAKE'})).json();
    assert.equal(first.ok,true);
    const retry = await (await post('/api/save',{answers,submission_id})).json();
    assert.equal(retry.id,first.id);
    assert.equal((await post('/api/save',{answers:Array(20).fill(1),submission_id})).status,409);
    const second = await (await post('/api/save',{answers:Array(20).fill(1),submission_id:randomUUID()})).json();
    assert.equal(second.ok,true);
    assert.deepEqual(await stats(),{total:2,by_code:{TURBO:1,WANDER:1},percentages:{TURBO:0.5,WANDER:0.5}});
    for(const route of ['/data/results.db','/results.db','/.env','/server/db.js']) assert.equal((await fetch(base+route)).status,404);
    const persisted = JSON.parse(execFileSync(process.execPath,['-e',"require('./server/db').getStats().then(s=>console.log(JSON.stringify(s)))"],{encoding:'utf8',cwd:path.join(__dirname,'..'),env:process.env}));
    assert.equal(persisted.total,2);
  } finally {
    await new Promise(resolve=>server.close(resolve));
    db.initDB().close();
    fs.rmSync(dir,{recursive:true,force:true});
  }
});
