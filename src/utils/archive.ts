import { articleDate, type Article } from './blog';
export function archivePeriods(articles: readonly Article[]): string[] {
  return [...new Set(articles.flatMap(article => {
    const date = articleDate(article);
    return [date.slice(0,4), date.slice(0,7).replace('-', '/')];
  }))];
}
export const archivePath = (period: string) => '/archives/' + period + '/';
