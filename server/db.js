'use strict';
const path = require('node:path');
const fs = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
let db;

const currentColumns = ['id', 'created_at', 'code', 'name', 'short_title', 'keywords', 'dimension_scores', 'answers', 'submission_id'];

function existingSchema(file) {
  if (!fs.existsSync(file)) return 'empty';
  const conn = new DatabaseSync(file, { readOnly: true });
  try {
    const columns = new Set(conn.prepare('PRAGMA table_info(results)').all().map(row => row.name));
    if (!columns.size) return 'empty';
    if (currentColumns.every(column => columns.has(column))) return 'current';
    if (columns.has('label_code') && columns.has('scores_json') && !columns.has('submission_id')) return 'legacy';
    return 'incompatible';
  } finally {
    conn.close();
  }
}

function databasePath() {
  const configured = process.env.SQLITE_PATH;
  let file = path.resolve(configured || path.join(__dirname, '..', 'data', 'results.db'));
  if (!configured) {
    const replacement = path.join(path.dirname(file), 'results-v2.db');
    if (existingSchema(file) === 'legacy') {
      file = replacement;
      console.warn('[db] Legacy SQLite retained; using results-v2.db');
    } else if (!fs.existsSync(file) && fs.existsSync(replacement)) {
      file = replacement;
    }
  }
  const schema = existingSchema(file);
  if (schema === 'legacy' || schema === 'incompatible') {
    const error = new Error('Incompatible SQLite results schema; existing database preserved. Set SQLITE_PATH to a new database file.');
    error.code = 'INCOMPATIBLE_SQLITE_SCHEMA';
    throw error;
  }
  return file;
}

function initDB() {
  if (db) return db;
  if (process.env.DB_TYPE && process.env.DB_TYPE !== 'sqlite') throw new Error('DB_TYPE must be sqlite');
  const file = databasePath();
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const conn = new DatabaseSync(file);
  try {
    conn.exec(`PRAGMA busy_timeout = 5000;
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS results (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
        code TEXT NOT NULL,
        name TEXT NOT NULL,
        short_title TEXT NOT NULL,
        keywords TEXT NOT NULL,
        dimension_scores TEXT NOT NULL,
        answers TEXT NOT NULL,
        submission_id TEXT NOT NULL UNIQUE
      );
      CREATE INDEX IF NOT EXISTS results_code_idx ON results(code);`);
    db = conn;
    return db;
  } catch (err) {
    conn.close();
    throw err;
  }
}

async function checkReady() {
  initDB().prepare('SELECT COUNT(*) AS n FROM results').get();
}

async function saveResult({ code, name, short_title, keywords, dimension_scores, answers, submission_id }) {
  const conn = initDB();
  const serialized = JSON.stringify(answers);
  conn.prepare(`INSERT INTO results (code,name,short_title,keywords,dimension_scores,answers,submission_id)
    VALUES (?,?,?,?,?,?,?) ON CONFLICT(submission_id) DO NOTHING`)
    .run(code, name || '', short_title || '', JSON.stringify(keywords || []),
         JSON.stringify(dimension_scores || {}), serialized, submission_id);
  const row = conn.prepare('SELECT id,answers FROM results WHERE submission_id=?').get(submission_id);
  if (row.answers !== serialized) {
    const conflict = new Error('Submission conflict');
    conflict.code = 'SUBMISSION_CONFLICT';
    throw conflict;
  }
  return row.id;
}

async function getStats() {
  const rows = initDB().prepare('SELECT code,COUNT(*) AS n FROM results GROUP BY code').all();
  const by_code = Object.create(null);
  let total = 0;
  for (const { code, n } of rows) {
    if (!Number.isSafeInteger(n) || n < 0) throw new Error('Invalid count');
    by_code[code] = n;
    total += n;
  }
  if (!Number.isSafeInteger(total)) throw new Error('Count exceeds safe range');
  const percentages = Object.create(null);
  for (const code of Object.keys(by_code)) percentages[code] = total ? by_code[code] / total : 0;
  return { total, by_code, percentages };
}

module.exports = { initDB, checkReady, saveResult, getStats };
