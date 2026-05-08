# 运维脚本函数索引

本文说明根目录启动和停止脚本中的 shell 函数。注意：这些脚本会操作本机进程和端口，其中 `start_app.sh` 和 `stop_app.sh --force` 都可能杀掉占用端口或匹配进程名的进程。

## `start_app.sh`

| 函数 | 作用 |
| --- | --- |
| `print_status(status, message)` | 按状态类型输出带颜色的日志。 |
| `command_exists(cmd)` | 检查命令是否存在。 |
| `check_port(port)` | 用 `lsof`、`netstat` 或 `nc` 检查端口是否被监听。 |
| `get_port_process(port)` | 返回监听指定端口的进程 PID。 |
| `check_node_version(required)` | 比较当前 Node.js 版本是否满足最低要求。 |
| `check_mongodb()` | 用 `mongosh` 或 `mongo` ping MongoDB。 |
| `check_redis()` | 用 `redis-cli ping` 检查 Redis。 |
| `wait_for_service(name, url, max_attempts)` | 轮询 HTTP URL，等待服务就绪。 |
| `create_directories()` | 创建 `logs/`、`pids/`、`backups/`、`audio-cache/`。 |
| `backup_logs()` | 备份旧日志到 `backups/logs_*` 并清空当前日志。 |
| `check_environment()` | 检查 Node、npm/yarn，并在需要 PM2 时检查/安装 PM2。 |
| `check_mongodb_service()` | 检查 MongoDB；本地默认 URI 下会尝试用 systemctl/brew/mongod 启动。 |
| `check_redis_service()` | 检查 Redis；失败只警告，系统无缓存运行。 |
| `check_tts_service()` | 检查 `ENABLE_TTS` 和远程 Higgs TTS `/health`。 |
| `check_nginx_service()` | 检查 Nginx 是否安装、配置是否有效、5000 端口是否监听。 |
| `check_ports()` | 检查后端/前端端口；发现占用时尝试 `kill -9` 占用进程。 |
| `install_dependencies()` | 当 `node_modules` 缺失或 package.json 更新时安装前后端依赖。 |
| `check_configuration()` | 如果缺 `backend/.env`，从 `.env.example` 生成，并打印关键配置。 |
| `start_backend()` | 导出后端相关环境变量，`nohup node app.js` 启动后端，写入 PID。 |
| `start_frontend_dev()` | 在 `frontend/` 中启动 Vue dev server，写入 PID。 |
| `start_frontend_production()` | 构建 `frontend/dist/`，追加 cache-busting query，并检查 Nginx 服务。 |
| `start_with_pm2()` | 使用 `ecosystem.config.js` 启动 PM2，保存和配置开机启动。 |
| `main()` | 依次执行目录、日志、环境、依赖、配置检查，然后启动后端和前端。 |
| `show_help()` | 输出脚本参数和环境变量说明。 |

## `stop_app.sh`

| 函数 | 作用 |
| --- | --- |
| `print_status(status, message)` | 按状态类型输出带颜色的日志。 |
| `command_exists(cmd)` | 检查命令是否存在。 |
| `get_process_name(pid)` | 根据 PID 查询进程名或命令。 |
| `check_port(port)` | 检查端口是否监听。 |
| `check_redis()` | 检查 Redis 是否可访问，用于停止后状态提示。 |
| `stop_process_gracefully(name, pid, timeout)` | 先发 TERM，等待退出；超时返回失败。 |
| `stop_process(name, pid_file)` | 根据 PID 文件停止进程，失败时可强杀，并清理 PID 文件。 |
| `kill_by_pattern(pattern, process_name)` | 根据进程命令匹配停止残留进程。 |
| `stop_pm2_processes()` | 停止、删除并 kill 所有 PM2 进程。 |
| `cleanup_ports()` | 清理仍占用后端/前端端口的进程。 |
| `save_logs()` | 保留当前日志到备份目录。 |
| `cleanup_temp_files()` | 清理 PID、临时文件等运行残留。 |
| `check_tts_status()` | 检查停止后 TTS 服务状态，用于提示外部 TTS 是否仍在运行。 |
| `check_nginx_status()` | 检查 Nginx/生产端口状态。 |
| `stop_nginx_if_production()` | 在生产相关选项下尝试停止 Nginx 或直接杀端口进程。 |
| `main()` | 停止 PM2 或 PID 文件记录的进程，清理残留、端口、临时文件，并输出状态。 |
| `show_help()` | 输出停止脚本参数说明。 |

## 参数行为提示

| 命令 | 行为 |
| --- | --- |
| `./start_app.sh --development` | 启动后端和 Vue dev server。 |
| `./start_app.sh --production` | 构建前端，并期望由 Nginx 提供生产访问。 |
| `USE_PM2=true ./start_app.sh --production` | 使用 PM2 管理前后端。 |
| `./stop_app.sh` | 停止 PID 文件记录的后端/前端，并清理残留。 |
| `./stop_app.sh --force` | 使用 `pkill` 和端口清理强制停止匹配进程。 |
| `./stop_app.sh --clean` | 停止并深度清理日志、缓存和运行残留。 |

