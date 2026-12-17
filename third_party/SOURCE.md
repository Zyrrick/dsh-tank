# 本地评测服务与随包资料

[上游公开源码及构建说明](https://github.com/BojiAI/tank/tree/734d98d52493a143482bd3aeefb918cd7a8d2ddc) · [MIT 许可](LICENSE)

评测固定使用提交 `734d98d52493a143482bd3aeefb918cd7a8d2ddc`。从该版本构建本地服务，保留其 CEL 规则和裁决逻辑。插件安装包不包含游戏服务。

- [CEL 指南](BOT_SCRIPTS.md) 来自该版本的 `docs/BOT_SCRIPTS.md`。
- [准备指令](AGENT_PREPARATION.md) 保留该版本的上游原文和地址占位符。DSH 插件使用本机工具完成预演与训练，之后冻结并评测固定陪练，无需加入房间。
- [评测协议](../protocol/v1.json) 保留历史样本所用的原始题面和协议标识，供任务哈希校验与参考匹配使用。
