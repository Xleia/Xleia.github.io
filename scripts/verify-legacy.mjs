import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
const manifest = JSON.parse(readFileSync('scripts/legacy-manifest.json', 'utf8'));
const failures = [];
for (const { path, sha } of manifest.files) {
  if (!existsSync(path)) { failures.push('Missing historical file: ' + path); continue; }
  const bytes = readFileSync(path);
  const blob = createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex');
  if (blob !== sha) failures.push('Historical baseline changed: ' + path);
}
for (const route of manifest.routes) {
  if (!existsSync('dist' + route + 'index.html')) failures.push('Missing historical article output: ' + route);
}
if (failures.length) {
  console.error(failures.join('\n'));
  process.exitCode = 1;
} else console.log('Historical baseline verified: ' + manifest.routes.length + ' articles, ' + manifest.files.length + ' protected files.');
