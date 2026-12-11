// 历史数据保护：按基准清单检查原始文件的 Git Blob SHA，并确认历史文章 URL 已生成。
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
const manifest = JSON.parse(readFileSync('scripts/legacy-manifest.json', 'utf8'));
const failures = [];
for (const { path, sha } of manifest.files) {
  if (!existsSync(path)) {
    failures.push('Missing historical file: ' + path);
    continue;
  }
  const bytes = readFileSync(path);
  // Git Blob 的哈希包含类型、字节数与 NUL 分隔符，不能直接对文件内容做普通 SHA-1。
  const blob = createHash('sha1')
    .update('blob ' + bytes.length + '\0')
    .update(bytes)
    .digest('hex');
  if (blob !== sha) failures.push('Historical baseline changed: ' + path);
}
for (const route of manifest.routes) {
  if (!existsSync('dist' + route + 'index.html'))
    failures.push('Missing historical article output: ' + route);
}
if (failures.length) {
  console.error(failures.join('\n'));
  process.exitCode = 1;
} else
  console.log(
    'Historical baseline verified: ' +
      manifest.routes.length +
      ' articles, ' +
      manifest.files.length +
      ' protected files.'
  );
