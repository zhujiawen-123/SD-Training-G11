# retro.md · 第 1 轮复盘

## 第 1 轮（2026-12-29）

- **卡在哪 / 怎么解**：pnpm v12 默认拦截 better-sqlite3 原生模块构建脚本，且课程网络对 GitHub 预编译包下载超时（`prebuild-install` 反复 Request timed out）。解法：手动下载预编译包放入包内 `prebuilds/` 目录（prebuild-install 首选本地目录），`pnpm approve-builds --all` 后 `pnpm rebuild better-sqlite3` 成功。（证据：pnpm-workspace.yaml、`.tmp-tools/mutate.mjs` 所在网络受限处理记录、trace 2026-12-29T11:15 前后）
- **代价**：`pnpm-workspace.yaml` 里用 `allowBuilds` 白名单 + 本地 prebuild 兜底，暂不引入 node-gyp 全套构建链（无 VS Build Tools）。不砍的话要在机器上装数 GB 的 VS 构建工具，半天装不完。
- **下轮候选**：车辆台账 CRUD（AC-5.1~5.3）+ 车辆互斥（AC-1.2）——已抄进《整体迭代计划》迭代 2。

<!-- 说明：本轮"温度上报"暂无批量与幂等限制（PRD §4.2 有、无对应 AC 编号），留迭代 3 闸门决定。 -->
