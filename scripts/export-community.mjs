#!/usr/bin/env node
// scripts/export-community.mjs —— 生成 magpie-community/plugins 的 packages/meoo 快照
//
// 社区包由本仓库生成，不在两边各写一份代码：
//   node scripts/export-community.mjs          # 刷新 community/packages/meoo 与 registry 条目
//   node scripts/export-community.mjs --check  # 只校验快照是否过期（CI / 单测用）
//
// 文件白名单按**运行时可达**计算（opencode.mjs → index.mjs 的静态 + 动态 import），
// 不再整目录复制 src/：
//   · 社区包里没有 tempmail-client / invite / invite-source / rotation-captcha 等
//     未使用的脚手架模块（上游审查明确拒绝随包发布）；
//   · src/web-cookie.mjs（本机浏览器 Cookie 扫描）不进社区包；入口
//     src/checkin-cookie.mjs 仍随包发布，但导出时替换为空实现（return null 的 stub），
//     所以 index.mjs 的 import / 调用 / recoverWebCookie 函数可以原样保留。
// tests/ 同样只带与这些模块相关、且不依赖本仓库 scripts/ 的文件。

import { createHash } from "node:crypto"
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, normalize, relative } from "node:path"
import { fileURLToPath } from "node:url"

const ROOT = fileURLToPath(new URL("..", import.meta.url))
const SNAPSHOT = join(ROOT, "community", "packages", "meoo")
const REGISTRY_FILE = join(ROOT, "community", "registry-entry.json")
const README_SOURCE = join(ROOT, "community", "README.md")
const NOTICE_SOURCE = join(ROOT, "community", "THIRD_PARTY_NOTICES.md")
const VERSION_FILE = join(ROOT, "community", "version.txt")

export const COMMUNITY_NAME = "@magpie-community/opencode-meoo-auth"
export const MEOO_ICON =
  "https://gw.alicdn.com/imgextra/i4/O1CN01MxUXzS1xYRjMwA2la_!!6000000006455-2-tps-184-184.png"
// 与社区 scripts/opencode2.mjs 逐字节一致；上游变更时先同步文件再改这里。
export const EXPECTED_OPENCODE2_SHA256 =
  "e2cd50b76efa234e5176523ad191d222ad92ef98acbf7f7add7261f5d4794459"

// 社区包明确不带的模块：只有本机浏览器 Cookie 扫描本体。
// 入口 src/checkin-cookie.mjs 仍随包发布，但内容替换成 stub（见 CHECKIN_COOKIE_STUB）。
export const COMMUNITY_OMITTED = new Set(["src/web-cookie.mjs"])

// 与上游 packages/meoo/src/checkin-cookie.mjs 逐字节一致。
export const CHECKIN_COOKIE_STUB = `// Community build: no local browser cookie scan.
// The web cookie comes from the browser sign-in or a pasted Cookie header.
export async function recoverCheckinCookie() {
  return null
}
`

/** 删除 `// #region community-drop` … `// #endregion` 之间的整段（含标记本身）。 */
export function stripCommunityRegions(text) {
  const out = []
  let dropping = false
  for (const line of String(text).split("\n")) {
    const trimmed = line.trim()
    if (!dropping && trimmed === "// #region community-drop") {
      dropping = true
      continue
    }
    if (dropping && trimmed === "// #endregion") {
      dropping = false
      continue
    }
    if (!dropping) out.push(line)
  }
  if (dropping) throw new Error("community-drop region 没有闭合")
  return out.join("\n")
}

const EXCLUDED_TESTS = new Set(["app-icon.test.mjs", "check-ua.test.mjs", "community-package.test.mjs"])

/** 入口可达的源码模块（相对仓库根），含动态 import。 */
export function reachableModules(entries = ["opencode.mjs"], { omit = new Set() } = {}) {
  const seen = new Set()
  const stack = [...entries]
  const resolve = (from, spec) => {
    let p = normalize(join(dirname(from), spec))
    if (!p.endsWith(".mjs")) p += ".mjs"
    return p
  }
  while (stack.length) {
    const file = stack.pop()
    if (seen.has(file) || omit.has(file) || !existsSync(join(ROOT, file))) continue
    seen.add(file)
    const src = readFileSync(join(ROOT, file), "utf8")
    for (const m of src.matchAll(/(?:from\s+|import\(\s*)["'](\.[^"']+)["']/g)) stack.push(resolve(file, m[1]))
  }
  return [...seen].sort()
}

export function communityModules() {
  return reachableModules(["opencode.mjs"], { omit: COMMUNITY_OMITTED })
}

export function communityManifest(pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")), version) {
  return {
    name: COMMUNITY_NAME,
    version,
    description:
      "Meoo (秒悟) provider for magpie / OpenCode: device and browser sign-in, points balance, daily login check-in, live model catalog and the OpenAI-compatible gateway.",
    type: "module",
    main: "./opencode.mjs",
    exports: { ".": "./opencode2.mjs" },
    files: ["index.mjs", "opencode.mjs", "opencode2.mjs", "src/", "README.md", "LICENSE", "THIRD_PARTY_NOTICES.md"],
    keywords: ["magpie", "magpie-plugin", "opencode", "opencode-plugin", "meoo", "秒悟"],
    license: "MIT",
    repository: {
      type: "git",
      url: "git+https://github.com/magpie-community/plugins.git",
      directory: "packages/meoo",
    },
    homepage: "https://github.com/magpie-community/plugins/tree/main/packages/meoo#readme",
    bugs: { url: "https://github.com/magpie-community/plugins/issues" },
    engines: pkg.engines,
    scripts: { test: "node --test tests/*.test.mjs" },
    magpie: pkg.magpie,
  }
}

export function registryEntry() {
  return {
    package: COMMUNITY_NAME,
    name: "秒悟 Meoo",
    icon: MEOO_ICON,
    providers: ["meoo"],
    community: true,
    summary: {
      en: "Unofficial Meoo (秒悟, meoo.com) provider: sign in to your own Meoo account and use the models behind its OpenAI-compatible gateway, with only that account's own allowance. Points are shown per grant, the daily login check-in uses the web cookie from browser sign-in or a pasted Cookie header, and chat bodies are kept under the gateway's 1 MiB limit (requests below it are untouched). Browser sign-in is magpie-only.",
      zh: "非官方秒悟 Meoo（meoo.com）插件：用自己的 Meoo 账号登录，只使用该账号自身的额度，调用其 OpenAI 兼容网关上的模型。积分按批次分窗展示，每日登录积分使用浏览器登录或手动粘贴得到的网页 Cookie，请求体压在网关 1 MiB 上限内（未超限的请求原样发送）；浏览器登录仅在 magpie 提供。",
    },
  }
}

/** 测试白名单：只带不依赖本仓库 scripts/、且依赖的 src 模块都在社区包里的测试。 */
export function communityTests(modules = communityModules()) {
  const shipped = new Set(modules)
  const out = []
  for (const file of readdirSync(join(ROOT, "tests")).sort()) {
    if (!file.endsWith(".test.mjs") || EXCLUDED_TESTS.has(file)) continue
    const src = readFileSync(join(ROOT, "tests", file), "utf8")
    const imports = [...src.matchAll(/(?:from\s+|import\(\s*)["'](\.[^"']+)["']/g)].map((m) => m[1])
    let ok = true
    for (const spec of imports) {
      if (spec.includes("/scripts/") || spec.startsWith("../scripts/")) {
        ok = false
        break
      }
      if (!spec.startsWith("../src/")) continue
      const p = normalize(join("tests", spec))
      if (!shipped.has(p)) {
        ok = false
        break
      }
    }
    if (ok) out.push(file)
  }
  return out
}

/** 校验输出里没有对未随包模块的引用。 */
export function danglingImports(outDir, modules = communityModules()) {
  const shipped = new Set(modules.map((m) => relative(join(ROOT), join(ROOT, m))))
  const problems = []
  const scan = (dir) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name)
      if (statSync(full).isDirectory()) {
        scan(full)
        continue
      }
      if (!name.endsWith(".mjs")) continue
      const rel = relative(outDir, full)
      if (!shipped.has(rel) && rel !== "opencode.mjs" && rel !== "opencode2.mjs") continue
      const src = readFileSync(full, "utf8")
      for (const m of src.matchAll(/(?:from\s+|import\(\s*)["'](\.[^"']+)["']/g)) {
        let p = normalize(join(dirname(rel), m[1]))
        if (!p.endsWith(".mjs")) p += ".mjs"
        if (p.startsWith("src/") && !shipped.has(p) && !existsSync(join(outDir, p))) {
          problems.push(`${rel} imports ${p}, which is not in the package`)
        }
      }
    }
  }
  scan(outDir)
  return problems
}

function copyRuntime(outDir, modules = communityModules()) {
  mkdirSync(outDir, { recursive: true })
  // index.mjs 原样发布（入口里的 recoverCheckinCookie 保留）；签到找回的能力
  // 由下面的 checkin-cookie stub 关掉，已发布包不出现 web-cookie 的名字。
  writeFileSync(join(outDir, "index.mjs"), stripCommunityRegions(readFileSync(join(ROOT, "index.mjs"), "utf8")))
  for (const file of ["opencode.mjs", "opencode2.mjs"]) cpSync(join(ROOT, file), join(outDir, file))
  cpSync(join(ROOT, "LICENSE"), join(outDir, "LICENSE"))
  cpSync(NOTICE_SOURCE, join(outDir, "THIRD_PARTY_NOTICES.md"))
  cpSync(README_SOURCE, join(outDir, "README.md"))

  mkdirSync(join(outDir, "src"), { recursive: true })
  for (const file of modules.filter((m) => m.startsWith("src/"))) {
    if (file === "src/checkin-cookie.mjs") continue // 用 stub 替换，不复制本机扫描入口
    cpSync(join(ROOT, file), join(outDir, file))
  }
  writeFileSync(join(outDir, "src", "checkin-cookie.mjs"), CHECKIN_COOKIE_STUB)

  const testsDir = join(outDir, "tests")
  mkdirSync(testsDir, { recursive: true })
  for (const file of communityTests(modules)) cpSync(join(ROOT, "tests", file), join(testsDir, file))
}

export function buildCommunityPackage(outDir, version = readFileSync(VERSION_FILE, "utf8").trim()) {
  rmSync(outDir, { recursive: true, force: true })
  const modules = communityModules()
  copyRuntime(outDir, modules)
  writeFileSync(join(outDir, "package.json"), JSON.stringify(communityManifest(undefined, version), null, 2) + "\n")
  return outDir
}

export function buildRegistryEntry() {
  return JSON.stringify(registryEntry(), null, 2) + "\n"
}

/** 比较两棵树（内容哈希），返回不同的相对路径。 */
export function diffTrees(a, b) {
  const walk = (dir, base = dir, out = new Map()) => {
    for (const name of readdirSync(dir).sort()) {
      const full = join(dir, name)
      const rel = relative(base, full)
      const st = statSync(full)
      if (st.isDirectory()) walk(full, base, out)
      else out.set(rel, createHash("sha256").update(readFileSync(full)).digest("hex"))
    }
    return out
  }
  if (!existsSync(a) || !existsSync(b)) return ["(missing tree)"]
  const left = walk(a)
  const right = walk(b)
  const diffs = []
  for (const key of new Set([...left.keys(), ...right.keys()])) {
    if (left.get(key) !== right.get(key)) diffs.push(key)
  }
  return diffs.sort()
}

function validate(outDir, version) {
  const problems = []
  const hash = createHash("sha256").update(readFileSync(join(outDir, "opencode2.mjs"))).digest("hex")
  if (hash !== EXPECTED_OPENCODE2_SHA256) {
    problems.push(
      `opencode2.mjs 与社区 scripts/opencode2.mjs 不一致（${hash}）。先同步上游文件，再更新 EXPECTED_OPENCODE2_SHA256。`,
    )
  }
  for (const entry of communityManifest(undefined, version).files) {
    const path = join(outDir, entry.replace(/\/$/, ""))
    if (!existsSync(path)) problems.push(`files 里的 ${entry} 不存在`)
  }
  for (const omitted of COMMUNITY_OMITTED) {
    if (existsSync(join(outDir, omitted))) problems.push(`社区包不应包含 ${omitted}`)
  }
  const indexText = readFileSync(join(outDir, "index.mjs"), "utf8")
  for (const token of ["community-drop", "web-cookie"]) {
    if (indexText.includes(token)) problems.push(`社区 index.mjs 不应出现 ${token}`)
  }
  const checkinStub = readFileSync(join(outDir, "src", "checkin-cookie.mjs"), "utf8")
  if (checkinStub !== CHECKIN_COOKIE_STUB) problems.push("社区 checkin-cookie.mjs 不是预期 stub")
  if (checkinStub.includes("web-cookie")) problems.push("社区 checkin-cookie.mjs 不应引用 web-cookie")
  problems.push(...danglingImports(outDir))
  return problems
}

function main() {
  const check = process.argv.includes("--check")
  const version = readFileSync(VERSION_FILE, "utf8").trim()
  const problems = []
  const registryText = buildRegistryEntry()

  if (check) {
    const scratch = mkdtempSync(join(tmpdir(), "meoo-community-"))
    try {
      buildCommunityPackage(scratch, version)
      problems.push(...validate(scratch, version))
      const diffs = diffTrees(scratch, SNAPSHOT)
      if (diffs.length) problems.push(`快照过期，先跑 npm run export:community：${diffs.slice(0, 10).join(", ")}${diffs.length > 10 ? ` … 共 ${diffs.length} 个` : ""}`)
    } finally {
      rmSync(scratch, { recursive: true, force: true })
    }
    if (!existsSync(REGISTRY_FILE) || readFileSync(REGISTRY_FILE, "utf8") !== registryText) {
      problems.push("community/registry-entry.json 过期，先跑 npm run export:community")
    }
    if (problems.length) {
      console.error(problems.map((p) => `✗ ${p}`).join("\n"))
      process.exit(1)
    }
    console.log("✓ 社区包快照与 registry 条目是最新的（只含运行时可达模块）")
    return
  }

  buildCommunityPackage(SNAPSHOT, version)
  writeFileSync(REGISTRY_FILE, registryText)
  problems.push(...validate(SNAPSHOT, version))
  if (problems.length) {
    console.error(problems.map((p) => `✗ ${p}`).join("\n"))
    process.exit(1)
  }
  console.log(`✓ 已生成 community/packages/meoo（v${version}，${communityModules().length} 个模块、${communityTests().length} 个测试）`)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main()