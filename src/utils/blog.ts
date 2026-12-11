// 文章公共服务：所有页面、搜索及订阅共用同一套发布过滤、路径生成和分类标签规则。
import { getCollection, type CollectionEntry } from 'astro:content';
import { LEGACY_CATEGORIES, LEGACY_TAGS, type LegacyGroup } from '../data/legacyTaxonomy';

export type Article = CollectionEntry<'blog'>;

/** 使用 UTC 日期，保证本地与 CI 在不同时区构建时生成一致的 URL。 */
export function articleDate(article: Article): string {
  return article.data.pubDate.toISOString().slice(0, 10);
}

/** 历史文章沿用永久链接，新文章按年月日和 slug 生成路径。 */
export function getArticlePath(article: Article): string {
  if (article.data.historical && article.data.legacyPath) return article.data.legacyPath;
  if (!article.data.slug) throw new Error('Missing slug: ' + article.id);
  return '/' + articleDate(article).replaceAll('-', '/') + '/' + article.data.slug + '/';
}

/** 先检查所有文章的路径冲突，再排除草稿并按发布日期倒序排列。 */
export async function getPublishedArticles(): Promise<Article[]> {
  const articles = await getCollection('blog');
  const paths = new Set<string>();
  for (const article of articles) {
    const path = getArticlePath(article);
    if (paths.has(path)) throw new Error('Duplicate article URL: ' + path);
    paths.add(path);
  }
  return articles
    .filter((article) => !article.data.draft)
    .sort(
      (a, b) => b.data.pubDate.getTime() - a.data.pubDate.getTime() || a.id.localeCompare(b.id)
    );
}

/** 合并历史分类映射和新文章的分类标签，使用 Set 防止重复归类。 */
function groups(
  articles: readonly Article[],
  historical: readonly LegacyGroup[],
  kind: 'category' | 'tags'
): LegacyGroup[] {
  const published = new Map(articles.map((article) => [getArticlePath(article), article]));
  const byName = new Map<string, Set<string>>();
  const add = (name: string, path: string) => {
    if (!byName.has(name)) byName.set(name, new Set());
    byName.get(name)!.add(path);
  };
  // 即使历史文章展示的主题名称不同，也必须以原始分类映射为准。
  for (const group of historical) {
    for (const path of group.paths) if (published.has(path)) add(group.slug, path);
  }
  for (const article of articles) {
    // 旧 GitHub 19 篇文章仍由原始映射决定；新归档的 Gitee 文章使用独立元数据。
    if (article.data.historical && article.data.legacyCategories === undefined) continue;
    const names =
      kind === 'category'
        ? article.data.legacyCategories ?? [article.data.category]
        : article.data.tags;
    for (const name of names) add(name, getArticlePath(article));
  }
  return [...byName].map(([slug, paths]) => ({
    slug,
    paths: articles.map(getArticlePath).filter((path) => paths.has(path))
  }));
}

export const getCategories = (articles: readonly Article[]) =>
  groups(articles, LEGACY_CATEGORIES, 'category');
export const getTags = (articles: readonly Article[]) => groups(articles, LEGACY_TAGS, 'tags');
// 对中文等非 ASCII 分类名进行 URL 编码，保持路径合法。
export const groupPath = (kind: 'categories' | 'tags', slug: string) =>
  '/' + kind + '/' + encodeURIComponent(slug) + '/';
