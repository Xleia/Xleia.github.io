// 完整发布回归：创建临时新文章和草稿，验证发布、搜索、归档、标签、SEO、随笔与头像菜单，最后清理测试产物。
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { matchesSearch, searchArticles, isSearchRecord } from '../src/utils/search.ts';
const dir = 'src/content/blog/__p0_regression';
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
function run(...args) {
  const result = spawnSync(npm, args, { stdio: 'inherit', shell: process.platform === 'win32' });
  assert.equal(result.status, 0, args.join(' ') + ' failed');
}
// 先执行客户端逻辑专项测试，覆盖时钟、搜索、头像菜单、首页打字机及返回顶部。
const clientTest = spawnSync(
  process.execPath,
  [
    '--test',
    'scripts/test-visible-clock.mjs',
    'scripts/test-site-search.mjs',
    'scripts/test-avatar-orbit.mjs',
    'scripts/test-home-words.mjs',
    'scripts/test-back-to-top.mjs',
    'scripts/test-reading-layout.mjs'
  ],
  { stdio: 'inherit' }
);
assert.equal(clientTest.status, 0, 'Client interaction test failed');
if (existsSync(dir)) throw new Error('Regression fixture directory already exists: ' + dir);
mkdirSync(dir);
try {
  // 测试文章覆盖已有标签、新中文标签及跨年份归档；保留 P0RegressionTag。
  writeFileSync(
    dir + '/published.md',
    '---\ntitle: "P0 regression article"\npubDate: "2027-01-02"\nslug: "p0-regression-published"\ncategory: "P0Regression"\ntags: ["P0RegressionTag", "git", "测试标签"]\n---\n\nRegression content. P1BodyOnlyNeedle 全文搜索专用标识。\n'
  );
  writeFileSync(
    dir + '/draft.md',
    '---\ntitle: "P0 regression draft"\npubDate: "2027-01-02"\nslug: "p0-regression-draft"\ncategory: "P0DraftOnly"\ntags: ["P0DraftOnlyTag"]\ndraft: true\n---\n\nDraft content. P1DraftOnlyNeedle 不应进入发布产物。\n'
  );
  run('run', 'check');
  run('run', 'build');
  run('run', 'verify');
  const url = '/2027/01/02/p0-regression-published/';
  assert(existsSync('dist' + url + 'index.html'));
  const detail = readFileSync('dist' + url + 'index.html', 'utf8');
  const left = detail.match(/<aside\b[^>]*data-article-left[^>]*>[\s\S]*?<\/aside>/)?.[0] ?? '';
  const right = detail.match(/<aside\b[^>]*data-article-right[^>]*>[\s\S]*?<\/aside>/)?.[0] ?? '';
  assert(left.includes('data-reading-meter') && left.includes('data-related-articles'), 'Missing reading sidebar');
  assert(!left.includes(url) && !left.includes('p0-regression-draft'), 'Related articles include self or draft');
  assert(!/文章操作|复制文章链接|<img\b/.test(left), 'Removed article operations or avatar rendered');
  assert(right.includes('data-article-clock') && right.includes('data-article-toc'), 'Missing right sidebar');
  assert(right.includes('/categories/P0Regression/') && right.includes('/tags/P0RegressionTag/'), 'Missing sidebar taxonomy links');
  assert(detail.includes('data-article-summary'), 'Missing article summary');

  for (const page of [
    'archives/index.html',
    'categories/P0Regression/index.html',
    'tags/P0RegressionTag/index.html',
    'tags/git/index.html',
    'tags/测试标签/index.html',
    'archives/2027/index.html',
    'archives/2027/01/index.html'
  ]) {
    assert(readFileSync('dist/' + page, 'utf8').includes(url), 'Missing article link: ' + page);
  }
  for (const path of [
    '2027/01/02/p0-regression-draft/index.html',
    'categories/P0DraftOnly/index.html',
    'tags/P0DraftOnlyTag/index.html'
  ]) {
    assert(!existsSync('dist/' + path), 'Draft leaked: ' + path);
  }
  for (const page of [
    'index.html',
    'archives/index.html',
    'categories/index.html',
    'tags/index.html',
    'studio/legacy/index.html',
    'about/index.html',
    'words/index.html',
    'archives/2027/index.html',
    'archives/2027/01/index.html'
  ]) {
    assert(
      !readFileSync('dist/' + page, 'utf8').includes('p0-regression-draft'),
      'Draft leaked in ' + page
    );
  }

  // 检查静态搜索索引及 XML/RSS/Sitemap，确保草稿未泄漏。
  const records = JSON.parse(readFileSync('dist/search-index.json', 'utf8'));
  const record = records.find((entry) => entry.path === url);
  assert(record, 'Published article missing from index');
  assert(records.every(isSearchRecord), 'Invalid search result display metadata');
  assert(searchArticles(records, 'P1BodyOnlyNeedle 全文搜索专用标识').some((item) => item.path === url), 'Global search missed body-only article');
  assert(!matchesSearch(record.title, 'P1BodyOnlyNeedle'), 'Body-only keyword is in title');
  assert(
    matchesSearch(record.text, 'P1BodyOnlyNeedle 全文搜索专用标识'),
    'Full-text multi-keyword search failed'
  );
  assert(
    matchesSearch(record.text, 'Ｐ１ＢＯＤＹＯＮＬＹＮＥＥＤＬＥ'),
    'Width/case normalization failed'
  );
  assert(
    !matchesSearch(record.text, 'P1BodyOnlyNeedle missing-word-xyz'),
    'Search must match all terms'
  );
  for (const artifact of [
    'search-index.json',
    'rss.xml',
    'sitemap.xml',
    'local-search.xml',
    'xml/local-search.xml'
  ]) {
    const content = readFileSync('dist/' + artifact, 'utf8');
    assert(content.includes(url), 'Published article missing from ' + artifact);
    assert(!/p0-regression-draft|p1draftonlyneedle/i.test(content), 'Draft leaked in ' + artifact);
  }
  assert(
    readFileSync('dist/studio/legacy/index.html', 'utf8').includes(url),
    'New article not linked in Studio'
  );
  assert(
    readFileSync('dist/sitemap.xml', 'utf8').includes('/archives/2027/01/'),
    'Month missing from sitemap'
  );
  const about = readFileSync('dist/about/index.html', 'utf8');
  assert(about.includes('data-avatar-orbit'), 'Avatar orbit missing');
  assert(about.includes('data-orbit-toggle'), 'Avatar button missing');
  const introCard = about.match(/<article\b[^>]*data-about-card[^>]*>[\s\S]*?<\/article>/)?.[0] ?? '';
  assert(introCard.includes('data-about-content'), 'About Markdown content missing');
  assert(introCard.includes('id="about-card-title"'), 'About card title missing');
  assert(introCard.includes('ABOUT ME'), 'About card label missing');
  assert(introCard.includes('class="about-card-footer"'), 'About card links missing');
  assert(!introCard.includes('about-card-motto'), 'Removed About motto is still rendered');
  assert(!introCard.includes('data-avatar-orbit'), 'Avatar must remain above the introduction card');
  assert(!records.some((record) => record.path === '/about/'), 'About content entered blog search');

  assert(!about.includes('data-publication-activity'), 'Removed publication activity remains visible');
  assert(!about.includes('class="about-links"'), 'Removed About resource cards remain visible');
  assert(!about.includes('关于这个博客'), 'Removed blog description remains visible');
  const orbit = about.match(/<nav\b[^>]*data-orbit-links[^>]*>[\s\S]*?<\/nav>/)?.[0] ?? '';
  for (const href of ['/projects/', '/lab/', '/studio/legacy/']) {
    assert(orbit.includes('href="' + href + '"'), 'Avatar orbit destination missing: ' + href);
  }
  assert(
    !readFileSync('dist/sitemap.xml', 'utf8').includes('<loc>https://xleia.github.io/blog/</loc>'),
    'Old article page remains indexed'
  );
  assert(
    readFileSync('dist/blog/index.html', 'utf8').includes('https://xleia.github.io/archives/'),
    'Old article page redirect missing'
  );
  const archive = readFileSync('dist/archives/index.html', 'utf8');
  assert(archive.includes('reading-timeline'), 'Archive timeline missing');
  assert(!archive.includes('class="archive-search-panel"'), 'Old inline search still visible');
  for (const page of ['index.html', 'archives/index.html', 'categories/index.html', 'tags/index.html', 'words/index.html', 'about/index.html', '2027/01/02/p0-regression-published/index.html']) {
    const html = readFileSync('dist/' + page, 'utf8');
    assert(html.includes('data-search-open') && html.includes('data-site-search'), 'Global search missing from ' + page);
  }
  assert(
    readFileSync('dist/tags/index.html', 'utf8').includes('data-tag-cloud'),
    'Missing tag cloud'
  );
  assert(
    readFileSync('dist/sitemap.xml', 'utf8').includes('/words/'),
    'Words page missing from sitemap'
  );
  const home = readFileSync('dist/index.html', 'utf8');
  const words = readFileSync('dist/words/index.html', 'utf8');
  for (const text of ['今日任务：熬夜', '用代码、文字与篮球，记录成长的每一个回合。']) {
    assert(
      home.includes(text) && words.includes(text),
      'Home words do not match words page: ' + text
    );
  }
  assert(home.includes('data-word-toggle'), 'Missing accessible typing pause control');
  assert(!/home-words-controls|data-word-next|data-word-pause/.test(home), 'Old rotation controls remain');
  assert(!home.includes(url), 'Homepage must not list recent articles');
  assert(
    [...home.matchAll(/data-home-screen="([^"]+)"/g)].map((match) => match[1]).join(',') === 'intro',
    'Homepage must have one screen'
  );
  console.log('Court theme tag cloud, one-liners and avatar orbit verified.');
  console.log('P1 full-text search, dynamic archive/taxonomy, XML and draft regression passed.');
  console.log('Published article, future year, taxonomy and draft regression passed.');
} finally {
  // 无论断言是否通过，都移除临时文章和测试构建产物，防止误发布。
  rmSync(dir, { recursive: true, force: true });
  rmSync('dist', { recursive: true, force: true });
}
// 成功后恢复正式构建产物，并再次校验。
run('run', 'build');
run('run', 'verify');
