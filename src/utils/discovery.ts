import { SITE } from '../data/site';
import { getPublishedArticles, getArticlePath, getCategories, getTags, type Article } from './blog';
import { normalizeSearch } from './search';

export const absoluteUrl = (path: string) => new URL(path, SITE.url).href;

export function escapeXml(value: string): string {
  return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

export function xmlResponse(value: string): Response {
  return new Response('<?xml version="1.0" encoding="UTF-8"?>\n' + value + '\n', {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
}

export function articleSummary(article: Article): string {
  if (article.data.description) return article.data.description;
  return (article.body ?? '').replace(/<[^>]+>/g, ' ')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[#*_~`>|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 240)
    || article.data.title;
}

export async function getSearchRecords() {
  const articles = await getPublishedArticles();
  const categories = getCategories(articles);
  const tags = getTags(articles);
  return articles.map(article => {
    const path = getArticlePath(article);
    const groupNames = (groups: typeof categories) => groups.filter(group => group.paths.includes(path)).map(group => group.slug);
    return {
      path,
      title: article.data.title,
      text: normalizeSearch([article.data.title, article.data.category, ...groupNames(categories), ...groupNames(tags),
        article.data.description ?? '', article.body ?? ''].join(' ')),
    };
  });
}

export async function legacySearchResponse(): Promise<Response> {
  const records = await getSearchRecords();
  return xmlResponse('<search>' + records.map(record => {
    const path = escapeXml(new URL(record.path, SITE.url).pathname);
    return '<entry><title>' + escapeXml(record.title) + '</title><link href="' + path + '"/><url>' + path +
      '</url><content type="text">' + escapeXml(record.text) + '</content></entry>';
  }).join('\n') + '</search>');
}
