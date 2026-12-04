// src/checkin-cookie.mjs —— 签到前的 Cookie 找回入口（可替换）
//
// 本仓库版本会只读地扫本机浏览器（web-cookie.mjs）；社区包按上游审查要求
// 不含这段能力，导出时这个文件会被替换成 `return null` 的 stub。
// index.mjs 只依赖这里的函数名，不直接引用 web-cookie，替换时无需改入口。
export async function recoverCheckinCookie({ uid, fetchImpl, origin } = {}) {
  const { discoverWebCookie } = await import("./web-cookie.mjs")
  return discoverWebCookie({ uid, fetchImpl, origin })
}