import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Compiles & bundles the entire game + Three.js into a single Chrome 75+ compatible
 * `dist/bundle.js` and `dist/bundle.css` (zero importmap, zero ES2021+ syntax breaks
 * on older Android System WebViews!).
 */
const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist');

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

// 1. Bundle & transpile all JS + Three.js down to Chrome 75 (ES2018) IIFE script
await esbuild.build({
  entryPoints: [path.join(ROOT, 'src', 'main.js')],
  bundle: true,
  format: 'iife',
  target: ['chrome75'],
  minify: true,
  outfile: path.join(DIST, 'bundle.js'),
});

// 2. Bundle & downlevel CSS for Chrome 75+
await esbuild.build({
  entryPoints: [path.join(ROOT, 'src', 'style.css')],
  bundle: true,
  target: ['chrome75'],
  minify: true,
  outfile: path.join(DIST, 'bundle.css'),
});

// 3. Rewrite index.html to use ./bundle.css and classic <script defer src="./bundle.js">
let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
html = html.replace('<link rel="stylesheet" href="./src/style.css" />', '<link rel="stylesheet" href="./bundle.css" />');
html = html.replace(/<script type="importmap">[\s\S]*?<\/script>\s*/, '');
html = html.replace('<script type="module" src="./src/main.js"></script>', '<script defer src="./bundle.js"></script>');
fs.writeFileSync(path.join(DIST, 'index.html'), html, 'utf8');

console.log('✦ Web bundle (Chrome 75+ Android WebView compatible) ready at dist/');
