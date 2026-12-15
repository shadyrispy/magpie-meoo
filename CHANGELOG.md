# 更新记录

> 每个版本一节，**一条一行**，说用户能感知的变化。
> 格式与规矩见 [UPDATING.md](./UPDATING.md)。

## 0.2.6 — 未发布

- **修掉「一个账号建出 1200+ 个项目」**：开云接口回 HTTP 200 + `{success:false,errCode:"QUOTA_EXCEEDED"}` 时不再当成功；失败会带原因抛出，并记住 10 分钟，期间不再重复建项目
- 项目列表改用 `page_size=100`，并在账号有网页 Cookie 时用 `/api/v1/project/list` 的 cursor 翻页（CLI 的 `page` 参数被上游忽略）；老项目不会再落在窗口外
- 已有同名 `magpie-meoo-*` 项目时先补开通它的云服务，而不是再建一个
- 冻结项目（免费云体验到期）会被识别并明确报「云服务已冻结」，不再静默继续建项目
- 网关 401/403 不再被当成「登录失效」：标成项目 AK 被拒，模型目录会清掉旧 AK 并按选择链重读一次
- 社区包同步（0.1.7；以社区仓库 0.1.6 为基线，只移植本次修复）

## 0.2.5 — 2026-12-13

- 个人 AK 登录时自动复用已开通项目的项目 AK（identity 的默认项目进入选择链）；拿不到不挡登录，首次拉模型目录再补
- 项目选择链：`MEOO_PROJECT_ID` > 上次选中项目 > 账号默认项目 > 名字像 AI 项目 > 第一个可用项目；显式指定但无匹配或读不到项目 AK 时明确报错，不回退
- `auth.rotating: true`：refresh token 按一次性轮换处理，配合 `refresh-lock` 串行化
- 同步上游社区包 0.1.2：上游错误正文脱敏（`maskSaid` / `cookieSecrets`），`checkin-cookie.mjs` 改为随包 stub（`recoverCheckinCookie` 入口保留、返回 null），导出只排除 `web-cookie.mjs`
- 社区包版本 0.1.3（本地快照，未发布）

## 0.2.4 — 2026-12-05

- 按 yetone 对社区包的 follow-up 清理：`index.mjs` 的签到 Cookie 找回 import / 调用 / 函数用 `community-drop` 标记包住，导出时整段删除（社区包不再有 `recoverCheckinCookie` 接缝或相关注释）
- 社区 README 披露登录副作用：个人 AK 申请 13 个 scopes（含 `project.write` / `cloud.write`），没有可用项目时会开通项目与云环境
- 修复 `shrinkChatBody` 第 3 步的孤儿 tool 结果：当 assistant 的 tool 结果延伸到末尾时停止丢弃，避免网关拒绝没有发起者的 tool 消息
- 社区包版本 0.1.1（本地快照，未发布）

## 0.2.3 — 2026-12-05

- 按 magpie 作者审查意见清理社区包：导出只带运行时可达模块，移除 tempmail / invite / invite-source / rotation-captcha 等未使用脚手架（此前随 `src/` 整目录发布，被判定为账号自动化/邀请刷量/验证码绕过）
- 社区包不含本机浏览器 Cookie 扫描：`checkin-cookie.mjs` 在导出时替换为返回 null 的 stub，签到只用浏览器登录或手动粘贴的 Cookie；README 与 THIRD_PARTY_NOTICES 明确不建号、不刷邀请、不解验证码
- 社区包版本 0.1.0（本地 0.2.3）

## 0.2.2 — 2026-12-04

- 社区包就绪：新增 `opencode.mjs`（OpenCode 1.x 入口）与 `opencode2.mjs`（OpenCode 2.x 适配层），`npm run export:community` 生成 `magpie-community/plugins` 的 `packages/meoo` 快照
- 非 magpie 宿主不再显示浏览器登录（OpenCode 的适配层会双开浏览器）；OpenCode 2.x 不承载 usage/checkin
- 缓存/配置路径统一走 $HOME（Bun 的 `os.homedir()` 不随测试沙箱变化，社区 `HOME=$(mktemp -d) bun test` 因此能隔离）

## 0.2.1 — 2026-12-04

- 修复 provider 行一直显示模板占位图标（字母 A）：`auth.icon` 与 `package.json` 统一为官方 Meoo 图标
- 积分分窗名带上期限：`登录赠送（7天）` / `订阅赠送（本周期）`，不再只有来源名

## 0.2.0 — 2026-12-02

- 网关 1 MiB 请求体自动瘦身：超限时按字节预算逐级裁剪历史（图片 → 超长文本 → 最旧对话，tools 与最后一条始终保留），遇 413 再压一半重试一次
- reasoning 模型新增思考三档 `low / medium / high`（会话 UI 的 快速 / 适中 / 极致，对应 `reasoning_effort`）
- 签到 Cookie 本机自动找回：无 Cookie 或 Cookie 失效时，只读扫 Chrome / Edge / Brave / Chromium / Vivaldi / Firefox，按 `user_id === uid` 严格匹配后写回账号快照

## 0.1.1 — 2026-11-15

- 积分额度按来源批次分窗（订阅 / 每日登录 / 邀请奖励），各带过期点——实测每日积分有效期 7 天（不是当天作废）
- 修复积分过期时间的时区解析：上游给北京时间无时区串，改为显式按 +08:00 解析（此前依赖宿主时区，UTC 机器会差 8 小时，直接影响临期优先调度）
- 修复浏览器登录双开系统默认浏览器（Safari）：插件自己开受控浏览器，magpie 不再重复打开
- 修复 Cookie 登录建 AK 的 scopes 不全（缺 cli.compat 导致积分/项目接口 403）
- 模型标注：官方费率/上下文/多模态/工具调用；实测排除 qwen4-max-preview（403）与未进 API 白名单的网页版模型（GLM-5.3 系）
- 计费规则实测确认：逐条请求向上取整到整数积分，思考 token 计输出费

## 0.1.0 — 2026-11-15

**初始版本**

- 设备授权登录（官方 CLI 通道）与浏览器 Cookie 登录（自动开 Chromium 抓 Cookie，登录/调模型/签到一步到位）
- 手动粘贴兜底：网页 Cookie / 个人 AK / 完整 JSON
- Cookie 登录自动创建个人 AK（全量 scopes）并开通项目拿项目 AK（复用已有项目优先，云额度满时只读回退）
- 每日登录积分（签到）：`entitlement/init`；无 Cookie 的账号如实报不可用，不假装成功
- 积分余额（钱包型窗口）与实时模型目录（网关 `models`，兜底静态表带费率/上下文/多模态/工具调用标注）
- OpenAI 兼容网关调用：项目 AK 直连模型网关，工具调用透传（qwen3.8-flash 实测）
