#!/usr/bin/env node
// scripts/export-community.mjs —— 生成 magpie-community/plugins 的 packages/meoo 快照
//
// 社区包由本仓库生成，不在两边各写一份代码：
//   node scripts/export-community.mjs          # 刷新 community/packages/meoo 与 registry 条目
//   node scripts/export-community.mjs --check  # 只校验快照是否过期（CI / 单测用）
//
// 生成物是完整的包：index.mjs、opencode.mjs、opencode2.mjs、src/、tests/、
// README、LICENSE、THIRD_PARTY_NOTICES 与社区形态的 package.json。
// tests/app-icon 与 tests/check-ua 依赖本仓库的 scripts/，不进社区包。

import { createHash } from "node:crypto"
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, relative } from "node:path"
import { fileURLToPath } from "node:url"

const ROOT = fileURLToPath(new URL("..", import.meta.url))
const SNAPSHOT = join(ROOT, "community", "packages", "meoo")
const REGISTRY_FILE = join(ROOT, "community", "registry-entry.json")
const README_SOURCE = join(ROOT, "community", "README.md")
const VERSION_FILE = join(ROOT, "community", "version.txt")

export const COMMUNITY_NAME = "@magpie-community/opencode-meoo-auth"
export const COMMUNITY_VERSION_SOURCE = "community/version.txt"
export const MEoo_ICON =
  "https://gw.alicdn.com/imgextra/i4/O1CN01MxUXzS1xYRjMwA2la_!!6000000006455-2-tps-184-184.png"
// 与社区 scripts/opencode2.mjs 逐字节一致；上游变更时先同步文件再改这里。
export const EXPECTED_OPENCODE2_SHA256 =
  "e2cd50b76efa234e5176523ad191d222ad92ef98acbf7f7add7261f5d4794459"

const EXCLUDED_TESTS = new Set(["app-icon.test.mjs", "check-ua.test.mjs", "community-package.test.mjs"])
const RUNTIME_FILES = ["index.mjs", "opencode.mjs", "opencode2.mjs"]

export function communityManifest(pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")), version) {
  return {
    name: COMMUNITY_NAME,
    version,
    description:
      "Meoo (秒悟) provider for magpie / OpenCode: device and browser sign-in, points balance, daily login check-in, live model catalog and the OpenAI-compatible gateway.",
    type: "module",
    main: "./opencode.mjs",
    exports: { ".": "./opencode2.mjs" },
    files: [...RUNTIME_FILES, "src/", "README.md", "LICENSE", "THIRD_PARTY_NOTICES.md"],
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
    icon: MEoo_ICON,
    providers: ["meoo"],
    community: true,
    summary: {
      en: "Unofficial Meoo (秒悟, meoo.com) provider: sign in with a Meoo account and use the models behind its OpenAI-compatible gateway. Points are shown per grant, the daily login check-in recovers the web cookie read-only from local browsers (matched by user id), and request bodies are kept under the gateway's 1 MiB limit. Browser sign-in is magpie-only.",
      zh: "非官方秒悟 Meoo（meoo.com）插件：用 Meoo 账号登录，调用其 OpenAI 兼容网关上的模型。积分按批次分窗展示，每日登录积分只读找回本机浏览器的网页 Cookie（按 user_id 严格匹配），请求体压在网关 1 MiB 上限内；浏览器登录仅在 magpie 提供。",
    },
  }
}

function copyRuntime(outDir) {
  mkdirSync(outDir, { recursive: true })
  for (const file of RUNTIME_FILES) cpSync(join(ROOT, file), join(outDir, file))
  cpSync(join(ROOT, "LICENSE"), join(outDir, "LICENSE"))
  cpSync(join(ROOT, "NOTICE.md"), join(outDir, "THIRD_PARTY_NOTICES.md"))
  cpSync(join(ROOT, "src"), join(outDir, "src"), { recursive: true })
  cpSync(README_SOURCE, join(outDir, "README.md"))

  const testsDir = join(outDir, "tests")
  mkdirSync(testsDir, { recursive: true })
  for (const file of readdirSync(join(ROOT, "tests")).sort()) {
    if (!file.endsWith(".test.mjs") || EXCLUDED_TESTS.has(file)) continue
    cpSync(join(ROOT, "tests", file), join(testsDir, file))
  }
}

export function buildCommunityPackage(outDir, version = readFileSync(VERSION_FILE, "utf8").trim()) {
  rmSync(outDir, { recursive: true, force: true })
  copyRuntime(outDir)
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
  for (const file of RUNTIME_FILES) {
    if (!existsSync(join(outDir, file))) problems.push(`缺 ${file}`)
  }
  for (const entry of communityManifest(undefined, version).files) {
    const path = join(outDir, entry.replace(/\/$/, ""))
    if (!existsSync(path)) problems.push(`files 里的 ${entry} 不存在`)
  }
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
    console.log("✓ 社区包快照与 registry 条目是最新的")
    return
  }

  buildCommunityPackage(SNAPSHOT, version)
  writeFileSync(REGISTRY_FILE, registryText)
  problems.push(...validate(SNAPSHOT, version))
  if (problems.length) {
    console.error(problems.map((p) => `✗ ${p}`).join("\n"))
    process.exit(1)
  }
  console.log(`✓ 已生成 community/packages/meoo（v${version}）与 community/registry-entry.json`)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main()