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

## 关于 GitHub Pages

仓库同时保留 GitHub Pages 静态托管（`main` 分支根目录）：Pages 只能提供静态文件，无法执行 `server.js`，因此后台登录、留言板、访问统计在 Pages 上不可用；完整功能请使用上面的 Node 托管地址。若已有 Node 托管，建议关闭 Pages 以免混用。

页面中的作品配图与档案文件均来自本人课程作业与作品，仅作展示用途。
