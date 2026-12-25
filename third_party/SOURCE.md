# 本地评测服务与随包资料

[上游公开源码及构建说明](https://github.com/BojiAI/tank/tree/734d98d52493a143482bd3aeefb918cd7a8d2ddc) · [MIT 许可](LICENSE)

评测固定使用提交 `734d98d52493a143482bd3aeefb918cd7a8d2ddc`。从该版本构建本地服务与可选的独立本地裁判，保留其 CEL 规则和裁决逻辑。插件安装包不包含游戏服务二进制文件。

- [CEL 指南](BOT_SCRIPTS.md) 来自该版本的 `docs/BOT_SCRIPTS.md`。
- [准备指令](AGENT_PREPARATION.md) 保留该版本的上游原文和地址占位符。DSH 插件使用等价本机工具完成预演、可选本地裁判自博弈（`build-referee.sh` 构建的 `-tags localreferee` 原版独立裁判）与在线训练，之后冻结并评测固定陪练，无需加入房间。
- [官方内置陪练参考](builtin.cel) 来自该版本的 `src/strategies/builtin.cel`（MIT 许可），仅供「训练场演示」面板只读对照（其调用了服务端内置规划器 `arena.route/aim/avoid/objective`，不能直接提交到公开训练接口，也不会在评测时提供给被测模型）；公开接口演示请使用随包 [`demo-bot.cel`](../demo-bot.cel)。
- [评测协议](../protocol/v1.json) 保留历史样本所用的原始题面和协议标识，供任务哈希校验与参考匹配使用。
