/** Cycle the actual words collection, pausing offscreen, in background and on request. */
export const WORD_INTERVAL = 6000;
export function mountWordRotation(root: HTMLElement) {
  const display = root.querySelector<HTMLElement>('[data-word-current]');
  const next = root.querySelector<HTMLButtonElement>('[data-word-next]');
  const pause = root.querySelector<HTMLButtonElement>('[data-word-pause]');
  const sentences = Array.from(root.querySelectorAll<HTMLElement>('[data-word-items] li')).map(item=>item.textContent ?? '').filter(Boolean);
  if (!display || !next || !pause || sentences.length < 2) return;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const controller = new AbortController();
  const signal = controller.signal;
  let index = 0;
  let paused = motion.matches;
  let hovered = false;
  let focused = false;
  let visible = typeof IntersectionObserver === 'undefined';
  let timer: ReturnType<typeof setInterval> | undefined;
  function advance() {
    index = (index + 1) % sentences.length;
    display!.textContent = sentences[index];
  }
  function sync() {
    if (timer !== undefined) clearInterval(timer);
    timer = undefined;
    if (!paused && !hovered && !focused && visible && !document.hidden) timer = setInterval(advance, WORD_INTERVAL);
  }
  function syncPause() {
    pause!.setAttribute('aria-pressed', String(paused));
    pause!.textContent = paused ? '播放' : '暂停';
    pause!.setAttribute('aria-label', paused ? '恢复自动轮播' : '暂停自动轮播');
    sync();
  }
  next.hidden = false;
  pause.hidden = false;
  next.addEventListener('click', () => { advance(); sync(); }, {signal});
  pause.addEventListener('click', () => { paused = !paused; syncPause(); }, {signal});
  root.addEventListener('mouseenter', () => { hovered = true; sync(); }, {signal});
  root.addEventListener('mouseleave', () => { hovered = false; sync(); }, {signal});
  root.addEventListener('focusin', () => { focused = true; sync(); }, {signal});
  root.addEventListener('focusout', event => {
    if (!(event.relatedTarget instanceof Node) || !root.contains(event.relatedTarget)) { focused = false; sync(); }
  }, {signal});
  motion.addEventListener('change', () => { if (motion.matches) { paused = true; syncPause(); } }, {signal});
  document.addEventListener('visibilitychange', sync, {signal});
  const observer = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(entries => {
    visible = entries.some(entry=>entry.isIntersecting);
    sync();
  }) : undefined;
  observer?.observe(root);
  syncPause();
  // Native navigation discards the document. On bfcache return, synchronize with visibility.
  window.addEventListener('pageshow', sync, {signal});
  window.addEventListener('pagehide', () => { if (timer !== undefined) clearInterval(timer); timer = undefined; }, {signal});
  return () => { controller.abort(); observer?.disconnect(); if (timer !== undefined) clearInterval(timer); };
}
