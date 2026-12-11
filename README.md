# Xleia Personal Site

个人博客：Astro + React + TypeScript，静态构建。

## 本地开发

使用 .nvmrc 指定的 Node.js 版本及 npm。

```sh
npm ci
npm run check
npm run build
npm run verify
npm run test:blog
npm run dev
```

## 文章发布

在 src/content/blog 下新增 Markdown 文件，例如：

```markdown
---
title: "JMeter 性能测试实践"
pubDate: "2026-12-09"
slug: "jmeter-guide"
category: "性能测试"
tags: ["JMeter", "Java"]
description: "性能测试实践记录"
draft: false
---

正文。
```

新文章使用 /YYYY/MM/DD/slug/，slug 使用小写 ASCII 字母、数字及连字符。分类、标签由文章自动生成；历史分类关系保留。draft: true 不生成页面或列表链接。注意：仓库公开，草稿源码并不保密。历史文章不得直接修改，确需纠错时应独立审核并更新历史基准。发布日期使用 YYYY-MM-DD。

## 验证

- verify:legacy：验证历史文件 Git Blob SHA 和原始文章 URL。
- verify:site：验证生成页面、站内链接、canonical 和 Studio 资源。
- test:blog：创建临时发布文章与草稿，测试全文搜索、年度/月度归档、分类标签、RSS/Sitemap、草稿隔离等，清理后重新构建并验证。
- verify:site 同时校验 47 个旧 HTML 路径及搜索、RSS、Sitemap 输出。
- PR 与 main push 执行验证，不发布。

## 博客功能

全部文章：/archives/（/blog/ 保留兼容跳转）；全文搜索：任意普通页面的顶部搜索按钮（Ctrl/Command + K）；RSS：/rss.xml；Sitemap：/sitemap.xml。保留旧文章 URL、归档、分类和标签；旧分页跳转至完整列表。所有发现索引仅包含已发布文章。

## 部署与回滚

生产旧站仍由 gh-pages 分支发布。main 为 Astro 源码。backup/hexo-2026-11-17 保留旧站快照。

deploy.yml 初始仅 workflow_dispatch，且只允许 main 构建。上线前完成浏览器验收和旧路径兼容检查；将默认分支改为 main（以便手动触发工作流），确认 GitHub Pages Source 为 GitHub Actions、github-pages environment 允许 main，再运行部署。不要在验收前切换设置。部署稳定后可另行增加 main push 触发。

回滚：Settings → Pages → Deploy from a branch，选择 gh-pages / (root)。保持旧站分支及备份不变。

详细流程见 docs/blog-publishing.md。

## 字体与主题

普通博客采用方案 B：IBM Plex Sans + Noto Sans SC，代码与时钟使用 JetBrains Mono。三个字体由固定版本 Fontsource 依赖提供，不使用外部 CDN；OFL 许可保留在 `public/licenses/`。首页站名保持原有字体。
