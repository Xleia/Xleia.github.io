// 搜索匹配工具：浏览器、静态索引及 Node 回归测试共享该逻辑。
/** 统一全半角、大小写和空白字符，支持中英文混合搜索。 */
export function normalizeSearch(value: string): string {
  return value.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
}
/** 将输入拆成多个关键词，所有关键词均匹配才保留文章。 */
export function matchesSearch(text: string, query: string): boolean {
  const haystack = normalizeSearch(text);
  return normalizeSearch(query)
    .split(' ')
    .filter(Boolean)
    .every((term) => haystack.includes(term));
}
