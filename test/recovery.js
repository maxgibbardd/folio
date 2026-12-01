const { _electron: electron } = require('playwright-core');
const path = require('path');
const fs = require('fs');
const UD = '/tmp/folio-rec';
fs.rmSync(UD, { recursive: true, force: true });
const launch = () => electron.launch({ executablePath: require('electron'), args: [path.join(__dirname, '..'), '--no-sandbox'], env: { ...process.env, FOLIO_USER_DATA: UD } });
(async () => {
  let app = await launch();
  let win = await app.firstWindow();
  await win.waitForSelector('.ProseMirror');
  await win.click('.ProseMirror');
  await win.keyboard.type('Unsaved crash test text');
  await win.waitForTimeout(5500);
  const pid = await app.evaluate(() => process.pid);
  process.kill(pid, 'SIGKILL');
  await new Promise((r) => setTimeout(r, 1500));
  app = await launch();
  win = await app.firstWindow();
  await win.waitForSelector('.ProseMirror');
  await win.waitForTimeout(1200);
  const t = await win.evaluate(() => window.__folio.editor.getText());
  const st = await win.evaluate(() => document.getElementById('saveState').textContent);
  console.log(t.includes('Unsaved crash test text') ? 'PASS recovery' : 'FAIL recovery', JSON.stringify(t), st);
  // Close with Save -> dialog -> saved file -> window closes
  await app.evaluate(({ dialog }) => { dialog.showMessageBoxSync = () => 0; dialog.showSaveDialog = async () => ({ canceled: false, filePath: '/tmp/folio-rec/closed-save.folio' }); });
  const closed = new Promise((r) => win.on('close', r));
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
  await Promise.race([closed, new Promise((r) => setTimeout(r, 5000))]);
  const ok = fs.existsSync('/tmp/folio-rec/closed-save.folio') && fs.readFileSync('/tmp/folio-rec/closed-save.folio', 'utf8').includes('Unsaved crash test text');
  console.log(ok ? 'PASS save-on-close' : 'FAIL save-on-close');
  const left = fs.existsSync(path.join(UD, 'recovery')) ? fs.readdirSync(path.join(UD, 'recovery')) : [];
  console.log(left.length === 0 ? 'PASS recovery cleared' : `FAIL recovery left ${left}`);
  try { await app.close(); } catch {}
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
