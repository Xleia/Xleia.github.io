// Shared by the browser, static search index and Node regression tests.
export function normalizeSearch(value: string): string {
  return value.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
}
export function matchesSearch(text: string, query: string): boolean {
  const haystack = normalizeSearch(text);
  return normalizeSearch(query).split(' ').filter(Boolean).every(term => haystack.includes(term));
}
