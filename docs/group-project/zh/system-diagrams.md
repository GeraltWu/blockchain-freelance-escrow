# 系统图示

[English](../en/system-diagrams.md) · 对应当前移动端里程碑托管实现。

## 作业要求的五类图

| 作业类别 | 图片 | 可编辑源文件 | 内容 |
|---|---|---|---|
| 系统架构 | [架构图](../diagrams/architecture.svg) | [SVG](../diagrams/architecture.svg) | 组件、资金权限和数据边界 |
| 智能合约交互 | [时序图](../diagrams/contract-interaction.png) | [PlantUML](../diagrams/contract-interaction.puml) · [SVG](../diagrams/contract-interaction.svg) | 创建、争议回调和单独提现 |
| 数据模型 | [数据模型](../diagrams/data-model.png) | [PlantUML](../diagrams/data-model.puml) · [SVG](../diagrams/data-model.svg) | 链上结构和当前有效 SQLite 表 |
| 业务流程 | [流程图](../diagrams/process-flow.png) | [PlantUML](../diagrams/process-flow.puml) · [SVG](../diagrams/process-flow.svg) | 注资、验收、争议、退款和结算 |
| 用户界面 | [移动端线框图](../diagrams/mobile-ui.svg) | [SVG](../diagrams/mobile-ui.svg) | 概览、项目详情和争议信息层级 |

补充图：[里程碑状态机](../diagrams/milestone-state.png)（[PlantUML](../diagrams/milestone-state.puml)）；[原文保存时序](../diagrams/text-save.png)（[PlantUML](../diagrams/text-save.puml)）。`diagrams/` 中也有对应 SVG。

## 阅读说明

架构箭头区分 API 请求、服务器 RPC 读取和钱包签名交易。API 不负责资金托管或最终结算，Registry/Core/Manager 是同一部署中的三个合约，不是三个云服务。

数据关系是逻辑关联，SQLite 不会对链上存储建立 SQL 外键。项目按链和 Core 地址隔离，原文进一步绑定核验过的交易事件。旧迁移表不是当前资金读取模型，因此不放入有效数据图。

流程图描述单个里程碑，其他项可独立推进；等待和重试被简化，实际分支仍需满足角色、状态和时间条件。只有 SUBMITTED 可批准；超时结算需要调用，不是自动执行。

线框图使用示例值展示概览、项目详情和争议页面的信息层级。中英文文档均保留英文 UI 标签，与应用界面一致。

## 图源与导出

在仓库根目录指定 PlantUML JAR 路径，可重新生成五幅 UML 图。

```powershell
$plantUmlJar = 'C:/path/to/existing/plantuml.jar'
java -jar $plantUmlJar -charset UTF-8 -tsvg 'docs/group-project/diagrams/*.puml'
java -jar $plantUmlJar -charset UTF-8 -tpng 'docs/group-project/diagrams/*.puml'
```

架构与移动线框为独立 SVG，可直接在文本或矢量编辑器修改。SVG 适合放大导出到报告或幻灯片，PNG 方便预览 UML。保持比例，不把线框图标成实际运行截图。
