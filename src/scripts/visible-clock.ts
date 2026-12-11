// 移植自 Stalux src/scripts/visible-clock.ts（MIT），上游提交 9714fa94e44651fc2a70b9454e745b20cf818fb4.
// Copyright (c) 2025-2026 王兴家 (Xingwangzhe). See licenses/stalux-MIT.txt.
/** 仅当时钟元素与当前页面都可见时刷新时间，避免无效后台定时器。 */
export function observeVisibleClock(element: Element, update: () => void): () => void {
    const controller = new AbortController();
    let visible = typeof IntersectionObserver === 'undefined';
    let timer: ReturnType<typeof setInterval> | undefined;
    // 先停止旧计时器，再根据页面可见性决定是否立即更新及定期刷新。
    const sync = () => {
        if (timer !== undefined) clearInterval(timer);
        timer = undefined;
        if (!visible || document.hidden) return;
        update();
        timer = setInterval(update, 1_000);
    };
    const observer = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver((entries) => {
        visible = entries.some((entry) => entry.isIntersecting);
        sync();
    }) : undefined;
    observer?.observe(element);
    if (!observer) sync();
    document.addEventListener("visibilitychange", sync, { signal: controller.signal });
    return () => {
        controller.abort();
        observer?.disconnect();
        if (timer !== undefined) clearInterval(timer);
    };
}
