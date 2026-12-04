# 秒悟 Meoo 插件

这个仓库提供一个 **provider** 插件：让 magpie / OpenCode 用用户的 Meoo 账号签名并调用 Meoo 的模型网关。这里只定义这个上下文里反复出现、且容易叫错的词。

## Language

**Provider**:
Magpie 用来路由模型、保存账号的一个供应方条目，本文语境里是 `meoo`。
_Avoid_: 渠道、channel

**Plugin**:
被宿主加载、提供钩子（登录、额度、签到、转发）的一段函数；一个 **Package** 里可以有多个 Plugin。
_Avoid_: Provider、插件包

**Package**:
可安装、可发布的代码单元，有名字和版本（`@magpie-community/opencode-meoo-auth` 或 `meoo-auth`）。
_Avoid_: Plugin

**Channel**:
社区市场里「一个厂商订阅族」的收录单位；同一个 **Provider** 只能对应一个已收录 Channel，重复时要说明差异。
_Avoid_: Provider

**Community package**:
源码在 `magpie-community/plugins` 仓库 `packages/` 下的 **Package**，由社区 CI 打包到 dist 分支。
_Avoid_: 外部插件、external package

**External package**:
源码不在社区仓库、只通过 `registry.json` 登记的 **Package**；必须先发布到 npm 才能被收录。
_Avoid_: Community package

**Registry**:
`registry.json`，magpie 插件页读取的推荐清单；每条登记 **Package**、Channel、图标与中英摘要。
_Avoid_: 市场、market

**Dist**:
社区仓库的 `dist` 分支，存每个 **Package** 每个版本的 tarball；npm 没有该版本时 magpie 从这里安装。
_Avoid_: CDN、发布分支

**Sign-in method**:
`auth.methods` 里的一条登录路径（设备授权、浏览器、粘贴 Cookie、粘贴 AK），带 `authorize` / `callback`。
_Avoid_: 登录流程、login flow

**Check-in**:
厂商网页侧的每日领取动作；一次 **Check-in** 的结果是 claimed / done / inactive / ineligible / captcha / failed 之一。
_Avoid_: 签到任务、每日任务

**Usage window**:
`auth.usage` 返回的一行额度；额度卡画它，路由也按它排序。
_Avoid_: 余额、额度条

**Grant**:
厂商发放的一批积分，有自己的来源类型与过期时间；一个 **Usage window** 通常对应一个 **Grant**。
_Avoid_: 积分记录、批次

**Cookie recovery**:
只读地从本机浏览器存储里找回某个账号的网页会话；必须按 `user_id === uid` 严格匹配，绝不跨账号。
_Avoid_: Cookie 同步、登录态复用