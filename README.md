# DSH × BOJI：坦克策略跑分

在 DeepSeek Harness 里让当前模型按 BOJI 官方指令生成、预演并优化 CEL 策略，再用未见地图打固定陪练。DSH 负责流程，BOJI 裁决；右侧面板可看预演、成绩和对局回放。另留一条不训练的首稿基线。不改游戏规则，不加入房间，不发布策略，不做公开榜单。

## 安装与课堂演示

1. 克隆 [BojiAI/tank](https://github.com/BojiAI/tank)，切到 `734d98d52493a143482bd3aeefb918cd7a8d2ddc`，按照上游 README 构建需要的游戏资源；在 BOJI 仓库启动服务：`ADDR=127.0.0.1:8080 LEQRA_ADMIN_ADDR=127.0.0.1:8081 go run ./src`。
2. 使用 Node 24.9+ 和 DSH 0.2.3-alpha.3。在本仓库根目录执行：

   ```sh
   npm pack
   dsh plugin --profile web add "$PWD/dsh-tank-0.3.0.tgz"
   DSH_BOJI_TANK_URL=http://127.0.0.1:8080 dsh web
   ```

   用干净的 Web profile 测试。如果已有旧名字 `dsh-boji-tank` 的安装，先在插件管理中移除旧版，不要并装两个会注册同名工具的版本。只允许数字回环 HTTP 地址；插件不需要 BOJI 登录，也不读取模型密钥。
3. 课堂优先用下方的官方准备模式。需要复现旧首稿分数时，在 DSH Web 里输入：

   > 测一下当前接入的模型。先用 tank_benchmark_spec 读取固定任务和随包的 CEL 指南，按任务独立生成一次 CEL 策略，不试跑、不修改，然后调用 tank_benchmark 一次。只在能确认准确模型 ID 时填写 modelId。逐档展示胜负平、错误和参考差距；没测过的参考说“暂无参考”。

## 跑分协议

- `boji-cel-v1`：固定 BOJI commit、任务、地图种子 1729 起、两张地图和换边规则。依次打 `easy`、`normal`、`hard`，每档四局、合计十二局，三档使用同一份策略。调用之间遵守游戏冷却；失败不自动重试。
- 工具输出每局结果、胜负平、错误，以及任务和策略摘要。运行错误独立记录；编译拒绝、超时或限流导致未完成时保留已经完成的档位，不补零、不算差距。
- 教师可以用随包的 `sample.cel` 验证工具链，但这是静止测试脚本，不是任何模型的成绩。
- `references.json` 只收录从真实 DSH 会话发起、依次调用 `tank_benchmark_spec` 和 `tank_benchmark` 并完成三档的结果。API 生成后直接喂给工具的试跑属于调试，不计入这张表。收录字段：`modelId`、`protocol`、`engineCommit`、`taskSha256`、`attempts`、`totalAttempts`、`measuredOn`、`settings`、`counts`。每档按胜、负、平计数；编译失败或请求未完成不记为输局。
- 插件展示所有已实测参考；同名模型可单独并排查看。当前会话的生成设置未核实时，不显示已确认的分差。12 局共用一份脚本仍只算一个样本，不用于判断模型整体退化。

## 验证

以下命令在 GitHub 源码 checkout 根目录执行，不在解包后的 `.tgz` 目录执行。

`npm test` 检查固定参数、注册、错误分流、限流与参考匹配。启动本机 BOJI 后，可用 `npm run smoke -- /绝对路径/含有DSH依赖的目录` 通过实际 DSH 工具注册表跑完整三档，仍用静止脚本而非模型。

上游 BOJI CEL 指南按 MIT 许可随包保留，见 [上游许可](BOJI_LICENSE)。

## BOJI 官方准备与 DSH 内置画面

启动 DSH Web 后，在右侧面板的入口选择「BOJI 坦克评测」。面板展示 BOJI 的三张真实预演局面、训练记录、冻结后的留出结果和单独标记的零迭代参考；「打开 BOJI 原生游戏／观战」会打开本机 BOJI。面板只访问同一 DSH 服务，不把脚本、密钥或局面数据发送到外站。

向 Agent 说「按 BOJI 官方 Agent 准备指令测一下当前模型」。tank_agent_prepare 返回固定版本的原版提示和 CEL 指南；tank_agent_preview 与 tank_agent_train 对应官网工具。每个批次允许 4 次预演、8 次训练；训练为种子 1729/8191 × normal/hard，每次 8 张地图。冻结要求同一份源码完成有效预演和四个组合；之后换到留出地图 31013/31014，每档 4 局。没有邀请不入房；当前 DSH 方案不调用可选本地裁判。留出评测是插件的陪练基准，不是官网模型间联赛，也不与零迭代榜单混算。

### 可选：实际对局回放

普通 BOJI 支持原生游戏、预演与成绩，但不提供本插件所需的训练帧。要在 DSH 面板回放本轮的第一局，可用随包的只读帧采集补丁，在固定 BOJI 提交上单独构建本机服务器。它不更改游戏规则，不会修改原 checkout。

    bash build-replay.sh /path/to/boji-tank /absolute/path/boji-observer
    mkdir -p "$HOME/.boji-dsh-replay"
    export BOJI_DSH_REPLAY_DIR="$HOME/.boji-dsh-replay"
    /absolute/path/boji-observer -addr 127.0.0.1:8080

在启动 DSH Web 的终端也设置同一个 BOJI_DSH_REPLAY_DIR。完成冻结评测后，面板会显示「加载回放」，支持播放、暂停与拖动。只记录 31013 地图、简单陪练、A 出生位的一局；插件用策略哈希、场次和胜负校验，不用预演冒充回放。未启动采集服务时仍可使用预演和成绩面板。

安装包另带一段已验证的 6.3 Astra 示例回放。即使没启动帧采集版，也能在 DSH 面板直接播放该示例；它不会冒充用户的当前对局。

小组讨论文档的 DSH 部分见 [Lab2 需求、设计与演示](LAB2-DSH.md)。
