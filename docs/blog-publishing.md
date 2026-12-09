# 博客发布与维护

## 文章模型

历史文章维持原始 front matter、正文、图片、URL 和分类标签映射。新文章必须有 title、pubDate、slug、category；tags 默认空，draft 和 historical 默认 false。新文章不需要 originalUrl 或 notionArchive。日期采用 YYYY-MM-DD，路径采用 UTC 日期。统一使用 src/utils/blog.ts 的文章查询和路径函数。历史文章不显示为草稿。

分类和标签使用单段 URL，支持中文；历史分类使用原映射，不以迁移后的展示 category 替代。新文章按 category、tags 自动分组。草稿仅从网站构建中排除，公开 GitHub 仓库中的源码仍可阅读。

## 回归验证

执行 npm ci、npm run check、npm run build、npm run verify、npm run test:blog。回归脚本使用独立临时目录，不提交测试文章，退出前删除临时产物；成功后重新构建正式产物。不要与正在运行的 dev/build 同时执行。

历史基准固定于 131ea141747c2c9d60bb28fdc208fd74ddb89732，保护 Markdown、原始图片目录及历史分类映射。确需修改历史文件时，单独审核并更新 manifest，不要绕过验证。新图片建议使用 public/img/posts/。

## 上线前

- 验证全部 CI 检查通过；本地预览桌面、移动端、深浅色。
- 检查旧站非文章 URL 兼容性（归档分页、友情链接等），此项仍需独立处理。
- 检查历史文章渲染、图片、分类与标签。
- 确认 main 与旧站备份，保留 gh-pages。
- 将默认分支设置为 main；GitHub Pages Source 切换为 GitHub Actions；确认部署环境分支策略。
- 在 Actions 手动运行 Deploy Astro to GitHub Pages，选择 main。
- 验证线上页面与历史文章；正式稳定后再评估 main push 自动部署。

回滚：恢复 Pages Source 为 gh-pages / root，保持该分支不被新构建覆盖。
