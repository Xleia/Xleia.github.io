// 随笔打字机：逐字出现、完整停留、逐字删除，然后循环显示下一句。
// 统一配置动画节奏：输入及删除更舒缓，完整句子保留足够阅读时间。
export const TYPE_INTERVAL = 145;
export const ERASE_INTERVAL = 80;
export const HOLD_INTERVAL = 7000;
export const NEXT_INTERVAL = 500;

export interface WordFrame {
  text: string;
  fullText: string;
  delay: number | null;
}

// 按用户看到的字符切分，避免拆开 emoji、组合字符和中文字符。
function splitCharacters(text: string): string[] {
  if (typeof Intl.Segmenter !== 'undefined') {
    const segmenter = new Intl.Segmenter('zh-CN', { granularity: 'grapheme' });
    return Array.from(segmenter.segment(text), (part) => part.segment);
  }
  return Array.from(text);
}

/** 生成器只保存当前动画进度，不为长句子一次性创建全部动画帧。 */
export function* createWordFrames(sentences: readonly string[]): Generator<WordFrame> {
  const words = sentences.filter((sentence) => sentence.trim());
  if (!words.length) return;

  for (let index = 0; ; index = (index + 1) % words.length) {
    const fullText = words[index];
    const characters = splitCharacters(fullText);
    yield { text: '', fullText, delay: TYPE_INTERVAL };

    for (let count = 1; count <= characters.length; count++) {
      const complete = count === characters.length;
      yield {
        text: characters.slice(0, count).join(''),
        fullText,
        delay: complete ? (words.length === 1 ? null : HOLD_INTERVAL) : TYPE_INTERVAL
      };
    }

    // 只有一句时打字结束后静止，不反复删除同一句。
    if (words.length === 1) return;

    for (let count = characters.length - 1; count >= 0; count--) {
      yield {
        text: characters.slice(0, count).join(''),
        fullText,
        delay: count === 0 ? NEXT_INTERVAL : ERASE_INTERVAL
      };
    }
  }
}

export function mountWordRotation(root: HTMLElement) {
  const display = root.querySelector<HTMLElement>('[data-word-current]');
  const toggle = root.querySelector<HTMLButtonElement>('[data-word-toggle]');
  const sentences = Array.from(root.querySelectorAll<HTMLElement>('[data-word-items] li'))
    .map((item) => item.textContent ?? '')
    .filter((text) => text.trim());
  if (!display || !toggle || !sentences.length) return;

  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const controller = new AbortController();
  const signal = controller.signal;
  let frames = createWordFrames(sentences);
  let frame: WordFrame | undefined;
  let userPaused = false;
  let visible = typeof IntersectionObserver === 'undefined';
  let pageActive = true;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function stopTimer() {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  }

  // 只在切换整句话或暂停状态时更新无障碍标签，避免读屏器逐字重复播报。
  function refreshControl() {
    if (!toggle) return;
    const sentence = frame?.fullText ?? sentences[0];
    const action = userPaused ? '继续轮播' : '暂停轮播';
    const disabled = motion.matches || frame?.delay === null;
    toggle.disabled = disabled;
    toggle.setAttribute('aria-pressed', String(userPaused));
    toggle.setAttribute('aria-label', disabled ? sentence : sentence + '；' + action);
    toggle.title = disabled ? '' : '点击' + action;
  }

  function advance() {
    const next = frames.next();
    if (next.done || !display) return;
    frame = next.value;
    display.textContent = frame.text;
    refreshControl();
  }

  // 后台、不可见区域和用户主动暂停时停止计时；恢复后沿用当前动画进度。
  function sync() {
    stopTimer();
    if (motion.matches) {
      if (display) display.textContent = frame?.fullText ?? sentences[0];
      root.dataset.wordAnimating = 'false';
      refreshControl();
      return;
    }

    const running = pageActive && visible && !document.hidden && !userPaused;
    if (running && !frame) advance();
    const delay = frame?.delay;
    root.dataset.wordAnimating = String(running && delay != null);
    refreshControl();
    if (!running || delay == null) return;

    timer = setTimeout(() => {
      advance();
      sync();
    }, delay);
  }

  // 不增加可见按钮：点击随笔文字本身即可暂停/继续，键盘可正常激活按钮。
  toggle.addEventListener(
    'click',
    () => {
      if (motion.matches || frame?.delay === null) return;
      userPaused = !userPaused;
      sync();
    },
    { signal }
  );
  motion.addEventListener(
    'change',
    () => {
      frames = createWordFrames(sentences);
      frame = undefined;
      userPaused = false;
      if (display) display.textContent = sentences[0];
      sync();
    },
    { signal }
  );
  document.addEventListener('visibilitychange', sync, { signal });
  const observer =
    typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver((entries) => {
          visible = entries.some((entry) => entry.isIntersecting);
          sync();
        })
      : undefined;
  observer?.observe(root);

  window.addEventListener(
    'pageshow',
    () => {
      pageActive = true;
      sync();
    },
    { signal }
  );
  window.addEventListener(
    'pagehide',
    () => {
      pageActive = false;
      sync();
    },
    { signal }
  );
  sync();

  return () => {
    controller.abort();
    observer?.disconnect();
    stopTimer();
    root.dataset.wordAnimating = 'false';
  };
}
