# 秒悟 Meoo — magpie 插件

Meoo（秒悟）官方模型网关的 magpie / OpenCode 供应商插件：设备授权登录、积分余额、**每日登录积分（签到）**与 OpenAI 兼容网关调用。

## 功能

- 🔑 **设备授权登录**：走官方 CLI 的同一套通道（`meoo.com/cli/login`），浏览器确认授权即完成，不建 OAuth 应用。
- 📊 **积分余额（auth.usage）**：`GET /open/v1/cli-compat/account/points`，钱包型余额（积分无窗口上限）。
- 🎁 **每日登录积分（auth.checkin）**：`GET /api/mc/entitlement/init`，官方网页侧的每日积分；没有 Cookie 时先只读地扫本机浏览器，按 uid 严格找回会话。
- 🧠 **模型目录（provider.models）**：有项目 AK 时实时拉 `api.meoo.host` 网关目录；否则用内置兜底表。
- ⚡ **OpenAI 兼容网关（auth.loader）**：项目 AK 直连 `api.meoo.host/meoo-ai/compatible-mode/v1`。
- 📦 **1 MiB 请求体自动瘦身**：网关对单请求体硬限 1 MiB；超过时按字节预算逐级裁剪历史（图片 → 超长文本 → 最旧对话，tools 与最后一条始终保留），遇 413 再压一半重试一次。
- 🎚️ **思考档位（variants）**：reasoning 模型提供 `low / medium / high` 三档（会话 UI 的 快速 / 适中 / 极致），对应请求体的 `reasoning_effort`。

## 登录方式

1. **浏览器登录（推荐）**：自动打开受控 Chromium 窗口，你在页面里正常登录 Meoo，Cookie 自动取回 —— 一步完成「身份 + 个人 AK + 项目 AK + 签到凭据」，之后无需任何粘贴。
2. **粘贴网页 Cookie**：F12 复制 meoo.com 的整段 Cookie 粘进来，效果同上（自动开浏览器失败时的兜底）。
3. **设备授权**：官方 CLI 的 `meoo.com/cli/login` 通道；注意这条通道**拿不到网页 Cookie**，签不了到。签到触发时会先尝试从本机浏览器（Chrome / Edge / Brave / Chromium / Vivaldi / Firefox）**只读**找回属于这个账号的 meoo.com 会话；找不到再按方式 1/2 补。
4. **粘贴个人 AK**：只有 `meoo_ak_…` 时用；不能签到。登录时会自动复用已开通项目的项目 AK（个人 AK 需带 `project.read` / `cloud.read`）；没有可用项目就建项目并开通云服务。拿不到项目 AK 也不挡登录，首次拉模型目录时会再试一次。

浏览器/Cookie 登录会创建一个 13 scopes 的个人 AK（含 `project.write` / `cloud.write`），没有可用项目时还会开通项目与云环境。

### 项目选择（个人 AK 登录 / 懒开通）

项目 AK 存在项目的云环境里。登录和首次拉模型目录时按下面的顺序选项目：

1. `MEOO_PROJECT_ID=<项目 url_id>`：显式指定（也可以填项目 `id` 或 `name`）。若设置了但没有任何可用项目匹配，会**明确报错**，不会静默换别的项目；匹配到但该项目读不到 `meooProjectApiKey` 也会报错，不会回退到其它项目。
2. 账号快照里上次选中的项目（`project`）。
3. identity / API 返回的默认项目（只在上游确实返回了该字段时使用）。
4. 名字像 AI 项目的（`/AI|模型|model|claude|会话/i`）。
5. 第一个可用项目。

可用项目 = 本人创建 + 云服务已开通（`service_access.enabled === true`）+ `ak_status === "active"` + 有 `url_id`。未设置 `MEOO_PROJECT_ID` 时按上述顺序逐个读 `GET /projects/<url_id>/cloud/environment`，第一个能拿到 `meooProjectApiKey` 的胜出；某个候选读失败就继续下一个。只有**没有任何可用项目**时才会建新项目并开通云服务（云额度满时退回只读复用，不删除/改动远端项目）。

`MEOO_PROJECT_ID` 只在账号**还没有**项目 AK 时生效：`ensureProjectAk` 发现快照里已有 `projectAk` 会直接返回；之后再设置该变量不会改变已存项目，需要重新登录（或清掉账号里的项目 AK）才会重新选择。设置后如果选不到可用项目或读不到项目 AK，**登录会直接失败并显示该错误**（不会静默换项目、也不会只带个人 AK 登录）；模型目录也不会回退静态表，而是把同一个错误交给用户。

宿主差异：方式 1 只在 **magpie** 暴露。OpenCode 不显示它（2.x 适配层会先用系统浏览器打开授权页，callback 再开 Chromium 会双窗口），请用方式 2/3/4；OpenCode 2.x 也不会调用 `usage` / `checkin`，模型转发不受影响。

## 模型与费率（官方 pricing.md，每 1k tokens 扣积分）

### API 网关实际可调（`/models` 实时白名单，2026-11-15 实测）

| 模型 | 输入 | 输出 | 缓存命中 | 上下文 | 实测延迟* | 备注 |
|---|---|---|---|---|---|---|
| Qwen3.8-Flash（默认） | 0.8 | 2.7 | 0.1 | 1M | 5.3s | 工具调用 ✅；思考 token 计输出费 |
| Qwen3.7-Plus（限时八折） | 1.6 | 6.4 | 0.16 | 262K | 1.7s | 性价比好 |
| DeepSeek V4.1 Flash | 2 | 8 | 0.2 | 1M | 1.2s | 实测最快 |
| DeepSeek V4 Flash | 3 | 9 | 0.3 | 1M | 2.5s | |
| Qwen3.7-Max（限时五折） | 6 | 18 | 0.6 | 262K | 1.5s | |
| DeepSeek V4 Pro | 9 | 27 | 0.9 | 1M | 2.4s | 最大输出 384K |
| Qwen3.8-Max | 12 | 36 | 1 | 1M | 2.1s | |
| GLM-5.2-Fast-Preview | 16 | 56 | 4 | 1M | 4.0s | 最贵档 |
| GLM-5.2 | 8 | 28 | 2 | 1M | 4.4s | |

\* 延迟为「回答一个字」小请求实测，仅供参考。

**计费规则（两轮 13 次请求实测，误差 0）**：每条请求按 tokens × 费率计算后**逐条向上取整到整数积分**；思考 token（`reasoning_tokens`）计入输出费。

**2026-11-20 白名单变更实测**：`qwen4-max-preview` 改名为 `qwen4-max`；**Kimi K3 / K3.1-Pro 系被移出**（请求回 `MODEL_NOT_SUPPORTED`）。

### 费率表里有、但 API 调不了的（勿选）

| 模型 | 状态 |
|---|---|
| Qwen4-Max-Preview | ❌ **403 Access denied** —— 在目录里但当前账号档位无权调用（实测） |
| GLM-5.3-Flash / GLM-5.3 | ❌ **MODEL_NOT_SUPPORTED** —— 仅网页版可用，API 网关白名单没有（上游明确返回"当前仅支持配置模型: …"） |
| Kimi K3.1 Pro / Kimi-K3 / MiniMax M3.1 Flash | 未进 API 白名单（同上，仅网页版） |

插件会以 `/models` 实时目录为准；上游放开新模型时自动跟上。

## 签到的重要说明

「每日登录积分」（2000 积分/天）是**网页侧**权益，认**网页 Cookie**：

- 用**浏览器登录 / 粘贴 Cookie** 方式登录的账号：Cookie 已在快照里，签到直接可用。
- 只用**设备授权**的账号：触发签到时会先只读地扫本机浏览器的 Cookie 库，**严格校验 `user_id === 当前账号 uid`** 后才采用；找不到就如实报「无网页 Cookie」，**不假装成功**，并提示补一次 Cookie。
- 找回的会话会写回 magpie 的账号快照（`access` 里的 `cookie` 字段），下次直接复用。
- 自动找回的边界：只读（Cookie 库先复制到临时目录）、只认 `user_id === uid` 的会话、Windows Chrome 127+ 的 App-Bound（v20）解不开就跳过。macOS 首次读取 Chrome 的 Safe Storage 可能弹一次钥匙串授权，选「始终允许」后不再询问；不想让插件读浏览器库可设 `MEOO_COOKIE_AUTOLOAD=0`（仍可手动粘贴 Cookie）。
- **社区包不含本机浏览器扫描**（上游审查要求）：社区版的签到只用浏览器登录或手动粘贴得到的 Cookie，`src/checkin-cookie.mjs` 在导出时替换为返回 null 的 stub。
- Cookie 失效（401 / 重定向登录页）→ 会再找回一次；仍失败才报错。项目 AK 不受影响，模型照常可调。

## 网关限制与思考档位

- **1 MiB 单请求上限**：长会话（历史图片、大段工具输出、大 schema）会在网关侧 413。插件在 `chat/completions` 发出前把 messages 压到 900 KiB 安全水位（tools 与最后一条保留，带 `tool_calls` 的 assistant 与对应 tool 结果成对删除），仍 413 时再压到一半重试一次；其它请求（`/models`、控制面）原样转发。
- **思考档位**：`reasoning` 模型挂三档 `variants`（`low / medium / high` → `reasoning_effort`）。2026-11 实测 qwen3.8-flash 三档均被接受且真实改变思考长度；不带参数走上游默认。

## 三种凭证的关系（来自 meoo2api 的一手实测）

| 凭证 | 用途 | 来源 |
|---|---|---|
| 个人 AK（`meoo_ak_…`） | 身份、积分查询 | 设备授权签发 |
| 项目 AK（`meoo_project_…`） | **调模型**（经插件转发） | 控制台 / meoo-cli 开通项目 |
| 网页 Cookie | **每日积分（签到）** | 浏览器手动复制 |

## 安装

```bash
# 社区包（推荐，由 magpie-community/plugins 的 dist 分发）
magpie plugin add @magpie-community/opencode-meoo-auth

# 本仓库（开发源，本地目录）
magpie plugin add /path/to/magpie-meoo
```

OpenCode 在 `opencode.json` 的 `plugin` 里写 `@magpie-community/opencode-meoo-auth`。
社区包由本仓库 `npm run export:community` 生成，快照在 `community/packages/meoo`。

## 测试与自检

```bash
npm test              # 443 条单测（协议层 + 插件接入，网络全打桩）
node scripts/check.mjs  # scaffold 自检 45 项
```

## 参考来源

- [LazyBonesLZY/meoo2api](https://github.com/LazyBonesLZY/meoo2api)（MIT）：设备授权、积分端点、每日积分响应形状与「Cookie 需手动补」的结论均来自它的 Go 实现（`internal/checkin/checkin.go`、`internal/account/*.go`）的一手实测。
- [ali-meoo/meoo-cli](https://github.com/ali-meoo/meoo-cli)（MIT）：设备授权流程的官方参照。
- [Fish-under-sea/opencode-meoo-auth](https://github.com/Fish-under-sea/opencode-meoo-auth)（MIT）：1 MiB 请求体分级瘦身与 413 重试、思考档位设计。
- [makise2060/magpie-meoo-auth](https://github.com/makise2060/magpie-meoo-auth)（MIT）：本机浏览器 Cookie 库只读找回与按 uid 严格匹配。
- 模板的完整开发文档在 [docs/TEMPLATE-README.md](./docs/TEMPLATE-README.md)（scaffold 原版 README）。

## License

MIT
