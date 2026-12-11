// 写作足迹统计：根据真实文章发布日期绘制最近有文章发布的年份热力图，不代表 GitHub 贡献量。
import { articleDate, type Article } from './blog';

const DAY_MS = 86400000;
export interface ActivityDay {
  date: string;
  count: number;
  outside: boolean;
}
export function publicationActivity(articles: readonly Article[]) {
  const dates = articles.map(articleDate);
  const year = dates.length
    ? Math.max(...dates.map((date) => Number(date.slice(0, 4))))
    : new Date().getUTCFullYear();
  // 按 UTC 日历累计每天发布篇数，草稿已由调用方过滤。
  const counts = new Map<string, number>();
  for (const date of dates)
    if (date.startsWith(String(year) + '-')) counts.set(date, (counts.get(date) ?? 0) + 1);
  const first = new Date(Date.UTC(year, 0, 1));
  const last = new Date(Date.UTC(year, 11, 31));
  // 补齐首尾不完整周，让热力图始终按七行排列。
  const start = first.getTime() - first.getUTCDay() * DAY_MS;
  const end = last.getTime() + (6 - last.getUTCDay()) * DAY_MS;
  const days: ActivityDay[] = [];
  for (let tick = start; tick <= end; tick += DAY_MS) {
    const date = new Date(tick).toISOString().slice(0, 10);
    const outside = !date.startsWith(String(year) + '-');
    days.push({ date, count: outside ? 0 : (counts.get(date) ?? 0), outside });
  }
  return {
    year,
    days,
    total: [...counts.values()].reduce((sum, n) => sum + n, 0),
    activeDays: counts.size,
    max: Math.max(1, ...counts.values())
  };
}
