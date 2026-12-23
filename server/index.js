'use strict';
const app = require('./app');
const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '127.0.0.1';
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT');
app.listen(port, host, () => console.log(`MBTI listening on ${host}:${port}`));
