// 全站搜索：复用静态文章索引，不跳转页面，支持键盘、触屏和输入法。
import { isSearchRecord, searchArticles, searchSnippet, type SearchRecord } from '../utils/search';

export function mountSiteSearch(): void {
  const dialog = document.querySelector<HTMLDialogElement>('[data-site-search]');
  const input = dialog?.querySelector<HTMLInputElement>('[data-search-input]');
  const results = dialog?.querySelector<HTMLUListElement>('[data-search-results]');
  const status = dialog?.querySelector<HTMLElement>('[data-search-status]');
  const retry = dialog?.querySelector<HTMLButtonElement>('[data-search-retry]');
  if (!dialog || !input || !results || !status || !retry || typeof dialog.showModal !== 'function') {
    return;
  }

  const searchDialog = dialog;
  const searchInput = input;
  const searchResults = results;
  const searchStatus = status;
  const retryButton = retry;
  let records: SearchRecord[] | undefined;
  let loading: Promise<SearchRecord[]> | undefined;
  let revision = 0;
  let previousFocus: HTMLElement | null = null;

  // 只在首次输入时下载索引；同一页面重复打开弹窗不重新请求。
  function loadRecords(): Promise<SearchRecord[]> {
    if (records) return Promise.resolve(records);
    if (!loading) {
      loading = fetch('/search-index.json', { credentials: 'same-origin' })
        .then((response) => {
          if (!response.ok) throw new Error('Search index unavailable');
          return response.json() as Promise<unknown>;
        })
        .then((value) => {
          if (!Array.isArray(value) || !value.every(isSearchRecord)) {
            throw new Error('Invalid search index');
          }
          records = value;
          return value;
        })
        .finally(() => {
          loading = undefined;
        });
    }
    return loading;
  }

  // 结果使用原生链接和 textContent，既支持正常打开/复制链接，也避免插入正文中的 HTML。
  function renderResults(matches: SearchRecord[], query: string): void {
    const fragment = document.createDocumentFragment();
    for (const record of matches) {
      const item = document.createElement('li');
      item.className = 'search-result';
      const link = document.createElement('a');
      link.className = 'search-result-link';
      link.href = record.path;
      const title = document.createElement('span');
      title.className = 'search-result-title';
      title.textContent = record.title;
      const date = document.createElement('time');
      date.className = 'search-result-date';
      date.dateTime = record.date;
      date.textContent = record.date;
      const summary = document.createElement('span');
      summary.className = 'search-result-summary';
      summary.textContent = searchSnippet(record, query);
      link.append(title, date, summary);
      item.append(link);
      fragment.append(item);
    }
    searchResults.replaceChildren(fragment);
    searchStatus.textContent = matches.length ? '找到 ' + matches.length + ' 篇文章' : '未找到匹配文章，请尝试其他关键词。';
  }

  // 使用请求序号避免较早的异步搜索覆盖较新的关键词或关闭后的弹窗。
  async function runSearch(): Promise<void> {
    const current = ++revision;
    const query = searchInput.value.trim();
    searchResults.replaceChildren();
    retryButton.hidden = true;
    searchResults.removeAttribute('aria-busy');
    if (!query) {
      searchStatus.textContent = '输入关键词，搜索全部已发布文章。';
      return;
    }
    if (!records) {
      searchStatus.textContent = '正在加载全文索引…';
      searchResults.setAttribute('aria-busy', 'true');
    }
    try {
      const index = await loadRecords();
      if (current !== revision || !searchDialog.open) return;
      renderResults(searchArticles(index, query), query);
    } catch {
      if (current !== revision || !searchDialog.open) return;
      searchStatus.textContent = '搜索索引加载失败，请重试。';
      retryButton.hidden = false;
    } finally {
      if (current === revision) searchResults.removeAttribute('aria-busy');
    }
  }

  function openSearch(trigger?: HTMLElement): void {
    if (searchDialog.open) {
      searchInput.focus();
      return;
    }
    previousFocus = trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    searchDialog.showModal();
    document.documentElement.classList.add('search-dialog-open');
    searchInput.focus();
    void runSearch();
  }

  // 旧版搜索锚点仍能打开弹窗，但不再渲染原归档页搜索控件。
  function openLegacyHash(): void {
    if (location.hash !== '#blog-search') return;
    history.replaceState(history.state, '', location.pathname + location.search);
    openSearch(document.querySelector<HTMLElement>('[data-search-open]') ?? undefined);
  }

  for (const trigger of document.querySelectorAll<HTMLElement>('[data-search-open]')) {
    trigger.addEventListener('click', () => openSearch(trigger));
  }
  dialog.querySelector('[data-search-close]')?.addEventListener('click', () => dialog.close());
  retryButton.addEventListener('click', () => {
    searchInput.focus();
    void runSearch();
  });
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => {
    revision++;
    document.documentElement.classList.remove('search-dialog-open');
    previousFocus?.focus();
    previousFocus = null;
  });
  searchInput.addEventListener('input', (event) => {
    if (!(event as InputEvent).isComposing) void runSearch();
  });
  searchInput.addEventListener('compositionend', () => void runSearch());
  window.addEventListener('hashchange', openLegacyHash);
  openLegacyHash();

  // Ctrl/Command + K 在任意普通博客页面打开；原生 dialog 负责 Esc 和 Tab 焦点限制。
  document.addEventListener('keydown', (event) => {
    if (event.isComposing || event.keyCode === 229) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !event.altKey) {
      event.preventDefault();
      openSearch();
    }
  });

  // 上下键在输入框和结果链接之间选择；在输入框按 Enter 打开首条结果。
  dialog.addEventListener('keydown', (event) => {
    if (event.isComposing || event.keyCode === 229) return;
    const links = [...searchResults.querySelectorAll<HTMLAnchorElement>('a')];
    const active = document.activeElement;
    if (!links.length) return;
    if (active === searchInput) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        links[event.key === 'ArrowDown' ? 0 : links.length - 1].focus();
      } else if (event.key === 'Enter') {
        event.preventDefault();
        links[0].click();
      }
      return;
    }
    const index = links.findIndex((link) => link === active);
    if (index < 0 || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;
    event.preventDefault();
    const next = index + (event.key === 'ArrowDown' ? 1 : -1);
    if (next < 0 || next >= links.length) searchInput.focus();
    else links[next].focus();
  });
}
