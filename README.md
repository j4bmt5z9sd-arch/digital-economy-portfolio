# 瞿同学 · 个人主页

数字经济专业个人作品集静态站点，托管于 GitHub Pages。

- 线上地址：https://j4bmt5z9sd-arch.github.io/digital-economy-portfolio/
- 技术：纯手写 HTML / CSS / JavaScript，无框架、无外部 CDN 依赖
- 内容：关于、学习经历、能力、作品、档案库、成绩与荣誉、爱好、联系

## 目录结构

```
index.html      首页（语义化 HTML + 渐进增强脚本）
assets/         样式、交互脚本、图标、作品图（JPG + WebP）
archive/        档案库原始素材（看板、图表页、数据 CSV、政策简报、海报）
.nojekyll       关闭 Jekyll 处理，按原样发布静态文件
```

## 本地预览

```bash
python3 -m http.server 8000
# 浏览器打开 http://localhost:8000
```

## 说明

- 本仓库是纯静态版本，用于 GitHub Pages 公开访问；原项目中的 Node 后台管理（登录、留言、访问统计）不随静态站部署，页面在检测不到接口时会自动隐藏留言区并回退到静态文案。
- 页面中的作品配图与档案文件均来自本人课程作业与作品，仅作展示用途。
