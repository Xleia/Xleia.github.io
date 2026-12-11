// 头像菜单的交互：鼠标悬停展开，触屏或键盘点击切换，隐藏时不占用键盘焦点。
export function mountAvatarOrbit(root: HTMLElement): void {
  const trigger = root.querySelector<HTMLButtonElement>('[data-orbit-toggle]');
  const links = root.querySelector<HTMLElement>('[data-orbit-links]');
  if (!trigger || !links) return;

  const doc = root.ownerDocument;
  let hovering = false;
  let pinned = false;
  let focusedLink = false;

  // 只要鼠标仍在菜单范围内、用户主动打开或正在操作链接，就保持展开。
  const isOpen = () => hovering || pinned || focusedLink;
  const sync = () => {
    const open = isOpen();
    root.dataset.orbitOpen = String(open);
    trigger.setAttribute('aria-expanded', String(open));
    links.inert = !open;
  };
  const close = () => {
    hovering = false;
    pinned = false;
    focusedLink = false;
    sync();
  };

  // 只有真正的鼠标悬停触发展开；触屏通过点击控制，避免残留 hover 状态。
  trigger.addEventListener('pointerenter', (event) => {
    if (event.pointerType !== 'mouse') return;
    hovering = true;
    sync();
  });
  // 从头像移向任何环绕入口时仍处于同一容器，只有离开整个区域才收起。
  root.addEventListener('pointerleave', (event) => {
    if (event.pointerType !== 'mouse') return;
    hovering = false;
    sync();
  });
  trigger.addEventListener('click', () => {
    if (isOpen()) {
      close();
    } else {
      pinned = true;
      sync();
    }
  });

  root.addEventListener('focusin', (event) => {
    focusedLink = links.contains(event.target as Node);
    sync();
  });
  root.addEventListener('focusout', (event) => {
    if (!root.contains(event.relatedTarget as Node | null)) {
      pinned = false;
      focusedLink = false;
      sync();
    }
  });
  doc.addEventListener('pointerdown', (event) => {
    if (!root.contains(event.target as Node)) close();
  });
  doc.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !isOpen() || doc.querySelector('dialog[open]')) return;
    // 键盘用户关闭菜单后回到头像；不抢占其他区域的焦点或搜索弹窗的 Escape 操作。
    if (root.contains(doc.activeElement)) {
      event.preventDefault();
      trigger.focus();
    }
    close();
  });

  // 无 JavaScript 时三个链接保持可见；脚本初始化后才启用可展开菜单。
  trigger.disabled = false;
  root.dataset.orbitReady = '';
  sync();
}
