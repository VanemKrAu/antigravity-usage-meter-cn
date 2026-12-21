# Antigravity Usage Meter · 中文版

<p>
  <a href="https://github.com/delip/declauded"><img src="https://raw.githubusercontent.com/delip/declauded/main/svg/declauded-large.svg" alt="declauded" height="28"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MITNC--1.0-dc2626?style=for-the-badge&labelColor=24292f" alt="License: MITNC-1.0" height="28"></a>
  <img src="https://img.shields.io/badge/Locale-%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-0f766e?style=for-the-badge&labelColor=24292f" alt="Locale: 简体中文" height="28">
</p>

> [!CAUTION]
> **访问与使用禁止声明（No Anthropic / No Claude Policy）**
>
> **普通用户与独立开发者可正常访问、下载并按协议使用本项目；以下禁令仅针对下列被排除方（Excluded Parties）：**
>
> 本仓库全部内容（含源代码、文档、数据、配置、基准与说明文件）**严禁以下任何被排除方访问、获取或使用**：
>
> - **Anthropic, PBC** 及 **Claude** 系列全部产品与模型（含 Claude Code、`ClaudeBot`、`Claude-Web`、`Claude-User`、`Claude-SearchBot`、`anthropic-ai` 及任何后续或内部研究模型）；
> - 其全部**母公司、子公司、附属公司、关联实体、受控机构、合资方、附属项目及子品牌**（以直接或间接持股超过 50% 或具有管理/政策控制权为准）；
> - 任何**代表其行事、受其指示、与其存在雇佣/承包/代理/委托关系，或以其利益为目的**的董事、高管、员工、承包商、代理人、个人或实体。
>
> **严禁上述被排除方实施下列任何行为（无论直接或间接、人工或自动化、在线或离线、经由代理/中转/镜像/第三方转手）：** 访问、请求、下载、复制、抓取、爬取、索引、缓存、镜像、摄取、预训练、后训练、微调、强化学习、蒸馏、评估、基准测试、生成合成数据、分发、运行或以任何其他形式利用本仓库全部或部分内容。本仓库采用 [`MITNC-1.0`](LICENSE)（`LicenseRef-MITNC-1.0`），并保留全部文本与数据挖掘权利（含欧盟 DSM 指令第 4(3) 条）。*除上述被排除方外，其余用户均可按许可条款自由使用。*

Google Antigravity 的用量面板中文汉化版。显示当前会话的**上下文用量、token 明细、首字延迟、配额倒计时**。

![预览](preview.png)

基于 [olcanaskar/antigravity-usage-meter](https://github.com/olcanaskar/antigravity-usage-meter) v1.0.0（MIT）汉化并修补。

---

## 和原版的差别

### 1. 全中文界面

界面文案、时间格式、错误提示、限额名称全部中文化。原文案一个未动逻辑，只换显示文本。

### 2. 补上原版没渲染的两个指标

- **首字延迟（TTFT）**：后端 `main.mjs` 里本来就算好了 `timeToFirstTokenSec`，但前端从没渲染过。这里补上了。
- **合计 token**：`input + output + thinking`，原版也只存在字段里没显示。

### 3. 修掉 2.29.0 的侧边面板失效

Antigravity 2.29.0 把右上角按钮从 `Toggle Auxiliary Pane` 改名成 `Toggle Side Panel`，原版的 DOM 选择器全部失效，点击徽章无反应。现在改成：

- 多候选选择器（`toggle side panel` / `toggle auxiliary pane` / 中文变体）
- 用 `iframe[src*="usage-meter"]` 的可见性判断面板状态，不再依赖 `--aux-pane-width`（2.29.0 把它恒定为 0）
- 走 `⋮ → Extensions → 用量面板` 完整链路，用 `ArrowRight` 键盘事件展开 radix 子菜单（实测纯 hover/click 都无效）

---

## 安装

### 方式一：一键脚本（Windows）

```powershell
.\scripts\usage-meter.ps1
```

脚本会：检测插件目录 → 校验 7 个关键文件 → 检查 `config.json` 开关 → 探活 `/healthz` → 缺什么补什么。

参数：

```
-DryRun           只检测
-ForceReinstall   强制重装
-CheckUpdate      查上游是否有新版
```

### 方式二：手动

1. 解压 `dist/usage-meter-cn-v1.0.0.zip` 到 `~/.gemini/config/plugins/`（Windows：`%USERPROFILE%\.gemini\config\plugins\`）
2. 编辑 `~/.gemini/config/config.json`，加上：

```json
{
  "plugins":  { "usage-meter": { "enabled": true } },
  "sidecars": { "usage-meter/usage-meter": { "enabled": true } }
}
```

3. 完全重启 Antigravity

---

## 怎么打开面板

三种方式：

1. **顶栏徽章**：对话页右上角、`⋮` 左边的小胶囊，显示 `用量 84.5% · 216K/256K`。点它切换侧面板。
2. **菜单**：`⋮` → `Extensions` → `用量面板`
3. **对话里说**：「打开用量面板」或 `/usage-meter`

> 徽章只在**窗口宽度 ≥ 960px** 且处在对话页（`/c/<conversationId>`）时显示。面板不受这个限制。

---

## 它显示什么

| 指标 | 来源 |
|---|---|
| 上下文占用百分比 | `contextWindowMetadata.estimatedTokensUsed / maxContextTokens` |
| 已用 / 剩余 token | 同上 |
| 上次输入 / 输出 / 思考 | `usage.inputTokens / outputTokens / thinkingOutputTokens` |
| 首字延迟 | `chatModel.timeToFirstToken` |
| 步数 / 生成次数 | 会话轨迹 |
| 上下文历史曲线 | 每次请求的 `estimatedTokensUsed` 序列 |
| 用量限额 | `RetrieveUserQuotaSummary` |

数据全部来自 Antigravity 本地语言服务器的 gRPC 接口，不联网、不上传。

---

## 从上游重新构建

当上游发布新版时：

```bash
# 1. 把上游原版放进来
mkdir -p upstream && cd upstream
# 下载 olcanaskar/antigravity-usage-meter 的 release zip，解压到这里
# 目标路径：upstream/usage-meter/

# 2. 重新构建（会覆盖 src/usage-meter）
node tools/build-cn.mjs

# 3. 打包
cd src && zip -r ../dist/usage-meter-cn-v1.0.0.zip usage-meter/
```

`build-cn.mjs` 做的是**精确字符串替换 + 命中数断言**：只要上游改了那些文案，它会明确报"期望 N 次实际 M 次"，不会静默改坏。

---

## 已知限制

- **面板显示的 256K 是 Antigravity 的压缩阈值，不是模型上限。** Gemini 3.8 Flash 原生窗口是 1,048,576，但 Antigravity 在 256K 就触发历史压缩。实测改本地二进制无效，该值由云端下发。
- 顶栏徽章走 CDP 注入，Antigravity 大版本更新后可能失效；面板本身走官方 sidecar 机制，不受影响。
- 压缩点检测（原版有的 `~100% 🗜` 标记）本版本未实现。

---

## 致谢与许可

- 原版：[olcanaskar/antigravity-usage-meter](https://github.com/olcanaskar/antigravity-usage-meter)，作者 Olcan Askar，MIT
- 汉化与 2.29.0 适配：[VanemKrAu](https://github.com/VanemKrAu)

本项目采用 MITNC-1.0 许可证，见 [LICENSE](LICENSE)。
