const { _electron: electron } = require('playwright-core');
const path = require('path');
const fs = require('fs');
const OUT = '/tmp/folio-test2';
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
const results = [];
const check = (name, ok, info = '') => { results.push([ok ? 'PASS' : 'FAIL', name, info]); console.log(ok ? 'PASS' : 'FAIL', name, info); };

async function stub(app, out) {
  await app.evaluate(({ dialog }, out) => {
    global.__next = {};
    dialog.showSaveDialog = async (_w, o) => { const p = global.__next.save; global.__lastSaveOpts = o; return p ? { canceled: false, filePath: p } : { canceled: true }; };
    dialog.showOpenDialog = async () => { const p = global.__next.open; return p ? { canceled: false, filePaths: [p] } : { canceled: true, filePaths: [] }; };
    dialog.showMessageBox = async () => ({ response: global.__next.msg ?? 1 });
    dialog.showMessageBoxSync = () => global.__next.msgSync ?? 1;
    dialog.showErrorBox = (t, m) => { global.__lastError = `${t}: ${m}`; };
  }, out);
}
const setNext = (app, obj) => app.evaluate((_e, obj) => { Object.assign(global.__next, obj); }, obj);

(async () => {
  const app = await electron.launch({
    executablePath: require('electron'),
    args: [path.join(__dirname, '..'), '--no-sandbox'],
    env: { ...process.env, FOLIO_USER_DATA: path.join(OUT, 'userdata') },
  });
  await stub(app, OUT);
  const win = await app.firstWindow();
  win.on('pageerror', (e) => console.log('[pageerror]', e.message));
  win.on('console', (m) => { if (m.type() === 'error') console.log('[console.error]', m.text()); });
  await win.waitForSelector('.ProseMirror');
  await win.setViewportSize({ width: 1280, height: 860 });
  const F = (fn, arg) => win.evaluate(fn, arg);
  const cmd = (name, arg) => win.evaluate(([n, a]) => window.__folio.runCommand(n, a), [name, arg]);

  // Load a rich sample via HTML
  const sample = fs.readFileSync(path.join(__dirname, 'sample.html'), 'utf8');
  await F((h) => { window.__folio.editor.commands.setContent(h); }, sample);
  await win.click('.ProseMirror p');
  await win.keyboard.press('End');
  await win.keyboard.type(' Typed.');
  await win.waitForTimeout(300);
  await win.screenshot({ path: `${OUT}/01-sample.png` });

  // Image insert via dialog
  const pngPath = path.join(__dirname, '..', 'build', 'icon-512.png');
  await setNext(app, { open: pngPath });
  await F(() => window.__folio.editor.commands.focus('end'));
  await cmd('image');
  await win.waitForTimeout(500);
  const hasImg = await F(() => !!document.querySelector('.ProseMirror img[src^="data:image/png"]'));
  check('image inserted', hasImg);

  // Save as .folio
  const folioPath = path.join(OUT, 'Plan.folio');
  await setNext(app, { save: folioPath });
  await cmd('save');
  await win.waitForTimeout(800);
  check('folio saved', fs.existsSync(folioPath), fs.existsSync(folioPath) ? `${fs.statSync(folioPath).size} bytes` : '');
  const st = await F(() => document.getElementById('saveState').textContent);
  check('status saved', /^Saved/.test(st), st);
  const title = await win.title();
  check('title is filename', title === 'Plan.folio', title);

  // Autosave
  await F(() => window.__folio.editor.commands.focus('end'));
  await win.keyboard.type('Autosaved line');
  await win.waitForTimeout(2500);
  check('autosave wrote', fs.readFileSync(folioPath, 'utf8').includes('Autosaved line'));

  // Exports
  for (const fmt of ['docx', 'md', 'html', 'txt', 'pdf']) {
    const p = path.join(OUT, `export.${fmt}`);
    await setNext(app, { save: p });
    await cmd('export', fmt);
    await win.waitForTimeout(fmt === 'pdf' ? 2500 : 1200);
    check(`export ${fmt}`, fs.existsSync(p) && fs.statSync(p).size > 100, fs.existsSync(p) ? `${fs.statSync(p).size} bytes` : 'missing');
  }

  // Find & replace
  await cmd('replace');
  await win.fill('#findInput', 'quarterly');
  await win.waitForTimeout(200);
  const cnt = await F(() => document.getElementById('findCount').textContent);
  check('find count', /of \d+/.test(cnt), cnt);
  await win.screenshot({ path: `${OUT}/02-find.png` });
  await win.fill('#replaceInput', 'QUARTERLY');
  await win.click('#replaceAll');
  await win.waitForTimeout(200);
  const replaced = await F(() => window.__folio.editor.getText());
  check('replace all', replaced.includes('QUARTERLY') && !/quarterly/.test(replaced.replace(/QUARTERLY/g, '')), '');
  await win.keyboard.press('Escape');
  await cmd('undo');
  check('undo replace', !(await F(() => window.__folio.editor.getText())).includes('QUARTERLY'));

  // Link dialog
  await F(() => window.__folio.editor.commands.focus('end'));
  await cmd('link');
  await win.waitForSelector('#lnHref');
  await win.fill('#lnText', 'Penn State');
  await win.fill('#lnHref', 'psu.edu');
  await win.click('#lnApply');
  const link = await F(() => document.querySelector('.ProseMirror a[href="https://psu.edu"]')?.textContent);
  check('link inserted', link === 'Penn State', link);

  // Page setup -> A4 landscape
  await cmd('pageSetup');
  await win.selectOption('#psSize', 'a4');
  await win.selectOption('#psOrient', 'landscape');
  await win.click('#psOk');
  const w = await F(() => document.getElementById('page').style.width);
  check('page setup applied', w === '11.69in', w);
  await cmd('pageSetup');
  await win.selectOption('#psSize', 'letter');
  await win.selectOption('#psOrient', 'portrait');
  await win.check('#psNumbers');
  await win.click('#psOk');

  // Zoom + click accuracy: click on the word "Goals" heading at 150% and type
  await cmd('zoomIn'); await cmd('zoomIn'); await cmd('zoomIn'); await cmd('zoomIn');
  const z = await F(() => document.getElementById('zoomVal').textContent);
  await win.waitForTimeout(200);
  await F(() => document.querySelector('.ProseMirror h2').scrollIntoView({ block: 'center' }));
  await win.waitForTimeout(200);
  const box = await win.locator('.ProseMirror h2').first().boundingBox();
  await win.mouse.click(box.x + box.width - 2, box.y + box.height / 2);
  await win.keyboard.press('End');
  await win.keyboard.type('XYZ');
  const h2 = await F(() => document.querySelector('.ProseMirror h2').textContent);
  check(`click accuracy at ${z}`, h2.endsWith('XYZ'), h2);
  await win.screenshot({ path: `${OUT}/03-zoom.png` });
  await cmd('zoomReset');

  // Outline + focus mode screenshots
  await cmd('outline');
  await win.waitForTimeout(300);
  await win.screenshot({ path: `${OUT}/04-outline.png` });
  await cmd('outline');
  await cmd('focusMode');
  await win.waitForTimeout(300);
  await win.screenshot({ path: `${OUT}/05-focus.png` });
  await cmd('focusMode');

  // Palette + menus screenshot
  await F(() => window.__folio.editor.commands.focus('start'));
  await win.click('button[title="Text color"]');
  await win.waitForTimeout(200);
  await win.screenshot({ path: `${OUT}/06-palette.png` });
  await win.keyboard.press('Escape');

  // Dark mode
  await app.evaluate(({ nativeTheme }) => { nativeTheme.themeSource = 'dark'; });
  await win.waitForTimeout(400);
  await win.screenshot({ path: `${OUT}/07-dark.png` });
  await app.evaluate(({ nativeTheme }) => { nativeTheme.themeSource = 'light'; });

  // Save (now dirty) then reopen the .folio in a new window and compare
  await cmd('save');
  await win.waitForTimeout(800);
  const html1 = await F(() => window.__folio.editor.getHTML());
  await setNext(app, { open: folioPath });
  // open a brand-new window then open the file there
  await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].webContents.send('menu:command', { name: 'noop' }); });
  const p2 = app.waitForEvent('window');
  await app.evaluate(({ app: a }, p) => { a.emit('open-file', { preventDefault() {} }, p); }, folioPath);
  await win.waitForTimeout(500);
  // Same file already open -> focuses existing; so open a copy instead
  const copy = path.join(OUT, 'Plan copy.folio');
  fs.copyFileSync(folioPath, copy);
  await app.evaluate(({ app: a }, p) => { a.emit('open-file', { preventDefault() {} }, p); }, copy);
  const win2 = await p2;
  await win2.waitForSelector('.ProseMirror');
  await win2.waitForTimeout(800);
  const html2 = await win2.evaluate(() => window.__folio.editor.getHTML());
  check('folio round-trip identical', html1 === html2, `${html1.length} vs ${html2.length}`);
  const meta2 = await win2.evaluate(() => document.getElementById('page').style.width);
  check('meta round-trip', meta2 === '8.5in', meta2);

  // Open exported docx / md / txt
  for (const fmt of ['docx', 'md', 'txt', 'html']) {
    const p = path.join(OUT, `export.${fmt}`);
    const pw = app.waitForEvent('window');
    await app.evaluate(({ app: a }, p) => { a.emit('open-file', { preventDefault() {} }, p); }, p);
    const w3 = await pw;
    await w3.waitForSelector('.ProseMirror');
    await w3.waitForTimeout(900);
    const t = await w3.evaluate(() => window.__folio.editor.getText());
    check(`reopen ${fmt}`, t.includes('Quarterly') && t.includes('Goals'), `${t.length} chars`);
    await w3.screenshot({ path: `${OUT}/10-reopen-${fmt}.png` });
    if (fmt === 'docx') {
      // first save over docx prompts; choose overwrite (response 1)
      await setNext(app, { msg: 1 });
      await w3.evaluate(() => window.__folio.editor.commands.insertContent(' edited'));
      await w3.evaluate(() => window.__folio.runCommand('save'));
      await w3.waitForTimeout(1200);
      const st3 = await w3.evaluate(() => document.getElementById('saveState').textContent);
      check('save over docx', /^Saved/.test(st3), st3);
    }
  }

  // Dirty close prompt -> Don't Save (1)
  await F(() => window.__folio.editor.commands.insertContent(' unsaved'));
  await win.waitForTimeout(300);
  await setNext(app, { msgSync: 1 });
  const count = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length);
  await app.evaluate(({ BrowserWindow }) => { for (const w of BrowserWindow.getAllWindows()) w.close(); });
  await new Promise((r) => setTimeout(r, 1000));
  const fails = results.filter((r) => r[0] === 'FAIL');
  console.log(`\n${results.length - fails.length}/${results.length} passed (windows: ${count})`);
  try { await app.close(); } catch {}
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error('TEST CRASH', e); process.exit(2); });
