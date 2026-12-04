# 社区包不含本机 Cookie 扫描

**状态：已确认（2026-12-04 上游审查）。** 社区包不包含 `src/web-cookie.mjs`，也不读任何本机浏览器 Cookie 库或 Safe Storage 钥匙。签到只用浏览器登录或手动粘贴得到的网页 Cookie；`src/checkin-cookie.mjs` 在导出时替换为返回 null 的 stub。本仓库自己的版本仍保留只读扫本机浏览器（默认开启、`MEOO_COOKIE_AUTOLOAD=0` 可关），因为上游审查只约束随社区包发布的代码。

**Considered Options**:
- 社区包默认开启找回：体验最好，但 magpie 作者明确要求「leave out ... unless sign-in can't work without it」，而设备授权/粘贴登录不需要它。
- 默认关闭、用户显式开启：仍会把解密 Safe Storage 的代码随包发布，审查上不可接受。
- 社区包不含自动找回（选中）：代码面最小，签到体验少一步便利，由浏览器登录/粘贴补齐。

**Consequences**:
- 社区版设备授权账号签到前必须补一次 Cookie；README 与签到提示都写清这一点。
- 本仓库与社区包出现一处能力差异，导出脚本的 stub 与测试必须锁住。