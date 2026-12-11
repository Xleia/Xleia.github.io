import assert from 'node:assert/strict';
import { test } from 'node:test';
import { observeVisibleClock } from '../src/scripts/visible-clock.ts';

test('clock pauses offscreen and hidden, resumes immediately, and disposes', () => {
  const previous = {
    document: globalThis.document,
    IntersectionObserver: globalThis.IntersectionObserver,
    setInterval: globalThis.setInterval,
    clearInterval: globalThis.clearInterval
  };
  const doc = Object.assign(new EventTarget(), { hidden: false });
  let notify;
  let disconnected = false;
  let nextId = 0;
  const timers = new Map();
  let updates = 0;
  try {
    globalThis.document = doc;
    globalThis.IntersectionObserver = class {
      constructor(callback) {
        notify = callback;
      }
      observe() {}
      disconnect() {
        disconnected = true;
      }
    };
    globalThis.setInterval = (callback) => {
      const id = ++nextId;
      timers.set(id, callback);
      return id;
    };
    globalThis.clearInterval = (id) => {
      timers.delete(id);
    };
    const dispose = observeVisibleClock({}, () => {
      updates++;
    });
    assert.equal(updates, 0);
    assert.equal(timers.size, 0);
    notify([{ isIntersecting: true }]);
    assert.equal(updates, 1);
    assert.equal(timers.size, 1);
    for (const tick of timers.values()) tick();
    assert.equal(updates, 2);
    doc.hidden = true;
    doc.dispatchEvent(new Event('visibilitychange'));
    assert.equal(timers.size, 0);
    doc.hidden = false;
    doc.dispatchEvent(new Event('visibilitychange'));
    assert.equal(updates, 3);
    assert.equal(timers.size, 1);
    notify([{ isIntersecting: false }]);
    assert.equal(timers.size, 0);
    dispose();
    assert.equal(disconnected, true);
    doc.dispatchEvent(new Event('visibilitychange'));
    assert.equal(updates, 3);
    assert.equal(timers.size, 0);
    globalThis.IntersectionObserver = undefined;
    const fallback = observeVisibleClock({}, () => {
      updates++;
    });
    assert.equal(updates, 4);
    assert.equal(timers.size, 1);
    fallback();
    assert.equal(timers.size, 0);
  } finally {
    Object.assign(globalThis, previous);
  }
});
