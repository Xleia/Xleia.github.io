// 使用最小 DOM 模拟测试交互状态，避免为菜单引入额外测试依赖。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mountAvatarOrbit } from '../src/scripts/avatar-orbit.ts';

function fixture() {
  const doc = new EventTarget();
  const root = new EventTarget();
  const trigger = new EventTarget();
  const links = new EventTarget();
  const link = new EventTarget();
  const attrs = new Map();
  Object.assign(doc, { activeElement: null, querySelector: () => null });
  Object.assign(root, {
    ownerDocument: doc,
    dataset: {},
    querySelector: (selector) => (selector === '[data-orbit-toggle]' ? trigger : links),
    contains: (node) => [root, trigger, links, link].includes(node)
  });
  Object.assign(trigger, {
    disabled: true,
    setAttribute: (name, value) => attrs.set(name, value),
    focus: () => {
      doc.activeElement = trigger;
    }
  });
  Object.assign(links, { inert: false, contains: (node) => node === links || node === link });
  mountAvatarOrbit(root);

  function send(target, type, properties = {}) {
    const event = new Event(type, { cancelable: true });
    for (const [name, value] of Object.entries(properties)) {
      Object.defineProperty(event, name, { value });
    }
    target.dispatchEvent(event);
    return event;
  }

  function expectOpen(open) {
    assert.equal(root.dataset.orbitOpen, String(open));
    assert.equal(attrs.get('aria-expanded'), String(open));
    assert.equal(links.inert, !open);
  }
  return { doc, root, trigger, links, link, send, expectOpen };
}

test('默认收起，鼠标进入头像展开，离开整个菜单收起', () => {
  const { root, trigger, send, expectOpen } = fixture();
  assert.equal(trigger.disabled, false);
  expectOpen(false);
  send(trigger, 'pointerenter', { pointerType: 'mouse' });
  expectOpen(true);
  send(root, 'pointerleave', { pointerType: 'mouse' });
  expectOpen(false);
});

test('触屏不触发悬停；点击头像展开或收起，点击外部关闭', () => {
  const { doc, trigger, send, expectOpen } = fixture();
  send(trigger, 'pointerenter', { pointerType: 'touch' });
  expectOpen(false);
  send(trigger, 'click');
  expectOpen(true);
  send(trigger, 'click');
  expectOpen(false);
  send(trigger, 'click');
  send(doc, 'pointerdown');
  expectOpen(false);
});

test('键盘关闭时恢复头像焦点；焦点离开菜单后收起', () => {
  const { doc, root, trigger, link, send, expectOpen } = fixture();
  send(trigger, 'click');
  doc.activeElement = link;
  const escape = send(doc, 'keydown', { key: 'Escape' });
  assert(escape.defaultPrevented);
  assert.equal(doc.activeElement, trigger);
  expectOpen(false);
  send(trigger, 'click');
  send(root, 'focusout', { relatedTarget: null });
  expectOpen(false);
});

test('搜索弹窗打开时不抢占 Escape', () => {
  const { doc, trigger, send, expectOpen } = fixture();
  send(trigger, 'pointerenter', { pointerType: 'mouse' });
  doc.querySelector = () => ({ open: true });
  const escape = send(doc, 'keydown', { key: 'Escape' });
  assert(!escape.defaultPrevented);
  expectOpen(true);
});
