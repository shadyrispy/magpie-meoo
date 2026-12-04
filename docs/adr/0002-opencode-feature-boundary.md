# 浏览器登录只在 magpie 暴露

**状态：提案（待确认）。** 浏览器自动登录（spawn 本机 Chromium，经 CDP 取整段 Cookie）只在 magpie 宿主里出现在 `auth.methods`；OpenCode 用户走设备授权、粘贴 Cookie 或粘贴 AK。`auth.usage` / `auth.checkin` 只在 magpie 与 OpenCode 1.x 生效，OpenCode 2.x 的适配层按上游设计不承载这两个钩子。

**Considered Options**:
- 所有宿主都暴露：OpenCode 的适配层会先用系统浏览器打开授权 URL，callback 再 spawn 一个 Chromium，出现双窗口。
- 社区包去掉浏览器登录：行为最保守，但失去「一次登录拿全身份 + 项目 AK + 签到凭据」这条最省事的路径。

**Consequences**:
- 登录方法数组要按宿主条件构造，README 要写清各宿主可用路径。
- OpenCode 2.x 用户看不到额度卡与签到，但模型转发不受影响。