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

/** 静态索引结构：正文用于检索，摘要和日期用于弹窗展示。 */
export interface SearchRecord {
  path: string;
  title: string;
  date: string;
  summary: string;
  text: string;
}

/** 校验来自静态 JSON 的数据，拒绝非本站文章链接及不完整记录。 */
export function isSearchRecord(value: unknown): value is SearchRecord {
  if (!value || typeof value !== 'object') return false;
  const record = value as Partial<SearchRecord>;
  return (
    typeof record.path === 'string' &&
    /^\/\d{4}\/\d{2}\/\d{2}\/(?:[^/\\?#%\u0000-\u001f]+\/)+$/.test(record.path) &&
    !record.path.split('/').some((part) => part === '.' || part === '..') &&
    typeof record.title === 'string' &&
    typeof record.date === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(record.date) &&
    typeof record.summary === 'string' &&
    typeof record.text === 'string'
  );
}

/** 全部关键词均匹配；标题命中优先，同等相关度保持原索引的发布日期顺序。 */
export function searchArticles(records: readonly SearchRecord[], query: string): SearchRecord[] {
  const normalized = normalizeSearch(query);
  if (!normalized) return [];
  const terms = [...new Set(normalized.split(' '))];
  return records
    .map((record, order) => {
      const title = normalizeSearch(record.title);
      const text = normalizeSearch(record.text);
      const matched = terms.every((term) => text.includes(term) || title.includes(term));
      const score =
        (title === normalized ? 100 : title.includes(normalized) ? 40 : 0) +
        terms.filter((term) => title.includes(term)).length * 5;
      return { record, order, matched, score };
    })
    .filter((item) => item.matched)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .map((item) => item.record);
}

/** 正文命中时展示匹配词附近的短片段；其余情况优先展示可读的文章摘要。 */
export function searchSnippet(record: SearchRecord, query: string): string {
  const terms = normalizeSearch(query).split(' ').filter(Boolean);
  const summary = normalizeSearch(record.summary);
  const title = normalizeSearch(record.title);
  if (terms.every((term) => summary.includes(term) || title.includes(term))) {
    return record.summary.length > 150 ? record.summary.slice(0, 150) + '…' : record.summary;
  }
  const source = normalizeSearch(record.text);
  const positions = terms
    .filter((term) => !title.includes(term) && !summary.includes(term))
    .map((term) => source.indexOf(term))
    .filter((position) => position >= 0);
  const position = positions.length ? Math.min(...positions) : 0;
  const start = Math.max(0, position - 45);
  const end = Math.min(source.length, start + 150);
  return (start > 0 ? '…' : '') + source.slice(start, end) + (end < source.length ? '…' : '');
}
