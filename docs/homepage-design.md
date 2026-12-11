# 首页：单屏个人博客

> 原双屏方案已替换为单屏。视觉规范见 [Court Minimal](court-minimal-design.md)。

- 首页只保留站名、个人头像、随想、简短介绍、实时日期与时钟、GitHub/RSS、文章入口及精简页脚。
- 站名字体保持 Georgia、Noto Serif SC、Noto Serif CJK SC、Songti SC、SimSun、serif 的原有字体栈；全站其他字体暂不变更。
- 头像与关于页统一使用 /img/me.jpg，点击进入关于页，不显示昵称。
- 随想从 src/data/words.ts 读取；移除可见的“随想、下一句、暂停”操作栏，改为逐字输入（85ms/字）、停留 3.2 秒、逐字删除（35ms/字）、循环。点击句子本身可暂停和继续，减少动态效果偏好时显示静态句子。后台、不可见时停止计时。单句打完后静止。
- 正常桌面高度以单屏展示为目标，短屏、移动端、文字放大或长句时允许自然滚动，避免裁切内容。删除最新文章及向下滚动按钮，完整文章仍从 /archives/ 浏览。
- 保留原有导航、搜索、主题记忆及篮球线稿背景。日期与时钟使用浏览器本地时间。
- 不修改历史文章、发布机制、RSS/Sitemap、生产 Pages 设置。

验证：npm run check / npm run build / npm run verify / npm run test:blog。浏览器验收重点为 1440×900、1280×720、390×844、长句、主题切换与后台暂停。静态 CI 不代替实际视觉验收。

## 上游实现与许可

- 源码基准：[Stalux newMain 9714fa9](https://github.com/xingwangzhe/stalux/tree/9714fa94e44651fc2a70b9454e745b20cf818fb4)。
- 参考上游首页、导航、页脚等布局；使用自有篮球主题 SVG。src/scripts/visible-clock.ts 移植自上游 MIT 实现，保留许可证及版权声明。
