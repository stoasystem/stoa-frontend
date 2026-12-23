# stoa-frontend

STOA 学习平台前端，React 19 + TypeScript + Vite 的 SPA。生产环境
https://app.stoaedu.ch ，后端 https://api.stoaedu.ch 。

## 权威文档在别处

这份文件只讲本仓的操作要点。产品需求、架构、API、数据模型、当前进度一律以
`stoasystem/stoa-docs` 为准：`PRD.md` → `HLD.md` → `PLAN.md` → `ADR.md` →
`DEPLOYMENT.md`，技术债清单见 `PROJECT_SLIM_PLAN.md`。多仓协作的纪律写在工作区根目录的
`CLAUDE.md` 里。**动代码前先读那边，不要只读这一份。**

## 技术栈（以 package.json 为准）

```
React 19 · TypeScript 5.5 · Vite 6 · Zustand 5 · TanStack Query 5
react-router-dom 7 · i18next 26（de / en / fr / it 四语）
测试：Vitest 4 · Playwright 1.60 · node:test（release 契约）
```

不使用 aws-amplify。旧文档里写的「AWS Amplify JS」已经不成立，仓里没有这个依赖，
源码也没有任何引用；Cognito 走后端。

## 常用命令

```bash
npm install
npm run dev          # scripts/vite.mjs 包了一层，不要直接 vite
npm run lint         # eslint . --max-warnings=0，零容忍
npm run typecheck    # tsc -b
npm test             # vitest run，经 scripts/vitest.mjs 这层包装，Windows 的 cmd 下也能跑
npm run test:smoke   # playwright，打真部署，需要 STOA_SMOKE_PASSWORD
npm run test:e2e:dist  # playwright，打本地 dist、mock 后端按 OpenAPI 校验；先 build，见 tests/e2e-dist/README.md
npm run build        # tsc -b && vite build
```

冒烟不在 CI 里，部署之后由发布的人手动跑；什么时候必须跑、跑哪些条目，见
[stoa-backend#27 决议的「频率」一节](https://github.com/stoasystem/stoa-backend/issues/27#issuecomment-5846611751)。
怎么跑、哪些 AI 回答要人工确认，写在 `tests/smoke/01-preflight.spec.ts` 开头。

两个守卫脚本在 CI 里会跑，本地改动相关区域时也该跑：

```bash
npm run check:api-contract   # 比对后端 main 的 route-authorization-inventory.json
npm run check:untranslated   # 未翻译文案的棘轮，基线在 scripts/untranslated-baseline.json
```

## push 即部署

`main` 分支 push 会触发 `.github/workflows/deploy-production.yml`，先过一道门
（依赖审计 → lint → typecheck → API 契约 → 翻译守卫 → 单测 → release 契约 → publisher 测试），
过了才 build 并发布到 S3 + CloudFront。**没有预发环境，提交前想清楚。**

API 契约那步是从 `stoasystem/stoa-backend` 的 **main 分支**实时拉取路由清单。所以涉及
接口变更时，先推后端再推前端，否则这道门会拦下来。

依赖审计那步是 `npm audit --omit=dev --audit-level=high`（#419，PR 门禁也跑）：生产依赖一出
高危公告，部署就停，哪怕代码没动；registry 挂了也停。中危不拦，升级依赖时自己读一遍
`npm audit --omit=dev`。npm 没有忽略清单。处理办法是升级到修复版本，传递依赖用
`package.json` 的 `overrides` 顶上去；只有没有修复版本、又确认打不到浏览器时，才单开 PR 改
门禁命令，同时改 `tests/release/verify-release.test.mjs` 里钉着的那一行。

审计只看 `dependencies`，所以分组就是审计范围：`src` 里 import 的包放 `dependencies`，构建工具
（vite、tailwind、插件）放 `devDependencies`。`tests/component/dependencyAdvisories419.test.tsx`
钉着这两条。

`react-router-dom` 在 `package.json` 里写死版本（#454，现在是 7.18.4），不写范围：7.18.3 起 `navigate()`
和 `<Navigate>` 遇到站外目标会抛错，重新生成 lock 不能悄悄换掉路由。`dependencyAdvisories419` 钉着它是精确
版本、与 lock 一致。升级用 `npm install react-router-dom@<版本> --save-exact`（只改 `package.json` 会和 lock
对不上），读路由 CHANGELOG 里讲跳转的条目，再跑 `tests/component/navigationTargets454.test.tsx`（用恶意 id
驱动每个构造跳转目标的函数）。

完整的 `npm audit`（含开发依赖）不进门禁：测试和 lint 工具的拒绝服务类公告打不到浏览器，不该拦部署。升级依赖时
顺手跑一遍，有公告就单开 PR，升到 npm 给的兼容修复版本。构建链（vite 及其插件、tailwind、esbuild）不在此列：
它们决定 `dist/` 的内容，还在带 `id-token: write` 的发布 job 里跑，那里的代码执行或恶意包公告要马上处理。

方案 A 的集成分支 `redesign/planet` 已于 2026-10 合回 `main` 并删除，app-planet 预览站和它的
预览工作流也一并停用；前端修复现在直接 PR 到 `main`。方案 B 的 `redesign/cute` 暂缓，
重启时的分支命名与门禁见 `docs/agents/redesign-branches.md`。

## 目录约定

```
src/app        应用装配与 provider
src/pages      路由页面
src/layouts    布局骨架
src/features   按领域切分的功能模块（uploads 等）
src/components 跨页复用组件
src/motion     浮层的进退场与拖动，全站共用；用法见 docs/agents/motion.md
src/hooks      按领域分组的 hooks
src/services   API 客户端与外部服务
src/store      Zustand store —— 只有这一个，写新状态放这里
src/i18n       四语言 locale 资源
tests/         unit · component · smoke（真部署）· release
```

## 判断死代码

「这个模块还有没有人用」只认 `node scripts/dead-code-scan.mjs`（import 图 + 整词计数取交集，
自带阴性 / 阳性对照，自检失败 exit 1）。**不要拿裸 `grep` 的零命中当删除依据**：agent shell
里的 `grep` 是带 `-I` 的 ugrep，会静默跳过含 NUL 等二进制字节的文件；BSD `command grep -n`
对这种文件只打印 `Binary file … matches`。用法、结论含义、盲区和复现见
`docs/agents/dead-code.md`。

## 还没清理干净的地方

改到这些区域时先确认状态，别在废弃分支上加功能：

- ~~`backend/` 的 SQLite demo 后端~~ 已出库（提交 `8db304f`）。本机那个目录下还剩的
  `.venv` / `__pycache__` / `local.db` 都在 `.gitignore` 里。**新功能一律写 `stoa-backend`。**
- `.planning/` —— GSD 工具留下的 1051 个文件，占仓库一半以上，最后改动 2026-08-15。
- `docs/` —— 273 个入库文件，最后改动 2026-07-07，与 `stoa-docs` 职责重叠。
- `vercel.json` —— 部署实际走 S3 + CloudFront，这个文件是历史遗留。
- ~~未挂路由的旧版 student 页面、双首页、双 Mistakes 页实验~~ 已于 2026-10-09（#54）删除，
  路由清单里只剩重定向。`src/features/live-classroom/` **故意保留**：Card 020 的决议是
  「撤回不是删除」，`tests/component/billingFrozen.test.ts` 有断言钉着文件必须在。

`src/stores/`（与 `src/store/` 并存的那个空壳）已经删除，旧文档若还提到它，是旧文档过时。

## Agent skills

### Issue tracker

GitHub Issues via the `gh` CLI (stoasystem/stoa-frontend). See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: root `CONTEXT.md` + `docs/adr/`. See `docs/agents/domain.md`.
