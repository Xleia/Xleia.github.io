// 回归验证：单屏隐藏、长页阈值、动态高度变化及点击返回顶部。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shouldShowBackToTop, mountBackToTop } from '../src/scripts/back-to-top.ts';

test('单屏及 1px 舍入误差始终隐藏', () => {
  assert.equal(shouldShowBackToTop(800, 800, 0), false);
  assert.equal(shouldShowBackToTop(800, 801, 1), false);
  assert.equal(shouldShowBackToTop(800, 780, 0), false);
});

test('长页面滚动一屏显示，回到顶部隐藏', () => {
  assert.equal(shouldShowBackToTop(800, 3500, 0), false);
  assert.equal(shouldShowBackToTop(800, 3500, 799), false);
  assert.equal(shouldShowBackToTop(800, 3500, 800), true);
  assert.equal(shouldShowBackToTop(800, 3500, 1000), true);
  assert.equal(shouldShowBackToTop(800, 3500, 0), false);
});

test('不足一屏的可滚动距离也能显示按钮', () => {
  assert.equal(shouldShowBackToTop(800, 1000, 99), false);
  assert.equal(shouldShowBackToTop(800, 1000, 100), true);
});

test('尺寸改变后重新判断，点击平滑滚动并遵循减少动画偏好', () => {
  const root = { clientHeight: 800, scrollHeight: 800, scrollTop: 0 };
  const callbacks = new Map();
  const view = new EventTarget();
  const motion = { matches: false };
  const calls = [];
  let nextFrame = 0;
  Object.assign(view, {
    matchMedia: () => motion,
    requestAnimationFrame: (callback) => {
      const id = ++nextFrame;
      callbacks.set(id, callback);
      return id;
    },
    cancelAnimationFrame: (id) => callbacks.delete(id),
    scrollTo: (options) => calls.push(options)
  });
  const button = Object.assign(new EventTarget(), {
    hidden: true,
    ownerDocument: {
      defaultView: view,
      documentElement: root,
      scrollingElement: root,
      body: {},
      activeElement: null
    }
  });
  const dispose = mountBackToTop(button);
  function fire(event) {
    view.dispatchEvent(new Event(event));
    for (const [id, callback] of [...callbacks]) {
      callbacks.delete(id);
      callback();
    }
  }
  assert.equal(button.hidden, true);
  root.scrollHeight = 3200;
  root.scrollTop = 900;
  fire('scroll');
  assert.equal(button.hidden, false);
  button.dispatchEvent(new Event('click'));
  assert.deepEqual(calls.at(-1), { top: 0, behavior: 'smooth' });
  motion.matches = true;
  button.dispatchEvent(new Event('click'));
  assert.deepEqual(calls.at(-1), { top: 0, behavior: 'instant' });
  root.scrollTop = 0;
  fire('scroll');
  assert.equal(button.hidden, true);
  root.scrollTop = 900;
  fire('scroll');
  assert.equal(button.hidden, false);
  root.scrollTop = 0;
  root.scrollHeight = 800;
  fire('resize');
  assert.equal(button.hidden, true);
  dispose();
  root.scrollHeight = 3200;
  root.scrollTop = 1200;
  fire('scroll');
  assert.equal(button.hidden, true);
});
