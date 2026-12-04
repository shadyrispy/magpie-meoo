// tests/community-package.test.mjs —— 社区包快照与入口形状的锁

import test from "node:test"
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

import { MeooAuthPlugin } from "../index.mjs"
import {
  COMMUNITY_NAME,
  EXPECTED_OPENCODE2_SHA256,
  buildRegistryEntry,
  communityManifest,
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