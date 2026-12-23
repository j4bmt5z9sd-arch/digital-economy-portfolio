# 瞿同学 · 个人主页

数字经济专业个人作品集（完整版：静态站点 + 零依赖 Node 后端）。

- 技术：纯手写 HTML / CSS / JavaScript + Node 内置模块（无第三方依赖）
- 内容：关于、学习经历、能力、作品、档案库、成绩与荣誉、爱好、联系
- 后台：`/admin/` 登录后可改内容、审核留言、看访问统计、改密码

## 目录结构

```
index.html      首页（语义化 HTML + 渐进增强脚本）
admin/          后台管理页面（登录、内容编辑、留言审核、统计）
assets/         样式、交互脚本、图标、作品图（JPG + WebP）
archive/        档案库原始素材（看板、图表页、数据 CSV、政策简报、海报）
data/           初始数据：content.json（站点文案）、messages.json、stats.json
server.js       Node 后端（静态文件 + /api/*，零依赖）
render.yaml     Render 一键部署配置（Blueprint）
```

## 本地运行

需要 Node.js 18+：

```bash
# 可选：指定管理员口令，不指定会随机生成并打印在终端
ADMIN_PASSWORD=你的口令 node server.js
# 打开 http://localhost:8787 ，后台在 http://localhost:8787/admin/
```

## 部署（Render，免费）

仓库里已带 `render.yaml`，登录 Render 后用 Blueprint 导入即可：

1. 打开 https://dashboard.render.com/blueprint/new?repo=https://github.com/j4bmt5z9sd-arch/digital-economy-portfolio
2. 用 GitHub 登录并授权访问本仓库
3. 填写环境变量 `ADMIN_PASSWORD`（管理员口令，自己定），点 **Apply**
4. 部署完成后得到 `https://digital-economy-portfolio.onrender.com`

说明：

- Render 免费实例闲置一段时间会休眠，首次访问需等待几十秒唤醒；
- 免费实例的文件系统是临时的：部署期间在后台改的内容、留言、统计写入当前实例，**重新部署或实例重启后恢复为仓库 `data/` 里的初始值**。如需长期保存，可改用带持久磁盘的方案或定期导出；
- 运行时会生成 `data/auth.json`、`data/secret.key`、`data/admin-password.txt`，这些文件已在 `.gitignore` 中排除，不会提交。

## 关于 GitHub Pages（无需服务器的后台）

GitHub Pages 不能运行 `server.js`，但后台页面 `admin/` 会自动识别环境：

- **有 Node 后端**（本地 / Render 等）：用管理员口令登录，走 `/api/*`；
- **纯静态托管**（GitHub Pages）：自动进入「GitHub 模式」——登录框直接粘贴 GitHub Token，后台通过 GitHub API 把修改提交到仓库的 `data/content.json`，Pages 约 1 分钟后自动更新；前台 `assets/hydrate.js` 读取同一份 `data/content.json` 覆盖静态文案。

GitHub 模式使用方式：

1. 打开 https://github.com/settings/tokens/new?scopes=repo&description=digital-economy-portfolio-admin 创建 Token（勾选 `repo`）；或创建细粒度 Token，仅授权本仓库的 `Contents: Read and write`。
2. 打开 `https://j4bmt5z9sd-arch.github.io/digital-economy-portfolio/admin/`，粘贴 Token 进入。
3. 修改站点信息 / 作品 / 荣誉与联系后点「保存」，即产生一次 GitHub 提交；Token 只保存在当前浏览器的 localStorage，可随时点「退出」清除。

说明：纯静态模式下，访客留言与访问计数无法写入服务器，前台会自动隐藏留言区；如需留言板与统计，请使用 Node 后端部署。

页面中的作品配图与档案文件均来自本人课程作业与作品，仅作展示用途。
