# Folio

**Website: [folio-livid-phi.vercel.app](https://folio-livid-phi.vercel.app)**

A quiet, offline document editor. Folio is a real desktop app (no browser, no localhost, no account). It makes no network connections, and your documents are saved as ordinary files wherever you choose.

## What it does

- **Writing and formatting:** paragraph styles (Normal, Title, Heading 1–4), fonts, font sizes, bold, italic, underline, strikethrough, superscript, subscript, text color, highlight color, alignment, line spacing, indent and outdent, clear formatting
- **Structure:** bulleted, numbered and nested lists, checklists, block quotes, code blocks, horizontal lines, page breaks
- **Inserts:** links (Ctrl/Cmd+click to open), images (insert, paste, or drag in; drag the corners to resize), tables (grid picker, add and remove rows and columns, merge and split cells, header row, resizable columns), today's date
- **Equations:** type them (`x^{2^n}`) or click the pieces together, with a live preview. Click one to change it. They stay editable in Word files
- **Find and replace** with match case, plus a word count that also counts your selection
- **Document outline** sidebar built from your headings
- **Focus mode** hides everything but the page (Esc to exit), with light and dark appearance
- **Page setup:** Letter, A4 or Legal, portrait or landscape, margin presets, optional page numbers
- **Files:** opens `.folio`, `.docx`, `.md`, `.txt`, `.html`; saves to any of those; exports PDF, Word, Markdown, HTML and plain text; prints
- **Safety nets:** autosave (File > Autosave), crash recovery for unsaved work, a prompt before closing with unsaved changes, and a one-time warning before overwriting a Word file
- Markdown-style shortcuts while typing: `#` headings, `-` bullets, `1.` numbers, `[ ]` checklists, `>` quotes, `---` lines, `$$x^2$$` equations

Press Ctrl+/ (Cmd+/ on Mac) inside the app for every keyboard shortcut.

## File formats

`.folio` is Folio's own format and keeps everything exactly. It is a plain HTML file inside, so it's never locked in.

Word files open and save, but Word features Folio doesn't have (comments, tracked changes, headers and footers, some layout) are dropped. Folio asks once before saving over a `.docx`, and offers to save a `.folio` copy instead.

## Install

**Mac, the easy way:** paste this into Terminal. It downloads the latest release, puts Folio in Applications and opens it, with no security prompts.

```
curl -fsSL https://raw.githubusercontent.com/maxgibbardd/folio/main/install.sh | bash
```

**Mac, by hand:** download the zip for your Mac from [Releases](https://github.com/maxgibbardd/folio/releases/latest) (Apple Silicon for M1 and newer, Intel for older Macs) and drag Folio.app into Applications. Folio isn't signed with a paid Apple developer certificate yet, so macOS blocks the first launch. Open it once, click Done, then go to System Settings > Privacy & Security, scroll down and click **Open Anyway**.

**Windows:** download `Folio-Windows.zip` from [Releases](https://github.com/maxgibbardd/folio/releases/latest), unzip it somewhere permanent (for example `Documents\Folio`) and double-click `Folio.exe`. If Windows shows "Windows protected your PC", click **More info**, then **Run anyway**. Right-click the taskbar icon and choose **Pin to taskbar**.

**Linux:** download `Folio-Linux-x64.tar.gz`, extract it and run `./folio`.

## Build from source

Requires Node.js 20+.

```
npm install
npm start                 # run in development
npm run package           # build apps into out/ (Mac, Windows, Linux)
node package.js win32-x64 # or build one platform
```

Everything used is free and open source: Electron, TipTap/ProseMirror, mammoth, html-to-docx, turndown, marked, and the Inter, Lora, Source Serif 4 and JetBrains Mono fonts (SIL Open Font License).
