// 阅读进度表示正文的滚动位置，不是访客统计或实际阅读完成证明。
export function readingFraction(
  articleTop: number,
  articleHeight: number,
  headerBottom: number,
  viewportHeight: number
): number {
  const visibleHeight = Math.max(1, viewportHeight - headerBottom);
  const distance = Math.max(1, articleHeight - visibleHeight);
  return Math.min(1, Math.max(0, (headerBottom - articleTop) / distance));
}
