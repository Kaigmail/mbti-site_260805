'use strict';
require('dotenv').config({ quiet: true });
const express = require('express');
const path = require('path');
const { validAnswers, report } = require('./report');
const { initDB, checkReady, saveResult, getStats } = require('./db');
const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));
app.use(express.static(path.join(__dirname, '..', 'public')));
app.get('/api/health', (req, res) => res.json({ ok: true }));
app.get('/api/ready', async (req, res) => {
  try { await checkReady(); res.json({ ok: true }); }
  catch { res.status(503).json({ ok: false, error: '数据库暂不可用' }); }
});
app.get('/api/questions', (req, res) => res.json(require('../data/questions.json')));
app.post('/api/result', (req, res) => {
  if (!validAnswers(req.body?.answers)) return res.status(400).json({ ok: false, error: '需要20个0/1/2答案' });
  try { res.json(report(req.body.answers)); }
  catch { res.status(500).json({ ok: false, error: '计算失败，请稍后重试' }); }
});
app.post('/api/save', async (req, res) => {
  const { answers, submission_id } = req.body || {};
  if (!validAnswers(answers) || typeof submission_id !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(submission_id)) {
    return res.status(400).json({ ok: false, error: '需要合法答案与测试编号' });
  }
  try {
    const id = await saveResult({ ...report(answers), answers, submission_id: submission_id.toLowerCase() });
    res.json({ ok: true, id });
  } catch (err) {
    if (err.code === 'SUBMISSION_CONFLICT') return res.status(409).json({ ok: false, error: '同一测试编号的答案不一致' });
    console.warn('[api] save failed', err.code || 'DB_ERROR');
    res.status(503).json({ ok: false, error: '保存失败，请稍后重试' });
  }
});
app.get('/api/stats', async (req, res) => {
  try { res.json(await getStats()); }
  catch (err) {
    console.warn('[api] stats failed', err.code || 'DB_ERROR');
    res.status(503).json({ ok: false, error: '统计暂不可用' });
  }
});
app.use((err, req, res, next) => {
  res.status(err.status === 413 ? 413 : 400).json({ ok: false, error: '请求格式无效' });
});
initDB();
module.exports = app;
