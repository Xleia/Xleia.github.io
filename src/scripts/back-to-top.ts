// 返回顶部：只在页面确实可滚动且离开首屏后显示悬浮按钮。
export function shouldShowBackToTop(
  viewportHeight: number,
  documentHeight: number,
  scrollTop: number
): boolean {
  if (viewportHeight <= 0 || !Number.isFinite(documentHeight) || !Number.isFinite(scrollTop)) {
    return false;
  }
  const scrollRange = documentHeight - viewportHeight;
  // 忽略不超过 1px 的布局舍入误差；长页滚动一屏显示，短长页在滚动范围过半时显示。
  if (scrollRange <= 1) return false;
  const threshold = Math.min(viewportHeight, scrollRange / 2);
  return scrollTop >= threshold;
}

export function mountBackToTop(button: HTMLButtonElement): () => void {
  const doc = button.ownerDocument;
  const view = doc.defaultView;
  if (!view) return () => {};

  const controller = new AbortController();
  const { signal } = controller;
  const motion = view.matchMedia('(prefers-reduced-motion: reduce)');
  let frame: number | undefined;

  function sync() {
    frame = undefined;
    const root = doc.scrollingElement ?? doc.documentElement;
    const visible = shouldShowBackToTop(
      doc.documentElement.clientHeight,
      root.scrollHeight,
      root.scrollTop
    );

    // 隐藏正在聚焦的按钮时，将焦点交回正文，避免键盘用户丢失焦点。
    if (!visible && !button.hidden && doc.activeElement === button) {
      const main = doc.getElementById('main-content');
      if (main) {
        main.setAttribute('tabindex', '-1');
        main.focus({ preventScroll: true });
      }
    }
    if (button.hidden === visible) button.hidden = !visible;
  }

  // 滚动和尺寸变化合并到下一动画帧，避免高频事件反复读取布局。
  function schedule() {
    if (frame === undefined) frame = view!.requestAnimationFrame(sync);
  }

  view.addEventListener('scroll', schedule, { passive: true, signal });
  view.addEventListener('resize', schedule, { passive: true, signal });
  view.addEventListener('pageshow', schedule, { signal });
  view.addEventListener('load', schedule, { signal });

  // 字体、图片及异步内容可能改变整页高度，使用 ResizeObserver 重新判断。
  const observer =
    typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : undefined;
  observer?.observe(doc.documentElement);
  observer?.observe(doc.body);

  button.addEventListener(
    'click',
    () => {
      view.scrollTo({ top: 0, behavior: motion.matches ? 'instant' : 'smooth' });
    },
    { signal }
  );

  sync();
  return () => {
    controller.abort();
    observer?.disconnect();
    if (frame !== undefined) view.cancelAnimationFrame(frame);
    button.hidden = true;
  };
}
