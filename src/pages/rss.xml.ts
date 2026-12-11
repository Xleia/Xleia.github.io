// RSS 静态端点：订阅内容仅来自已发布文章，使用永久 URL 和真实发布日期生成订阅条目。
import { getPublishedArticles, getArticlePath } from '../utils/blog';
import { SITE } from '../data/site';
import { absoluteUrl, articleSummary, escapeXml, xmlResponse } from '../utils/discovery';

export async function GET() {
  const articles = await getPublishedArticles();
  const items = articles.map((article) => {
    const url = escapeXml(absoluteUrl(getArticlePath(article)));
    return (
      '<item><title>' +
      escapeXml(article.data.title) +
      '</title><link>' +
      url +
      '</link><guid isPermaLink="true">' +
      url +
      '</guid><pubDate>' +
      article.data.pubDate.toUTCString() +
      '</pubDate><description>' +
      escapeXml(articleSummary(article)) +
      '</description></item>'
    );
  });
  return xmlResponse(
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>' +
      escapeXml(SITE.name) +
      '</title><link>' +
      absoluteUrl('/') +
      '</link><description>' +
      escapeXml(SITE.description) +
      '</description><language>zh-CN</language><atom:link href="' +
      absoluteUrl('/rss.xml') +
      '" rel="self" type="application/rss+xml"/>' +
      items.join('\n') +
      '</channel></rss>'
  );
}
