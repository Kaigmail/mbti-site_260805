# 徒步&溜达风格测试

娱乐向类 MBTI 徒步人格测试网站。20 道题 → 15 对维度计分 → 12 种徒步人格标签之一 → 趣味报告 + 数据统计。

- 技术栈：Node.js 22.13+ / 24、Express、原生 HTML/CSS/JS。
- 数据库：Node 内置 SQLite，本地持久化；无需 Supabase 账号或 API 密钥。
- 北京 ECS 迁移目标：复用现有 Caddy，独立 Docker 服务与数据目录，沿用 https://hikembti.kai9972.space/。
- 历史 Supabase 数据未导入；SQLite 统计从新库开始。历史项目不作删除。

## 本地运行

```bash
npm ci
npm test
npm start
```

访问 http://127.0.0.1:3000 。默认 SQLite 文件为 data/results.db；设置 SQLITE_PATH 可指定其他路径。数据库文件不得放入 public。

| 环境变量 | 默认值 |
| --- | --- |
| DB_TYPE | sqlite |
| SQLITE_PATH | data/results.db |
| HOST | 127.0.0.1 |
| PORT | 3000 |

## API

- GET /api/questions：题目
- POST /api/result：提交 20 个 0/1/2 答案，得到报告
- POST /api/save：答案 + UUIDv4 submission_id；相同编号同答案返回原 ID，不同答案返回 409
- GET /api/stats：已保存测试次数、角色次数及占比（不是独立人数）
- GET /api/health、GET /api/ready：服务及数据库状态

## 部署

见 [北京 ECS 部署手册](deploy/BEIJING_SQLITE.md)。原首尔迁移计划、验收与脚本保留作为历史记录，不再作为当前部署入口。
