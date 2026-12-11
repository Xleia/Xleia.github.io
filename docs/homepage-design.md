# 首页：双屏个人博客

> 当前视觉规范已更新为篮球极简主题，见 [Court Minimal](court-minimal-design.md)。以下为双屏结构的历史设计说明。

参考用户提供的两屏截图及 Stalux newMain 源码，保留原创开发主题线稿。

- 首页仍为一个 URL；首屏显示站名、头像、Xleia、原有签名、本地日期/时钟、GitHub/RSS 和所有文章入口。
- 第二屏展示最新四篇已发布文章、归档入口及公共页脚，不再显示项目卡片、分类侧栏、标签云或社区入口。完整分类、标签、项目、实验室继续通过导航访问。
- 桌面及正常手机高度以两屏为目标；使用 svh 及正常文档流，短屏、文字放大或长标题时允许自然滚动，避免截断。
- 延续柔和深蓝灰与暖金色，保留浅色模式及用户主题记忆。固定背景图层使用原创篮球 SVG，不请求外部资源。日期/时钟使用访问者浏览器的本地时间，无位置请求；不可见或后台时停止刷新。
- 参照 Stalux 的居中图标导航、滚动后玻璃背景、38rem 最新文章区及页脚返回顶部。移动端保留可键盘操作的菜单。
- 不改历史文章、发布机制、全文搜索、RSS/Sitemap、部署配置或生产 Pages 设置。

验证：npm run check / npm run build / npm run verify / npm run test:blog。
浏览器验收：1440×900、1280×720、390×844、短屏和文字放大；首屏可完整显示个人信息，向下看到最新文章与页脚；导航、两种主题、时钟、锚点正常。静态 CI 不代替浏览器视觉验收。

## 上游实现与许可

- 源码基准：[Stalux newMain 9714fa9](https://github.com/xingwangzhe/stalux/tree/9714fa94e44651fc2a70b9454e745b20cf818fb4)。
- 参考 HomeLayout.astro、styles/rules/common.ts、styles/shortcuts.ts、styles/base.css、navs.astro、author.astro、footer.astro 和 BackToTop.astro；适配本项目现有 Astro 页面与路由。
- src/scripts/visible-clock.ts 从上游 MIT 实现移植，增加无 IntersectionObserver 时的兼容处理。许可全文见 licenses/stalux-MIT.txt。
- 上游背景 README 指向 NeuroNexul/telegram-patterns，未独立核实背景素材授权，故不复制其背景图、字体、头像、博客内容或其他站点资料。不引入 Stalux 整体主题包、额外 npm 依赖、Swup、Orama、天气、统计与第三方服务。

首页签名区域与 /words/ 共用 WORDS 数据源；默认 6 秒轮播，可手动暂停和切换。第二屏的全部文章链接统一指向 /archives/。
