# 代码风格和中文注释规范

- 自有 Astro、TypeScript、JavaScript、CSS、JSON、YAML 源码使用统一格式：2 空格缩进、单引号（适用语言）、分号、LF、100 字符行宽。
- 核心模块使用中文注释说明职责、输入输出、关键算法、兼容性约束和异常处理原因；不逐行重复代码。
- 历史 Markdown、历史分类映射与基准清单、锁文件、静态素材、第三方许可、依赖及构建产物排除在格式化范围外，避免破坏历史文件 SHA 校验。
- 使用固定 Prettier 3.6.2 及 prettier-plugin-astro 0.14.1；临时工具目录与业务依赖隔离，不修改 package-lock.json。
- 格式化后运行 npm run check、npm run build、npm run verify、npm run test:blog。
