// 全站静态验收：检查构建产物、历史路径、WebGL 资源、页面结构、SEO 与索引一致性。
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const siteOrigin = 'https://xleia.github.io';
const outputDirectory = 'dist';
const expectedRoutes = [
  '/',
  '/projects/',
  '/projects/koto/',
  '/projects/train-libre/',
  '/blog/',
  '/lab/',
  '/about/',
  '/words/',
  '/studio/',
  '/studio/room/',
  '/studio/visual/',
  '/studio/sketch/',
  '/studio/dev/',
  '/404.html'
];
const failures = [];

function filesUnder(directory) {
  const result = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const location = join(directory, entry.name);
    if (entry.isDirectory()) result.push(...filesUnder(location));
    else if (entry.isFile()) result.push(location);
  }
  return result;
}

function outputPath(pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (decoded.includes('\\') || decoded.split('/').includes('..')) return null;
  const trimmed = decoded.replace(/^\/+/, '');
  return join(outputDirectory, trimmed, trimmed.endsWith('/') || !trimmed ? 'index.html' : '');
}

if (!existsSync(outputDirectory)) {
  throw new Error('dist/ not found. Run npm run build first.');
}

// 校验方案 B 字体确实随静态站点本地发布，并保留三份原始字体许可。
const builtFiles = filesUnder(outputDirectory);
const builtCss = builtFiles
  .filter((file) => file.endsWith('.css'))
  .map((file) => readFileSync(file, 'utf8'))
  .join('\n');
// 公共透明卡片的颜色变量必须随站点打包，避免内页退回不透明背景。
if (!builtCss.includes('--card-surface-opacity:') || !builtCss.includes('var(--color-card-surface)'))
  failures.push('Missing shared translucent card styling');

const fontFamilies = [
  ['ibm-plex-sans', 'IBM Plex Sans Variable'],
  ['noto-sans-sc', 'Noto Sans SC Variable'],
  ['jetbrains-mono', 'JetBrains Mono Variable']
];
for (const [name, family] of fontFamilies) {
  if (!builtCss.includes(family)) failures.push('Missing bundled font family: ' + family);
  if (!builtFiles.some((file) => file.endsWith('.woff2') && file.includes(name)))
    failures.push('Missing local WOFF2 font: ' + name);
  const license = join(outputDirectory, 'licenses', name + '-OFL.txt');
  if (!existsSync(license) || !readFileSync(license, 'utf8').includes('SIL OPEN FONT LICENSE'))
    failures.push('Missing font license: ' + name);
}
if (/fonts\.(?:googleapis|gstatic)\.com/i.test(builtCss))
  failures.push('Fonts must be served locally');

// TypeScript/Astro 检查不会编译 GLSL，因此单独验证 WebGL2 阴影采样器的精度声明。
const studioShaderSource = readFileSync('src/scripts/studio-webgl.ts', 'utf8');
if (
  !/uniform\s+(?:lowp|mediump|highp)\s+sampler2DShadow\s+uShadowMap\s*;/.test(studioShaderSource)
) {
  failures.push('Studio WebGL2 shadow sampler must declare explicit precision');
}

// Studio V0.4：模型和纹理必须由本站提供，校验内嵌几何数据的合法性。
const studioAssets = [
  'models/studio/pendant-lamp.gltf',
  'textures/studio/walnut-albedo.svg',
  'textures/studio/walnut-roughness.svg'
];
for (const asset of studioAssets) {
  if (!existsSync(join(outputDirectory, asset))) failures.push('Missing Studio asset: ' + asset);
}
const modelPath = join(outputDirectory, studioAssets[0]);
if (existsSync(modelPath)) {
  try {
    const model = JSON.parse(readFileSync(modelPath, 'utf8'));
    if (
      model.asset?.version !== '2.0' ||
      model.buffers?.length !== 1 ||
      !model.buffers[0].uri.startsWith('data:application/octet-stream;base64,')
    ) {
      throw new Error('Unsupported or externally referenced model');
    }
    const raw = Buffer.from(model.buffers[0].uri.split(',')[1], 'base64');
    if (raw.length !== model.buffers[0].byteLength || raw.length > 5_000_000)
      throw new Error('Embedded glTF buffer size mismatch');
    if (model.meshes?.length !== 4 || model.nodes?.length !== 4 || model.materials?.length !== 3)
      throw new Error('Unexpected glTF mesh inventory');
    for (const accessor of model.accessors ?? []) {
      const view = model.bufferViews?.[accessor.bufferView];
      if (!view || view.buffer !== 0 || accessor.componentType !== 5126 || accessor.type !== 'VEC3')
        throw new Error('Unexpected glTF accessor');
      const stride = view.byteStride ?? 12,
        base = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
      const end = base + (accessor.count - 1) * stride + 12;
      if (accessor.count <= 0 || end > raw.length) throw new Error('Out-of-bounds glTF accessor');
    }
  } catch (error) {
    failures.push('Invalid Studio glTF asset: ' + String(error));
  }
}
// V0.5：校验三个独立家具模型的变换范围、节点和材质约束。
const furnitureAssets = [
  { file: 'models/studio/desk.gltf', minimumNodes: 12 },
  { file: 'models/studio/bookshelf.gltf', minimumNodes: 50 },
  { file: 'models/studio/chair.gltf', minimumNodes: 15 }
];
for (const { file, minimumNodes } of furnitureAssets) {
  const path = join(outputDirectory, file);
  if (!existsSync(path)) {
    failures.push('Missing modular furniture asset: ' + file);
    continue;
  }
  try {
    const model = JSON.parse(readFileSync(path, 'utf8'));
    if (
      model.asset?.version !== '2.0' ||
      model.buffers?.length !== 1 ||
      model.extensionsRequired?.length
    )
      throw new Error('Unapproved glTF format or extensions');
    if (!model.buffers[0].uri?.startsWith('data:application/octet-stream;base64,'))
      throw new Error('External buffers not approved');
    const raw = Buffer.from(model.buffers[0].uri.split(',')[1], 'base64');
    if (raw.length !== model.buffers[0].byteLength || raw.length > 3_000_000)
      throw new Error('Unexpected embedded buffer size');
    if (
      model.nodes?.length < minimumNodes ||
      model.nodes.length > 512 ||
      model.meshes?.length > 256
    )
      throw new Error('Incorrect furniture node inventory');
    for (const node of model.nodes) {
      if (node.mesh === undefined || !model.meshes[node.mesh] || node.children?.length)
        throw new Error('Unsupported furniture node structure');
      if (
        node.translation?.length !== 3 ||
        !node.translation.every(Number.isFinite) ||
        node.scale?.length !== 3 ||
        !node.scale.every((n) => Number.isFinite(n) && n > 0 && n <= 50)
      )
        throw new Error('Invalid furniture transform');
      if (node.rotation && (node.rotation.length !== 4 || !node.rotation.every(Number.isFinite)))
        throw new Error('Invalid furniture quaternion');
    }
    for (const mesh of model.meshes) {
      for (const primitive of mesh.primitives ?? []) {
        if ((primitive.mode ?? 4) !== 4 || primitive.indices !== undefined)
          throw new Error('Unsupported primitive format');
        for (const id of [primitive.attributes?.POSITION, primitive.attributes?.NORMAL]) {
          const accessor = model.accessors?.[id],
            view = model.bufferViews?.[accessor?.bufferView];
          if (
            !accessor ||
            !view ||
            view.buffer !== 0 ||
            accessor.componentType !== 5126 ||
            accessor.type !== 'VEC3' ||
            accessor.count < 1
          )
            throw new Error('Invalid furniture accessor');
          const step = view.byteStride ?? 12,
            start = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
          const end = start + (accessor.count - 1) * step + 12;
          if (
            step < 12 ||
            start < 0 ||
            end > raw.length ||
            end > (view.byteOffset ?? 0) + view.byteLength
          )
            throw new Error('Furniture data out of bounds');
        }
      }
    }
    if (
      !model.materials?.every(
        (mat) =>
          Number.isInteger(mat.extras?.studioKind) &&
          mat.extras.studioKind >= 0 &&
          mat.extras.studioKind <= 4
      )
    )
      throw new Error('Missing Studio material classification');
  } catch (error) {
    failures.push('Studio furniture glTF invalid: ' + file + ' (' + String(error) + ')');
  }
}
// 源码契约检查只关心关键字与表达式，不依赖 Prettier 的空格和换行。
function containsContract(source, contract) {
  const compact = (value) => value.replace(/\s+/g, '').replace(/"/g, "'");
  return compact(source).includes(compact(contract));
}
const sceneSource = readFileSync('src/scripts/studio-webgl.ts', 'utf8');
for (const furniture of ['desk', 'bookshelf', 'chair']) {
  if (!containsContract(sceneSource, "legacyFurniture('" + furniture + "'"))
    failures.push('Missing fallback for Studio furniture: ' + furniture);
}
if (
  !containsContract(sceneSource, 'let shadowDirty=true') ||
  !containsContract(sceneSource, 'shadow&&shadowDirty')
)
  failures.push('Studio static shadow cache is missing');

// V0.6：校验 PBR 材质属性、顶点布局与画质等级。
const studioLoaderSource = readFileSync('src/scripts/studio-assets.ts', 'utf8');
for (const key of ['metallic: number', 'roughness: number', 'metallic,roughness']) {
  if (!containsContract(studioLoaderSource, key))
    failures.push('Studio material-factor attribute missing: ' + key);
}
for (const key of [
  'layout(location=5) in float aMetallic',
  'layout(location=6) in float aRoughness',
  'uniform highp sampler2DShadow uShadowMap',
  'const stride=13*4',
  'kind,item.metallic,item.roughness'
]) {
  if (!containsContract(studioShaderSource, key))
    failures.push('Studio V0.6 shader packing contract missing: ' + key);
}
for (const key of [
  'low:{pixelRatio:1,shadowSize:512}',
  'balanced:{pixelRatio:1.5,shadowSize:1024}',
  'high:{pixelRatio:1.75,shadowSize:1536}'
]) {
  if (!containsContract(studioShaderSource, key))
    failures.push('Studio GPU quality tier missing: ' + key);
}
// V0.7：校验 LOD 模型、本站织物纹理与采样器约定。
for (const id of ['desk', 'bookshelf', 'chair']) {
  const highFile = join(outputDirectory, 'models/studio/' + id + '.gltf');
  const lowFile = join(outputDirectory, 'models/studio/' + id + '-low.gltf');
  if (!existsSync(lowFile)) {
    failures.push('Studio low LOD missing: ' + id);
    continue;
  }
  try {
    const high = JSON.parse(readFileSync(highFile, 'utf8'));
    const low = JSON.parse(readFileSync(lowFile, 'utf8'));
    if (low.nodes.length >= high.nodes.length || low.nodes.length < 5)
      throw new Error('LOD node count must be reduced');
    if (
      low.meshes.length !== high.meshes.length ||
      low.buffers[0].byteLength !== high.buffers[0].byteLength
    )
      throw new Error('Unexpected LOD buffer structure');
    for (const node of low.nodes)
      if (node.mesh === undefined || !low.meshes[node.mesh])
        throw new Error('Invalid LOD mesh index');
  } catch (error) {
    failures.push('Invalid Studio LOD ' + id + ': ' + String(error));
  }
}
for (const name of ['fabric-albedo.svg', 'fabric-roughness.svg']) {
  const path = join(outputDirectory, 'textures/studio', name);
  if (!existsSync(path)) {
    failures.push('Studio fabric texture missing: ' + name);
    continue;
  }
  const svg = readFileSync(path, 'utf8');
  if (
    !svg.includes('xmlns="http://www.w3.org/2000/svg"') ||
    svg.includes('<script') ||
    svg.includes('href="https:') ||
    svg.includes('href="http:')
  )
    failures.push('Unsafe fabric texture: ' + name);
}
for (const contract of [
  "const meshLevels={high:buildLevel('high'),low:buildLevel('low')}",
  'graphics.count=meshLevels[currentLOD].length/13',
  'const BENCHMARK_MS=5000',
  'shadowDirty=true',
  'requestAnimationFrame(step)',
  'uniform sampler2D uWalnutAlbedo, uWalnutRoughness, uFabricAlbedo, uFabricRoughness',
  'gl.uniform1i(uniforms.fabricAlbedo,3)'
]) {
  if (!containsContract(studioShaderSource, contract))
    failures.push('Missing Studio V0.7 shader/runtime contract: ' + contract);
}
const studioUI = readFileSync('src/pages/studio/dev/index.astro', 'utf8');
if (
  !studioUI.includes('data-studio-benchmark') ||
  !studioUI.includes('data-studio-benchmark-status')
)
  failures.push('Missing Studio V0.7 benchmark controls');

// V0.8：GPU 性能统计按需启动，与 CPU/rAF 计时独立。
const gpuTimerSource = readFileSync('src/scripts/studio-gpu-timer.ts', 'utf8');
for (const contract of [
  'EXT_disjoint_timer_query_webgl2',
  'GPU_DISJOINT_EXT',
  'QUERY_RESULT_AVAILABLE',
  'TIME_ELAPSED_EXT',
  'waiting.length>=8'
]) {
  if (!containsContract(gpuTimerSource, contract))
    failures.push('Studio GPU timing safety contract missing: ' + contract);
}
for (const contract of [
  'createStudioGpuTimer(gl)',
  'gpuTimer.start()',
  'gpuTimer.stop()',
  'gpuTimer.poll()',
  'gpuTimer.results()',
  'gpuTimer.dispose()',
  'modelFetchAndParseMs',
  'gl.drawArrays(gl.TRIANGLES,0,graphics.count)'
]) {
  if (!containsContract(studioShaderSource, contract))
    failures.push('Studio V0.8 telemetry missing: ' + contract);
}
if (!containsContract(studioShaderSource, 'V0.8 冷暖光细节'))
  failures.push('Studio V0.8 night-scene details missing');
const chairAsset = join(outputDirectory, 'models/studio/chair.gltf');
if (existsSync(chairAsset)) {
  const chair = JSON.parse(readFileSync(chairAsset, 'utf8'));
  const fine = chair.meshes?.find((mesh) => mesh.name === 'rounded-cushion');
  const accessor = chair.accessors?.[fine?.primitives?.[0]?.attributes?.POSITION];
  if (!fine || !accessor || accessor.count < 500)
    failures.push('Studio V0.6 rounded upholstery mesh missing');
  for (const name of ['Seat cushion', 'Back cushion']) {
    const node = chair.nodes?.find((node) => node.name === name);
    if (!node || chair.meshes[node.mesh]?.name !== 'rounded-cushion')
      failures.push('Studio ' + name + ' is not using rounded mesh');
  }
}

for (const asset of studioAssets.slice(1)) {
  const name = join(outputDirectory, asset);
  if (existsSync(name)) {
    const svg = readFileSync(name, 'utf8');
    if (
      !svg.includes('xmlns="http://www.w3.org/2000/svg"') ||
      /<script\b|href\s*=\s*["']https?:/i.test(svg)
    )
      failures.push('Studio texture must remain local and script-free: ' + asset);
  }
}

// 历史文件完整性由 verify-legacy.mjs 负责；这里检查对应页面和兼容路径。
const legacyManifest = JSON.parse(readFileSync('scripts/legacy-manifest.json', 'utf8'));
const giteeManifest = JSON.parse(readFileSync('scripts/gitee-import-manifest.json', 'utf8'));
const giteeArticles = new Map(giteeManifest.articles.map((article) => [article.route, article]));
if (giteeArticles.size !== 16 || giteeManifest.imageCount !== 237)
  failures.push('Unexpected Gitee archive inventory');
const legacyAliases = JSON.parse(readFileSync('src/data/legacy-aliases.json', 'utf8'));
const legacyPageRoutes = JSON.parse(readFileSync('scripts/legacy-page-routes.json', 'utf8'));
expectedRoutes.push(
  ...new Set([...legacyManifest.routes, ...giteeManifest.routes, ...legacyPageRoutes, ...Object.keys(legacyAliases)])
);
expectedRoutes.push('/archives/', '/categories/', '/tags/', '/studio/legacy/');
for (const route of expectedRoutes) {
  const filename = outputPath(route);
  if (!filename || !existsSync(filename)) failures.push(`Missing route: ${route}`);
}

const htmlFiles = filesUnder(outputDirectory).filter((file) => file.endsWith('.html'));
const indexableUrls = new Set();
const articleUrls = new Set();

for (const filename of htmlFiles) {
  const html = readFileSync(filename, 'utf8');
  const filenameFromRoot = relative(outputDirectory, filename).split(sep).join('/');
  const route =
    filenameFromRoot === 'index.html'
      ? '/'
      : filenameFromRoot.endsWith('/index.html')
        ? '/' + filenameFromRoot.slice(0, -'index.html'.length)
        : '/' + filenameFromRoot;
  // 分类和标签使用与 groupPath 一致的逐段编码（包括 & 等保留字符）。
  const taxonomyRoute = route.match(/^\/(categories|tags)\/([^/]+)\/$/);
  const encodedRoute = taxonomyRoute
    ? '/' + taxonomyRoute[1] + '/' + encodeURIComponent(taxonomyRoute[2]) + '/'
    : route;
  const pageUrl = new URL(encodedRoute, siteOrigin);
  const isArticleRoute =
    /^\/\d{4}\/\d{2}\/\d{2}\/(?:[^/]+\/)+$/.test(route) &&
    !Object.hasOwn(legacyAliases, route);
  // 原始 Gitee 配图必须全部渲染成本地资源，包括同一图片的重复引用。
  const importedArticle = giteeArticles.get(route);
  if (importedArticle) {
    const actualImages = [...html.matchAll(/<img\b[^>]*\bsrc="(\/img\/gitee-2023\/[^"]+)"[^>]*>/g)]
      .map((match) => decodeURIComponent(match[1]))
      .sort();
    const expectedImages = [...importedArticle.images].sort();
    if (JSON.stringify(actualImages) !== JSON.stringify(expectedImages))
      failures.push('Gitee image references changed or missing: ' + route + ' expected=' + expectedImages.length + ' actual=' + actualImages.length);
    if (importedArticle.table && !/<table\b/.test(html))
      failures.push('Gitee technical table missing: ' + route);
    if (/<img\b[^>]*src="https:\/\/xleia\.gitee\.io\//i.test(html))
      failures.push('External Gitee image reference remains: ' + route);
  }

  if (route === '/') {
    if (!/<html\b[^>]*data-theme="dark"/.test(html)) {
      failures.push('Homepage must default to the dark reading theme');
    }
    if (
      html.includes('href="/links/"') ||
      /href="https?:\/\/(?:www\.)?(?:travellings\.cn|foreverblog\.cn)\//i.test(html)
    ) {
      failures.push('Homepage must not surface blogroll or webring links');
    }
    const homeScreens = [...html.matchAll(/data-home-screen="([^"]+)"/g)].map((match) => match[1]);
    if (homeScreens.join(',') !== 'intro')
      failures.push('Homepage must contain exactly one intro screen');
    if (/landing-feed-item|id="recent"|href="#recent"|home-words-controls|data-word-next|data-word-pause/.test(html))
      failures.push('Homepage must not contain the recent feed or visible rotation controls');
    const identity = html.match(/<a\b[^>]*class="landing-identity"[^>]*>[\s\S]*?<\/a>/)?.[0] ?? '';
    if (!identity.includes('src="/img/me.jpg"') || /<span\b/.test(identity))
      failures.push('Homepage must show the profile avatar without a visible name');
    for (const marker of ['data-home-clock', 'data-home-words', 'data-word-current', 'data-word-toggle']) {
      if (!html.includes(marker)) failures.push('Missing one-screen homepage control ' + marker);
    }
    if (!existsSync(join(outputDirectory, 'patterns/basketball-doodles.svg')))
      failures.push('Missing homepage pattern');
    for (const href of [
      '/archives/',
      '/categories/',
      '/tags/',
      '/words/',
      '/about/'
    ]) {
      if (!html.includes(`href="${href}"`)) failures.push(`Missing homepage entry point: ${href}`);
    }
  }

  if (isArticleRoute) {
    for (const marker of [
      'article-main',
      'data-reading-layout',
      'data-article-left',
      'data-article-progress-card',
      'data-reading-percent',
      'data-reading-meter',
      'data-related-articles',
      'data-reading-article',
      'data-article-summary',
      'data-reading-content',
      'data-article-right',
      'data-article-clock',
      'data-article-categories',
      'data-article-tags',
      'data-article-toc',
      'data-reading-progress',
      'data-image-dialog',
      'article-neighbors'
    ]) {
      if (!html.includes(marker)) failures.push('Missing reading UI ' + marker + ' in ' + route);
    }
    // 三栏按左、正文、右的顺序排列，左侧不恢复头像及文章操作区域。
    const left = html.match(/<aside\b[^>]*data-article-left[^>]*>[\s\S]*?<\/aside>/)?.[0] ?? '';
    if (
      !left ||
      /文章操作|复制文章链接|<img\b/.test(left) ||
      html.indexOf('data-article-left') > html.indexOf('data-reading-article') ||
      html.indexOf('data-reading-article') > html.indexOf('data-article-right')
    ) {
      failures.push('Invalid three-column reading layout: ' + route);
    }
  }
  // 搜索弹窗必须随公共布局提供；归档页仅显示时间轴，不再包含内联搜索表单。
  if (html.includes('id="site-header"')) {
    // 普通博客页面共享精简版权页脚；返回顶部初始隐藏，不再出现在页脚导航中。
    const footer = html.match(/<footer\b[^>]*data-site-footer[^>]*>[\s\S]*?<\/footer>/)?.[0] ?? '';
    if (!footer || !footer.includes('class="container footer-inner"') || !footer.includes('<small>©') || /<a\b|<nav\b|返回顶部/.test(footer)) {
      failures.push('Footer must contain centered copyright only: ' + route);
    }
    const backToTop = html.match(/<button\b[^>]*data-back-to-top[^>]*>/g) ?? [];
    if (
      backToTop.length !== 1 ||
      !/\bhidden(?:\s|=|>)/.test(backToTop[0]) ||
      !backToTop[0].includes('aria-label="返回顶部"')
    ) {
      failures.push('Missing initially hidden floating back-to-top button: ' + route);
    }
    for (const marker of [
      'data-search-open',
      'data-site-search',
      'data-search-input',
      'data-search-results',
      'data-theme-toggle',
      'theme-icon-sun',
      'theme-icon-moon'
    ]) {
      if (!html.includes(marker)) failures.push('Missing global header/search UI: ' + route + ' ' + marker);
    }
  }
  if (
    route === '/archives/' &&
    (!html.includes('reading-timeline') ||
      html.includes('class="archive-search-panel"') ||
      html.includes('id="blog-search"') ||
      html.includes('id="blog-category"') ||
      html.includes('data-archive-entry'))
  )
    failures.push('Archive must show the timeline without inline search controls');
  if (
    route === '/blog/' &&
    (html.includes('id="blog-article-list"') || html.includes('reading-library'))
  )
    failures.push('Old article library must only redirect');
  if (
    route === '/' &&
    (html.includes('class="nav-more"') ||
      html.includes('href="/blog/"') ||
      html.includes('href="/projects/"') ||
      html.includes('href="/lab/"') ||
      html.includes('href="/studio/legacy/"'))
  )
    failures.push('Homepage navigation must be simplified');
  // 关于页的项目入口仅在头像环形菜单中展示，保留实际页面及第三方许可文件。
  if (route === '/about/') {
    const orbit = html.match(/<nav\b[^>]*data-orbit-links[^>]*>[\s\S]*?<\/nav>/)?.[0] ?? '';
    for (const href of ['/projects/', '/lab/', '/studio/legacy/']) {
      if (!orbit.includes('href="' + href + '"')) failures.push('Missing avatar orbit destination ' + href);
    }
    for (const marker of ['data-avatar-orbit', 'data-orbit-toggle', 'data-orbit-links', 'aria-expanded']) {
      if (!html.includes(marker)) failures.push('Missing avatar orbit control ' + marker);
    }
    if (/data-publication-activity|class="about-links"|写作足迹|关于这个博客/.test(html)) {
      failures.push('Removed About sections must not be rendered');
    }
    // 介绍正文独立于头像菜单，并以 Markdown 渲染；不将个人介绍加入文章集合。
    const introCard = html.match(/<article\b[^>]*data-about-card[^>]*>[\s\S]*?<\/article>/)?.[0] ?? '';
    if (
      !introCard ||
      !introCard.includes('id="about-card-title"') ||
      !introCard.includes('data-about-content') ||
      !introCard.includes('ABOUT ME') ||
      introCard.includes('class="about-card-motto"') ||
      !introCard.includes('class="about-card-footer"') ||
      !introCard.includes('href="https://github.com/Xleia"') ||
      html.indexOf('data-avatar-orbit') > html.indexOf('data-about-card')
    ) {
      failures.push('Missing or misplaced About introduction card');
    }
    const licensePath = join(outputDirectory, 'licenses/stalux-MIT.txt');
    if (
      !existsSync(licensePath) ||
      readFileSync(licensePath, 'utf8') !== readFileSync('licenses/stalux-MIT.txt', 'utf8')
    ) {
      failures.push('Missing or changed published third-party license');
    }
  }
  if (route === '/tags/' && !html.includes('data-tag-cloud')) failures.push('Missing tag cloud');
  if (route === '/words/' && (!html.includes('reading-words') || !html.includes('随笔')))
    failures.push('Missing one-liner page');
  if (route === '/projects/' && !html.includes('reading-project-card'))
    failures.push('Missing new project grid');
  if (route === '/archives/' && !html.includes('reading-timeline'))
    failures.push('Missing archive timeline');
  if (route === '/studio/legacy/' && !html.includes('href="/">返回博客首页</a>')) {
    failures.push('Legacy Studio is missing its return link to the blog');
  }

  // 公开项目页只能链接已审核的外部地址，避免泄露私有服务或误导下载。
  // 后续新增外部链接时，在同一 PR 中审核并更新白名单。
  if (route === '/projects/koto/' || route === '/projects/train-libre/') {
    const approvedProjectExternalLinks = new Set(['https://github.com/Xleia']);
    for (const match of html.matchAll(/\bhref="([^"]+)"/g)) {
      let target;
      try {
        target = new URL(match[1].replaceAll('&amp;', '&'), pageUrl);
      } catch {
        continue;
      } // 非法 URL 由下方通用链接检查报告。
      if (
        (target.protocol === 'https:' || target.protocol === 'http:') &&
        target.origin !== siteOrigin &&
        !approvedProjectExternalLinks.has(target.href)
      ) {
        failures.push(
          `Unapproved external URL on project detail page ${route}; review publication safety first.`
        );
      }
    }
  }

  if (!html.includes('<html lang="zh-CN"')) failures.push(`Missing lang attribute: ${route}`);
  if (!html.includes('<meta name="description"')) failures.push(`Missing description: ${route}`);

  const canonicalMatch = html.match(/<link\s+rel="canonical"\s+href="([^"]+)"/);
  const canonicalAliases = {
    ...legacyAliases,
    '/studio/': '/',
    '/studio/room/': '/',
    '/studio/visual/': '/',
    '/studio/sketch/': '/'
  };
  const expectedCanonical = new URL(canonicalAliases[route] ?? encodedRoute, siteOrigin).href;
  if (
    !Object.hasOwn(canonicalAliases, route) &&
    !/<meta[^>]+name="robots"[^>]+content="[^"]*noindex/i.test(html)
  )
    indexableUrls.add(pageUrl.href);
  if (isArticleRoute) articleUrls.add(pageUrl.href);
  if (Object.hasOwn(legacyAliases, route)) {
    if (
      !html.includes('http-equiv="refresh"') ||
      !html.includes('noindex, follow') ||
      !html.includes(expectedCanonical)
    )
      failures.push('Invalid legacy redirect: ' + route);
  }
  if (!canonicalMatch || canonicalMatch[1] !== expectedCanonical) {
    failures.push(`Unexpected canonical in ${route}: ${canonicalMatch?.[1] ?? 'missing'}`);
  }

  for (const match of html.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
    const rawLink = match[1];
    if (rawLink.startsWith('#') || /^(?:mailto:|tel:|data:|javascript:)/i.test(rawLink)) continue;
    let target;
    try {
      target = new URL(rawLink.replaceAll('&amp;', '&'), pageUrl);
    } catch {
      failures.push(`Invalid URL in ${route}: ${rawLink}`);
      continue;
    }
    if (target.origin !== siteOrigin) continue;
    const targetFile = outputPath(target.pathname);
    if (!targetFile || !existsSync(targetFile)) {
      failures.push(`Unresolved local link in ${route}: ${rawLink}`);
    }
  }
}

// 对照实际生成的 HTML 页面，校验 Sitemap、RSS、搜索索引和旧 XML 的 URL 集合。
function readArtifact(path) {
  if (!existsSync(join(outputDirectory, path))) {
    failures.push('Missing discovery artifact: ' + path);
    return '';
  }
  return readFileSync(join(outputDirectory, path), 'utf8');
}
function unescapeXml(text) {
  return text.replace(
    /&(?:amp|lt|gt|quot|apos);/g,
    (token) =>
      ({
        '&amp;': '&',
        '&lt;': '<',
        '&gt;': '>',
        '&quot;': '"',
        '&apos;': "'"
      })[token]
  );
}
function valuesOf(xml, pattern) {
  return [...xml.matchAll(pattern)].map((match) => unescapeXml(match[1]));
}
function sameInventory(label, actual, expected) {
  const values = new Set(actual);
  if (values.size !== actual.length) failures.push(label + ' contains duplicate URLs');
  for (const url of expected) if (!values.has(url)) failures.push(label + ' missing ' + url);
  for (const url of values) if (!expected.has(url)) failures.push(label + ' unexpected ' + url);
}
const sitemap = readArtifact('sitemap.xml');
if (!sitemap.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'))
  failures.push('Invalid sitemap root');
sameInventory('Sitemap', valuesOf(sitemap, /<loc>([^<]+)<\/loc>/g), indexableUrls);
const rss = readArtifact('rss.xml');
if (!rss.includes('<rss version="2.0"') || !rss.includes('rel="self"'))
  failures.push('Invalid RSS root or self-link');
sameInventory('RSS', valuesOf(rss, /<guid isPermaLink="true">([^<]+)<\/guid>/g), articleUrls);
try {
  const records = JSON.parse(readArtifact('search-index.json'));
  if (!Array.isArray(records)) throw new Error('Expected an array');
  for (const record of records) {
    if (
      !record ||
      typeof record.path !== 'string' ||
      typeof record.title !== 'string' ||
      typeof record.date !== 'string' ||
      typeof record.summary !== 'string' ||
      typeof record.text !== 'string' ||
      !record.text.trim()
    )
      throw new Error('Invalid search record');
  }
  sameInventory(
    'Search index',
    records.map((record) => new URL(record.path, siteOrigin).href),
    articleUrls
  );
} catch (error) {
  failures.push('Invalid search index: ' + String(error));
}
const legacySearch = readArtifact('local-search.xml');
const legacySearchAlias = readArtifact('xml/local-search.xml');
if (legacySearch !== legacySearchAlias || !legacySearch.includes('<search>'))
  failures.push('Invalid legacy search feed');
sameInventory(
  'Legacy search',
  valuesOf(legacySearch, /<url>([^<]+)<\/url>/g).map((path) => new URL(path, siteOrigin).href),
  articleUrls
);
if (!readArtifact('robots.txt').includes('Sitemap: ' + siteOrigin + '/sitemap.xml'))
  failures.push('Missing robots sitemap directive');

if (failures.length) {
  console.error(failures.join('\n'));
  process.exitCode = 1;
} else {
  console.log(
    `Static site verified: ${htmlFiles.length} HTML pages, ${expectedRoutes.length} required routes, canonical URLs and local links.`
  );
}
