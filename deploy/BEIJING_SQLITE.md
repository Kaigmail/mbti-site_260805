# 北京 ECS SQLite 部署

使用现有 Node 24 Docker 镜像，无独立数据库服务。网站后端只绑定宿主机回环端口 3100，Caddy 用独立域名路由转发。数据卷为 /srv/hikembti/data，不与容器生命周期绑定。

```bash
docker build -t hikembti:sqlite .
install -d -m 0700 -o 1000 -g 1000 /srv/hikembti/data
docker run -d --name hikembti-sqlite --restart unless-stopped \
  --memory 256m --pids-limit 64 --security-opt no-new-privileges \
  -p 127.0.0.1:3100:3100 -v /srv/hikembti/data:/var/lib/hikembti \
  hikembti:sqlite
```

现有 Caddyfile 加独立站点块，先 validate，再 reload，不改其他项目：
```caddy
hikembti.kai9972.space {
    reverse_proxy 127.0.0.1:3100
}
```

先开启独立候选容器并完成真实 SQLite 答题、保存、去重、冲突、统计、重启持久化及数据库文件不可下载测试。生产数据目录首次部署时用空库起步，不把测试记录写入生产库。后续升级须继续挂载同一生产数据卷，不得重建或覆盖已有的新版数据库。若误挂旧 SQLite 文件，启动会明确失败；保留文件后使用新的 SQLITE_PATH，不自动迁移历史数据。旧站不停止，域名 DNS 切换到北京 ECS 后检查 HTTPS 和 API。旧 Supabase 数据未导入，不删除其云项目。

备份：用 SQLite 在线备份方式（sqlite3 .backup 或 Node SQLite backup API）写入独立备份目录并校验，不在运行时直接复制 WAL 数据库文件。恢复前停止该容器，保留现有数据库副本。站点代码和数据分别管理。
