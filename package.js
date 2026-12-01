// Packages Folio into double-clickable apps. Usage: node package.js [platform-arch ...]
// Default targets: darwin-arm64 darwin-x64 win32-x64 linux-x64
const { packager } = require('@electron/packager');
const path = require('path');

const targets = process.argv.slice(2).length ? process.argv.slice(2) : ['darwin-arm64', 'darwin-x64', 'win32-x64', 'linux-x64'];

const docTypes = [
  { CFBundleTypeName: 'Folio Document', CFBundleTypeRole: 'Editor', LSHandlerRank: 'Owner', CFBundleTypeExtensions: ['folio'], CFBundleTypeIconFile: 'electron.icns' },
  { CFBundleTypeName: 'Word Document', CFBundleTypeRole: 'Editor', LSHandlerRank: 'Alternate', CFBundleTypeExtensions: ['docx'] },
  { CFBundleTypeName: 'Markdown Document', CFBundleTypeRole: 'Editor', LSHandlerRank: 'Alternate', CFBundleTypeExtensions: ['md', 'markdown'] },
  { CFBundleTypeName: 'Plain Text', CFBundleTypeRole: 'Editor', LSHandlerRank: 'Alternate', CFBundleTypeExtensions: ['txt'] },
  { CFBundleTypeName: 'HTML Document', CFBundleTypeRole: 'Editor', LSHandlerRank: 'Alternate', CFBundleTypeExtensions: ['html', 'htm'] },
];

(async () => {
  for (const t of targets) {
    const [platform, arch] = t.split('-');
    const out = await packager({
      dir: __dirname,
      name: 'Folio',
      executableName: platform === 'linux' ? 'folio' : 'Folio',
      appBundleId: 'app.folio.editor',
      appCategoryType: 'public.app-category.productivity',
      appVersion: require('./package.json').version,
      appCopyright: 'Folio',
      platform,
      arch,
      out: path.join(__dirname, 'out'),
      overwrite: true,
      asar: true,
      prune: true,
      icon: path.join(__dirname, 'build', platform === 'darwin' ? 'icon.icns' : platform === 'win32' ? 'icon.ico' : 'icon.png'),
      ignore: [/^\/src($|\/)/, /^\/test($|\/)/, /^\/out($|\/)/, /^\/package\.js$/, /^\/build\.js$/, /^\/README\.md$/, /^\/\.git/, /^\/release($|\/)/, /^\/dist\.sh$/, /^\/build\/mac($|\/)/, /^\/build\/icon\.(svg|icns|ico)$/, /^\/build\/icon-512\.png$/],
      extendInfo: platform === 'darwin' ? { CFBundleDocumentTypes: docTypes, NSRequiresAquaSystemAppearance: false, LSApplicationCategoryType: 'public.app-category.productivity' } : undefined,
      win32metadata: { CompanyName: 'Folio', FileDescription: 'Folio', ProductName: 'Folio', InternalName: 'Folio', OriginalFilename: 'Folio.exe' },
    });
    console.log('packaged', out.join(', '));
  }
})().catch((e) => { console.error(e); process.exit(1); });
