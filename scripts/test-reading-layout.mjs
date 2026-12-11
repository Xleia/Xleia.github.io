// 三栏阅读辅助回归：相关性排序、排除自身和重复路径、阅读进度边界。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { selectRelatedArticles } from '../src/utils/related-articles.ts';
import { readingFraction } from '../src/utils/reading-progress.ts';

function item(path, category, tags, categories = ['学习'], date = '2023-07-01') {
  return { path, title: path, date, category, tags, categories };
}

test('相关文章优先同标签、同技术主题，排除自身、重复及不相关内容', () => {
  const current = item('/current/', 'Spring & 微服务', ['springcloud']);
  const sharedTag = item('/tag/', '其他主题', ['springcloud'], ['其他']);
  const sameTopic = item('/topic/', 'Spring & 微服务', ['springboot']);
  const newerTopic = item('/newer/', 'Spring & 微服务', [], ['学习'], '2023-07-18');
  const broadCategory = item('/category/', 'Redis', [], ['学习'], '2024-01-01');
  const unrelated = item('/other/', '其他', [], ['生活']);
  assert.deepEqual(
    selectRelatedArticles(current, [
      current,
      unrelated,
      broadCategory,
      sameTopic,
      newerTopic,
      sharedTag,
      sameTopic
    ]).map((article) => article.path),
    ['/tag/', '/newer/', '/topic/', '/category/']
  );
  assert.deepEqual(selectRelatedArticles(current, [unrelated, current]), []);
  assert.equal(selectRelatedArticles(current, [sameTopic, sharedTag], 1)[0].path, '/tag/');
});

test('阅读进度随滚动变化且始终限制在 0 至 100%', () => {
  assert.equal(readingFraction(104, 2000, 80, 880), 0);
  assert.equal(readingFraction(-520, 2000, 80, 880), 0.5);
  assert.equal(readingFraction(-1120, 2000, 80, 880), 1);
  assert.equal(readingFraction(-3000, 2000, 80, 880), 1);
  assert.equal(readingFraction(100, 300, 80, 880), 0);
});
