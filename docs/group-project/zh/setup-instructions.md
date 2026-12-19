# 项目配置与启动说明

[English](../en/setup-instructions.md) · Setup Instructions

本文件介绍如何取得代码、配置环境、启动应用，以及使用 Nginx 在云服务器运行项目。合约地址、编译参数和 Remix 部署过程见[智能合约部署明细](smart-contract-deployment-details.md)。

## 1. 代码与运行环境

代码仓库：<https://github.com/GeraltWu/blockchain-freelance-escrow>

```bash
git clone https://github.com/GeraltWu/blockchain-freelance-escrow.git
cd blockchain-freelance-escrow
```

运行应用需要 Python、Node.js/npm 和 MetaMask。后端依赖在 `backend/requirements.txt`，前端依赖及锁定版本在 `frontend/package.json` 和 `package-lock.json`。MetaMask 使用 Sepolia，并准备交易费所需的测试 ETH。

前端使用 Vite 8。可用 `node -v` 检查 Node.js 版本，项目依赖声明支持 20.19 及以上的 20.x，或 22.12 及以上。

## 2. 后端配置与启动

复制 `backend/.env.example` 为 `backend/.env`，填写：

| 变量 | 用途 |
|---|---|
| `RPC_URL` | 后端访问 Sepolia 的 RPC 地址 |
| `REGISTRY_ADDRESS`、`CORE_ADDRESS`、`MANAGER_ADDRESS` | [合约部署明细](smart-contract-deployment-details.md)中的三个地址 |
| `HISTORY_FROM_BLOCK` | `12320693` |
| `HISTORY_RPC_URL` | 可选的历史日志 RPC，留空使用默认配置 |
| `SQLITE_PATH` | `instance/escrow.db` |
| `AUTH_SECRET_KEY` | 钱包登录会话使用的随机密钥 |
| `AUTH_ORIGIN` | 本地为 `http://localhost:61060` |
| `CORS_ORIGINS` | 本地为 `http://localhost:61060,http://127.0.0.1:61060` |
| `COOKIE_SECURE` | 本地 HTTP 为 `0`，公网 HTTPS 为 `1` |

在选用的 Python 环境中安装依赖并启动：

```bash
cd backend
python -m pip install -r requirements.txt
python run.py
```

API 监听 `http://127.0.0.1:61061`。

## 3. 前端配置与启动

复制 `frontend/.env.example` 为 `frontend/.env`：

| 变量 | 配置 |
|---|---|
| `VITE_API_BASE_URL` | `/api` |
| `VITE_REGISTRY_ADDRESS` | ProjectRegistry 地址 |
| `VITE_CORE_ADDRESS` | EscrowCore 地址 |
| `VITE_MANAGER_ADDRESS` | DisputeManager 地址 |

前后端使用同一套合约。另开终端，进入仓库的 `frontend/`：

```bash
npm ci
npm run dev
```

打开 `http://localhost:61060`。Vite 将 `/api` 请求代理到后端；用户通过 MetaMask 执行链上操作。自动化测试命令见[测试报告](testing-report.md)。

## 4. 云服务器运行

公网应用：<https://escrow.wuziran.fun/>

应用运行在自己的云服务器上。Nginx 提供前端静态文件，并将 `/api` 转发给 Flask/Gunicorn。后端设置公网来源：

```dotenv
AUTH_ORIGIN=https://escrow.wuziran.fun
CORS_ORIGINS=https://escrow.wuziran.fun
COOKIE_SECURE=1
```

在服务器的 `backend/` 目录运行：

```bash
gunicorn -c gunicorn.conf.py run:app
```

前端保持 `VITE_API_BASE_URL=/api`，在 `frontend/` 目录构建：

```bash
npm ci
npm run build
```

将 Nginx 网站根目录设为 `frontend/dist`，配置 HTTPS，并添加：

```nginx
location /api/ {
    proxy_pass http://127.0.0.1:61061;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Real-IP $remote_addr;
}

location / {
    try_files $uri $uri/ /index.html;
}
```

API 代理保留 `/api` 前缀，其他路径使用前端路由。修改后端配置后重启服务，修改前端环境变量后重新构建。系统不需要单独启动 indexer。

### 启动检查

在 `backend/` 执行 `python check_rpc.py`，核对两个端点的网络编号均为 11155111。已有项目时，用 `python check_rpc.py --project 1` 检查详情读取，编号替换为实际项目。应在部署主机上测量。更改 `RPC_URL` 或 `HISTORY_RPC_URL` 后重启后端即可，前端无需重新构建。不要将带密钥的地址写入前端变量。

打开首页，再直接访问并刷新 `/projects`。若只有刷新时报 404，检查 Nginx 的 `try_files`。若详情请求返回 503，在同一台主机上先检查 RPC。若详情正常而 Activity 失败，检查历史端点的日志查询范围和起始区块。

### 更换 RPC 后的原文保存检查

`check_rpc.py` 默认只检查链 ID 和区块高度。项目详情可读也不能保证原文保存成功。主端点还需支持 `eth_getTransactionReceipt`、`web3_sha3` 和指定区块的 `eth_call`。可以在 `backend/` 用以下公开测试向量检查哈希接口，不产生交易。

```bash
python -c "from app.config import Config; from app.chain_reader import JsonRpc; print(JsonRpc(Config.RPC_URL).call('web3_sha3', ['0x616263']))"
```

输入为 `abc`，预期结果为 `0x4e03657aea45a94fc7d47ba826c8d667c0d1e6e33a64a036ec44f58fa12d6c45`。若主端点拒绝该方法，保留原文和交易哈希，恢复接口后重试保存。

## 5. 数据库

项目使用 SQLite，文件为 `backend/instance/escrow.db`，启动时自动创建所需表。数据库保存项目标题与说明、交付和证据原文、交易历史、同步进度及项目摘要；资金、角色和业务状态由合约管理。

链下记录通过链 ID、Core 地址和项目 ID 对应链上项目。数据库及日志文件不纳入 Git，首次启动会创建空数据库；链上状态和事件历史可以通过 RPC 读取，项目名称、说明和原文需要在当前环境保存或从数据库备份恢复。正文以明文存储。

更新应用时保留数据库文件。如果从仍跟踪数据库的旧版本更新，先备份数据库，拉取后再放回原路径。
