// 静态发现能力：为文章摘要、全文搜索、RSS 与旧版 XML 搜索提供通用数据和编码方法。
import { SITE } from '../data/site';
import { getPublishedArticles, getArticlePath, getCategories, getTags, articleDate, type Article } from './blog';
import { normalizeSearch, type SearchRecord } from './search';

export const absoluteUrl = (path: string) => new URL(path, SITE.url).href;

/** 清理 XML 不允许的控制字符，并转义标记字符，避免生成无效的订阅文件。 */
export function escapeXml(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function xmlResponse(value: string): Response {
  return new Response('<?xml version="1.0" encoding="UTF-8"?>\n' + value + '\n', {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' }
  });
}

/** 优先使用人工填写的摘要，否则从正文中提取简短的纯文本预览。 */
export function articleSummary(article: Article): string {
  if (article.data.description) return article.data.description;
  return (
    (article.body ?? '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/[#*_~`>|]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 240) || article.data.title
  );
}

/** 仅索引已发布文章，收集标题、正文、分类、标签和摘要，并统一字符格式。 */
export async function getSearchRecords(): Promise<SearchRecord[]> {
  const articles = await getPublishedArticles();
  const categories = getCategories(articles);
  const tags = getTags(articles);
  return articles.map((article) => {
    const path = getArticlePath(article);
    const groupNames = (groups: typeof categories) =>
      groups.filter((group) => group.paths.includes(path)).map((group) => group.slug);
    return {
      path,
      title: article.data.title,
      date: articleDate(article),
      summary: articleSummary(article),
      text: normalizeSearch(
        [
          article.data.title,
          article.data.category,
          ...groupNames(categories),
          ...groupNames(tags),
          article.data.description ?? '',
          article.body ?? ''
        ].join(' ')
      )
    };
  });
}

/** 兼容旧博客的 XML 搜索路径，使用现有搜索数据而非旧版静态副本。 */
export async function legacySearchResponse(): Promise<Response> {
  const records = await getSearchRecords();
  return xmlResponse(
    '<search>' +
      records
        .map((record) => {
          const path = escapeXml(new URL(record.path, SITE.url).pathname);
          return (
            '<entry><title>' +
            escapeXml(record.title) +
            '</title><link href="' +
            path +
            '"/><url>' +
            path +
            '</url><content type="text">' +
            escapeXml(record.text) +
            '</content></entry>'
          );
        })
        .join('\n') +
      '</search>'
  );
}
