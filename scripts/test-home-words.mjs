// 打字机序列测试：逐字输入、停留、删除、循环以及 Unicode 字符完整性。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createWordFrames,
  TYPE_INTERVAL,
  ERASE_INTERVAL,
  HOLD_INTERVAL,
  NEXT_INTERVAL
} from '../src/scripts/home-words.ts';

test('多句依次输入、停留、删除并循环', () => {
  const frames = createWordFrames(['篮球', '代码']);
  const next = () => frames.next().value;
  assert.deepEqual(next(), { text: '', fullText: '篮球', delay: TYPE_INTERVAL });
  assert.deepEqual(next(), { text: '篮', fullText: '篮球', delay: TYPE_INTERVAL });
  assert.deepEqual(next(), { text: '篮球', fullText: '篮球', delay: HOLD_INTERVAL });
  assert.deepEqual(next(), { text: '篮', fullText: '篮球', delay: ERASE_INTERVAL });
  assert.deepEqual(next(), { text: '', fullText: '篮球', delay: NEXT_INTERVAL });
  assert.equal(next().fullText, '代码');
  assert.equal(next().text, '代');
  assert.equal(next().text, '代码');
  assert.equal(next().text, '代');
  assert.equal(next().text, '');
  assert.equal(next().fullText, '篮球');
});

test('单句完成后静止，组合字符不会被拆开', () => {
  const frames = createWordFrames(['🏀👩‍💻']);
  assert.equal(frames.next().value.text, '');
  assert.equal(frames.next().value.text, '🏀');
  assert.deepEqual(frames.next().value, {
    text: '🏀👩‍💻',
    fullText: '🏀👩‍💻',
    delay: null
  });
  assert.equal(frames.next().done, true);
  assert.equal(createWordFrames(['', '  ']).next().done, true);
});

test('首页随笔采用较舒缓的输入、停留及删除节奏', () => {
  assert(TYPE_INTERVAL >= 140);
  assert(ERASE_INTERVAL >= 75);
  assert(HOLD_INTERVAL >= 7000);
  assert(NEXT_INTERVAL >= 500);
});
