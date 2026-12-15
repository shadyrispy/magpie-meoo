# `community` 分支的用途

- 这条分支是**社区版包的唯一出口**：从 `main` 的最新发布点拉出，只承载
  `community/packages/meoo` 的导出快照与 `community/version.txt`。
- 发社区版：在 `community/version.txt` 递增版本 → `npm run export:community` → 提交 →
  用这条分支向 `magpie-community/plugins` 提 PR（包路径 `packages/meoo`）。
- **不要在这条分支上做主线开发**：功能、修复、测试先合入 `main`，再同步到这里导出。
  主线与社区版之间只应存在导出白名单（`scripts/export-community.mjs`）造成的差异。
- 这条分支长期存在，不要删除；社区 PR 直接用它，不要再临时拉 `feat/meoo-*` 分支。
- **注意基线差异**：社区仓库 `magpie-community/plugins` 的主线可能比本仓库 `main` 新
  （例如 0.1.5/0.1.6 的浏览器登录运行时只存在于社区仓库）。本目录只是本仓库侧的导出，
  **不要整目录覆盖到社区仓库**；社区 PR 应以社区仓库当前主线为基线，只移植本仓库的修复。
