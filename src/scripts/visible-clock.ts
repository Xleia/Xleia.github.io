// Adapted from Stalux src/scripts/visible-clock.ts (MIT), upstream 9714fa94e44651fc2a70b9454e745b20cf818fb4.
// Copyright (c) 2025-2026 王兴家 (Xingwangzhe). See licenses/stalux-MIT.txt.
/** Run a wall-clock update only while its element and document are visible. */
export function observeVisibleClock(element: Element, update: () => void): () => void {
    const controller = new AbortController();
    let visible = typeof IntersectionObserver === 'undefined';
    let timer: ReturnType<typeof setInterval> | undefined;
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
