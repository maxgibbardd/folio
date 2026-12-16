// Bundles the editor UI into dist/ (no network, no CDN).
const esbuild = require('esbuild');
const fs = require('fs');
const path = require('path');

fs.rmSync('dist', { recursive: true, force: true });
fs.mkdirSync('dist', { recursive: true });
esbuild.buildSync({
  entryPoints: ['src/editor.js'],
  bundle: true,
  outdir: 'dist',
  format: 'iife',
  platform: 'browser',
  target: ['chrome120'],
  minify: true,
  sourcemap: false,
  loader: { '.woff2': 'file', '.woff': 'empty', '.ttf': 'empty' }, // every font has a .woff2
  assetNames: 'fonts/[name]-[hash]',
  legalComments: 'none',
});
fs.copyFileSync('src/index.html', 'dist/index.html');
console.log('built', fs.readdirSync('dist'));
