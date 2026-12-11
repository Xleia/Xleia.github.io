// 相关文章按真实标签和分类的关联度排序，不随机展示无关内容。
export interface RelatedArticle {
  path: string;
  title: string;
  date: string;
  category: string;
  categories: readonly string[];
  tags: readonly string[];
}

/** 标签命中优先，同技术主题其次，再考虑历史分类；同等关联度按日期倒序。 */
export function selectRelatedArticles<T extends RelatedArticle>(
  current: RelatedArticle,
  articles: readonly T[],
  limit = 4
): T[] {
  const tags = new Set(current.tags);
  const categories = new Set(current.categories);
  const seen = new Set([current.path]);
  const candidates = [];

  for (const article of articles) {
    // 调用方使用已发布文章集合；额外排除自身及重复路径。
    if (seen.has(article.path)) continue;
    seen.add(article.path);
    const tagMatches = new Set(article.tags.filter((tag) => tags.has(tag))).size;
    const sameTopic = Number(Boolean(current.category) && article.category === current.category);
    const categoryMatches = new Set(
      article.categories.filter((category) => categories.has(category))
    ).size;
    if (!tagMatches && !sameTopic && !categoryMatches) continue;
    candidates.push({ article, tagMatches, sameTopic, categoryMatches });
  }

  return candidates
    .sort(
      (a, b) =>
        b.tagMatches - a.tagMatches ||
        b.sameTopic - a.sameTopic ||
        b.categoryMatches - a.categoryMatches ||
        b.article.date.localeCompare(a.article.date) ||
        a.article.path.localeCompare(b.article.path)
    )
    .slice(0, Math.max(0, Math.floor(limit)))
    .map(({ article }) => article);
}
