// Equations: typing, clicking, editing, and surviving every file format.
const { _electron: electron } = require('playwright-core');
const path = require('path');
const fs = require('fs');
const JSZip = require('jszip');
const OUT = '/tmp/folio-equations';
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });

// What should come back after a trip through Word. [LaTeX, expected if Word's version reads differently]
const SAMPLES = [
  ['x^{2^n}'], ['x_{a_b}'], ['x_i^2'], ["f'(x)"], ['\\frac{a+1}{b}'], ['\\sqrt{x}'], ['\\sqrt[3]{x+1}'], ['\\binom{n}{k}'],
  ['\\sum_{i=1}^n i^2+1', '\\sum_{i=1}^n i^2+1'], ['\\int_0^\\infty e^{-x^2}\\,dx', '\\int_0^{\\infty} e^{-x^2}\\,dx'], ['\\prod_k a_k'], ['\\iint f'],
  ['\\lim_{x\\to 0}\\frac{\\sin x}{x}', '\\lim_{x\\to0}\\frac{\\sin x}{x}'], ['\\sin^2\\theta+\\cos^2\\theta=1'], ['\\left\\{\\frac{a}{b}\\right.'],
  ['\\left(\\frac{a}{b}\\right)^2'], ['\\left[\\frac{1}{2}\\right]'], ['|x|'], ['\\begin{bmatrix} a & b \\\\ c & d \\end{bmatrix}'], ['\\begin{pmatrix} 1 \\\\ 2 \\end{pmatrix}'],
  ['\\begin{cases} 1 & x>0 \\\\ 0 & \\text{if not} \\end{cases}'], ['\\begin{aligned} a & =b \\\\ c & =d \\end{aligned}'],
  ['\\vec{v}\\cdot\\hat{x}'], ['\\overline{ab}'], ['\\underbrace{a+b}_n'], ['\\alpha+\\beta\\le\\Gamma\\ne\\infty'], ['\\mathbb{R}\\to\\mathbf{v}'], ['\\boxed{E=mc^2}'], ['\\cancel{x}'],
  ['a<b>c'], ['50\\%\\text{ of \\$5}'], ['\\operatorname{foo}(x)'], ['{n \\choose 2}', '\\binom{n}{2}'],
];

(async () => {
  const app = await electron.launch({ executablePath: require('electron'), args: [path.join(__dirname, '..'), '--no-sandbox'], env: { ...process.env, FOLIO_USER_DATA: path.join(OUT, 'userdata') } });
  await app.evaluate(({ dialog }) => {
    global.__next = {};
    dialog.showSaveDialog = async () => (global.__next.save ? { canceled: false, filePath: global.__next.save } : { canceled: true });
    dialog.showMessageBox = async () => ({ response: 1 });
    dialog.showErrorBox = (t, m) => { global.__lastError = `${t}: ${m}`; };
  });
  const win = await app.firstWindow();
  const errors = [];
  const watch = (w) => { w.on('pageerror', (e) => errors.push(e.message)); w.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); };
  watch(win);
  await win.waitForSelector('#fontBtn');
  await win.setViewportSize({ width: 1180, height: 860 });
  const settle = (t = 60) => win.waitForTimeout(t);
  const type = async (t) => { await win.keyboard.type(t); await settle(); };
  const press = async (...keys) => { for (const k of keys) { await win.keyboard.press(k); await settle(); } };
  const cmd = async (n, a) => { await win.evaluate(([n, a]) => window.__folio.runCommand(n, a), [n, a]); await settle(); };
  const piece = async (title) => { await win.click(`.eq-keys button[title="${title}"]`); await settle(); };
  const set = async (html = '<p></p>') => { await win.evaluate((h) => { const e = window.__folio.editor; e.commands.setContent(h); e.commands.focus('end'); e.view.dispatch(e.state.tr.setStoredMarks([])); }, html); await settle(); };
  // The document as text, with equations in guillemets.
  const readDoc = (w) => w.evaluate(() => { const out = []; window.__folio.editor.state.doc.descendants((n) => { if (n.isTextblock) { let s = ''; n.forEach((c) => { s += c.isText ? c.text : c.type.name === 'equation' ? `«${c.attrs.latex}»` : '?'; }); out.push(s); return false; } return true; }); return out; });
  const read = async () => (await readDoc(win)).join('|');
  const panelOpen = () => win.evaluate(() => !document.getElementById('popover').hidden && !!document.querySelector('.eq-panel'));
  const box = () => win.evaluate(() => document.querySelector('.eq-input')?.value);

  let fails = 0; let total = 0;
  const check = (name, got, want) => {
    total++;
    const ok = JSON.stringify(got) === JSON.stringify(want);
    if (!ok) fails++;
    console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : JSON.stringify({ got, want }));
  };
  const OPEN = 'Control+Shift+M';

  // ---- typing
  await set(); await type('a '); await press(OPEN); await type('x^{2^n'); await press('Enter'); await type(' b');
  check('type an equation', await read(), 'a «x^{2^n}» b');
  await set(); await type('a '); await press(OPEN); await type('y'); await press('Control+.'); await type('2'); await press('Tab', 'Control+,'); await type('i'); await press('Enter');
  check('exponent and subscript keys work inside', await read(), 'a «y^{2}_{i}»');
  await set(); await press(OPEN); await piece('Fraction'); await type('a'); await press('Tab'); await type('b'); await press('Tab'); await type('+1'); await press('Enter');
  check('click a fraction, Tab through it', await read(), '«\\frac{a}{b}+1»');
  await set(); await press(OPEN); await type('ab'); await press('Shift+ArrowLeft'); await piece('Square root'); await press('Enter');
  check('a piece wraps the selected text', await read(), '«a\\sqrt{b}»');
  await set(); await press(OPEN); await win.click('.eq-keys button[title="\\\\pi"]'); await type('r'); await press('Enter');
  check('\\pi then r stays \\pi r', await read(), '«\\pi r»');
  await set(); await type('so $$x^2$$ works'); check('$$...$$ while typing', await read(), 'so «x^2» works');
  await set(); await type('$$ to $$ or $$$ for $5-$10'); check('dollar signs stay text', await read(), '$$ to $$ or $$$ for $5-$10');
  await set('<p>x^2</p>'); await press('Shift+Home', OPEN); check('selected text is used', await box(), 'x^2'); await press('Enter'); check('selected text is replaced', await read(), '«x^2»');
  await set('<p>one</p><p>two</p>'); await press('Control+a', OPEN); await type('x'); await press('Enter'); check('select all never wipes the document', await read(), 'one|two«x»');

  // ---- editing
  await set('<p>a <span data-equation="x"></span> b</p>');
  await settle(700); // a new undo step
  await win.click('.ProseMirror .equation'); await settle(); await type('+1'); await press('Enter'); await type('!');
  check('click to edit, cursor lands after it', await read(), 'a «x+1»! b');
  await press('Control+z'); if ((await read()).includes('+1')) await press('Control+z'); check('undo', await read(), 'a «x» b');
  await win.click('.ProseMirror .equation'); await settle(); await type('zzz'); await press('Escape'); check('Esc changes nothing', [await read(), await panelOpen()], ['a «x» b', false]);
  await win.click('.ProseMirror .equation'); await settle(); await type('y'); await win.mouse.click(590, 700); await settle(); check('clicking away keeps it', await read(), 'a «xy» b');
  await win.click('.ProseMirror .equation'); await settle(); await press('Control+a', 'Backspace', 'Enter'); check('emptying it removes it', await read(), 'a  b');
  await set('<p>ab</p>'); await press(OPEN, 'Escape'); check('canceling a new one adds nothing', await read(), 'ab');
  await set('<p>ab</p>'); await press(OPEN); await win.mouse.click(590, 700); await settle(); check('clicking away when empty adds nothing', await read(), 'ab');
  await set('<p>a<span data-equation="x"></span></p>'); await press('Backspace'); await press('Backspace'); check('Backspace deletes it', (await read()).includes('«'), false);
  await set('<p><span data-equation="x"></span></p>'); await press('ArrowLeft', 'Enter'); check('arrow to it, Enter opens it', await box(), 'x'); await press('Escape');
  await set(); await press(OPEN); await type('\\frac{1}{'); await press('Delete', 'Enter'); check('unfinished stays open', [await panelOpen(), await read()], [true, '']);
  await press('Escape'); await set(); await press(OPEN); await type('\\frac{a}'); check('shows what is still missing', await win.evaluate(() => [document.querySelector('.eq-hint').textContent, document.querySelector('.eq-preview').textContent.includes('□')]), ['Keep going: fill in the empty box with { }', true]);
  await press('Control+a'); await type('\\frac{1}{'); await press('Delete');
  await win.mouse.click(590, 700); await settle(); check('unfinished is kept as text to fix', [await read(), await win.evaluate(() => document.querySelector('.ProseMirror .equation').className.includes('broken'))], ['«\\frac{1}{»', true]);
  await set('<pre><code>x</code></pre>'); await win.evaluate(() => window.__folio.editor.commands.focus('start')); await press(OPEN); check('not inside code', await panelOpen(), false);
  await set(); await win.evaluate(() => window.__folio.editor.chain().focus().setFontFamily('Georgia, serif').setColor('#ff0000').run()); await press(OPEN); await type('x'); await press('Enter'); await type('ZZ');
  check('font and color carry through', await win.evaluate(() => { let m; window.__folio.editor.state.doc.descendants((n) => { if (n.isText) m = n.marks[0].attrs; }); return [m.fontFamily, m.color, getComputedStyle(document.querySelector('.ProseMirror .katex')).color]; }), ['Georgia, serif', '#ff0000', 'rgb(255, 0, 0)']);
  await set('<p><span data-equation="\\sum_i x"></span></p><p>a <span data-equation="\\sum_i x"></span></p>');
  check('alone on a line is drawn bigger', await win.evaluate(() => { const [a, b] = [...document.querySelectorAll('.ProseMirror .equation')].map((e) => e.getBoundingClientRect().height); return a > b; }), true);
  check('toolbar fits the default window', await win.evaluate(() => { const t = document.getElementById('toolbar'); return t.scrollWidth <= t.clientWidth; }), true);
  check('counts as a non-empty document', await win.evaluate(() => { window.__folio.editor.commands.setContent('<p><span data-equation="x"></span></p>'); return window.__folio.editor.isEmpty; }), false);

  // ---- files
  const escA = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const eq = (l) => `<span data-equation="${escA(l)}"></span>`;
  const extra = `<h2>Title ${eq('E=mc^2')}</h2><p style="text-align: center">${eq('a+b')}</p><ul><li><p>item ${eq('x_1')} end</p></li></ul><table><tbody><tr><td><p>cell ${eq('|y|')}</p></td><td><p>b</p></td></tr></tbody></table><table><tbody><tr><th><p>h ${eq('|z|')}</p></th></tr><tr><td><p>${eq('w^2')}</p></td></tr></tbody></table><p>Pay $5 or $10, not $x$ or $$y$$.</p>`;
  await set(SAMPLES.map(([l]) => `<p>In line ${eq(l)} here</p><p>${eq(l)}</p>`).join('') + extra);
  check('every sample draws', await win.evaluate(() => [...document.querySelectorAll('.ProseMirror .equation.broken')].map((e) => `${e.textContent}: ${e.title}`)), []);
  const before = await readDoc(win);
  for (const fmt of ['folio', 'html', 'md', 'docx', 'txt', 'pdf']) {
    const p = path.join(OUT, `out.${fmt}`);
    await app.evaluate((_e, p) => { global.__next.save = p; global.__lastError = null; }, p);
    await cmd('export', fmt === 'folio' ? 'html' : fmt); // .folio and .html share a writer
    for (let i = 0; i < 60 && !fs.existsSync(p); i++) await settle(100);
    await settle(400);
    const err = await app.evaluate(() => global.__lastError);
    if (!fs.existsSync(p)) { check(`export ${fmt}`, err, 'a file'); continue; }
    if (fmt === 'pdf') { check('export pdf', fs.statSync(p).size > 20000, true); continue; }
    const opened = app.waitForEvent('window');
    await app.evaluate(({ app: a }, p) => { a.emit('open-file', { preventDefault() {} }, p); }, p);
    const w2 = await opened; watch(w2);
    await w2.waitForSelector('#fontBtn'); await w2.waitForTimeout(900);
    const after = (await readDoc(w2)).filter((l) => l.trim());
    const clean = (l) => l.replace(/\s+/g, ' ').trim();
    if (fmt === 'txt') { check('text export has the LaTeX', after.slice(0, 2), ['In line x^{2^n} here', 'x^{2^n}']); continue; }
    if (fmt === 'docx') {
      const want = [...SAMPLES.flatMap(([l, w]) => [`In line «${w || l}» here`, `«${w || l}»`]), 'Title «E=mc^2»', '«a+b»', 'item «x_1» end', 'cell «|y|»', 'b', 'h «|z|»', '«w^2»', 'Pay $5 or $10, not $x$ or $$y$$.'];
      after.forEach((l, i) => { if (l !== want[i]) console.log('   ', JSON.stringify({ got: l, want: want[i] })); });
      check('reopen docx', after.map(clean), want.map(clean));
      const xml = await (await JSZip.loadAsync(fs.readFileSync(p))).file('word/document.xml').async('string');
      check('docx has real Word equations', [(xml.match(/<m:oMath>/g) || []).length, (xml.match(/<m:oMathPara>/g) || []).length, /[\uE0F0-\uE0F2]/.test(xml)], [SAMPLES.length * 2 + 6, SAMPLES.length + 2, false]);
    } else {
      const want = before.map((l) => (fmt === 'md' ? l.replace('«|z|»', '«\\vert z\\vert»').replace(/\n/g, ' ') : l)).filter((l) => l.trim()).map(clean);
      const got = after.map(clean);
      got.forEach((l, i) => { if (l !== want[i]) console.log('   ', JSON.stringify({ got: l, want: want[i] })); });
      check(`reopen ${fmt}`, got, want);
    }
    check(`reopen ${fmt}: all draw`, await w2.evaluate(() => document.querySelectorAll('.ProseMirror .equation.broken').length), 0);
  }
  check('no errors', errors, []);
  console.log(`\n${total} checks, ${fails} failed`);
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.destroy()));
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error('TEST CRASH', e); process.exit(2); });
