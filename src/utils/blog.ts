import { getCollection, type CollectionEntry } from 'astro:content';
import { LEGACY_CATEGORIES, LEGACY_TAGS, type LegacyGroup } from '../data/legacyTaxonomy';

export type Article = CollectionEntry<'blog'>;

export function articleDate(article: Article): string {
  return article.data.pubDate.toISOString().slice(0, 10);
}

export function getArticlePath(article: Article): string {
  if (article.data.historical && article.data.legacyPath) return article.data.legacyPath;
  if (!article.data.slug) throw new Error('Missing slug: ' + article.id);
  return '/' + articleDate(article).replaceAll('-', '/') + '/' + article.data.slug + '/';
}

export async function getPublishedArticles(): Promise<Article[]> {
  const articles = await getCollection('blog');
  const paths = new Set<string>();
  for (const article of articles) {
    const path = getArticlePath(article);
    if (paths.has(path)) throw new Error('Duplicate article URL: ' + path);
    paths.add(path);
  }
  return articles.filter(article => !article.data.draft)
    .sort((a, b) => b.data.pubDate.getTime() - a.data.pubDate.getTime() || a.id.localeCompare(b.id));
}

function groups(articles: readonly Article[], historical: readonly LegacyGroup[], kind: 'category' | 'tags'): LegacyGroup[] {
  const published = new Map(articles.map(article => [getArticlePath(article), article]));
  const byName = new Map<string, Set<string>>();
  const add = (name: string, path: string) => {
    if (!byName.has(name)) byName.set(name, new Set());
    byName.get(name)!.add(path);
  };
  // Historical taxonomy is authoritative even when the migrated category label differs.
  for (const group of historical) {
    for (const path of group.paths) if (published.has(path)) add(group.slug, path);
  }
  for (const article of articles) {
    if (article.data.historical) continue;
    const names = kind === 'category' ? [article.data.category] : article.data.tags;
    for (const name of names) add(name, getArticlePath(article));
  }
  return [...byName].map(([slug, paths]) => ({
    slug,
    paths: articles.map(getArticlePath).filter(path => paths.has(path)),
  }));
}

export const getCategories = (articles: readonly Article[]) => groups(articles, LEGACY_CATEGORIES, 'category');
export const getTags = (articles: readonly Article[]) => groups(articles, LEGACY_TAGS, 'tags');
export const groupPath = (kind: 'categories' | 'tags', slug: string) => '/' + kind + '/' + encodeURIComponent(slug) + '/';
