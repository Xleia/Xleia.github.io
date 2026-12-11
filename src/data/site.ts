// 站点基础配置：集中维护站名、主题签名、个人链接、主导航及关于页的次级功能入口。
export const SITE = {
  name: 'xleiaの个人博客',
  brand: 'H的学习小破站',
  tagline: 'Today’s Task : stay up all night',
  taglineZh: '今日任务：熬夜',
  themeMotto: '用代码、文字与篮球，记录成长的每一个回合。',
  description: 'Xleia 的个人博客，记录开发笔记、学习过程和个人项目。',
  url: 'https://xleia.github.io',
  github: 'https://github.com/Xleia',
} as const;

export const NAV_ITEMS = [
  { label: '首页', href: '/' },
  { label: '文章', href: '/archives/' },
  { label: '分类', href: '/categories/' },
  { label: '标签', href: '/tags/' },
  { label: '随想', href: '/words/' },
  { label: '关于', href: '/about/' },
] as const;
export const ABOUT_ITEMS = [
  { label: '项目', href: '/projects/' },
  { label: '实验室', href: '/lab/' },
  { label: '原版工作室', href: '/studio/legacy/' },
] as const;
