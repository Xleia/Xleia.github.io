# 博客发布与维护

## 文章模型

历史文章维持原始 front matter、正文、图片、URL 和分类标签映射。新文章必须有 title、pubDate、slug、category；tags 默认空，draft 和 historical 默认 false。新文章不需要 originalUrl 或 notionArchive。日期采用 YYYY-MM-DD，路径采用 UTC 日期。统一使用 src/utils/blog.ts 的文章查询和路径函数。历史文章不显示为草稿。

分类和标签使用单段 URL，支持中文；历史分类使用原映射，不以迁移后的展示 category 替代。新文章按 category、tags 自动分组。草稿仅从网站构建中排除，公开 GitHub 仓库中的源码仍可阅读。

## 搜索与 SEO

- 全文索引由 /search-index.json 在构建时生成，浏览器首次搜索时加载；支持标题、正文 Markdown（含代码）、分类及标签的多关键词匹配。使用全站搜索弹窗，加载失败时显示重试按钮。
- /sitemap.xml 列出所有可索引的 canonical 页面；排除重定向、404、noindex 技术预览与草稿。
- /rss.xml 提供公开文章摘要及永久 URL，/robots.txt 声明 Sitemap。
- /local-search.xml 与 /xml/local-search.xml 提供兼容旧搜索入口的纯文本 XML；不是历史 HTML 搜索文件的逐字节复制。
- 旧分页用静态 HTML meta refresh（并提供普通链接）合并到完整列表。年度/月度归档按发布日期自动生成，友情链接恢复旧版三个资源。
- CI 对生成页面、搜索索引、RSS、Sitemap、旧 XML URL 集合进行一致性检查。

## 回归验证

执行 npm ci、npm run check、npm run build、npm run verify、npm run test:blog。回归脚本使用独立临时目录，不提交测试文章，退出前删除临时产物；成功后重新构建正式产物。不要与正在运行的 dev/build 同时执行。

历史基准固定于 131ea141747c2c9d60bb28fdc208fd74ddb89732，保护 Markdown、原始图片目录及历史分类映射。确需修改历史文件时，单独审核并更新 manifest，不要绕过验证。新图片建议使用 public/img/posts/。

## 上线前

- 验证全部 CI 检查通过；本地预览桌面、移动端、深浅色。
- 核对旧站 URL 兼容：CI 校验 47 个旧 HTML 路径；人工检查旧分页跳转、年度/月度归档及友情链接。
- 检查历史文章渲染、图片、分类与标签。
- 确认 main 与旧站备份，保留 gh-pages。
- 将默认分支设置为 main；GitHub Pages Source 切换为 GitHub Actions；确认部署环境分支策略。
- 在 Actions 手动运行 Deploy Astro to GitHub Pages，选择 main。
- 验证线上页面与历史文章；正式稳定后再评估 main push 自动部署。

回滚：恢复 Pages Source 为 gh-pages / root，保持该分支不被新构建覆盖。

## 导航与随笔

文章与归档合并为 /archives/，仅保留年月时间轴。全文搜索改为顶部全站弹窗（支持 Ctrl/Command+K、上下键、Enter、Esc），旧 #blog-search 锚点仍可打开弹窗。/blog/ 和历史分页作为兼容跳转，独立文章 URL、分类与标签路径不变。顶部导航中的“随笔”沿用 /words/；维护 src/data/words.ts 即可同步更新随笔页与首页轮播。首页只保留个人展示单屏。随笔采用打字机循环，完整句子停留 7 秒；点击文字暂停/继续，后台或不可见时停止，减少动态效果偏好时静态展示。项目、实验室、原版工作室收纳在关于页头像环形菜单中；鼠标悬停或点击头像展开，触屏及键盘可点击操作。原独立页面地址及第三方许可文件保持不变。

## 个人介绍维护

关于页的介绍正文使用 `src/content/about.md`。直接编辑 Markdown 即可更新段落、标题、图片等内容，无需修改 Astro 模板。该文件不在 `src/content/blog/` 文章集合中，不计入文章数量、归档、RSS 或全文搜索。站点签名与 GitHub 地址继续由 `src/data/site.ts` 维护，项目等入口仍通过头像环形菜单访问。

## 字体维护

全站普通博客页面采用方案 B：IBM Plex Sans（英文）、Noto Sans SC（中文）、JetBrains Mono（时钟和代码）。Fontsource 依赖固定为 5.3.0，执行 `npm ci` 安装。字体由公共布局本地打包；保留原站名字体。统一字体变量在 `src/styles/tokens.css`，每个字体的 OFL 许可原文保留在 `public/licenses/`。

## Gitee 历史归档（2023 年）

从 Notion 的「博客文章归档」补充 16 篇 Gitee 文章，旧 GitHub 19 篇保持原样。新增文件位于 `src/content/blog/gitee-2023/`，原日期、永久链接、来源及 Notion 分类保留；`legacyCategories` 保存旧站分类（按现站平面分类展示），`tags` 保存旧站标签。原文无分类的 Maven 镜像文章使用 Notion 技术分类。图片存放在 `public/img/gitee-2023/mdImg/`，与旧站受保护的图片目录隔离。新增独立 `scripts/gitee-import-manifest.json` 校验正文及图片 Git Blob SHA；包含 16 篇文章、237 个独立图片文件与 238 处引用。原 GitHub 基准文件不修改。文章原地址支持多级 slug；重复的 SpringCloud 第一篇使用旧地址跳转。Notion 引用及 HTML 行内代码转换为标准 Markdown；历史技术内容不更新。完整保真以 Notion 可读正文及此前离线 Gitee 图片备份为准，不声称还原初始 Markdown 字节。
