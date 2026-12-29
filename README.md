# Pterodactyl-China 预设站

[`pterodactyl-china/game-eggs`](https://github.com/pterodactyl-china/game-eggs)、[`application-eggs`](https://github.com/pterodactyl-china/application-eggs)、[`generic-eggs`](https://github.com/pterodactyl-china/generic-eggs) 的纯静态展示站，与 [`documentation`](https://github.com/pterodactyl-china/documentation) 采用同一套架构：Next.js 静态导出到 `out/`，由 `.github/workflows/pages.yml` 发布到 GitHub Pages。没有后端、数据库或账号系统。

## 数据来源

`npm run sync` 读取本地的三个仓库检出（默认位于 `.source/`，可用 `EGGS_SOURCE_DIR` 或 `GAME_EGGS_DIR` 覆盖），解析全部 `egg-*.json` 与同目录 `README.md`，生成：

- `data/eggs.json`：每个预设的完整规格（端口、镜像、变量、启动命令、安装脚本、README 等）
- `data/index.json`：首页检索用的轻量索引
- `data/meta.json`：预设总数、运行时列表、生成时间
- `public/data/search.json`：全站搜索索引（预设、变量、端口、镜像、安装脚本）
- `public/eggs/<slug>/<filename>`：原始 egg JSON，供下载按钮直接取用

GitHub Actions 会自动把三个仓库检出到 `.source/`，无需手动准备。

## 本地运行

需要 Node.js 24。

```bash
git clone --depth 1 https://github.com/pterodactyl-china/game-eggs.git .source/game-eggs
git clone --depth 1 https://github.com/pterodactyl-china/application-eggs.git .source/application-eggs
git clone --depth 1 https://github.com/pterodactyl-china/generic-eggs.git .source/generic-eggs
npm ci
npm run sync
npm run dev
```

打开 http://localhost:3000。修改任一 egg 仓库后重新执行 `npm run sync` 即可刷新数据。

### 预设汉化

三个 egg 仓库的 `egg-*.json` 已直接汉化：顶层 `name`、`description` 以及全部 `variables[].name`、`variables[].description` 均为中文；标题、介绍与变量都不保留英文副本，减少文件体积与 diff。中文/英文预设通过文本内容识别（含汉字即视为已汉化，无需 `_en` 字段）：原本是英文的预设在汉化时把英文原名存进 `name_en` 以保证详情页 slug 稳定；直接以中文提交的预设不新增 `name_en`，旧预设已有的 `name_en` 保持不变。因此中文搜索直接索引仓库里的中文名称与描述，新增预设无需维护对照表。

向任一 egg 仓库添加新预设后，运行一次汉化脚本补齐中文字段（已翻译的文本有缓存，不会重复请求）：

```bash
EGGS_ROOT=C:\GitHub\pterodactyl-china node scripts/localize-eggs.mjs
npm run sync
```

`scripts/zh-names.json` 仅用于人工校对专有名词译名（例如「七日杀」「幻兽帕鲁」），不是新预设的必填对照表：没有收录的预设名、描述与变量均由脚本调用翻译接口自动汉化并缓存到 `.source/translations.json`，因此新增预设无需维护任何对照表。`scripts/zh-overrides.json` 与 `scripts/zh-variable-overrides.json` 用于纠正机翻错误；没有通用中文译名的专有名词保留英文原名。

同目录的 `README.md` 也由 `scripts/localize-readmes.mjs` 自动汉化：整体保护 Markdown 链接、代码块、行内代码、URL 与 HTML 标签，并保护语言/产品名与 `egg → 预设` 术语，仅翻译正文；已含中文的文件自动跳过，译文缓存于 `.source/readme-translations.json`。如需手动补齐：

```bash
EGGS_ROOT=C:\GitHub\pterodactyl-china node scripts/localize-readmes.mjs
```

GitHub Pages 工作流在每次 `eggs-sync` 触发时会自动对三个仓库执行本地化、README 汉化、Docker 镜像替换与安装脚本镜像注入，再同步构建，因此新增预设推送后无需手动运行上述脚本。

路径规范化：即使上游预设的文件名、目录名与 `name`/`name_en` 全部是中文，`scripts/sync-eggs.mjs` 也会生成纯 ASCII 的 URL 与下载文件名——优先取英文名称，其次取目录/文件名中的 ASCII 部分，全中文时回退到基于原路径的稳定短哈希（`games-zh-<8 位哈希>`、`egg-zh-<8 位哈希>.json`）；源码链接 `source_url` 则按路径段做百分比编码指向 GitHub 原文件。三个 `upstream-sync.yml` 使用 `git diff --name-only -z` 的 NUL 分隔输出复制新文件，避免 Git 对中文路径做八进制转义。

### Docker 镜像与 GitHub 镜像

`node scripts/switch-docker-mirrors.mjs` 会把三个 egg 仓库里 `ghcr.io/pterodactyl/*` 的镜像引用替换为翼龙中国的阿里云上海镜像（优先 `registry.cn-shanghai.aliyuncs.com/pterodactyl-china/*`，标签更全的走 `pterocn-eggs/*`，少数缺失标签走 `ghcr.nju.edu.cn` 通用镜像），替换范围包含 `docker_images`、安装脚本容器与脚本注释。

`node scripts/inject-github-mirror.mjs` 会给含 GitHub 下载链接的安装脚本注入自动下载源头部：优先使用环境变量 `GITHUB_MIRROR`（设为空字符串表示直连），否则并发探测候选镜像并自动包装 `curl` / `wget` / `git` 重写 GitHub 链接。候选列表与 `documentation/components/docs/github-download.tsx` 保持一致的 10 个镜像，网页顶栏「下载源」提供这 10 个镜像加「自动选择」「GitHub 直连」共 12 项；「自动选择」并发探测可用镜像后，每次刷新自动轮换到下一个可用镜像（全不通则回退直连），只作用于「下载预设」与「复制安装脚本」（复制时写入与顶栏一致的 `export GITHUB_MIRROR=...`）；「源码」按钮与「变更」链接始终保持 GitHub 原地址。

## 构建与部署

```bash
PAGES_BUILD=1 npm run build
node scripts/pages-postbuild.mjs
```

静态产物在 `out/`，部署在自定义域名 `https://eggs.pterodactyl.top` 的根路径（`public/CNAME` 写入域名，GitHub Pages 设置中也需要将该自定义域名指向本仓库）。默认中文界面，设置 `NEXT_PUBLIC_SITE_LOCALE=en` 可构建官方英文复刻版。

若要在本地用静态服务器预览，直接构建后用任意静态服务器提供 `out/` 即可：

```bash
PAGES_BUILD=1 npm run build
node scripts/pages-postbuild.mjs
python -m http.server 4173 -d out
# 打开 http://localhost:4173/
```

需要以子路径预览时，可设置 `PAGES_BASE_PATH=/eggs-website` 再构建。

推送 `main` 会自动同步数据、静态导出并部署到 GitHub Pages。

## 全自动化链路

三个 egg 仓库各有一个 `upstream-sync.yml`（每天 04:17 / 04:37 / 04:57 UTC，也可手动触发），把 `pterodactyl/<repo>` 的真实合并历史并入本仓库以保留每个预设自身的上游提交日志，随后恢复所有已存在的汉化文件，确保中文名称、README 与国内镜像不被覆盖；仅对新增文件调用本仓库的汉化、README 汉化、Docker 镜像与 GitHub 下载源脚本处理，并以组织密钥 `WEB_PAT` 推送回 `main`。完整链路：

```text
pterodactyl/{game,application,generic}-eggs
        │ upstream-sync.yml（每日定时，合并上游历史 → 恢复汉化 → 仅新增文件汉化/镜像）
        ▼
pterodactyl-china/{game,application,generic}-eggs
        │ websync.yml（push main → repository_dispatch eggs-sync，需 WEB_PAT）
        ▼
pterodactyl-china/eggs-website
        │ pages.yml（自动本地化/镜像 → sync 三仓 → 静态构建 → Pages）
        ▼
https://eggs.pterodactyl.top
```

`WEB_PAT` 需要是 `pterodactyl-china` 组织的 Fine-grained PAT，具备四个 egg 仓库及 `yolks` / `pterodactyl-yolks` 的 `Contents: Read and write` 权限；用默认 `GITHUB_TOKEN` 推送不会触发下游工作流。

## 预设 PR 合规机器人

三个 egg 仓库均通过 `egg-pr-bot.yml` 调用本仓库的 `.github/workflows/egg-pr-bot.yml`（`pull_request_target`，只执行本仓库的可信脚本，PR 文件仅作为数据读取）。规则与自动修复逻辑集中在 `scripts/egg-pr-bot.mjs`。

- **可自动修复并回推 PR 分支**：汉化 `name` / `description` / 变量文案与 README、替换国内 Docker 镜像、注入安装脚本 GitHub 镜像头、按字母顺序补入主 README 与分类 README 索引。中文/英文预设按文本内容识别；英文预设汉化时写入 `name_en` 保存英文原名以稳定 slug，直接提交中文的预设不新增 `name_en`，旧文件已有的字段保持不变。
- **无法自动修复，阻断合并并逐条给出建议**：JSON 语法错误、缺少必填字段、变量命名或重复、第三方/未收录镜像、`docker_images` 键被误写成镜像 URL、启动命令直接执行 `.sh`、高危安装命令、缺失同目录 README。
- 机器人会更新同一条 PR 评论，并把 `Egg PR compliance bot / compliance` 作为必选状态检查；在分支保护中勾选该检查即可阻止不规范 PR 合并。来自 Fork 且 `WEB_PAT` 无 Fork 写权限时，机器人只评论建议，不回推提交。

本地复现（不改动预设仓库）：

```bash
node scripts/egg-pr-bot.mjs --pr-dir <PR检出目录> --base-dir <基线检出目录> \
  --files changed.json --catalogs-dir .. --output report.json --comment-file comment.md
```
