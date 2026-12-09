import { getPublishedArticles, getArticlePath, articleDate, getCategories, getTags, groupPath } from '../utils/blog';
import { archivePeriods, archivePath } from '../utils/archive';
import { PROJECTS, projectPath } from '../data/projects';
import { absoluteUrl, escapeXml, xmlResponse } from '../utils/discovery';

export async function GET() {
  const articles = await getPublishedArticles();
  const paths = new Map<string, string | undefined>();
  for (const path of ['/', '/blog/', '/archives/', '/categories/', '/tags/', '/about/', '/links/', '/projects/', '/lab/', '/studio/legacy/']) paths.set(path, undefined);
  for (const project of PROJECTS) paths.set(projectPath(project), undefined);
  for (const period of archivePeriods(articles)) paths.set(archivePath(period), undefined);
  for (const group of getCategories(articles)) paths.set(groupPath('categories', group.slug), undefined);
  for (const group of getTags(articles)) paths.set(groupPath('tags', group.slug), undefined);
  for (const article of articles) paths.set(getArticlePath(article), articleDate(article));
  // No fabricated modification dates: publication dates are omitted from lastmod.
  const entries = [...new Set([...paths.keys()].map(absoluteUrl))].sort().map(url => '<url><loc>' + escapeXml(url) + '</loc></url>');
  return xmlResponse('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + entries.join('\n') + '\n</urlset>');
}
