// tests/community-package.test.mjs —— 社区包快照与入口形状的锁

import test from "node:test"
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

import { MeooAuthPlugin } from "../index.mjs"
import {
  CHECKIN_COOKIE_STUB,
  COMMUNITY_NAME,
  COMMUNITY_OMITTED,
  EXPECTED_OPENCODE2_SHA256,
  buildRegistryEntry,
  communityManifest,
  communityModules,
  communityTests,
  danglingImports,
} from "../scripts/export-community.mjs"

const ROOT = fileURLToPath(new URL("..", import.meta.url))
const SNAPSHOT = join(ROOT, "community", "packages", "meoo")
const sha = (file) => createHash("sha256").update(readFileSync(file)).digest("hex")

test("community 快照是最新的（npm run export:community 未过期）", () => {
  const r = spawnSync(process.execPath, [join(ROOT, "scripts", "export-community.mjs"), "--check"], {
    encoding: "utf8",
  })
  assert.equal(r.status, 0, r.stderr || r.stdout)
})

test("社区包 manifest：main / exports / files / 版本", () => {
  const pkg = JSON.parse(readFileSync(join(SNAPSHOT, "package.json"), "utf8"))
  assert.equal(pkg.name, COMMUNITY_NAME)
  assert.equal(pkg.main, "./opencode.mjs")
  assert.deepEqual(pkg.exports, { ".": "./opencode2.mjs" })
  assert.equal(pkg.version, readFileSync(join(ROOT, "community", "version.txt"), "utf8").trim())
  for (const file of pkg.files) {
    assert.ok(existsSync(join(SNAPSHOT, file.replace(/\/$/, ""))), `files 里的 ${file} 必须存在`)
  }
  assert.ok(pkg.files.includes("src/"))
  assert.ok(!pkg.files.includes("scripts/"))
})

test("opencode.mjs 只导出插件函数（OpenCode 1.x 会拒绝别的导出）", async () => {
  const mod = await import("../opencode.mjs")
  const entries = Object.entries(mod)
  assert.equal(entries.length, 1)
  for (const [, value] of entries) assert.equal(typeof value, "function")
  assert.equal(mod.MeooAuthPlugin, MeooAuthPlugin)
})

test("opencode2.mjs 与社区 scripts/opencode2.mjs 逐字节一致", () => {
  assert.equal(sha(join(ROOT, "opencode2.mjs")), EXPECTED_OPENCODE2_SHA256)
})

test("浏览器登录只在 magpie 暴露（ADR 0002）", async () => {
  const asOpenCode = await MeooAuthPlugin({ client: {} })
  const asMagpie = await MeooAuthPlugin({ client: {}, magpie: { option: () => null } })
  assert.equal(asOpenCode.auth.methods.length, 3)
  assert.equal(asMagpie.auth.methods.length, 4)
  assert.ok(!asOpenCode.auth.methods.some((m) => m.label.includes("浏览器")))
  assert.ok(asMagpie.auth.methods.some((m) => m.label.includes("浏览器")))
})

test("registry 条目可以合并进社区 registry.json", () => {
  const entry = JSON.parse(buildRegistryEntry())
  assert.equal(entry.package, COMMUNITY_NAME)
  assert.deepEqual(entry.providers, ["meoo"])
  assert.equal(entry.community, true)
  assert.match(entry.icon, /^https:\/\//)
  assert.ok(entry.summary.en && entry.summary.zh)
  assert.deepEqual(entry, JSON.parse(readFileSync(join(ROOT, "community", "registry-entry.json"), "utf8")))
})

test("社区包带 README / LICENSE / THIRD_PARTY_NOTICES，且不含脚手架测试", () => {
  for (const file of ["README.md", "LICENSE", "THIRD_PARTY_NOTICES.md", "package.json"]) {
    assert.ok(existsSync(join(SNAPSHOT, file)), `缺 ${file}`)
  }
  assert.ok(!existsSync(join(SNAPSHOT, "tests", "app-icon.test.mjs")))
  assert.ok(!existsSync(join(SNAPSHOT, "tests", "check-ua.test.mjs")))
  assert.ok(existsSync(join(SNAPSHOT, "tests", "meoo.test.mjs")))
})
test("社区包只含运行时可达模块，不含被上游拒绝的脚手架", () => {
  for (const bad of [
    "src/tempmail-client.mjs",
    "src/invite.mjs",
    "src/invite-source.mjs",
    "src/rotation-captcha.mjs",
    "src/web-cookie.mjs",
  ]) {
    assert.equal(existsSync(join(SNAPSHOT, bad)), false, `${bad} 不能随社区包发布`)
  }
  assert.equal(COMMUNITY_OMITTED.has("src/web-cookie.mjs"), true)
  assert.equal(COMMUNITY_OMITTED.has("src/checkin-cookie.mjs"), false)
  assert.equal(existsSync(join(SNAPSHOT, "src", "checkin-cookie.mjs")), true)
  assert.equal(existsSync(join(SNAPSHOT, "src", "web-cookie.mjs")), false)

  const index = readFileSync(join(SNAPSHOT, "index.mjs"), "utf8")
  assert.match(index, /recoverCheckinCookie/) // 入口保留，能力由 stub 关掉
  assert.doesNotMatch(index, /community-drop/)
  assert.doesNotMatch(index, /web-cookie/)
  assert.match(index, /async checkin\(/)

  const checkinStub = readFileSync(join(SNAPSHOT, "src", "checkin-cookie.mjs"), "utf8")
  assert.equal(checkinStub, CHECKIN_COOKIE_STUB)
  assert.doesNotMatch(checkinStub, /web-cookie/)

  const readme = readFileSync(join(SNAPSHOT, "README.md"), "utf8")
  assert.match(readme, /read local browser cookie stores/)
  assert.match(readme, /never creates accounts, farms invitation rewards, or solves CAPTCHAs/)
})

test("社区包的每个源码文件都在运行时可达集合里", () => {
  const shipped = new Set(communityModules())
  const files = [
    "index.mjs",
    "opencode.mjs",
    "opencode2.mjs",
    ...readdirSync(join(SNAPSHOT, "src")).map((f) => `src/${f}`),
  ]
  for (const file of files) {
    if (file === "opencode2.mjs") continue // 2.x 入口，不被 1.x 入口引用
    assert.ok(shipped.has(file), `${file} 不在可达集合里`)
  }
  // 反向：不在可达集合里的模块不能出现在包里（没有死代码）。
  const shippedSrc = communityModules().filter((f) => f.startsWith("src/")).map((f) => f.slice(4)).sort()
  assert.deepEqual(readdirSync(join(SNAPSHOT, "src")).sort(), shippedSrc)
})

test("社区包测试白名单不含被移除模块的测试", () => {
  const tests = communityTests()
  for (const bad of [
    "web-cookie.test.mjs",
    "invite-source.test.mjs",
    "invite-and-name.test.mjs",
    "invite-protocol.test.mjs",
    "rotation-captcha.test.mjs",
    "checkin.test.mjs",
  ]) {
    assert.ok(!tests.includes(bad), `${bad} 不能进社区包`)
  }
  assert.ok(tests.includes("meoo.test.mjs"))
})

test("社区包没有指向未随包模块的 import", () => {
  assert.deepEqual(danglingImports(SNAPSHOT), [])
})
