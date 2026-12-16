'use strict';
// Folio: a local, offline, distraction-free document editor.
const {
  app, BrowserWindow, Menu, dialog, ipcMain, shell, session, nativeTheme,
} = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

const APP_NAME = 'Folio';
app.setName(APP_NAME);
if (process.env.FOLIO_USER_DATA) app.setPath('userData', process.env.FOLIO_USER_DATA);

const isMac = process.platform === 'darwin';
const SUPPORTED = ['.folio', '.docx', '.md', '.markdown', '.txt', '.html', '.htm'];

// ---------------------------------------------------------------- settings
const settingsPath = () => path.join(app.getPath('userData'), 'settings.json');
const defaultSettings = { theme: 'system', autosave: true, spellcheck: true, recent: [], bounds: null };
let settings = { ...defaultSettings };

function loadSettings() {
  try {
    settings = { ...defaultSettings, ...JSON.parse(fs.readFileSync(settingsPath(), 'utf8')) };
  } catch { settings = { ...defaultSettings }; }
  settings.recent = (settings.recent || []).filter((p) => typeof p === 'string');
}
function saveSettings() {
  try {
    fs.mkdirSync(path.dirname(settingsPath()), { recursive: true });
    fs.writeFileSync(settingsPath(), JSON.stringify(settings, null, 2));
  } catch (e) { console.error('settings save failed', e); }
}
function addRecent(p) {
  settings.recent = [p, ...settings.recent.filter((r) => r !== p)].slice(0, 12);
  saveSettings();
  if (isMac) app.addRecentDocument(p);
  buildMenu();
}

// ---------------------------------------------------------------- recovery
const recoveryDir = () => path.join(app.getPath('userData'), 'recovery');
function recoveryFile(win) { return path.join(recoveryDir(), `window-${win.__docId}.json`); }
function clearRecovery(win) {
  try { fs.unlinkSync(recoveryFile(win)); } catch { /* none */ }
}

// ---------------------------------------------------------------- windows
const state = new Map(); // webContents.id -> { path, dirty, empty, format }
let docCounter = Date.now();

function formatFromPath(p) {
  const ext = path.extname(p || '').toLowerCase();
  if (ext === '.docx') return 'docx';
  if (ext === '.md' || ext === '.markdown') return 'md';
  if (ext === '.txt') return 'txt';
  if (ext === '.html' || ext === '.htm') return 'html';
  return 'folio';
}

function updateTitle(win) {
  const s = state.get(win.webContents.id);
  if (!s) return;
  const name = s.path ? path.basename(s.path) : 'Untitled document';
  win.setTitle(`${name}${s.dirty ? ' •' : ''}`);
  if (isMac) {
    win.setRepresentedFilename(s.path || '');
    win.setDocumentEdited(!!s.dirty);
  }
}

function createWindow(opts = {}) {
  const focused = BrowserWindow.getFocusedWindow();
  const saved = settings.bounds || {};
  const bounds = { width: saved.width || 1180, height: saved.height || 860 };
  if (focused) {
    const [x, y] = focused.getPosition();
    bounds.x = x + 28; bounds.y = y + 28;
  }
  const win = new BrowserWindow({
    ...bounds,
    minWidth: 640,
    minHeight: 420,
    title: 'Untitled document',
    show: false,
    backgroundColor: nativeTheme.shouldUseDarkColors && settings.theme !== 'light' ? '#1b1c1f' : '#f3f3f1',
    titleBarStyle: isMac ? 'hiddenInset' : 'default',
    trafficLightPosition: isMac ? { x: 16, y: 17 } : undefined,
    autoHideMenuBar: false,
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: settings.spellcheck,
    },
  });
  win.__docId = docCounter++;
  const id = win.webContents.id;
  state.set(id, {
    path: opts.filePath || null, dirty: false, empty: !opts.filePath && !opts.recovered, format: 'folio', forceClose: false,
  });

  win.loadFile(path.join(__dirname, 'dist', 'index.html'));

  win.webContents.once('did-finish-load', () => {
    win.webContents.send('app:init', {
      platform: process.platform,
      theme: settings.theme,
      autosave: settings.autosave,
      dark: nativeTheme.shouldUseDarkColors,
    });
    if (opts.filePath) loadFileIntoWindow(win, opts.filePath);
    else if (opts.recovered) {
      win.webContents.send('doc:load', {
        kind: 'html', content: opts.recovered.html, meta: opts.recovered.meta,
        path: null, name: 'Recovered document', format: 'folio', recovered: true,
      });
    }
    win.show();
  });

  // Never navigate away or open new windows inside the app.
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  // Right-click menu: spelling suggestions, clipboard, table tools.
  win.webContents.on('context-menu', (_e, params) => {
    const s = state.get(id) || {};
    const items = [];
    if (params.misspelledWord) {
      for (const sug of params.dictionarySuggestions.slice(0, 6)) {
        items.push({ label: sug, click: () => win.webContents.replaceMisspelling(sug) });
      }
      if (!params.dictionarySuggestions.length) items.push({ label: 'No suggestions', enabled: false });
      items.push({
        label: 'Add to dictionary',
        click: () => win.webContents.session.addWordToSpellCheckerDictionary(params.misspelledWord),
      });
      items.push({ type: 'separator' });
    }
    if (params.isEditable) {
      items.push(
        { role: 'cut', enabled: params.editFlags.canCut },
        { role: 'copy', enabled: params.editFlags.canCopy },
        { role: 'paste', enabled: params.editFlags.canPaste },
        { label: 'Paste without formatting', click: () => win.webContents.pasteAndMatchStyle() },
        { type: 'separator' },
        { label: 'Link…', click: () => cmd(win, 'link') },
        { label: 'Clear formatting', click: () => cmd(win, 'clearFormatting') },
      );
      if (s.inTable) {
        items.push(
          { type: 'separator' },
          { label: 'Insert row above', click: () => cmd(win, 'addRowBefore') },
          { label: 'Insert row below', click: () => cmd(win, 'addRowAfter') },
          { label: 'Insert column left', click: () => cmd(win, 'addColumnBefore') },
          { label: 'Insert column right', click: () => cmd(win, 'addColumnAfter') },
          { label: 'Delete row', click: () => cmd(win, 'deleteRow') },
          { label: 'Delete column', click: () => cmd(win, 'deleteColumn') },
          { label: 'Merge or split cells', click: () => cmd(win, 'mergeOrSplit') },
          { label: 'Toggle header row', click: () => cmd(win, 'toggleHeaderRow') },
          { label: 'Delete table', click: () => cmd(win, 'deleteTable') },
        );
      }
    } else if (params.selectionText) {
      items.push({ role: 'copy' });
    }
    if (items.length) Menu.buildFromTemplate(items).popup({ window: win });
  });

  win.on('focus', () => buildMenu());

  win.on('close', (e) => {
    const s = state.get(id);
    if (!s || s.forceClose || !s.dirty) { clearRecovery(win); return; }
    e.preventDefault();
    const name = s.path ? path.basename(s.path) : 'this document';
    const choice = dialog.showMessageBoxSync(win, {
      type: 'warning',
      buttons: ['Save', "Don't Save", 'Cancel'],
      defaultId: 0,
      cancelId: 2,
      message: `Save changes to ${name}?`,
      detail: 'Your changes will be lost if you don’t save them.',
    });
    if (choice === 0) {
      win.webContents.send('menu:command', { name: 'save', closeAfter: true });
    } else if (choice === 1) {
      s.forceClose = true;
      clearRecovery(win);
      win.close();
    }
  });

  const rememberSize = () => {
    if (win.isDestroyed() || win.isMaximized() || win.isFullScreen() || win.isMinimized()) return;
    const [width, height] = win.getSize();
    settings.bounds = { width, height };
  };
  win.on('resize', rememberSize);
  win.on('closed', () => { state.delete(id); saveSettings(); buildMenu(); });
  return win;
}

function cmd(win, name, arg) {
  if (win && !win.isDestroyed()) win.webContents.send('menu:command', { name, arg });
}
function focusedCmd(name, arg) {
  return () => cmd(BrowserWindow.getFocusedWindow(), name, arg);
}

// ---------------------------------------------------------------- file IO
async function readDocument(filePath) {
  const format = formatFromPath(filePath);
  if (format === 'docx') {
    const mammoth = require('mammoth');
    const { takeEquations } = require('./docx-math');
    const { buffer, restore } = await takeEquations(fs.readFileSync(filePath));
    const result = await mammoth.convertToHtml(
      { buffer },
      { styleMap: ['u => u', 'strike => s', "br[type='page'] => hr.page-break", "p[style-name='Title'] => h1:fresh", "p[style-name='Subtitle'] => h2:fresh"] },
    );
    const html = restore(result.value).replace(/<p>\s*<hr class="page-break"\s*\/?>\s*<\/p>/g, '<div data-page-break=""></div>');
    return { kind: 'html', content: html, format };
  }
  const text = fs.readFileSync(filePath, 'utf8');
  if (format === 'md') return { kind: 'markdown', content: text, format };
  if (format === 'txt') return { kind: 'text', content: text, format };
  return { kind: 'htmlDocument', content: text, format };
}

async function loadFileIntoWindow(win, filePath) {
  try {
    const doc = await readDocument(filePath);
    const s = state.get(win.webContents.id);
    Object.assign(s, { path: filePath, format: doc.format, dirty: false, empty: false, overwriteOk: false });
    win.webContents.send('doc:load', { ...doc, path: filePath, name: path.basename(filePath) });
    addRecent(filePath);
    updateTitle(win);
  } catch (err) {
    dialog.showErrorBox('Couldn’t open file', `${filePath}\n\n${err.message}`);
    settings.recent = settings.recent.filter((r) => r !== filePath);
    saveSettings(); buildMenu();
  }
}

function openPath(filePath) {
  if (!filePath || !fs.existsSync(filePath)) {
    if (filePath) dialog.showErrorBox('File not found', filePath);
    return;
  }
  // Focus the window if this file is already open.
  for (const w of BrowserWindow.getAllWindows()) {
    const s = state.get(w.webContents.id);
    if (s && s.path === filePath) { w.show(); w.focus(); return; }
  }
  const focused = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0];
  const fs_ = focused && state.get(focused.webContents.id);
  if (focused && fs_ && fs_.empty && !fs_.dirty && !fs_.path) loadFileIntoWindow(focused, filePath);
  else createWindow({ filePath });
}

async function showOpenDialog() {
  const win = BrowserWindow.getFocusedWindow();
  const res = await dialog.showOpenDialog(win, {
    title: 'Open',
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: 'Documents', extensions: ['folio', 'docx', 'md', 'markdown', 'txt', 'html', 'htm'] },
      { name: 'All files', extensions: ['*'] },
    ],
  });
  if (!res.canceled) res.filePaths.forEach(openPath);
}

const SAVE_FILTERS = [
  { name: 'Folio document', extensions: ['folio'] },
  { name: 'Word document', extensions: ['docx'] },
  { name: 'Markdown', extensions: ['md'] },
  { name: 'Web page', extensions: ['html'] },
  { name: 'Plain text', extensions: ['txt'] },
];

function wrapHtmlDocument(payload, title) {
  const meta = JSON.stringify(payload.meta || {}).replace(/'/g, '&#39;');
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="generator" content="Folio">
<meta name="folio-meta" content='${meta}'>
<title>${escapeHtml(title)}</title>
<style>
body{max-width:760px;margin:48px auto;padding:0 24px;font-family:Inter,Arial,Helvetica,sans-serif;font-size:11pt;line-height:1.5;color:#1f1f1f}
table{border-collapse:collapse}td,th{border:1px solid #bbb;padding:6px 8px;vertical-align:top}
img{max-width:100%}blockquote{border-left:3px solid #ccc;margin-left:0;padding-left:16px;color:#555}
pre{background:#f4f4f4;padding:12px;border-radius:6px}ul[data-type=taskList]{list-style:none;padding-left:4px}
ul[data-type=taskList] li{display:flex;gap:8px}ul[data-type=taskList] li>div{flex:1}
.page-break{page-break-after:always;break-after:page}
</style>
</head>
<body>
${payload.html}
</body>
</html>
`;
}
function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

const INCH = 1440; // twips
const PAPER = { // width x height in inches
  letter: [8.5, 11], a4: [8.27, 11.69], legal: [8.5, 14],
};

function htmlForDocx(html) {
  // Fallback only (the editor normally prepares Word-ready HTML). Drop non-embedded images so nothing is fetched.
  html = html.replace(/<img\b(?![^>]*\bsrc="data:)[^>]*>/gi, '');
  // Checklists become plain list items with check glyphs; page breaks get Word's marker.
  return html
    .replace(/<li data-checked="true"[^>]*>(\s*<label>.*?<\/label>)?\s*<div>/gs, '<li>☑ <div>')
    .replace(/<li data-checked="false"[^>]*>(\s*<label>.*?<\/label>)?\s*<div>/gs, '<li>☐ <div>')
    .replace(/<ul data-type="taskList">/g, '<ul style="list-style-type:none">')
    .replace(/<div[^>]*data-page-break[^>]*><\/div>/g, '<div class="page-break" style="page-break-after: always;"></div>');
}

async function buildDocx(payload, title) {
  const HTMLtoDOCX = require('@turbodocx/html-to-docx');
  const page = (payload.meta && payload.meta.page) || {};
  let [w, h] = PAPER[page.size] || PAPER.letter;
  const landscape = page.orientation === 'landscape';
  if (landscape) [w, h] = [h, w];
  const m = page.margins || { top: 1, bottom: 1, left: 1, right: 1 };
  const body = payload.docxHtml || htmlForDocx(payload.html);
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title></head><body>${body}</body></html>`;
  const buf = await HTMLtoDOCX(html, null, {
    title,
    creator: 'Folio',
    font: 'Arial',
    fontSize: 22, // half-points: 11pt
    orientation: landscape ? 'landscape' : 'portrait',
    pageSize: { width: Math.round(w * INCH), height: Math.round(h * INCH) },
    margins: {
      top: Math.round(m.top * INCH), bottom: Math.round(m.bottom * INCH),
      left: Math.round(m.left * INCH), right: Math.round(m.right * INCH),
      header: 720, footer: 720, gutter: 0,
    },
    table: { row: { cantSplit: true } },
    footer: !!page.pageNumbers,
    pageNumber: !!page.pageNumbers,
  });
  const equations = payload.equations || [];
  return equations.length ? require('./docx-math').addEquations(buf, equations) : Buffer.from(buf);
}

async function writeDocument(filePath, payload) {
  const format = formatFromPath(filePath);
  const title = path.basename(filePath, path.extname(filePath));
  let data;
  if ((format === 'md' && typeof payload.markdown !== 'string') || (format === 'txt' && typeof payload.text !== 'string')) {
    throw new Error('Internal error: document content for this format was not prepared.');
  }
  if (format === 'docx') data = await buildDocx(payload, title);
  else if (format === 'md') data = payload.markdown;
  else if (format === 'txt') data = payload.text;
  else data = wrapHtmlDocument(payload, title);
  // Write to a temp file first, then rename, so a crash can never leave a half-written document.
  const tmp = `${filePath}.folio-tmp`;
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, filePath);
  return format;
}

ipcMain.handle('file:save', async (e, { payload, saveAs: saveAsArg, silent }) => {
  let saveAs = saveAsArg;
  const win = BrowserWindow.fromWebContents(e.sender);
  const s = state.get(e.sender.id);
  let target = s.path;
  let base = s.path || path.join(app.getPath('documents'), `${payload.suggestedName || 'Untitled document'}.folio`);
  // Files Folio didn't create (Word, web pages) may hold formatting Folio can't keep. Ask once before overwriting.
  if (!saveAs && !silent && target && (s.format === 'docx' || s.format === 'html') && !s.overwriteOk) {
    const kind = s.format === 'docx' ? 'Word file' : 'web page';
    const { response } = await dialog.showMessageBox(win, {
      type: 'question',
      buttons: ['Save as Folio Document\u2026', `Overwrite ${kind}`, 'Cancel'],
      defaultId: 0,
      cancelId: 2,
      message: `Save over the original ${kind}?`,
      detail: s.format === 'docx'
        ? 'Word features Folio doesn\u2019t support (comments, tracked changes, headers and footers, some layout) will be removed from the original file. Saving as a Folio document keeps the original untouched.'
        : 'Folio will rewrite this page with its own layout. Saving as a Folio document keeps the original untouched.',
    });
    if (response === 2) return { ok: false, canceled: true };
    if (response === 0) {
      saveAs = true;
      base = path.join(path.dirname(s.path), `${path.basename(s.path, path.extname(s.path))}.folio`);
    } else {
      s.overwriteOk = true;
    }
  }
  if (saveAs || !target) {
    const res = await dialog.showSaveDialog(win, {
      title: saveAs ? 'Save As' : 'Save',
      defaultPath: base,
      filters: SAVE_FILTERS,
    });
    if (res.canceled || !res.filePath) return { ok: false, canceled: true };
    target = res.filePath;
    if (!path.extname(target)) target += '.folio';
  }
  try {
    const format = await writeDocument(target, payload);
    Object.assign(s, { path: target, format, dirty: false });
    if (!silent) s.overwriteOk = true;
    clearRecovery(win);
    if (!silent || saveAs) addRecent(target);
    updateTitle(win);
    return { ok: true, path: target, name: path.basename(target), format };
  } catch (err) {
    if (!silent) dialog.showErrorBox('Couldn’t save', `${target}\n\n${err.message}`);
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('file:export', async (e, { payload, format }) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const s = state.get(e.sender.id);
  const base = s.path ? path.basename(s.path, path.extname(s.path)) : (payload.suggestedName || 'Untitled document');
  const ext = { pdf: 'pdf', docx: 'docx', md: 'md', html: 'html', txt: 'txt' }[format];
  const names = { pdf: 'PDF', docx: 'Word document', md: 'Markdown', html: 'Web page', txt: 'Plain text' };
  const dir = s.path ? path.dirname(s.path) : app.getPath('documents');
  const res = await dialog.showSaveDialog(win, {
    title: `Export as ${names[format]}`,
    defaultPath: path.join(dir, `${base}.${ext}`),
    filters: [{ name: names[format], extensions: [ext] }],
  });
  if (res.canceled || !res.filePath) return { ok: false, canceled: true };
  try {
    if (format === 'pdf') {
      const page = (payload.meta && payload.meta.page) || {};
      const m = page.margins || { top: 1, bottom: 1, left: 1, right: 1 };
      // The window's own background color would otherwise show in the PDF margins.
      const prevBg = win.getBackgroundColor();
      win.setBackgroundColor('#ffffff');
      const pdf = await win.webContents.printToPDF({
        pageSize: { letter: 'Letter', a4: 'A4', legal: 'Legal' }[page.size] || 'Letter',
        landscape: page.orientation === 'landscape',
        printBackground: true,
        margins: { top: m.top, bottom: m.bottom, left: m.left, right: m.right },
        displayHeaderFooter: !!page.pageNumbers,
        headerTemplate: '<div></div>',
        footerTemplate: '<div style="width:100%;font-size:9px;color:#777;text-align:center;font-family:Arial,sans-serif;"><span class="pageNumber"></span></div>',
        generateDocumentOutline: true,
      }).finally(() => win.setBackgroundColor(prevBg));
      fs.writeFileSync(res.filePath, pdf);
    } else {
      await writeDocument(res.filePath, payload);
    }
    return { ok: true, path: res.filePath };
  } catch (err) {
    dialog.showErrorBox('Export failed', err.message);
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('file:pick-image', async (e) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const res = await dialog.showOpenDialog(win, {
    title: 'Insert image',
    properties: ['openFile'],
    filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp'] }],
  });
  if (res.canceled || !res.filePaths[0]) return null;
  const p = res.filePaths[0];
  const ext = path.extname(p).slice(1).toLowerCase();
  const mime = { jpg: 'image/jpeg', jpeg: 'image/jpeg', svg: 'image/svg+xml' }[ext] || `image/${ext}`;
  return `data:${mime};base64,${fs.readFileSync(p).toString('base64')}`;
});

ipcMain.on('doc:state', (e, patch) => {
  const s = state.get(e.sender.id);
  if (!s) return;
  const prevDirty = s.dirty;
  Object.assign(s, patch);
  if (prevDirty !== s.dirty) updateTitle(BrowserWindow.fromWebContents(e.sender));
});

ipcMain.on('doc:recovery', (e, data) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  if (!win) return;
  try {
    fs.mkdirSync(recoveryDir(), { recursive: true });
    fs.writeFileSync(recoveryFile(win), JSON.stringify({ ...data, savedAt: Date.now() }));
  } catch { /* best effort */ }
});

ipcMain.on('win:close-force', (e) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const s = state.get(e.sender.id);
  if (s) s.forceClose = true;
  if (win) win.close();
});

ipcMain.on('app:print', (e) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const prevBg = win.getBackgroundColor();
  win.setBackgroundColor('#ffffff');
  win.webContents.print({ printBackground: true }, () => win.setBackgroundColor(prevBg));
});

ipcMain.on('app:open-paths', (_e, paths) => {
  (paths || []).filter((p) => SUPPORTED.includes(path.extname(p).toLowerCase())).forEach(openPath);
});

ipcMain.on('app:open-external', (_e, url) => {
  if (/^(https?:|mailto:)/i.test(url)) shell.openExternal(url);
});

function setTheme(theme) {
  settings.theme = theme; saveSettings();
  nativeTheme.themeSource = theme;
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send('app:theme', theme);
  buildMenu();
}
ipcMain.on('app:set-theme', (_e, theme) => setTheme(theme));

ipcMain.on('app:focus-mode', (e, on) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  if (!win || isMac) return;
  win.setMenuBarVisibility(!on);
});

// ---------------------------------------------------------------- menu
function buildMenu() {
  const recentItems = settings.recent.length
    ? [
      ...settings.recent.map((p) => ({ label: path.basename(p), sublabel: path.dirname(p), click: () => openPath(p) })),
      { type: 'separator' },
      { label: 'Clear Recent', click: () => { settings.recent = []; saveSettings(); if (isMac) app.clearRecentDocuments(); buildMenu(); } },
    ]
    : [{ label: 'No recent documents', enabled: false }];

  const replaceAccel = isMac ? 'Cmd+Shift+H' : 'Ctrl+H';
  const template = [
    ...(isMac ? [{
      label: APP_NAME,
      submenu: [
        { label: `About ${APP_NAME}`, click: focusedCmd('about') },
        { type: 'separator' },
        { role: 'services' },
        { type: 'separator' },
        { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit' },
      ],
    }] : []),
    {
      label: 'File',
      submenu: [
        { label: 'New Document', accelerator: 'CmdOrCtrl+N', click: () => createWindow() },
        { label: 'Open…', accelerator: 'CmdOrCtrl+O', click: showOpenDialog },
        { label: 'Open Recent', submenu: recentItems },
        { type: 'separator' },
        { label: 'Save', accelerator: 'CmdOrCtrl+S', click: focusedCmd('save') },
        { label: 'Save As…', accelerator: 'CmdOrCtrl+Shift+S', click: focusedCmd('saveAs') },
        {
          label: 'Autosave', type: 'checkbox', checked: settings.autosave,
          click: (item) => {
            settings.autosave = item.checked; saveSettings();
            for (const w of BrowserWindow.getAllWindows()) w.webContents.send('app:autosave', settings.autosave);
          },
        },
        { type: 'separator' },
        {
          label: 'Export As',
          submenu: [
            { label: 'PDF…', click: focusedCmd('export', 'pdf') },
            { label: 'Word (.docx)…', click: focusedCmd('export', 'docx') },
            { label: 'Markdown (.md)…', click: focusedCmd('export', 'md') },
            { label: 'Web page (.html)…', click: focusedCmd('export', 'html') },
            { label: 'Plain text (.txt)…', click: focusedCmd('export', 'txt') },
          ],
        },
        { label: 'Page Setup…', click: focusedCmd('pageSetup') },
        { label: 'Print…', accelerator: 'CmdOrCtrl+P', click: focusedCmd('print') },
        { type: 'separator' },
        isMac ? { role: 'close', label: 'Close Window' } : { label: 'Close Window', accelerator: 'Ctrl+W', click: () => { const w = BrowserWindow.getFocusedWindow(); if (w) w.close(); } },
        ...(isMac ? [] : [{ role: 'quit', label: 'Exit' }]),
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { label: 'Undo', accelerator: 'CmdOrCtrl+Z', click: focusedCmd('undo') },
        { label: 'Redo', accelerator: isMac ? 'Cmd+Shift+Z' : 'Ctrl+Y', click: focusedCmd('redo') },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        // Windows/Linux: Chromium already handles Ctrl+Shift+V, so only show the shortcut.
        { label: 'Paste without Formatting', accelerator: 'CmdOrCtrl+Shift+V', registerAccelerator: isMac, click: () => { const w = BrowserWindow.getFocusedWindow(); if (w) w.webContents.pasteAndMatchStyle(); } },
        { role: 'selectAll' },
        { type: 'separator' },
        { label: 'Find…', accelerator: 'CmdOrCtrl+F', click: focusedCmd('find') },
        { label: 'Find and Replace…', accelerator: replaceAccel, click: focusedCmd('replace') },
        { type: 'separator' },
        {
          label: 'Check Spelling While Typing', type: 'checkbox', checked: settings.spellcheck,
          click: (item) => {
            settings.spellcheck = item.checked; saveSettings();
            for (const w of BrowserWindow.getAllWindows()) {
              w.webContents.session.setSpellCheckerEnabled(item.checked);
              w.webContents.send('app:spellcheck', item.checked);
            }
          },
        },
        ...(isMac ? [{ type: 'separator' }, { role: 'startSpeaking' }, { role: 'stopSpeaking' }] : []),
      ],
    },
    {
      label: 'View',
      submenu: [
        { label: 'Focus Mode', accelerator: 'CmdOrCtrl+Shift+F', click: focusedCmd('focusMode') },
        { label: 'Document Outline', accelerator: 'CmdOrCtrl+Alt+A', click: focusedCmd('outline') },
        { type: 'separator' },
        {
          label: 'Appearance',
          submenu: [
            ...['system', 'light', 'dark'].map((t) => ({
              label: { system: 'Match System', light: 'Light', dark: 'Dark' }[t],
              type: 'radio', checked: settings.theme === t,
              click: () => setTheme(t),
            })),
            { type: 'separator' },
            { label: 'Switch Light / Dark', accelerator: 'CmdOrCtrl+Shift+D', click: () => setTheme(nativeTheme.shouldUseDarkColors ? 'light' : 'dark') },
          ],
        },
        { type: 'separator' },
        { label: 'Zoom In', accelerator: 'CmdOrCtrl+=', click: focusedCmd('zoomIn') },
        { label: 'Zoom In', accelerator: 'CmdOrCtrl+Plus', visible: false, acceleratorWorksWhenHidden: true, click: focusedCmd('zoomIn') },
        { label: 'Zoom Out', accelerator: 'CmdOrCtrl+-', click: focusedCmd('zoomOut') },
        { label: 'Actual Size', accelerator: 'CmdOrCtrl+0', click: focusedCmd('zoomReset') },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    {
      label: 'Insert',
      submenu: [
        { label: 'Image…', click: focusedCmd('image') },
        { label: 'Table', click: focusedCmd('table') },
        { label: 'Link…', accelerator: 'CmdOrCtrl+K', click: focusedCmd('link') },
        { type: 'separator' },
        { label: 'Checklist', accelerator: 'CmdOrCtrl+Shift+9', click: focusedCmd('taskList') },
        { label: 'Horizontal Line', click: focusedCmd('hr') },
        { label: 'Page Break', accelerator: 'CmdOrCtrl+Enter', click: focusedCmd('pageBreak') },
        { label: 'Quote', click: focusedCmd('blockquote') },
        { label: 'Code Block', click: focusedCmd('codeBlock') },
        { type: 'separator' },
        { label: 'Equation…', accelerator: 'CmdOrCtrl+Shift+M', click: focusedCmd('equation') },
        { label: 'Today’s Date', accelerator: 'CmdOrCtrl+Shift+;', click: focusedCmd('date') },
      ],
    },
    {
      label: 'Format',
      submenu: [
        { label: 'Bold', accelerator: 'CmdOrCtrl+B', click: focusedCmd('bold') },
        { label: 'Italic', accelerator: 'CmdOrCtrl+I', click: focusedCmd('italic') },
        { label: 'Underline', accelerator: 'CmdOrCtrl+U', click: focusedCmd('underline') },
        { label: 'Strikethrough', accelerator: 'CmdOrCtrl+Shift+X', click: focusedCmd('strike') },
        { label: 'Superscript', accelerator: 'CmdOrCtrl+.', click: focusedCmd('superscript') },
        { label: 'Subscript', accelerator: 'CmdOrCtrl+,', click: focusedCmd('subscript') },
        { type: 'separator' },
        {
          label: 'Paragraph Style',
          submenu: [
            { label: 'Normal Text', accelerator: 'CmdOrCtrl+Alt+0', click: focusedCmd('style', 'p') },
            { label: 'Title', click: focusedCmd('style', 'title') },
            { label: 'Heading 1', accelerator: 'CmdOrCtrl+Alt+1', click: focusedCmd('style', 'h1') },
            { label: 'Heading 2', accelerator: 'CmdOrCtrl+Alt+2', click: focusedCmd('style', 'h2') },
            { label: 'Heading 3', accelerator: 'CmdOrCtrl+Alt+3', click: focusedCmd('style', 'h3') },
            { label: 'Heading 4', accelerator: 'CmdOrCtrl+Alt+4', click: focusedCmd('style', 'h4') },
          ],
        },
        {
          label: 'Align',
          submenu: [
            { label: 'Left', accelerator: 'CmdOrCtrl+Shift+L', click: focusedCmd('align', 'left') },
            { label: 'Center', accelerator: 'CmdOrCtrl+Shift+E', click: focusedCmd('align', 'center') },
            { label: 'Right', accelerator: 'CmdOrCtrl+Shift+R', click: focusedCmd('align', 'right') },
            { label: 'Justified', accelerator: 'CmdOrCtrl+Shift+J', click: focusedCmd('align', 'justify') },
          ],
        },
        {
          label: 'Line Spacing',
          submenu: ['1', '1.15', '1.5', '2'].map((v) => ({ label: { 1: 'Single', 1.15: '1.15', 1.5: '1.5', 2: 'Double' }[v], click: focusedCmd('lineHeight', v) })),
        },
        {
          label: 'Lists',
          submenu: [
            { label: 'Bulleted List', accelerator: 'CmdOrCtrl+Shift+8', click: focusedCmd('bulletList') },
            { label: 'Numbered List', accelerator: 'CmdOrCtrl+Shift+7', click: focusedCmd('orderedList') },
            { label: 'Checklist', click: focusedCmd('taskList') },
          ],
        },
        { label: 'Increase Indent', accelerator: 'CmdOrCtrl+]', click: focusedCmd('indent') },
        { label: 'Decrease Indent', accelerator: 'CmdOrCtrl+[', click: focusedCmd('outdent') },
        { type: 'separator' },
        { label: 'Increase Font Size', accelerator: 'CmdOrCtrl+Shift+.', click: focusedCmd('fontSizeUp') },
        { label: 'Decrease Font Size', accelerator: 'CmdOrCtrl+Shift+,', click: focusedCmd('fontSizeDown') },
        { type: 'separator' },
        { label: 'Clear Formatting', accelerator: 'CmdOrCtrl+\\', click: focusedCmd('clearFormatting') },
      ],
    },
    {
      role: 'help',
      submenu: [
        { label: 'Keyboard Shortcuts', accelerator: 'CmdOrCtrl+/', click: focusedCmd('shortcuts') },
        ...(isMac ? [] : [{ label: `About ${APP_NAME}`, click: focusedCmd('about') }]),
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// ---------------------------------------------------------------- lifecycle
const pendingOpen = [];
function filesFromArgv(argv) {
  return argv.slice(app.isPackaged ? 1 : 2)
    .filter((a) => !a.startsWith('-'))
    .map((a) => path.resolve(a))
    .filter((a) => SUPPORTED.includes(path.extname(a).toLowerCase()) && fs.existsSync(a));
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_e, argv) => {
    const files = filesFromArgv(argv);
    if (files.length) files.forEach(openPath);
    else {
      const w = BrowserWindow.getAllWindows()[0];
      if (w) { if (w.isMinimized()) w.restore(); w.focus(); } else createWindow();
    }
  });

  app.on('open-file', (e, p) => {
    e.preventDefault();
    if (app.isReady()) openPath(p); else pendingOpen.push(p);
  });

  app.whenReady().then(() => {
    loadSettings();
    nativeTheme.themeSource = settings.theme;

    // Offline by design: block every network request. Only local files and inline data are allowed.
    session.defaultSession.webRequest.onBeforeRequest((details, cb) => {
      const ok = /^(file|data|blob|devtools|chrome-extension):/i.test(details.url);
      cb({ cancel: !ok });
    });
    session.defaultSession.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
    session.defaultSession.setSpellCheckerEnabled(settings.spellcheck);
    // macOS and Windows use the built-in system spell checker. On Linux, Chromium would download
    // dictionaries from Google; point it at a local folder instead so nothing goes online.
    if (process.platform === 'linux') {
      session.defaultSession.setSpellCheckerDictionaryDownloadURL(`${pathToFileURL(path.join(__dirname, 'dictionaries')).href}/`);
    }

    buildMenu();
    nativeTheme.on('updated', () => {
      for (const w of BrowserWindow.getAllWindows()) w.webContents.send('app:dark', nativeTheme.shouldUseDarkColors);
    });

    // Restore unsaved drafts from a crash or force-quit.
    let recovered = [];
    try {
      for (const f of fs.readdirSync(recoveryDir())) {
        const full = path.join(recoveryDir(), f);
        try { recovered.push(JSON.parse(fs.readFileSync(full, 'utf8'))); } catch { /* skip */ }
        fs.unlinkSync(full);
      }
    } catch { /* no dir */ }
    recovered = recovered.filter((r) => r && r.html && r.html.replace(/<[^>]+>/g, '').trim());

    const files = [...pendingOpen, ...filesFromArgv(process.argv)];
    recovered.forEach((r) => createWindow({ recovered: r }));
    files.forEach((f, i) => (i === 0 && !recovered.length ? createWindow({ filePath: f }) : openPath(f)));
    if (!files.length && !recovered.length) createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (!isMac) app.quit();
  });
}
