// 阅读体验增强：静态文章在禁用 JavaScript 时仍可阅读；此脚本补充目录、进度、复制和图片预览。
import { readingFraction } from '../utils/reading-progress';

const article = document.querySelector<HTMLElement>('[data-reading-article]');
const content = document.querySelector<HTMLElement>('[data-reading-content]');
const progress = document.querySelector<HTMLElement>('[data-reading-progress]');
const meter = document.querySelector<HTMLProgressElement>('[data-reading-meter]');
const percent = document.querySelector<HTMLElement>('[data-reading-percent]');
const stage = document.querySelector<HTMLElement>('[data-reading-stage]');
const details = document.querySelector<HTMLDetailsElement>('[data-toc-details]');
const toc = document.querySelector<HTMLElement>('[data-article-toc]');
const nav = toc?.querySelector('ol');
const compact = window.matchMedia('(max-width: 880px)');
if (details && compact.matches) details.open = false;
compact.addEventListener('change', (e) => {
  if (details) details.open = !e.matches;
});

if (article && content) {
  // 历史 Markdown 可能包含原生 HTML 标题，为缺少 ID 的标题生成不重复的锚点。
  const used = new Set<string>();
  const headings = Array.from(content.querySelectorAll<HTMLElement>('h1,h2,h3,h4'));
  for (const heading of headings) {
    if (!heading.id) {
      const base =
        (heading.textContent ?? '')
          .trim()
          .toLowerCase()
          .replace(/[^\p{L}\p{N}]+/gu, '-')
          .replace(/^-|-$/g, '') || 'section';
      let id = base,
        n = 2;
      while (document.getElementById(id) || used.has(id)) id = base + '-' + n++;
      heading.id = id;
    }
    used.add(heading.id);
  }
  // 根据实际渲染出的标题重建目录，兼容历史 HTML 标题。
  if (toc && headings.length) {
    const list = nav ?? document.createElement('ol');
    if (!nav) {
      toc.querySelector('.toc-empty')?.remove();
      toc.querySelector('nav')?.append(list);
    }
    list.replaceChildren();
    const baseDepth = Math.min(...headings.map((heading) => Number(heading.tagName.slice(1))));
    for (const heading of headings) {
      const item = document.createElement('li');
      item.style.setProperty('--toc-indent', String(Number(heading.tagName.slice(1)) - baseDepth));
      const link = document.createElement('a');
      link.href = '#' + encodeURIComponent(heading.id);
      link.textContent = heading.textContent?.trim() || heading.id;
      link.setAttribute('data-toc-link', '');
      item.append(link);
      list.append(item);
    }
  }

  const links = Array.from(toc?.querySelectorAll<HTMLAnchorElement>('[data-toc-link]') ?? []);
  const offsets = links.map((link) => {
    try {
      return document.getElementById(decodeURIComponent(link.hash.slice(1)));
    } catch {
      return null;
    }
  });
  let scheduled = false;
  // 按正文可视位置计算阅读进度，并高亮最近经过的章节。
  function syncReading() {
    scheduled = false;
    const top = document.querySelector('.site-header')?.getBoundingClientRect().bottom ?? 80;
    const rect = article!.getBoundingClientRect();
    const fraction = readingFraction(rect.top, rect.height, top, window.innerHeight);
    if (progress) progress.style.transform = 'scaleX(' + fraction + ')';
    // 左栏百分比与顶部细进度条共用同一次计算，避免两者显示不一致。
    const value = Math.round(fraction * 100);
    if (meter) meter.value = value;
    if (percent && percent.textContent !== String(value)) percent.textContent = String(value);
    const label = value === 0 ? '开始阅读' : value === 100 ? '阅读完成' : '阅读中';
    if (stage && stage.textContent !== label) stage.textContent = label;
    let active = -1;
    for (let i = 0; i < offsets.length; i++)
      if (offsets[i] && offsets[i]!.getBoundingClientRect().top <= top + 32) active = i;
    links.forEach((link, index) => {
      if (index === active) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  }
  // 使用 requestAnimationFrame 合并高频滚动和 resize 事件，避免重复计算布局。
  const schedule = () => {
    if (!scheduled) {
      scheduled = true;
      requestAnimationFrame(syncReading);
    }
  };
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule, { passive: true });
  window.addEventListener('load', schedule, { once: true });
  window.addEventListener('pageshow', schedule);
  // 图片懒加载、字体变化及代码增强可能改变正文高度，重新计算进度。
  const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : undefined;
  observer?.observe(article);
  schedule();
  toc?.addEventListener('click', (event) => {
    if (
      compact.matches &&
      event.target instanceof Element &&
      event.target.closest('[data-toc-link]') &&
      details
    )
      details.open = false;
  });

  // 为代码块生成语言标识和复制按钮，复制原始文本而非高亮 HTML。
  for (const pre of content.querySelectorAll<HTMLPreElement>('pre')) {
    if (pre.parentElement?.classList.contains('article-code-wrap')) continue;
    const code = pre.querySelector('code');
    const wrap = document.createElement('div');
    wrap.className = 'article-code-wrap';
    pre.before(wrap);
    const toolbar = document.createElement('div');
    toolbar.className = 'article-code-toolbar';
    const lang = document.createElement('span');
    const className = code?.className ?? '';
    const language =
      className.match(/(?:language|lang)-([\w+-]+)/)?.[1] ??
      pre.getAttribute('data-language') ??
      'CODE';
    lang.textContent = language.toUpperCase();
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.textContent = '复制代码';
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(code?.textContent ?? pre.textContent ?? '');
        copy.textContent = '已复制';
      } catch {
        copy.textContent = '复制失败，请手动选择';
      }
      window.setTimeout(() => {
        copy.textContent = '复制代码';
      }, 1800);
    });
    toolbar.append(lang, copy);
    wrap.append(toolbar, pre);
  }

  // 图片预览使用原生 dialog；不改变已有链接图片的点击行为。
  const dialog = document.querySelector<HTMLDialogElement>('[data-image-dialog]');
  const preview = dialog?.querySelector<HTMLImageElement>('[data-image-preview]');
  const caption = dialog?.querySelector<HTMLElement>('[data-image-caption]');
  if (dialog && preview && typeof dialog.showModal === 'function') {
    for (const img of content.querySelectorAll<HTMLImageElement>('img')) {
      img.loading = 'lazy';
      img.decoding = 'async';
      if (img.closest('a,button')) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'article-image-zoom';
      button.textContent = '放大图片 ↗';
      button.setAttribute('aria-label', '放大图片' + (img.alt ? '：' + img.alt : ''));
      img.after(button);
      button.addEventListener('click', () => {
        preview.src = img.currentSrc || img.src;
        preview.alt = img.alt;
        if (caption) caption.textContent = img.alt;
        dialog.showModal();
      });
    }
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener('close', () => {
      preview.removeAttribute('src');
    });
  }
}
