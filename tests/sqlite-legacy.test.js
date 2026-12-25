'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { execFileSync } = require('node:child_process');
const { createHash, randomUUID } = require('node:crypto');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hikembti-legacy-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'server'));
  fs.mkdirSync(path.join(root, 'data'));
  fs.copyFileSync(path.join(__dirname, '..', 'server', 'db.js'), path.join(root, 'server', 'db.js'));
  return { root, legacy: path.join(root, 'data', 'results.db'), replacement: path.join(root, 'data', 'results-v2.db') };
}

function legacyFile(file) {
  const db = new DatabaseSync(file);
  db.exec("CREATE TABLE results(id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT DEFAULT (datetime('now','localtime')), label_code TEXT NOT NULL, scores_json TEXT NOT NULL); INSERT INTO results(label_code,scores_json) VALUES('TURBO','{}')");
  db.close();
}

function hash(file) {
  return createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function run(root, source, explicitPath) {
  const env = { ...process.env, DB_TYPE: 'sqlite' };
  delete env.SQLITE_PATH;
  if (explicitPath) env.SQLITE_PATH = explicitPath;
  return execFileSync(process.execPath, ['-e', source], { cwd: root, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

const stats = "require('./server/db').getStats().then(value=>console.log(JSON.stringify(value)))";

test('default legacy SQLite is retained byte-for-byte; new database reused after restart and archival', t => {
  const { root, legacy, replacement } = fixture(t);
  legacyFile(legacy);
  const originalHash = hash(legacy);
  assert.deepEqual(JSON.parse(run(root, stats)), { total: 0, by_code: {}, percentages: {} });
  assert.ok(fs.existsSync(replacement));
  const data = { code:'ZEN', answers:Array(20).fill(2), submission_id:randomUUID() };
  run(root, "require('./server/db').saveResult(" + JSON.stringify(data) + ").then(console.log)");
  assert.equal(JSON.parse(run(root, stats)).total, 1);
  assert.equal(hash(legacy), originalHash);
  const archive = path.join(root, 'data', 'legacy-archived.db');
  fs.renameSync(legacy, archive);
  assert.equal(JSON.parse(run(root, stats)).total, 1);
  assert.equal(hash(archive), originalHash);
  assert.ok(!fs.existsSync(legacy));
});

test('explicit legacy path rejects with actionable error without modifying old records', t => {
  const { root, legacy, replacement } = fixture(t);
  legacyFile(legacy);
  const originalHash = hash(legacy);
  const result = run(root, "try { require('./server/db').initDB(); console.log('unexpected success'); } catch(e) { console.log(e.code + ': ' + e.message); }", legacy);
  assert.match(result, /INCOMPATIBLE_SQLITE_SCHEMA.*SQLITE_PATH/);
  assert.equal(hash(legacy), originalHash);
  assert.ok(!fs.existsSync(replacement));
  const db = new DatabaseSync(legacy, { readOnly: true });
  assert.equal(db.prepare('SELECT label_code FROM results').get().label_code, 'TURBO');
  db.close();
});

test('fresh default and existing current SQLite keep the original database path and rows', t => {
  const { root, legacy, replacement } = fixture(t);
  const data = { code:'WANDER', answers:Array(20).fill(1), submission_id:randomUUID() };
  run(root, "require('./server/db').saveResult(" + JSON.stringify(data) + ").then(console.log)");
  assert.ok(fs.existsSync(legacy));
  assert.ok(!fs.existsSync(replacement));
  assert.equal(JSON.parse(run(root, stats)).total, 1);
  assert.equal(JSON.parse(run(root, stats, legacy)).total, 1);
});

test('unknown explicit schema fails clearly without modifying it', t => {
  const { root, legacy } = fixture(t);
  const db = new DatabaseSync(legacy);
  db.exec('CREATE TABLE results(id INTEGER PRIMARY KEY, other TEXT)');
  db.close();
  const originalHash = hash(legacy);
  const result = run(root, "try { require('./server/db').initDB(); console.log('unexpected success'); } catch(e) { console.log(e.code + ': ' + e.message); }", legacy);
  assert.match(result, /INCOMPATIBLE_SQLITE_SCHEMA.*SQLITE_PATH/);
  assert.equal(hash(legacy), originalHash);
});
