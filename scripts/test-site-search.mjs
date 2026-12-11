// 搜索匹配和结果排序回归：不依赖浏览器或第三方服务。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isSearchRecord, searchArticles, searchSnippet } from '../src/utils/search.ts';

const bodyMatch = {
  path: '/2023/06/01/旧笔记/',
  title: '学习笔记',
  date: '2023-06-01',
  summary: '技术笔记摘要',
  text: '学习笔记 java 代码 spring ' + '其他内容 '.repeat(40) + 'jmeter 性能测试 专用标识'
};
const titleMatch = {
  path: '/2026/12/01/jmeter/',
  title: 'JMeter 性能测试',
  date: '2026-12-01',
  summary: '并发测试',
  text: 'jmeter 性能测试 java'
};

test('只接受站内文章索引记录', () => {
  assert(isSearchRecord(bodyMatch));
  assert(!isSearchRecord({ ...bodyMatch, path: '//example.com/evil' }));
  assert(!isSearchRecord({ ...bodyMatch, summary: undefined }));
  assert(!isSearchRecord(null));
});

test('匹配所有关键词，兼容中英文、大小写、全半角；标题优先', () => {
  const records = [bodyMatch, titleMatch];
  assert.deepEqual(searchArticles(records, 'ＪＭＥＴＥＲ 性能测试'), [titleMatch, bodyMatch]);
  assert.deepEqual(searchArticles(records, 'jmeter 专用标识'), [bodyMatch]);
  assert.deepEqual(searchArticles(records, 'jmeter 不存在'), []);
  assert.deepEqual(searchArticles(records, '  '), []);
});

test('正文命中时给出匹配位置附近的短片段', () => {
  const result = searchSnippet(bodyMatch, '专用标识');
  assert(result.includes('专用标识'));
  assert(result.length <= 152);
  assert.equal(searchSnippet(titleMatch, 'jmeter'), titleMatch.summary);
});

test('支持原 Gitee 两级文章路径，拒绝路径穿越和不合法地址', () => {
  const record = {
    path: '/2023/07/28/刷题/算法/',
    title: '刷题本',
    date: '2023-07-28',
    summary: '算法练习',
    text: '算法练习'
  };
  assert(isSearchRecord(record));
  assert(!isSearchRecord({ ...record, path: '/2023/07/28/../算法/' }));
  assert(!isSearchRecord({ ...record, path: '/2023/07/28/%2e%2e/算法/' }));
});
