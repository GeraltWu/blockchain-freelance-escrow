# SC6106 交付自查

[原始任务书](SC6106%20Group%20Project.docx) · [文档目录](README.md) · [中文检查表](zh/submission-checklist.md) · [English checklist](en/submission-checklist.md)

## 功能门槛

| 作业要求 | 项目实现 | 核对入口 |
|---|---|---|
| MetaMask 签署交易 | 用户钱包签署创建、注资与提现等交易，查看私有内容另签登录消息 | [操作手册](zh/user-manual.md) |
| 至少两个交互合约、两类交易 | Registry、Core、Manager 三个合约，十四类业务交易 | [合约部署明细](zh/smart-contract-deployment-details.md) |
| 合约测试及公网部署 | Ganache 自动部署并运行三个场景，Sepolia 合约供公网应用使用 | [测试报告](zh/testing-report.md) · [公网应用](https://escrow.wuziran.fun/) |

## 评估依据

- 真实问题用延迟收款案例说明，行业规模和现有托管产品作为背景。
- 作业允许场景验证。报告第 6 节以可提现比例、退款比例和未分配金额衡量效果，采用本地链测试结果。移动端演示使用不同金额和裁决方向。
- 项目详情的 HTTP 往返次数可复核。两次不同主机上的 RPC 观测仅用于分析部署风险。
- 十分钟移动端演示视频已录制完成。视频单独提交，[演示稿](demonstration-script.md)保留作参考。

报告排版和幻灯片导出事项见[提交检查表](zh/submission-checklist.md)。
