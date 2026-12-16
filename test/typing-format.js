// The font must survive edits that leave the cursor on a blank line (bullets, styles, tables...).
const { _electron: electron } = require('playwright-core');
const path = require('path');
const fs = require('fs');
const UD = '/tmp/folio-typing';
fs.rmSync(UD, { recursive: true, force: true });
const GEORGIA = 'Georgia, serif';

(async () => {
  const app = await electron.launch({ executablePath: require('electron'), args: [path.join(__dirname, '..'), '--no-sandbox'], env: { ...process.env, FOLIO_USER_DATA: UD } });
  const win = await app.firstWindow();
  const errors = [];
  win.on('pageerror', (e) => errors.push(e.message));
  await win.waitForSelector('.ProseMirror');
  await win.waitForSelector('#fontBtn');
  const settle = () => win.waitForTimeout(40); // let the editor pick up the new selection
  const type = async (t) => { await win.keyboard.type(t); await settle(); };
  const press = async (...keys) => { for (const k of keys) { await win.keyboard.press(k); await settle(); } };
  const cmd = async (n, a) => { await win.evaluate(([n, a]) => window.__folio.runCommand(n, a), [n, a]); await settle(); };
  const chain = async (name, arg) => { await win.evaluate(([n, a]) => window.__folio.editor.chain().focus()[n](a).run(), [name, arg]); await settle(); };
  const font = () => chain('setFontFamily', GEORGIA);
  const size = () => chain('setFontSize', '14pt');
  const pickFont = async (label) => { await win.click('#fontBtn'); await win.getByText(label, { exact: true }).last().click(); await settle(); };
  const pickStyle = async (label) => { await win.click('#styleBtn'); await win.getByText(label, { exact: true }).last().click(); await settle(); };
  // "Hello" in Georgia through select-all, then a new line.
  const start = async () => { await type('Hello'); await press('Control+a'); await font(); await press('End', 'Enter'); };
  const abcBullet = async () => { await start(); await type('- '); await type('abc'); };

  const georgia = { fontFamily: GEORGIA };
  const inter = { fontFamily: null };
  const cases = [
    // Reported: pick Georgia, type a sentence, Enter, start a bullet -> Inter.
    ['pick font, sentence, Enter, "- "', georgia, async () => { await pickFont('Georgia'); await type('A sentence.'); await press('Enter'); await type('- '); }],
    ['pick font, sentence, Enter, bullet button', georgia, async () => { await pickFont('Georgia'); await type('A sentence.'); await press('Enter'); await win.click('button[title^="Bulleted list"]'); await settle(); }],
    ['bullet added then removed with the button', georgia, async () => { await start(); await cmd('bulletList'); await cmd('bulletList'); }],
    ['bullet added then Backspace', georgia, async () => { await start(); await cmd('bulletList'); await press('Backspace'); }],
    ['bullet text and bullet deleted', georgia, async () => { await abcBullet(); await press('Backspace', 'Backspace', 'Backspace', 'Backspace'); }],
    ['Enter twice to leave the list', georgia, async () => { await abcBullet(); await press('Enter', 'Enter'); }],
    // Reported: start a bullet, pick Georgia on it, type, Enter, Enter -> Inter.
    ['pick font on a bullet, type, Enter twice', georgia, async () => { await type('- '); await pickFont('Georgia'); await type('An item'); await press('Enter', 'Enter'); }],
    ['second bullet, Backspace', georgia, async () => { await abcBullet(); await press('Enter', 'Backspace'); }],
    ['nested bullet', georgia, async () => { await abcBullet(); await press('Enter', 'Tab'); }],
    ['numbered list', georgia, async () => { await start(); await type('1. '); }],
    ['checklist', georgia, async () => { await start(); await type('[ ] '); }],
    ['quote', georgia, async () => { await start(); await type('> '); }],
    ['heading', georgia, async () => { await start(); await type('# '); }],
    // Reported: Heading 1, pick Georgia, switch to Heading 2 without typing -> Inter.
    ['Heading 1, pick font, Heading 2', georgia, async () => { await pickStyle('Heading 1'); await pickFont('Georgia'); await pickStyle('Heading 2'); }],
    ['Heading 1, pick font, Normal text', georgia, async () => { await pickStyle('Heading 1'); await pickFont('Georgia'); await pickStyle('Normal text'); }],
    ['pick font, Title, Heading 3', georgia, async () => { await pickFont('Georgia'); await pickStyle('Title'); await pickStyle('Heading 3'); }],
    ['heading with a chosen size, indent', { fontFamily: GEORGIA, fontSize: '14pt' }, async () => { await pickStyle('Heading 1'); await pickFont('Georgia'); await size(); await cmd('indent'); }],
    ['indent', georgia, async () => { await start(); await cmd('indent'); }],
    ['line spacing', georgia, async () => { await start(); await cmd('lineHeight', '2'); }],
    ['horizontal line', georgia, async () => { await start(); await type('---'); }],
    ['page break', georgia, async () => { await start(); await cmd('pageBreak'); }],
    ['table cell', georgia, async () => { await start(); await cmd('table'); }],
    ['next table cell', georgia, async () => { await start(); await cmd('table'); await press('Tab'); }],
    ['leave a blank line and come back', georgia, async () => { await start(); await press('ArrowUp', 'ArrowDown'); }],
    ['blank line inside a select-all font change', georgia, async () => { await type('Hello'); await press('Enter', 'Enter'); await type('World'); await press('Control+a'); await font(); await press('Control+End', 'ArrowUp'); }],
    ['blank line above the first text', georgia, async () => { await start(); await press('Control+Home', 'Enter', 'ArrowUp'); }],
    ['select all, delete', georgia, async () => { await start(); await press('Control+a', 'Backspace'); }],
    ['select all, type over', georgia, async () => { await start(); await press('Control+a'); }],
    ['undo a bullet', georgia, async () => { await start(); await win.waitForTimeout(600); await cmd('bulletList'); await cmd('undo'); }],
    ['after a code block', georgia, async () => { await start(); await cmd('codeBlock'); await type('x'); await press('Enter', 'Enter', 'Enter'); }],
    ['size survives a bullet', { fontFamily: GEORGIA, fontSize: '14pt' }, async () => { await type('Hello'); await press('Control+a'); await font(); await size(); await press('End', 'Enter'); await type('- '); }],
    ['heading keeps its own size', { fontFamily: GEORGIA, fontSize: null }, async () => { await type('Hello'); await press('Control+a'); await font(); await size(); await press('End', 'Enter'); await type('# '); }],
    // ...without getting in the way of choosing the default font.
    ['default font stays default', inter, async () => { await type('Hello'); await press('Enter'); await type('- '); }],
    ['back to Inter on a blank line', inter, async () => { await start(); await pickFont('Inter'); }],
    ['back to Inter, then bullet', inter, async () => { await start(); await pickFont('Inter'); await type('- '); }],
    ['clear formatting on a blank line', inter, async () => { await start(); await cmd('clearFormatting'); }],
    ['code block has no font', inter, async () => { await start(); await cmd('codeBlock'); }],
    ['link does not leak into a new bullet', { link: false }, async () => { await chain('insertContent', '<a href="https://psu.edu">PSU</a>'); await press('Enter'); await type('- '); }],
    ['bold turned off stays off', { bold: false }, async () => { await cmd('bold'); await type('Hi'); await press('Enter'); await cmd('bold'); await type('- '); }],
  ];

  let fails = 0;
  for (const [name, want, run] of cases) {
    await win.evaluate(() => {
      const { editor } = window.__folio;
      editor.commands.setContent('<p></p>');
      editor.commands.focus('start');
      editor.view.dispatch(editor.state.tr.setStoredMarks([]));
    });
    await settle();
    await run();
    const label = await win.evaluate(() => document.querySelector('#fontBtn span').textContent);
    await type('ZZ');
    const got = await win.evaluate(() => {
      let out = null;
      window.__folio.editor.state.doc.descendants((n) => {
        if (!n.isText || !n.text.includes('ZZ')) return;
        const has = (t) => n.marks.some((m) => m.type.name === t);
        const st = n.marks.find((m) => m.type.name === 'textStyle')?.attrs || {};
        out = { fontFamily: st.fontFamily || null, fontSize: st.fontSize || null, bold: has('bold'), link: has('link') };
      });
      return out || { html: window.__folio.editor.getHTML() };
    });
    let ok = Object.entries(want).every(([k, v]) => got[k] === v);
    // The toolbar has to agree with what gets typed.
    if (want.fontFamily === GEORGIA && label !== 'Georgia') ok = false;
    if (!ok) fails++;
    console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : JSON.stringify({ got, label }));
  }
  if (errors.length) { fails++; console.log('FAIL page errors', errors); }
  console.log(`\n${cases.length} cases, ${fails} failed`);
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.destroy()));
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error('TEST CRASH', e); process.exit(2); });
