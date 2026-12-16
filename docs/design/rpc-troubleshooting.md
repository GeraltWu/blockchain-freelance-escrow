# 宝塔部署后的 RPC 排查

服务器部署与本地使用同一 RPC 地址时，仍需分别验证服务器的配置和出站网络。杭州服务器无法读取 Sepolia 时，先取得具体错误；仅凭地域不能确定是网络阻断、密钥限制、DNS、证书还是配置未加载。

## 1 查看应用日志

在宝塔的 网站 → Python项目 → 当前后端项目 → 设置 → 项目日志 中查看 Python 输出。网站日志对应 Nginx 的访问和代理日志，可能只有 503 状态。不同宝塔版本入口名称可能略有差别。参考 [宝塔 Python 项目官方文档](https://docs.bt.cn/user-guide/site/python/)。

部署最新代码后重启原有 Python 项目，再刷新一次应用。启动时会打印 RPC_URL 和 HISTORY_RPC_URL 的域名；请求失败时记录方法、域名、耗时和错误类型。不会打印请求正文或完整 RPC URL，地址中的凭据会做隐藏。

示例格式如下，内容为示例，不代表服务器的实际诊断结果：

```text
INFO app: RPC configuration: RPC_URL host=example.invalid
WARNING app.chain_reader: RPC network error: method=eth_chainId host=example.invalid type=TimeoutError reason=timed out elapsed=20.01s
```

原先部分异常被转换为 503 响应，或被快照回退处理，没有写入错误日志。因此没有 Traceback 并不表示没有 RPC 错误。现在底层 RPC 读取失败会先记录原因，再按原逻辑返回错误或缓存数据。

若宝塔项目用 Gunicorn 自定义命令启动，可在原有启动命令中加入：

```text
--access-logfile - --error-logfile - --capture-output --log-level info
```

这些参数将日志输出到标准输出和标准错误，供项目进程管理器收集。实际日志文件路径以宝塔项目配置为准，避免猜测某个固定目录。

## 2 在后端实际环境检查连接

使用宝塔 Python 项目的“终端”入口进入该项目环境，切到包含 run.py 的 backend 目录，再运行：

```bash
python check_rpc.py
```

脚本只查询两套 RPC 的链 ID 和当前区块，不发交易、不更改数据库。正常输出包含：

```text
RPC_URL: host=...
  OK chainId=11155111 block=...
HISTORY_RPC_URL: host=...
  OK chainId=11155111 block=...
```

若宝塔给进程额外注入了环境变量，终端也应使用相同的值；单独的 SSH 会话不一定继承服务配置。脚本通过表示基本连接正常，不代表历史日志范围、批量请求或所有合约调用均正常。

## 3 按实际错误处理

| 输出 | 优先核对 |
| --- | --- |
| not configured 或 URL 格式错误 | 服务器 backend/.env 是否存在，服务环境变量是否覆盖，修改后是否重启 |
| HTTP 401 / 403 | 密钥、RPC 供应商的来源或 IP 访问限制；具体以供应商响应和设置为准 |
| HTTP 429 或 JSON-RPC code -32005 | 查看具体原因，区分调用限流与日志范围/结果数量限制 |
| timed out、连接被拒绝或 reset | 从服务器到目标域名的出站连接、路由和代理差异 |
| Name or service not known 等 DNS 信息 | 服务器 DNS 解析 |
| CERTIFICATE_VERIFY_FAILED 等 SSL 信息 | 运行环境的 CA 证书与服务器时间；本项目使用 certifi 的 CA 包，更新依赖和代码后重启再验证 |
| Wrong chain | RPC 指向的网络不是 Sepolia |
| 基础连接成功，但页面仍报错 | 进一步查看失败的方法、合约地址、历史区块范围或批量请求错误 |

RPC_URL 用于项目详情、权限和回执检查，HISTORY_RPC_URL 用于 Activity。两套都应验证。这个问题属于后端访问 RPC 服务的出站请求，不能仅靠放行网站入站端口解决。

把项目日志中的失败行和脚本结果一起记录下来，再决定调整网络或 RPC 服务。无需公开完整密钥。

## 4 无法取得本地签发者证书

若出现 CERTIFICATE_VERIFY_FAILED 和 unable to get local issuer certificate，说明 Python 无法通过当前 CA 信任链验证 HTTPS 对端。后端已改为用 certifi 的 CA 包显式创建 SSLContext，继续检查证书与域名；普通 RPC 和历史 RPC 共用此逻辑。

先将最新后端代码同步到服务器，再进入宝塔该项目的虚拟环境，在 backend 目录执行：

```bash
python -m pip install -r requirements.txt
python check_rpc.py
```

确认两套 RPC 都返回 OK 后，在宝塔重启原有 Python 项目，再刷新网页。脚本是独立进程，安装依赖和执行脚本不等于重启运行中的服务。

若使用 certifi 后仍报同类错误，继续检查代理是否替换了证书、RPC 返回的证书链和系统时间。不要以关闭证书或域名校验来跳过该错误。certifi 说明见 [项目文档](https://pypi.org/project/certifi/)，SSLContext 行为见 [Python ssl 文档](https://docs.python.org/3/library/ssl.html#ssl.create_default_context)。

## 5 长时间未访问后 Activity unavailable

2026 年 12 月 16 日实际复现：历史 RPC 对 5,000 区块查询返回 `-32602 / invalid params`，但 `error.data` 中的具体原因是 `Block range too large: maximum 1400 blocks without an access key`。长时间不访问会积累较多区块，因此超过服务商的单次查询范围。

后端现在每段最多读取 1,000 个区块，识别范围限制后可继续拆分；日志会保留脱敏后的具体错误原因。每段成功后保存事件和游标，后续读取失败时返回缓存历史，不丢弃已完成进度。服务器更新后端代码并重启 Python 服务即可生效，历史起点仍使用原 Registry 部署区块。
