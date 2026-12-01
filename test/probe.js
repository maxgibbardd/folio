const { _electron: electron } = require('playwright-core');
const path = require('path');
(async () => {
  const app = await electron.launch({ executablePath: require('electron'), args: [path.join(__dirname, '..'), '--no-sandbox', process.argv[2] || ''].filter(Boolean),
    env: { ...process.env, FOLIO_USER_DATA: '/tmp/folio-probe' } });
  const win = await app.firstWindow();
  win.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await win.waitForSelector('.ProseMirror');
  await win.setViewportSize({ width: 1280, height: 860 });
  await win.waitForTimeout(1200);
  const fn = require(path.resolve(process.argv[3]));
  await fn(app, win);
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.destroy()));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
