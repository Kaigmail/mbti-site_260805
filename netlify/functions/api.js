'use strict';

// netlify/functions/api.js — Netlify Functions 入口
// 用 serverless-http 包装 Express app，承载 /api/* 请求（health/questions/result/save/stats）
const serverless = require('serverless-http');
const app = require('../../server/app');

exports.handler = serverless(app);
