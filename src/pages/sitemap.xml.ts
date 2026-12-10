import { getPublishedArticles, getArticlePath, getCategories, getTags, groupPath } from '../utils/blog';
import { archivePeriods, archivePath } from '../utils/archive';
import { PROJECTS, projectPath } from '../data/projects';
import { absoluteUrl, escapeXml, xmlResponse } from '../utils/discovery';

export async function GET() {
  const articles = await getPublishedArticles();
  const paths = new Set<string>();
  for (const path of ['/', '/blog/', '/archives/', '/categories/', '/tags/', '/about/', '/words/', '/links/', '/projects/', '/lab/', '/studio/legacy/']) paths.add(path);
  for (const project of PROJECTS) paths.add(projectPath(project));
  for (const period of archivePeriods(articles)) paths.add(archivePath(period));
  for (const group of getCategories(articles)) paths.add(groupPath('categories', group.slug));
  for (const group of getTags(articles)) paths.add(groupPath('tags', group.slug));
  for (const article of articles) paths.add(getArticlePath(article));
  // No fabricated modification dates: publication dates are omitted from lastmod.
  const entries = [...new Set([...paths].map(absoluteUrl))].sort().map(url => '<url><loc>' + escapeXml(url) + '</loc></url>');
  return xmlResponse('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + entries.join('\n') + '\n</urlset>');
}
