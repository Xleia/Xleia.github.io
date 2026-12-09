import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
const dir = 'src/content/blog/__p0_regression';
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
function run(...args) {
  const result = spawnSync(npm, args, { stdio: 'inherit', shell: process.platform === 'win32' });
  assert.equal(result.status, 0, args.join(' ') + ' failed');
}
if (existsSync(dir)) throw new Error('Regression fixture directory already exists: ' + dir);
mkdirSync(dir);
try {
  writeFileSync(dir + '/published.md', '---\ntitle: "P0 regression article"\npubDate: "2027-01-02"\nslug: "p0-regression-published"\ncategory: "P0Regression"\ntags: ["P0RegressionTag"]\n---\n\nRegression content.\n');
  writeFileSync(dir + '/draft.md', '---\ntitle: "P0 regression draft"\npubDate: "2027-01-02"\nslug: "p0-regression-draft"\ncategory: "P0DraftOnly"\ntags: ["P0DraftOnlyTag"]\ndraft: true\n---\n\nDraft content.\n');
  run('run', 'check');
  run('run', 'build');
  run('run', 'verify');
  const url = '/2027/01/02/p0-regression-published/';
  assert(existsSync('dist' + url + 'index.html'));
  for (const page of ['index.html','blog/index.html','archives/index.html','categories/P0Regression/index.html','tags/P0RegressionTag/index.html']) {
    assert(readFileSync('dist/' + page, 'utf8').includes(url), 'Missing article link: ' + page);
  }
  for (const path of ['2027/01/02/p0-regression-draft/index.html','categories/P0DraftOnly/index.html','tags/P0DraftOnlyTag/index.html']) {
    assert(!existsSync('dist/' + path), 'Draft leaked: ' + path);
  }
  for (const page of ['index.html','blog/index.html','archives/index.html','categories/index.html','tags/index.html']) {
    assert(!readFileSync('dist/' + page, 'utf8').includes('p0-regression-draft'), 'Draft leaked in ' + page);
  }
  console.log('Published article, future year, taxonomy and draft regression passed.');
} finally {
  rmSync(dir, { recursive: true, force: true });
  rmSync('dist', { recursive: true, force: true });
}
run('run', 'build');
run('run', 'verify');
