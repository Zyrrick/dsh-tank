# DSH × BOJI：坦克策略跑分

在 DeepSeek Harness 里让当前模型写一次 BOJI 虚拟坦克 CEL 策略，交给本地游戏服务跑固定试题，按陪练难度看成绩。DSH 生成策略，BOJI 裁决，插件统一条件并整理可对照的结果。不改游戏引擎，不加入房间，不发布策略，不做排行榜。

## 安装与课堂演示

1. 克隆 [BojiAI/tank](https://github.com/BojiAI/tank)，切到 `734d98d52493a143482bd3aeefb918cd7a8d2ddc`，按照上游 README 构建需要的游戏资源；在 BOJI 仓库启动服务：`ADDR=127.0.0.1:8080 LEQRA_ADMIN_ADDR=127.0.0.1:8081 go run ./src`。
2. 使用 Node 24.9+ 和 DSH 0.2.3-alpha.3。在本仓库根目录执行：

   ```sh
   npm pack
   dsh plugin --profile web add "$PWD/dsh-boji-tank-0.2.0.tgz"
   DSH_BOJI_TANK_URL=http://127.0.0.1:8080 dsh web
   ```

   用干净的 Web profile 测试，避免旧版同名工具。只允许数字回环 HTTP 地址；插件不需要 BOJI 登录，也不读取模型密钥。
3. 在配置好模型的 DSH Web 里输入：

   > 测一下当前接入的模型。先用 tank_benchmark_spec 读取固定任务和随包的 CEL 指南，按任务独立生成一次 CEL 策略，不试跑、不修改，然后调用 tank_benchmark 一次。只在能确认准确模型 ID 时填写 modelId。逐档展示胜负平、错误和参考差距；没测过的参考说“暂无参考”。

## 跑分协议

- `boji-cel-v1`：固定 BOJI commit、任务、地图种子 1729 起、两张地图和换边规则。依次打 `easy`、`normal`、`hard`，每档四局、合计十二局，三档使用同一份策略。调用之间遵守游戏冷却；失败不自动重试。
- 工具输出每局结果、胜负平、错误，以及任务和策略摘要。运行错误独立记录；编译拒绝、超时或限流导致未完成时保留已经完成的档位，不补零、不算差距。
- 教师可以用随包的 `sample.cel` 验证工具链，但这是静止测试脚本，不是任何模型的成绩。
- `references.json` 当前为空：没有同协议的真实模型测量就不提供数字。收录需保存准确 modelId、测量日期、模型设置与工具条件、每次生成的脚本摘要和原始报告；同版本多次独立生成，预先声明次数，不挑最佳。收录条目字段：`modelId`、`protocol`、`engineCommit`、`taskSha256`、`attempts`、`measuredOn`、`settings`、`counts`。counts 每档是完整样本的胜、负、平三元组；公开参考时同时列出失败尝试，不将其转换为输局或省略不报。只有精确模型 ID、协议和任务一致时才展示基准，并将设置单列供比较。
- 对照差仅指该固定试题的胜率百分点，不能据此断言模型整体降级。

## 验证

`npm test` 检查固定参数、注册、错误分流、限流与参考匹配。启动本机 BOJI 后，可用 `npm run smoke -- /绝对路径/含有DSH依赖的目录` 通过实际 DSH 工具注册表跑完整三档，仍用静止脚本而非模型。

上游 BOJI CEL 指南按 MIT 许可随包保留，见 [上游许可](BOJI_LICENSE)。
