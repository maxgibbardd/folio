// Superscript and subscript: shortcuts, toolbar buttons, and the cursor that moves before you type.
const { _electron: electron } = require('playwright-core');
const path = require('path');
const fs = require('fs');
const UD = '/tmp/folio-scripts';
fs.rmSync(UD, { recursive: true, force: true });

(async () => {
  const app = await electron.launch({ executablePath: require('electron'), args: [path.join(__dirname, '..'), '--no-sandbox'], env: { ...process.env, FOLIO_USER_DATA: UD } });
  const win = await app.firstWindow();
  const errors = [];
  win.on('pageerror', (e) => errors.push(e.message));
  await win.waitForSelector('.ProseMirror');
  await win.waitForSelector('#fontBtn');
  const settle = () => win.waitForTimeout(50);
  const type = async (t) => { await win.keyboard.type(t); await settle(); };
  const press = async (...keys) => { for (const k of keys) { await win.keyboard.press(k); await settle(); } };
  const SUP = 'Control+.';
  const SUB = 'Control+,';
  const click = async (name) => { await win.click(`button[title^="${name}"]`); await settle(); };
  const html = () => win.evaluate(() => window.__folio.editor.getHTML());
  const caret = () => win.evaluate(() => {
    const c = document.querySelector('.script-caret');
    if (!c) return null;
    const el = c.closest('sup, sub');
    return { in: el ? el.tagName.toLowerCase() : 'text', native: getComputedStyle(document.querySelector('.ProseMirror')).caretColor, height: parseFloat(getComputedStyle(c, '::after').height) };
  });
  const reset = async (content = '<p></p>') => { await win.evaluate((c) => { const e = window.__folio.editor; e.commands.setContent(c); e.commands.focus('end'); e.view.dispatch(e.state.tr.setStoredMarks([])); }, content); await settle(); };

  let fails = 0;
  let total = 0;
  const check = (name, got, want) => {
    total++;
    const ok = JSON.stringify(got) === JSON.stringify(want);
    if (!ok) fails++;
    console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : JSON.stringify({ got, want }));
  };
  const typed = async (name, want, run, content) => { await reset(content); await run(); check(name, await html(), want); };

  await typed('exponent on and off', '<p>x<sup>2</sup>y</p>', async () => { await type('x'); await press(SUP); await type('2'); await press(SUP); await type('y'); });
  await typed('subscript on and off', '<p>H<sub>2</sub>O</p>', async () => { await type('H'); await press(SUB); await type('2'); await press(SUB); await type('O'); });
  await typed('subscript key in an exponent goes back to text', '<p>x<sup>2</sup>y</p>', async () => { await type('x'); await press(SUP); await type('2'); await press(SUB); await type('y'); });
  await typed('exponent key in a subscript goes back to text', '<p>x<sub>2</sub>y</p>', async () => { await type('x'); await press(SUB); await type('2'); await press(SUP); await type('y'); });
  await typed('same before anything is typed', '<p>xy</p>', async () => { await type('x'); await press(SUP, SUB); await type('y'); });
  await typed('exponent, text, subscript', '<p>x<sup>2</sup><sub>n</sub></p>', async () => { await type('x'); await press(SUP); await type('2'); await press(SUB, SUB); await type('n'); });
  await typed('toolbar buttons', '<p>x<sup>2</sup>y<sub>n</sub></p>', async () => { await type('x'); await click('Superscript'); await type('2'); await click('Superscript'); await type('y'); await click('Subscript'); await type('n'); });
  await typed('selected subscript goes back to text', '<p>n</p>', async () => { await press('Control+a', SUP); }, '<p><sub>n</sub></p>');
  await typed('mixed selection never nests', '<p><sup>x2n</sup></p>', async () => { await press('Control+a', SUP); }, '<p>x<sup>2</sup><sub>n</sub></p>');
  await typed('old nested text goes back to text', '<p>n</p>', async () => { await press('Control+a', SUP); }, '<p><sub><sup>n</sup></sub></p>');

  await reset();
  await type('x');
  const height = () => win.evaluate(() => document.querySelector('.ProseMirror > p').getBoundingClientRect().height);
  const line = await height();
  check('normal cursor', await caret(), null);
  await press(SUP);
  const up = await caret();
  check('cursor rises', [up?.in, up?.native, up?.height > 5], ['sup', 'rgba(0, 0, 0, 0)', true]);
  check('button lit', await win.evaluate(() => [...document.querySelectorAll('#toolbar .active')].map((b) => b.title.split(' ')[0])), ['Superscript']);
  check('line stays put', await height(), line);
  await type('2');
  check('normal cursor once typing', await caret(), null);
  await press(SUP);
  check('cursor comes back down', (await caret())?.in, 'text');
  await press('ArrowLeft');
  check('moving away restores the cursor', await caret(), null);
  await reset();
  await press(SUB);
  check('cursor drops on a blank line', (await caret())?.in, 'sub');
  check('cursor is not saved in the document', await html(), '<p></p>');

  await win.setViewportSize({ width: 1180, height: 800 });
  await settle();
  check('toolbar fits the default window', await win.evaluate(() => { const t = document.getElementById('toolbar'); return t.scrollWidth <= t.clientWidth; }), true);

  // Light / dark shortcut.
  await app.evaluate(({ nativeTheme }) => { nativeTheme.themeSource = 'light'; });
  await win.waitForTimeout(200);
  const theme = () => win.evaluate(() => document.documentElement.dataset.theme);
  const radio = () => app.evaluate(({ Menu }) => Menu.getApplicationMenu().items.find((i) => i.label === 'View').submenu.items.find((i) => i.label === 'Appearance').submenu.items.find((i) => i.checked)?.label);
  for (const want of ['dark', 'light']) {
    await app.evaluate(({ BrowserWindow }) => {
      const wc = BrowserWindow.getAllWindows()[0].webContents;
      wc.focus();
      const key = { keyCode: 'D', modifiers: [process.platform === 'darwin' ? 'cmd' : 'ctrl', 'shift'] };
      wc.sendInputEvent({ type: 'keyDown', ...key });
      wc.sendInputEvent({ type: 'keyUp', ...key });
    });
    await win.waitForTimeout(400);
    check(`shortcut switches to ${want}`, [await theme(), (await radio())?.toLowerCase()], [want, want]);
  }
  check('no page errors', errors, []);
  console.log(`\n${total} checks, ${fails} failed`);
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.destroy()));
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error('TEST CRASH', e); process.exit(2); });
