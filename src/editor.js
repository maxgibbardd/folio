import './styles.css';
import { Editor, Extension, Node } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import HardBreak from '@tiptap/extension-hard-break';
import Strike from '@tiptap/extension-strike';
import { TextStyle, Color, FontFamily, FontSize } from '@tiptap/extension-text-style';
import Highlight from '@tiptap/extension-highlight';
import TextAlign from '@tiptap/extension-text-align';
import Image from '@tiptap/extension-image';
import { TableKit } from '@tiptap/extension-table';
import { TaskList, TaskItem } from '@tiptap/extension-list';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import { CharacterCount, Placeholder } from '@tiptap/extensions';
import { Plugin, PluginKey, EditorState, TextSelection, Selection, NodeSelection, AllSelection } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import TurndownService from 'turndown';
import { gfm } from 'turndown-plugin-gfm';
import { marked } from 'marked';
import { Equation, setEquation, equationPanel, equationsForHtml, equationsForWord, equationsForMarkdown, markedEquations, escapeDollars } from './equations.js';

const api = window.folio;
const $ = (id) => document.getElementById(id);

// =====================================================================
// Icons (stroke icons, 24px grid)
// =====================================================================
const ICONS = {
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
  print: '<path d="M6 9V3h12v6"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="7" rx="1"/>',
  bold: '<path d="M7 12h8a4 4 0 0 1 0 8H7V4h7a4 4 0 0 1 0 8"/>',
  italic: '<path d="M19 4h-9M14 20H5M15 4 9 20"/>',
  underline: '<path d="M6 4v6a6 6 0 0 0 12 0V4"/><path d="M4 20h16"/>',
  strike: '<path d="M16 4H9a3 3 0 0 0-2.83 4"/><path d="M14 12a4 4 0 0 1 0 8H6"/><path d="M4 12h16"/>',
  superscript: '<path d="m4 19 8-11"/><path d="m12 19-8-11"/><path d="M20 12h-4c0-1.5.44-2 1.5-2.5S20 8.33 20 7c0-.47-.17-.93-.48-1.29a2.1 2.1 0 0 0-2.62-.44c-.42.24-.74.62-.9 1.07"/>',
  subscript: '<path d="m4 16 8-11"/><path d="m12 16-8-11"/><path d="M20 20h-4c0-1.5.44-2 1.5-2.5S20 16.33 20 15c0-.47-.17-.93-.48-1.29a2.1 2.1 0 0 0-2.62-.44c-.42.24-.74.62-.9 1.07"/>',
  textColor: '<path d="m6 17 6-13 6 13"/><path d="M8.5 12h7"/>',
  highlight: '<path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
  table: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>',
  equation: '<path d="M18 7V4H6l7 8-7 8h12v-3"/>',
  alignLeft: '<path d="M21 6H3M15 12H3M17 18H3"/>',
  alignCenter: '<path d="M21 6H3M17 12H7M19 18H5"/>',
  alignRight: '<path d="M21 6H3M21 12H9M21 18H7"/>',
  alignJustify: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  lineSpacing: '<path d="m3 7 3-3 3 3"/><path d="m3 17 3 3 3-3"/><path d="M6 4v16"/><path d="M13 6h8M13 12h8M13 18h8"/>',
  bulletList: '<path d="M9 6h12M9 12h12M9 18h12"/><path d="M4 6h.01M4 12h.01M4 18h.01" stroke-width="3"/>',
  orderedList: '<path d="M10 6h11M10 12h11M10 18h11"/><path d="M4 4h1v5"/><path d="M4 9h2"/><path d="M6 20H4c0-1 2-2 2-3s-1-1.5-2-1"/>',
  taskList: '<path d="m3 7 2 2 4-4"/><path d="m3 17 2 2 4-4"/><path d="M13 7h8M13 17h8"/>',
  indent: '<path d="m3 8 4 4-4 4"/><path d="M21 12H11M21 6H11M21 18H11"/>',
  outdent: '<path d="m7 8-4 4 4 4"/><path d="M21 12H11M21 6H11M21 18H11"/>',
  clear: '<path d="M4 7V4h16v3"/><path d="M5 20h6"/><path d="M13 4 8 20"/><path d="m15 15 5 5"/><path d="m20 15-5 5"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  outline: '<path d="M4 6h16M8 12h12M8 18h12"/><path d="M4 12h.01M4 18h.01" stroke-width="3"/>',
  focus: '<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  chevronUp: '<path d="m18 15-6-6-6 6"/>',
  minus: '<path d="M5 12h14"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  replace: '<path d="M14 4h6v6"/><path d="M20 4 13 11"/><path d="M10 20H4v-6"/><path d="m4 20 7-7"/>',
};
const icon = (name, cls = '') => `<svg viewBox="0 0 24 24" class="${cls}" aria-hidden="true">${ICONS[name]}</svg>`;

// =====================================================================
// Constants
// =====================================================================
const FONTS = [
  { label: 'Inter', css: null },
  { label: 'Arial', css: 'Arial, Helvetica, sans-serif' },
  { label: 'Georgia', css: 'Georgia, serif' },
  { label: 'Lora', css: '"Lora Variable", Georgia, serif' },
  { label: 'Source Serif', css: '"Source Serif 4 Variable", Georgia, serif' },
  { label: 'Times New Roman', css: '"Times New Roman", Times, serif' },
  { label: 'Verdana', css: 'Verdana, Geneva, sans-serif' },
  { label: 'Trebuchet MS', css: '"Trebuchet MS", sans-serif' },
  { label: 'Courier New', css: '"Courier New", Courier, monospace' },
  { label: 'JetBrains Mono', css: '"JetBrains Mono Variable", monospace' },
];
const STYLES = [
  { key: 'p', label: 'Normal text', size: 11 },
  { key: 'title', label: 'Title', size: 26 },
  { key: 'h1', label: 'Heading 1', size: 20 },
  { key: 'h2', label: 'Heading 2', size: 16 },
  { key: 'h3', label: 'Heading 3', size: 14 },
  { key: 'h4', label: 'Heading 4', size: 12 },
];
const SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 60, 72];
const ZOOMS = [50, 67, 75, 90, 100, 110, 125, 150, 175, 200];
const PAPER = { letter: [8.5, 11], a4: [8.27, 11.69], legal: [8.5, 14] };
const MARGIN_PRESETS = {
  normal: { label: 'Normal (1")', m: { top: 1, bottom: 1, left: 1, right: 1 } },
  narrow: { label: 'Narrow (0.5")', m: { top: 0.5, bottom: 0.5, left: 0.5, right: 0.5 } },
  moderate: { label: 'Moderate (1" / 0.75")', m: { top: 1, bottom: 1, left: 0.75, right: 0.75 } },
  wide: { label: 'Wide (1" / 2")', m: { top: 1, bottom: 1, left: 2, right: 2 } },
};
const TEXT_COLORS = [
  '#000000', '#434343', '#666666', '#999999', '#b7b7b7', '#cccccc', '#d9d9d9', '#efefef', '#f3f3f3', '#ffffff',
  '#980000', '#ff0000', '#ff9900', '#ffff00', '#00ff00', '#00ffff', '#4a86e8', '#0000ff', '#9900ff', '#ff00ff',
  '#cc4125', '#e06666', '#f6b26b', '#ffd966', '#93c47d', '#76a5af', '#6d9eeb', '#6fa8dc', '#8e7cc3', '#c27ba0',
  '#a61c00', '#cc0000', '#e69138', '#f1c232', '#6aa84f', '#45818e', '#3c78d8', '#3d85c6', '#674ea7', '#a64d79',
  '#5b0f00', '#660000', '#783f04', '#7f6000', '#274e13', '#0c343d', '#1c4587', '#073763', '#20124d', '#4c1130',
];
const HIGHLIGHT_COLORS = [
  '#fff0a3', '#ffe0b2', '#ffcdd2', '#f8bbd0', '#e1bee7', '#c5cae9', '#bbdefb', '#b2ebf2', '#c8e6c9', '#dcedc8',
  '#ffeb3b', '#ffb74d', '#ef9a9a', '#f48fb1', '#ce93d8', '#9fa8da', '#90caf9', '#80deea', '#a5d6a7', '#e6ee9c',
];

const defaultMeta = () => ({
  version: 1,
  page: { size: 'letter', orientation: 'portrait', margins: { ...MARGIN_PRESETS.normal.m }, pageNumbers: false },
});

// =====================================================================
// Custom extensions
// =====================================================================

// Paragraph-level attributes: line spacing, indentation, and the "Title" style.
const BlockAttributes = Extension.create({
  name: 'blockAttributes',
  addGlobalAttributes() {
    return [
      {
        types: ['paragraph', 'heading'],
        attributes: {
          lineHeight: {
            default: null,
            parseHTML: (el) => el.style.lineHeight || null,
            renderHTML: (a) => (a.lineHeight ? { style: `line-height: ${a.lineHeight}` } : {}),
          },
          indent: {
            default: 0,
            parseHTML: (el) => {
              const ml = el.style.marginLeft;
              if (!ml) return 0;
              const v = parseFloat(ml);
              if (!v || v < 0) return 0;
              const inches = ml.endsWith('in') ? v : ml.endsWith('pt') ? v / 72 : v / 96;
              return Math.max(0, Math.min(8, Math.round(inches / 0.5)));
            },
            renderHTML: (a) => (a.indent ? { style: `margin-left: ${a.indent * 0.5}in` } : {}),
          },
        },
      },
      {
        types: ['heading'],
        attributes: {
          blockStyle: {
            default: null,
            parseHTML: (el) => el.getAttribute('data-style'),
            renderHTML: (a) => (a.blockStyle ? { 'data-style': a.blockStyle } : {}),
          },
        },
      },
    ];
  },
});

// Page breaks, honored when printing and exporting.
const PageBreak = Node.create({
  name: 'pageBreak',
  group: 'block',
  atom: true,
  selectable: true,
  parseHTML() {
    return [{ tag: 'div[data-page-break]', priority: 60 }, { tag: 'div.page-break', priority: 60 }, { tag: 'hr.page-break', priority: 60 }];
  },
  renderHTML() {
    return ['div', { 'data-page-break': '', class: 'page-break' }];
  },
});

// Tab inserts a tab character when nothing else (lists, tables) wants it.
const TabKey = Extension.create({
  name: 'tabKey',
  priority: 10,
  addKeyboardShortcuts() {
    return {
      Tab: () => this.editor.commands.insertContent('\t'),
      'Mod-Enter': () => insertPageBreak(),
    };
  },
});

// Keep the typing format on blank lines. Fonts and sizes live on characters, so a line with no
// text only has ProseMirror's "stored marks", and those are dropped by nearly every edit (starting
// or removing a bullet, changing the style, inserting a table). Without this, typing on a
// blank line falls back to the default font.
const TypingFormat = Extension.create({
  name: 'typingFormat',
  addProseMirrorPlugins() {
    const { splittableMarks } = this.editor.extensionManager;
    return [
      new Plugin({
        key: new PluginKey('typingFormat'),
        appendTransaction(trs, oldState, newState) {
          if (newState.storedMarks) return null; // already set, e.g. by the toolbar or Enter
          const sel = newState.selection;
          const block = sel.$from.parent;
          if (!sel.empty || !block.isTextblock || block.content.size || block.type.spec.code) return null;
          // After an edit, carry on with the format that was active. If the cursor just moved here,
          // take the font of the text above (or below, at the top of the document).
          const edited = trs.some((tr) => tr.docChanged) || sel.eq(oldState.selection);
          let marks = edited ? typingMarks(oldState) : null;
          if (marks) marks = marks.filter((m) => splittableMarks.includes(m.type.name));
          else {
            const fontFamily = nearbyFont(newState.doc, sel.from);
            if (!fontFamily) return null;
            marks = [newState.schema.marks.textStyle.create({ fontFamily })];
          }
          // Switching to a heading uses that heading's size.
          const was = oldState.selection.$from.parent;
          const restyled = was.type !== block.type || was.attrs.level !== block.attrs.level || was.attrs.blockStyle !== block.attrs.blockStyle;
          if (block.type.name === 'heading' && restyled) marks = marks.map(withoutFontSize).filter(Boolean);
          return newState.tr.setStoredMarks(marks);
        },
        props: {
          // Typing over a select-all: stored marks only work with a plain cursor, so insert the text with its format.
          handleTextInput({ state, dispatch }, _from, _to, text) {
            if (!(state.selection instanceof AllSelection)) return false;
            const marks = (firstTextMarks(state.doc) || []).filter((m) => splittableMarks.includes(m.type.name));
            dispatch(state.tr.replaceSelectionWith(state.schema.text(text, marks), false).scrollIntoView());
            return true;
          },
        },
      }),
    ];
  },
});

// The format the next typed character would get, or null if the state doesn't say.
function typingMarks({ storedMarks, selection, doc }) {
  if (storedMarks) return storedMarks;
  if (selection instanceof AllSelection) return firstTextMarks(doc);
  const { $from } = selection;
  return $from.parent.isTextblock && !$from.parent.type.spec.code && $from.parent.content.size ? $from.marks() : null;
}

function firstTextMarks(root) {
  let marks = null;
  root.descendants((node) => {
    if (marks || node.type.spec.code) return false;
    if (node.isText) marks = node.marks;
    return true;
  });
  return marks;
}

// Font of the closest text before pos, or after it if there is none. Code is skipped: it has its own font.
function nearbyFont(root, pos) {
  let before = null;
  let after = null;
  root.descendants((node, at) => {
    if (after || node.type.spec.code || (before && at > pos)) return false;
    if (node.isText && !node.marks.some((m) => m.type.name === 'code')) {
      if (at < pos) before = node;
      else after = node;
    }
    return true;
  });
  const style = (before || after)?.marks.find((m) => m.type.name === 'textStyle');
  return style ? style.attrs.fontFamily : null;
}

function withoutFontSize(mark) {
  if (mark.type.name !== 'textStyle' || !mark.attrs.fontSize) return mark;
  const attrs = { ...mark.attrs, fontSize: null };
  return Object.values(attrs).some(Boolean) ? mark.type.create(attrs) : null;
}

// Move the cursor up or down as soon as superscript or subscript is switched. The browser can only
// place its cursor by the text already there, so until something is typed we draw our own.
const scriptOf = (marks) => marks.find((m) => m.type.name === 'superscript' || m.type.name === 'subscript')?.type;
const scriptCaretShown = ({ selection, storedMarks }) => selection.empty && selection.$from.parent.isTextblock
  && !!storedMarks && scriptOf(storedMarks) !== scriptOf(selection.$from.marks());
const ScriptCaret = Extension.create({
  name: 'scriptCaret',
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('scriptCaret'),
        props: {
          attributes: (state) => (scriptCaretShown(state) ? { class: 'has-script-caret' } : null),
          decorations(state) {
            if (!scriptCaretShown(state)) return null;
            const caret = () => {
              const el = document.createElement('span');
              el.className = 'script-caret';
              return el;
            };
            return DecorationSet.create(state.doc, [Decoration.widget(state.selection.from, caret, { marks: state.storedMarks, side: 1 })]);
          },
        },
      }),
    ];
  },
});

// Find & replace with highlighted matches.
const findKey = new PluginKey('findReplace');
const find = { term: '', caseSensitive: false, results: [], index: 0 };

function findMatches(doc, term, caseSensitive) {
  if (!term) return [];
  const out = [];
  const needle = caseSensitive ? term : term.toLowerCase();
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    let text = '';
    const map = [];
    node.forEach((child, offset) => {
      if (child.isText) {
        for (let i = 0; i < child.text.length; i++) map.push(pos + 1 + offset + i);
        text += child.text;
      } else {
        map.push(pos + 1 + offset);
        text += '￼';
      }
    });
    const hay = caseSensitive ? text : text.toLowerCase();
    if (hay.length !== text.length) return false; // exotic case mapping; skip safely
    let i = hay.indexOf(needle);
    while (i !== -1) {
      out.push({ from: map[i], to: map[i + needle.length - 1] + 1 });
      i = hay.indexOf(needle, i + needle.length);
    }
    return false;
  });
  return out;
}

const FindReplace = Extension.create({
  name: 'findReplace',
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: findKey,
        state: {
          init: () => DecorationSet.empty,
          apply(tr, old, _oldState, newState) {
            if (!tr.getMeta(findKey) && !tr.docChanged) return old;
            find.results = findMatches(newState.doc, find.term, find.caseSensitive);
            if (find.index >= find.results.length) find.index = 0;
            const decos = find.results.map((r, i) => Decoration.inline(r.from, r.to, { class: i === find.index ? 'find-hit current' : 'find-hit' }));
            return DecorationSet.create(newState.doc, decos);
          },
        },
        props: {
          decorations(state) { return this.getState(state); },
        },
      }),
    ];
  },
});

// =====================================================================
// Editor
// =====================================================================
let loading = false;
let changeCounter = 0;
let savedCounter = 0;
let recoveryCounter = 0;
let meta = defaultMeta();
const doc = { path: null, name: null, format: 'folio', overwriteOk: false };
let settings = { autosave: true, platform: 'darwin' };

const editor = new Editor({
  element: $('editor'),
  extensions: [
    StarterKit.configure({
      heading: { levels: [1, 2, 3, 4] },
      hardBreak: false,
      strike: false,
      link: { openOnClick: false, autolink: true, linkOnPaste: true, defaultProtocol: 'https', HTMLAttributes: { rel: 'noopener noreferrer', target: null } },
    }),
    // Shift+Enter = line break (Ctrl/Cmd+Enter is reserved for page breaks).
    HardBreak.extend({ addKeyboardShortcuts() { return { 'Shift-Enter': () => this.editor.commands.setHardBreak() }; } }),
    // Strikethrough on Ctrl/Cmd+Shift+X like Google Docs (Ctrl/Cmd+Shift+S is Save As).
    Strike.extend({ addKeyboardShortcuts() { return { 'Mod-Shift-x': () => this.editor.commands.toggleStrike() }; } }),
    TextStyle,
    Color,
    FontFamily,
    FontSize,
    Highlight.configure({ multicolor: true }),
    TextAlign.configure({ types: ['heading', 'paragraph'], alignments: ['left', 'center', 'right', 'justify'] }),
    Image.configure({
      inline: true,
      allowBase64: true,
      resize: { enabled: true, directions: ['top-left', 'top-right', 'bottom-left', 'bottom-right'], minWidth: 40, minHeight: 20, alwaysPreserveAspectRatio: true },
    }),
    TableKit.configure({ table: { resizable: true, cellMinWidth: 40 } }),
    TaskList,
    TaskItem.configure({ nested: true }),
    Subscript.extend({ addKeyboardShortcuts() { return { 'Mod-,': () => toggleScript('subscript') }; } }),
    Superscript.extend({ addKeyboardShortcuts() { return { 'Mod-.': () => toggleScript('superscript') }; } }),
    ScriptCaret,
    Equation.configure({ onEdit: (pos) => openEquation(pos) }),
    CharacterCount,
    Placeholder.configure({ placeholder: 'Start writing…' }),
    BlockAttributes,
    PageBreak,
    TabKey,
    TypingFormat,
    FindReplace,
  ],
  content: '<p></p>',
  autofocus: 'start',
  editorProps: {
    attributes: { spellcheck: 'true', 'aria-label': 'Document' },
    // Folio is offline: images that point at the web can't load, so leave them out of pastes.
    transformPastedHTML(html) {
      if (!/<img/i.test(html)) return html;
      const d = new DOMParser().parseFromString(html, 'text/html');
      let removed = 0;
      d.querySelectorAll('img').forEach((img) => {
        if (!/^(data:|blob:)/i.test(img.getAttribute('src') || '')) { img.remove(); removed++; }
      });
      if (removed) setTimeout(() => toast(`${removed === 1 ? 'An image' : `${removed} images`} from the web couldn\u2019t be pasted because Folio works offline.`, 4500), 0);
      return d.body.innerHTML;
    },
    handlePaste(view, event) {
      const files = [...(event.clipboardData?.files || [])].filter((f) => f.type.startsWith('image/'));
      if (!files.length) return false;
      files.forEach((f) => insertImageFile(f));
      return true;
    },
    handleDrop(view, event, _slice, moved) {
      if (moved) return false;
      const files = [...(event.dataTransfer?.files || [])].filter((f) => f.type.startsWith('image/'));
      if (!files.length) return false;
      event.preventDefault();
      const pos = view.posAtCoords({ left: event.clientX, top: event.clientY });
      files.forEach((f) => insertImageFile(f, pos ? pos.pos : null));
      return true;
    },
    handleClickOn(view, pos, node, nodePos, event) {
      const a = event.target.closest && event.target.closest('a[href]');
      if (a && (event.metaKey || event.ctrlKey)) {
        api.openExternal(a.getAttribute('href'));
        return true;
      }
      return false;
    },
  },
  onUpdate: () => {
    if (loading) return;
    changeCounter++;
    onDocChanged();
  },
  onSelectionUpdate: () => { refreshToolbar(); refreshWordCount(); updateLinkBubble(); },
  onTransaction: () => { refreshToolbar(); },
  onFocus: () => { closePopover(); },
});

function insertImageFile(file, pos = null) {
  const reader = new FileReader();
  reader.onload = () => {
    const chain = editor.chain().focus();
    if (pos != null) chain.insertContentAt(pos, { type: 'image', attrs: { src: reader.result } }).run();
    else chain.setImage({ src: reader.result }).run();
  };
  reader.readAsDataURL(file);
}

// Update attributes on every paragraph/heading in the selection.
function updateBlocks(fn) {
  const { state, view } = editor;
  const { from, to } = state.selection;
  const tr = state.tr;
  state.doc.nodesBetween(from, to, (node, pos) => {
    if (node.type.name === 'paragraph' || node.type.name === 'heading') {
      const attrs = fn(node.attrs);
      if (attrs) tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...attrs });
    }
  });
  if (tr.docChanged) view.dispatch(tr);
  editor.commands.focus();
}

function inList() {
  return editor.isActive('listItem') || editor.isActive('taskItem');
}

// =====================================================================
// Commands
// =====================================================================
function currentStyleKey() {
  for (const l of [1, 2, 3, 4]) {
    if (editor.isActive('heading', { level: l })) {
      if (l === 1 && editor.getAttributes('heading').blockStyle === 'title') return 'title';
      return `h${l}`;
    }
  }
  return 'p';
}

function setStyle(key) {
  const c = editor.chain().focus();
  if (key === 'p') c.setParagraph().run();
  else if (key === 'title') c.setNode('heading', { level: 1, blockStyle: 'title' }).run();
  else c.setNode('heading', { level: Number(key[1]), blockStyle: null }).run();
}

function currentFontSize() {
  const fs = editor.getAttributes('textStyle').fontSize;
  if (fs) {
    const v = parseFloat(fs);
    if (fs.endsWith('px')) return Math.round(v * 0.75 * 10) / 10;
    return v;
  }
  return STYLES.find((s) => s.key === currentStyleKey()).size;
}
function setFontSize(pt) {
  const v = Math.max(1, Math.min(400, Math.round(Number(pt) * 10) / 10));
  if (!v || Number.isNaN(v)) return;
  editor.chain().focus().setFontSize(`${v}pt`).run();
}
function stepFontSize(dir) {
  const cur = currentFontSize();
  let next;
  if (dir > 0) next = SIZES.find((s) => s > cur) || cur + 1;
  else next = [...SIZES].reverse().find((s) => s < cur) || Math.max(1, cur - 1);
  setFontSize(next);
}

function currentFontLabel() {
  const ff = editor.getAttributes('textStyle').fontFamily;
  if (!ff) return 'Inter';
  const hit = FONTS.find((f) => f.css === ff);
  if (hit) return hit.label;
  return ff.split(',')[0].replace(/["']/g, '').replace(/ Variable$/, '');
}

function indent() {
  if (editor.isActive('taskItem') && editor.can().sinkListItem('taskItem')) return editor.chain().focus().sinkListItem('taskItem').run();
  if (editor.isActive('listItem') && editor.can().sinkListItem('listItem')) return editor.chain().focus().sinkListItem('listItem').run();
  if (inList()) return false;
  return updateBlocks((a) => ({ indent: Math.min(8, (a.indent || 0) + 1) }));
}
function outdent() {
  if (editor.isActive('taskItem')) return editor.chain().focus().liftListItem('taskItem').run();
  if (editor.isActive('listItem')) return editor.chain().focus().liftListItem('listItem').run();
  return updateBlocks((a) => ({ indent: Math.max(0, (a.indent || 0) - 1) }));
}

function insertTable(rows = 3, cols = 3) {
  editor.chain().focus().insertTable({ rows, cols, withHeaderRow: rows > 1 }).run();
}

async function insertImage() {
  const src = await api.pickImage();
  if (src) editor.chain().focus().setImage({ src }).run();
}

// Insert a page break and leave the cursor at the start of the text after it.
function insertPageBreak() {
  if (!editor.chain().focus().insertContent({ type: 'pageBreak' }).run()) return false;
  const { state, view } = editor;
  const sel = state.selection;
  const after = sel instanceof NodeSelection ? sel.to : sel.from;
  const tr = state.tr;
  let next = Selection.findFrom(tr.doc.resolve(after), 1, true);
  if (!next || !(next instanceof TextSelection) || next.from < after) {
    tr.insert(after, state.schema.nodes.paragraph.create());
    next = TextSelection.create(tr.doc, after + 1);
  }
  tr.setSelection(next).scrollIntoView();
  view.dispatch(tr);
  return true;
}

// Type a new equation at the cursor, or change the one at pos.
let equationBox = null;
function openEquation(pos = null) {
  closePopover();
  const { view } = editor;
  const picked = view.state.selection;
  if (pos === null && picked instanceof NodeSelection && picked.node.type.name === 'equation') pos = picked.from;
  // An equation can take the place of a few selected words, but never of paragraphs, images or table cells.
  if (pos === null && !picked.empty && !(picked instanceof TextSelection && picked.$from.sameParent(picked.$to))) {
    const end = picked instanceof AllSelection ? Selection.atEnd(view.state.doc) : Selection.near(picked.$to, -1);
    view.dispatch(view.state.tr.setSelection(end instanceof TextSelection ? end : TextSelection.near(picked.$to)));
  }
  const { state } = view;
  const { selection } = state;
  const node = pos === null ? null : state.doc.nodeAt(pos);
  if (!node && selection.$from.parent.type.spec.code) { toast('Equations can\u2019t go inside a code block.'); return; }
  if (node) view.dispatch(state.tr.setSelection(NodeSelection.create(state.doc, pos)));
  const el = node && view.nodeDOM(pos);
  const start = view.coordsAtPos(selection.from);
  // The panel sits under the equation, or under the cursor for a new one.
  const anchor = { getBoundingClientRect: () => (el && el.isConnected ? el.getBoundingClientRect() : start), contains: () => false };
  const selected = !node ? state.doc.textBetween(selection.from, selection.to) : '';
  let finished = false;
  const finish = (latex) => {
    if (finished) return;
    finished = true;
    equationBox = null;
    closePopover();
    if (latex !== null) setEquation(editor, latex, pos);
  };
  const box = equationPanel({
    latex: node ? node.attrs.latex : selected.trim(),
    editing: !!node,
    onDone: (latex) => { finish(latex); editor.commands.focus(); },
    onCancel: () => { finish(null); editor.commands.focus(); },
    onResize: () => { if (popoverAnchor === anchor) placePopover(anchor); },
  });
  // Clicking away keeps what was typed.
  openPopover(anchor, box.el, () => { if (box.value() || node) finish(box.value()); else finish(null); });
  equationBox = box;
  box.focus();
}

function insertDate() {
  const s = new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  editor.chain().focus().insertContent(s).run();
}

function clearFormatting() {
  editor.chain().focus().unsetAllMarks().run();
  updateBlocks(() => ({ lineHeight: null }));
  // On a blank line the format to clear is the one waiting for the next character.
  const { empty, $from } = editor.state.selection;
  if (empty && !$from.parent.content.size) editor.view.dispatch(editor.state.tr.setStoredMarks([]));
}

// Superscript and subscript never combine: from either one, both commands go back to normal text.
function toggleScript(name) {
  const raised = editor.isActive('superscript') || editor.isActive('subscript');
  const c = editor.chain().focus().unsetSuperscript().unsetSubscript();
  return (raised ? c : c.setMark(name)).run();
}

const COMMANDS = {
  undo: () => editor.chain().focus().undo().run(),
  redo: () => editor.chain().focus().redo().run(),
  bold: () => editor.chain().focus().toggleBold().run(),
  italic: () => editor.chain().focus().toggleItalic().run(),
  underline: () => editor.chain().focus().toggleUnderline().run(),
  strike: () => editor.chain().focus().toggleStrike().run(),
  superscript: () => toggleScript('superscript'),
  subscript: () => toggleScript('subscript'),
  style: (k) => setStyle(k),
  align: (a) => editor.chain().focus().setTextAlign(a).run(),
  lineHeight: (v) => updateBlocks(() => ({ lineHeight: v })),
  bulletList: () => editor.chain().focus().toggleBulletList().run(),
  orderedList: () => editor.chain().focus().toggleOrderedList().run(),
  taskList: () => editor.chain().focus().toggleTaskList().run(),
  indent,
  outdent,
  fontSizeUp: () => stepFontSize(1),
  fontSizeDown: () => stepFontSize(-1),
  clearFormatting,
  link: () => openLinkDialog(),
  image: insertImage,
  table: () => insertTable(3, 3),
  hr: () => editor.chain().focus().setHorizontalRule().run(),
  pageBreak: () => insertPageBreak(),
  blockquote: () => editor.chain().focus().toggleBlockquote().run(),
  codeBlock: () => editor.chain().focus().toggleCodeBlock().run(),
  date: insertDate,
  equation: () => openEquation(),
  addRowBefore: () => editor.chain().focus().addRowBefore().run(),
  addRowAfter: () => editor.chain().focus().addRowAfter().run(),
  addColumnBefore: () => editor.chain().focus().addColumnBefore().run(),
  addColumnAfter: () => editor.chain().focus().addColumnAfter().run(),
  deleteRow: () => editor.chain().focus().deleteRow().run(),
  deleteColumn: () => editor.chain().focus().deleteColumn().run(),
  deleteTable: () => editor.chain().focus().deleteTable().run(),
  mergeOrSplit: () => editor.chain().focus().mergeOrSplit().run(),
  toggleHeaderRow: () => editor.chain().focus().toggleHeaderRow().run(),
  save: (arg, extra) => save({ closeAfter: !!(extra && extra.closeAfter) }),
  saveAs: () => save({ saveAs: true }),
  export: (fmt) => exportAs(fmt),
  print: () => { applyPageStyle(); api.print(); },
  pageSetup: () => openPageSetup(),
  find: () => openFind(false),
  replace: () => openFind(true),
  focusMode: () => toggleFocusMode(),
  outline: () => toggleOutline(),
  zoomIn: () => stepZoom(1),
  zoomOut: () => stepZoom(-1),
  zoomReset: () => setZoom(100),
  shortcuts: () => openShortcuts(),
  about: () => openAbout(),
};

const EQUATION_IGNORES = ['superscript', 'subscript', 'equation', 'bold', 'italic', 'underline', 'strike'];
function runCommand(name, arg, extra) {
  const active = document.activeElement;
  if (equationBox && active === equationBox.input && !['undo', 'redo'].includes(name)) {
    if (name === 'superscript') equationBox.insert('^{\u25A1}');
    else if (name === 'subscript') equationBox.insert('_{\u25A1}');
    if (EQUATION_IGNORES.includes(name)) return;
    closePopover(); // saving, printing and the rest should include the equation
  }
  const inField = active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT');
  if (inField && (name === 'undo' || name === 'redo')) {
    // On macOS the menu swallows the keystroke, so undo in the text field ourselves.
    if (settings.platform === 'darwin') document.execCommand(name);
    return;
  }
  if (inField && ['bold', 'italic', 'underline', 'strike'].includes(name)) return;
  const fn = COMMANDS[name];
  if (fn) fn(arg, extra);
}

api.onCommand(({ name, arg, closeAfter }) => runCommand(name, arg, { closeAfter }));

// =====================================================================
// Toolbar
// =====================================================================
const toolbar = $('toolbar');
const tb = {};

function btn(id, iconName, title, onClick, extraClass = '') {
  const b = document.createElement('button');
  b.className = `icon-btn ${extraClass}`;
  b.innerHTML = icon(iconName);
  b.title = title;
  b.addEventListener('mousedown', (e) => e.preventDefault()); // keep editor selection
  b.addEventListener('click', onClick);
  tb[id] = b;
  return b;
}
function sep() { const d = document.createElement('div'); d.className = 'tb-sep'; return d; }

const mod = () => (settings.platform === 'darwin' ? '⌘' : 'Ctrl+');
function buildToolbar() {
  const M = mod();
  const parts = [];
  parts.push(btn('undo', 'undo', `Undo (${M}Z)`, () => COMMANDS.undo()));
  parts.push(btn('redo', 'redo', `Redo (${settings.platform === 'darwin' ? '⇧⌘Z' : 'Ctrl+Y'})`, () => COMMANDS.redo()));
  parts.push(btn('print', 'print', `Print (${M}P)`, () => COMMANDS.print()));
  parts.push(sep());

  const styleBtn = document.createElement('button');
  styleBtn.id = 'styleBtn';
  styleBtn.className = 'dropdown-btn';
  styleBtn.title = 'Paragraph style';
  styleBtn.innerHTML = `<span>Normal text</span>${icon('chevronDown')}`;
  styleBtn.addEventListener('mousedown', (e) => e.preventDefault());
  styleBtn.addEventListener('click', () => openMenu(styleBtn, STYLES.map((s) => ({
    label: s.label,
    checked: currentStyleKey() === s.key,
    style: `font-size:${Math.min(s.size, 18) + 2}px;font-weight:${s.key === 'p' ? 400 : s.key === 'title' ? 500 : 600}`,
    run: () => setStyle(s.key),
  }))));
  tb.style = styleBtn;
  parts.push(styleBtn);
  parts.push(sep());

  const fontBtn = document.createElement('button');
  fontBtn.id = 'fontBtn';
  fontBtn.className = 'dropdown-btn';
  fontBtn.title = 'Font';
  fontBtn.innerHTML = `<span>Inter</span>${icon('chevronDown')}`;
  fontBtn.addEventListener('mousedown', (e) => e.preventDefault());
  fontBtn.addEventListener('click', () => openMenu(fontBtn, FONTS.map((f) => ({
    label: f.label,
    checked: currentFontLabel() === f.label,
    style: `font-family:${f.css || "'Inter Variable'"};font-size:14px`,
    run: () => (f.css ? editor.chain().focus().setFontFamily(f.css).run() : editor.chain().focus().unsetFontFamily().run()),
  }))));
  tb.font = fontBtn;
  parts.push(fontBtn);
  parts.push(sep());

  const sizeWrap = document.createElement('div');
  sizeWrap.className = 'size-ctl';
  const sizeDown = btn('sizeDown', 'minus', `Decrease font size (${M}⇧,)`, () => stepFontSize(-1), 'small');
  const sizeUp = btn('sizeUp', 'plus', `Increase font size (${M}⇧.)`, () => stepFontSize(1), 'small');
  const sizeInput = document.createElement('input');
  sizeInput.type = 'text';
  sizeInput.title = 'Font size';
  sizeInput.value = '11';
  sizeInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); setFontSize(sizeInput.value); }
    if (e.key === 'Escape') { sizeInput.value = currentFontSize(); editor.commands.focus(); }
  });
  sizeInput.addEventListener('focus', () => {
    sizeInput.select();
    openMenu(sizeInput, SIZES.map((s) => ({ label: String(s), checked: currentFontSize() === s, run: () => setFontSize(s) })), { keepFocus: true });
  });
  sizeInput.addEventListener('blur', () => { setTimeout(() => { sizeInput.value = currentFontSize(); }, 150); });
  tb.size = sizeInput;
  sizeWrap.append(sizeDown, sizeInput, sizeUp);
  parts.push(sizeWrap);
  parts.push(sep());

  parts.push(btn('bold', 'bold', `Bold (${M}B)`, () => COMMANDS.bold()));
  parts.push(btn('italic', 'italic', `Italic (${M}I)`, () => COMMANDS.italic()));
  parts.push(btn('underline', 'underline', `Underline (${M}U)`, () => COMMANDS.underline()));
  parts.push(btn('strike', 'strike', `Strikethrough (${M}⇧X)`, () => COMMANDS.strike()));

  parts.push(btn('superscript', 'superscript', `Superscript (${M}.)`, () => COMMANDS.superscript()));
  parts.push(btn('subscript', 'subscript', `Subscript (${M},)`, () => COMMANDS.subscript()));

  const colorBtn = btn('color', 'textColor', 'Text color', () => openPalette(colorBtn, 'color'), 'color-btn');
  colorBtn.insertAdjacentHTML('beforeend', '<span class="swatch" id="colorSwatch"></span>');
  parts.push(colorBtn);
  const hlBtn = btn('highlight', 'highlight', 'Highlight color', () => openPalette(hlBtn, 'highlight'), 'color-btn');
  hlBtn.insertAdjacentHTML('beforeend', '<span class="swatch" id="hlSwatch" style="background:#fff0a3"></span>');
  parts.push(hlBtn);
  parts.push(sep());

  parts.push(btn('link', 'link', `Insert link (${M}K)`, () => openLinkDialog()));
  parts.push(btn('image', 'image', 'Insert image', () => insertImage()));
  parts.push(btn('equation', 'equation', `Insert equation (${M}${settings.platform === 'darwin' ? '⇧' : 'Shift+'}M)`, () => openEquation()));
  const tableBtn = btn('table', 'table', 'Insert table', () => openTablePicker(tableBtn));
  parts.push(tableBtn);
  parts.push(sep());

  const alignBtn = btn('align', 'alignLeft', 'Align', () => openMenu(alignBtn, [
    ['left', 'alignLeft', 'Left', `${M}⇧L`], ['center', 'alignCenter', 'Center', `${M}⇧E`],
    ['right', 'alignRight', 'Right', `${M}⇧R`], ['justify', 'alignJustify', 'Justified', `${M}⇧J`],
  ].map(([a, ic, label, k]) => ({ label, icon: ic, kbd: k, checked: currentAlign() === a, run: () => COMMANDS.align(a) }))));
  alignBtn.insertAdjacentHTML('beforeend', icon('chevronDown', 'caret'));
  parts.push(alignBtn);
  const lhBtn = btn('lineHeight', 'lineSpacing', 'Line spacing', () => openMenu(lhBtn, [
    ['1', 'Single'], ['1.15', '1.15'], ['1.5', '1.5 (default)'], ['2', 'Double'],
  ].map(([v, label]) => ({ label, checked: currentLineHeight() === v, run: () => COMMANDS.lineHeight(v) }))));
  parts.push(lhBtn);
  parts.push(btn('taskList', 'taskList', 'Checklist', () => COMMANDS.taskList()));
  parts.push(btn('bulletList', 'bulletList', `Bulleted list (${M}⇧8)`, () => COMMANDS.bulletList()));
  parts.push(btn('orderedList', 'orderedList', `Numbered list (${M}⇧7)`, () => COMMANDS.orderedList()));
  parts.push(btn('outdent', 'outdent', `Decrease indent (${M}[)`, () => outdent()));
  parts.push(btn('indent', 'indent', `Increase indent (${M}])`, () => indent()));
  parts.push(btn('clear', 'clear', `Clear formatting (${M}\\)`, () => clearFormatting()));
  parts.push(sep());
  parts.push(btn('find', 'search', `Find and replace (${M}F)`, () => openFind(false)));
  parts.push(btn('outlineBtn', 'outline', 'Document outline', () => toggleOutline()));
  parts.push(btn('focusBtn', 'focus', `Focus mode (${M}⇧F)`, () => toggleFocusMode()));

  toolbar.replaceChildren(...parts);
}

function currentAlign() {
  for (const a of ['center', 'right', 'justify']) if (editor.isActive({ textAlign: a })) return a;
  return 'left';
}
function currentLineHeight() {
  const n = editor.state.selection.$from.parent;
  return (n && n.attrs && n.attrs.lineHeight) || '1.5';
}

let rafPending = false;
function refreshToolbar() {
  if (rafPending) return;
  rafPending = true;
  requestAnimationFrame(() => {
    rafPending = false;
    if (!tb.bold) return;
    const set = (k, on) => tb[k] && tb[k].classList.toggle('active', !!on);
    set('bold', editor.isActive('bold'));
    set('italic', editor.isActive('italic'));
    set('underline', editor.isActive('underline'));
    set('strike', editor.isActive('strike'));
    set('superscript', editor.isActive('superscript'));
    set('subscript', editor.isActive('subscript'));
    set('link', editor.isActive('link'));
    set('bulletList', editor.isActive('bulletList'));
    set('orderedList', editor.isActive('orderedList'));
    set('taskList', editor.isActive('taskList'));
    tb.undo.disabled = !editor.can().undo();
    tb.redo.disabled = !editor.can().redo();
    const st = STYLES.find((s) => s.key === currentStyleKey());
    tb.style.firstChild.textContent = st.label;
    tb.font.firstChild.textContent = currentFontLabel();
    if (document.activeElement !== tb.size) tb.size.value = currentFontSize();
    const a = currentAlign();
    tb.align.firstChild.innerHTML = ICONS[{ left: 'alignLeft', center: 'alignCenter', right: 'alignRight', justify: 'alignJustify' }[a]];
    const c = editor.getAttributes('textStyle').color;
    $('colorSwatch').style.background = c || 'currentColor';
    const inTable = editor.isActive('table');
    $('tablebar').hidden = !inTable || document.body.classList.contains('focus');
    if (inTable !== lastInTable) { lastInTable = inTable; api.setState({ inTable }); }
  });
}
let lastInTable = false;

function buildTableBar() {
  const bar = $('tablebar');
  const items = [
    ['Row above', 'addRowBefore'], ['Row below', 'addRowAfter'],
    ['Column left', 'addColumnBefore'], ['Column right', 'addColumnAfter'],
    null,
    ['Delete row', 'deleteRow'], ['Delete column', 'deleteColumn'],
    null,
    ['Merge / split', 'mergeOrSplit'], ['Header row', 'toggleHeaderRow'],
    null,
    ['Delete table', 'deleteTable', 'danger'],
  ];
  bar.innerHTML = '<span class="label">TABLE</span>';
  for (const it of items) {
    if (!it) { bar.appendChild(sep()); continue; }
    const b = document.createElement('button');
    b.className = `btn ghost ${it[2] || ''}`;
    b.textContent = it[0];
    b.addEventListener('mousedown', (e) => e.preventDefault());
    b.addEventListener('click', () => COMMANDS[it[1]]());
    bar.appendChild(b);
  }
}

// =====================================================================
// Popovers
// =====================================================================
const popover = $('popover');
let popoverAnchor = null;

function placePopover(anchor) {
  const r = anchor.getBoundingClientRect();
  popover.hidden = false;
  const pw = popover.offsetWidth;
  const ph = popover.offsetHeight;
  let left = Math.min(r.left, window.innerWidth - pw - 8);
  left = Math.max(8, left);
  let top = r.bottom + 6;
  if (top + ph > window.innerHeight - 8) top = Math.max(8, r.top - ph - 6);
  popover.style.left = `${left}px`;
  popover.style.top = `${top}px`;
}

let popoverClosed = null;
function openPopover(anchor, content, onClose = null) {
  if (popoverAnchor === anchor && !popover.hidden) { closePopover(); return false; }
  closePopover();
  popoverClosed = onClose;
  popover.replaceChildren(content);
  popoverAnchor = anchor;
  placePopover(anchor);
  return true;
}
function closePopover() {
  popover.hidden = true;
  popoverAnchor = null;
  const onClose = popoverClosed;
  popoverClosed = null;
  if (onClose) onClose();
}

function openMenu(anchor, items, opts = {}) {
  const wrap = document.createElement('div');
  for (const it of items) {
    const b = document.createElement('button');
    b.className = `menu-item${it.checked ? ' checked' : ''}`;
    b.innerHTML = `${it.icon ? icon(it.icon) : ''}<span style="${it.style || ''}"></span>${it.kbd ? `<span class="kbd">${it.kbd}</span>` : ''}`;
    b.querySelector('span').textContent = it.label;
    b.addEventListener('mousedown', (e) => e.preventDefault());
    b.addEventListener('click', () => { closePopover(); it.run(); });
    wrap.appendChild(b);
  }
  if (opts.keepFocus && popoverAnchor === anchor && !popover.hidden) return;
  openPopover(anchor, wrap);
}

function openPalette(anchor, kind) {
  const colors = kind === 'color' ? TEXT_COLORS : HIGHLIGHT_COLORS;
  const wrap = document.createElement('div');
  const grid = document.createElement('div');
  grid.className = 'palette';
  for (const c of colors) {
    const b = document.createElement('button');
    b.style.background = c;
    b.title = c;
    b.addEventListener('mousedown', (e) => e.preventDefault());
    b.addEventListener('click', () => { closePopover(); applyColor(kind, c); });
    grid.appendChild(b);
  }
  const actions = document.createElement('div');
  actions.className = 'palette-actions';
  const reset = document.createElement('button');
  reset.className = 'btn ghost';
  reset.textContent = kind === 'color' ? 'Automatic' : 'None';
  reset.addEventListener('mousedown', (e) => e.preventDefault());
  reset.addEventListener('click', () => { closePopover(); applyColor(kind, null); });
  const custom = document.createElement('label');
  custom.innerHTML = 'Custom <input type="color">';
  const input = custom.querySelector('input');
  input.value = kind === 'color' ? (editor.getAttributes('textStyle').color || '#000000') : '#fff0a3';
  input.addEventListener('change', () => { closePopover(); applyColor(kind, input.value); });
  actions.append(reset, custom);
  wrap.append(grid, actions);
  openPopover(anchor, wrap);
}

function applyColor(kind, c) {
  const ch = editor.chain().focus();
  if (kind === 'color') (c ? ch.setColor(c) : ch.unsetColor()).run();
  else {
    (c ? ch.setHighlight({ color: c }) : ch.unsetHighlight()).run();
    if (c) $('hlSwatch').style.background = c;
  }
}

function openTablePicker(anchor) {
  const wrap = document.createElement('div');
  const grid = document.createElement('div');
  grid.className = 'grid-picker';
  const label = document.createElement('div');
  label.className = 'grid-label';
  label.textContent = 'Insert table';
  const R = 8; const C = 10;
  const cells = [];
  for (let r = 0; r < R; r++) {
    for (let c = 0; c < C; c++) {
      const d = document.createElement('div');
      d.addEventListener('mouseenter', () => {
        cells.forEach((x) => x.el.classList.toggle('on', x.r <= r && x.c <= c));
        label.textContent = `${r + 1} × ${c + 1}`;
      });
      d.addEventListener('mousedown', (e) => e.preventDefault());
      d.addEventListener('click', () => { closePopover(); insertTable(r + 1, c + 1); });
      cells.push({ el: d, r, c });
      grid.appendChild(d);
    }
  }
  wrap.append(grid, label);
  openPopover(anchor, wrap);
}

document.addEventListener('mousedown', (e) => {
  if (!popover.hidden && !popover.contains(e.target) && e.target !== popoverAnchor && !(popoverAnchor && popoverAnchor.contains(e.target))) closePopover();
});
window.addEventListener('resize', () => { closePopover(); hideLinkBubble(); });

// =====================================================================
// Modals
// =====================================================================
const backdrop = $('modalBackdrop');
const modal = $('modal');
let modalCleanup = null;

function openModal(html, onReady) {
  closePopover();
  modal.innerHTML = html;
  backdrop.hidden = false;
  if (onReady) modalCleanup = onReady(modal) || null;
  const first = modal.querySelector('input, select, button.primary');
  if (first) setTimeout(() => { first.focus({ preventScroll: true }); modal.scrollTop = 0; }, 0);
}
function closeModal(refocus = true) {
  backdrop.hidden = true;
  modal.innerHTML = '';
  if (modalCleanup) { modalCleanup(); modalCleanup = null; }
  if (refocus) editor.commands.focus();
}
backdrop.addEventListener('mousedown', (e) => { if (e.target === backdrop) closeModal(); });

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function normalizeUrl(u) {
  const s = u.trim();
  if (!s) return '';
  if (/^(https?:|mailto:|tel:|#)/i.test(s)) return s;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) return `mailto:${s}`;
  return `https://${s}`;
}

function openLinkDialog() {
  const { state } = editor;
  let { from, to } = state.selection;
  const isLink = editor.isActive('link');
  if (isLink) {
    editor.chain().extendMarkRange('link').run();
    ({ from, to } = editor.state.selection);
  }
  const text = editor.state.doc.textBetween(from, to, ' ');
  const href = isLink ? editor.getAttributes('link').href : '';
  openModal(`
    <h2>${isLink ? 'Edit link' : 'Insert link'}</h2>
    <label class="field"><span>Text</span><input type="text" id="lnText" value="${esc(text)}"></label>
    <label class="field"><span>Link</span><input type="url" id="lnHref" placeholder="Paste a link or email address" value="${esc(href || '')}"></label>
    <div class="actions">
      ${isLink ? '<button class="btn danger" id="lnRemove" style="margin-right:auto">Remove link</button>' : ''}
      <button class="btn" id="lnCancel">Cancel</button>
      <button class="btn primary" id="lnApply">Apply</button>
    </div>`, (m) => {
    const t = m.querySelector('#lnText');
    const h = m.querySelector('#lnHref');
    setTimeout(() => (text ? h : t).focus(), 0);
    const apply = () => {
      const url = normalizeUrl(h.value);
      const label = t.value;
      closeModal(false);
      const ch = editor.chain().focus().setTextSelection({ from, to });
      if (!url) { ch.unsetLink().run(); return; }
      if (label && label !== text) {
        ch.insertContentAt({ from, to }, { type: 'text', text: label, marks: [{ type: 'link', attrs: { href: url } }] }).run();
      } else if (from === to) {
        ch.insertContent({ type: 'text', text: label || url, marks: [{ type: 'link', attrs: { href: url } }] }).run();
      } else {
        ch.setLink({ href: url }).run();
      }
    };
    m.querySelector('#lnApply').onclick = apply;
    m.querySelector('#lnCancel').onclick = () => closeModal();
    const rm = m.querySelector('#lnRemove');
    if (rm) rm.onclick = () => { closeModal(false); editor.chain().focus().setTextSelection({ from, to }).unsetLink().run(); };
    m.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); apply(); } });
  });
}

function openPageSetup() {
  const p = meta.page;
  const marginKey = Object.keys(MARGIN_PRESETS).find((k) => JSON.stringify(MARGIN_PRESETS[k].m) === JSON.stringify(p.margins)) || 'normal';
  openModal(`
    <h2>Page setup</h2>
    <div class="row">
      <label class="field"><span>Paper size</span>
        <select id="psSize">
          <option value="letter">Letter (8.5" × 11")</option>
          <option value="a4">A4 (8.27" × 11.69")</option>
          <option value="legal">Legal (8.5" × 14")</option>
        </select></label>
      <label class="field"><span>Orientation</span>
        <select id="psOrient"><option value="portrait">Portrait</option><option value="landscape">Landscape</option></select></label>
    </div>
    <label class="field"><span>Margins</span>
      <select id="psMargins">${Object.entries(MARGIN_PRESETS).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('')}</select></label>
    <label class="check"><input type="checkbox" id="psNumbers"> Page numbers in PDF and Word exports</label>
    <p style="font-size:12px;color:var(--muted)">Applies to this document's print, PDF, and Word output.</p>
    <div class="actions"><button class="btn" id="psCancel">Cancel</button><button class="btn primary" id="psOk">Apply</button></div>`, (m) => {
    m.querySelector('#psSize').value = p.size;
    m.querySelector('#psOrient').value = p.orientation;
    m.querySelector('#psMargins').value = marginKey;
    m.querySelector('#psNumbers').checked = !!p.pageNumbers;
    m.querySelector('#psCancel').onclick = () => closeModal();
    m.querySelector('#psOk').onclick = () => {
      meta.page = {
        size: m.querySelector('#psSize').value,
        orientation: m.querySelector('#psOrient').value,
        margins: { ...MARGIN_PRESETS[m.querySelector('#psMargins').value].m },
        pageNumbers: m.querySelector('#psNumbers').checked,
      };
      applyPageStyle();
      changeCounter++;
      onDocChanged();
      closeModal();
    };
  });
}

function openShortcuts() {
  const M = mod();
  const S = settings.platform === 'darwin' ? '⇧' : 'Shift+';
  const A = settings.platform === 'darwin' ? '⌥' : 'Alt+';
  const rows = [
    ['File'], ['New document', `${M}N`], ['Open', `${M}O`], ['Save', `${M}S`], ['Save as', `${M}${S}S`], ['Print', `${M}P`],
    ['Editing'], ['Undo / Redo', `${M}Z / ${settings.platform === 'darwin' ? `${M}${S}Z` : 'Ctrl+Y'}`], ['Find', `${M}F`], ['Find and replace', settings.platform === 'darwin' ? `${M}${S}H` : 'Ctrl+H'], ['Paste without formatting', `${M}${S}V`], ['Insert link', `${M}K`], ['Page break', `${M}Enter`], ['Equation', `${M}${S}M`], ['Today’s date', `${M}${S};`],
    ['Formatting'], ['Bold / Italic / Underline', `${M}B / ${M}I / ${M}U`], ['Strikethrough', `${M}${S}X`], ['Superscript / Subscript', `${M}. / ${M},`], ['Normal text', `${M}${A}0`], ['Heading 1–4', `${M}${A}1–4`], ['Bigger / smaller text', `${M}${S}. / ${M}${S},`], ['Align left / center / right / justify', `${M}${S}L / E / R / J`], ['Numbered / bulleted list', `${M}${S}7 / ${M}${S}8`], ['Checklist', `${M}${S}9`], ['Indent / outdent', `${M}] / ${M}[  (or Tab)`], ['Clear formatting', `${M}\\`],
    ['View'], ['Focus mode', `${M}${S}F`], ['Outline', `${M}${A}A`], ['Light / dark', `${M}${S}D`], ['Zoom in / out / reset', `${M}+ / ${M}− / ${M}0`],
    ['Markdown-style shortcuts'], ['# , ## , ### then space', 'Headings'], ['- or * then space', 'Bulleted list'], ['1. then space', 'Numbered list'], ['[ ] then space', 'Checklist'], ['> then space', 'Quote'], ['--- ', 'Horizontal line'], ['$$x^2$$', 'Equation'],
  ];
  openModal(`<h2>Keyboard shortcuts</h2><div class="shortcuts">${rows.map((r) => (r.length === 1 ? `<h3>${esc(r[0])}</h3>` : `<span>${esc(r[0])}</span><span class="k">${esc(r[1])}</span>`)).join('')}</div>
    <div class="actions"><button class="btn primary" id="scOk">Done</button></div>`, (m) => {
    m.querySelector('#scOk').onclick = () => closeModal();
  });
}

function openAbout() {
  openModal(`<h2>Folio</h2>
    <p>A quiet, offline writing app. Everything stays on this computer: Folio makes no network connections, and your documents are saved as ordinary files wherever you choose.</p>
    <p style="font-size:12px;color:var(--muted)">Opens .folio, .docx, .md, .txt and .html. Exports to PDF, Word, Markdown, HTML and plain text.</p>
    <div class="actions"><button class="btn primary" id="abOk">Close</button></div>`, (m) => {
    m.querySelector('#abOk').onclick = () => closeModal();
  });
}

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!backdrop.hidden) { closeModal(); e.preventDefault(); return; }
  if (!popover.hidden) { closePopover(); editor.commands.focus(); return; }
  if (!$('findbar').hidden) { closeFind(); return; }
  if (document.body.classList.contains('focus')) toggleFocusMode();
});

// =====================================================================
// Link bubble
// =====================================================================
function hideLinkBubble() { $('linkBubble').hidden = true; }
function updateLinkBubble() {
  const bubble = $('linkBubble');
  if (!editor.isActive('link') || !editor.state.selection.empty || !editor.isFocused) { bubble.hidden = true; return; }
  const href = editor.getAttributes('link').href || '';
  const a = $('linkBubbleUrl');
  a.textContent = href;
  a.title = `Open ${href} in your browser`;
  const c = editor.view.coordsAtPos(editor.state.selection.from);
  bubble.hidden = false;
  const w = bubble.offsetWidth;
  bubble.style.left = `${Math.max(8, Math.min(c.left - 20, window.innerWidth - w - 8))}px`;
  bubble.style.top = `${c.bottom + 8}px`;
}
$('linkBubbleUrl').addEventListener('click', (e) => { e.preventDefault(); api.openExternal(editor.getAttributes('link').href || ''); });
$('linkBubbleEdit').addEventListener('mousedown', (e) => e.preventDefault());
$('linkBubbleEdit').addEventListener('click', () => openLinkDialog());
$('linkBubbleRemove').addEventListener('mousedown', (e) => e.preventDefault());
$('linkBubbleRemove').addEventListener('click', () => { editor.chain().focus().extendMarkRange('link').unsetLink().run(); hideLinkBubble(); });
$('scroller').addEventListener('scroll', () => hideLinkBubble(), { passive: true });
editor.on('blur', () => setTimeout(() => { if (!$('linkBubble').matches(':hover')) hideLinkBubble(); }, 120));

// =====================================================================
// Find & replace UI
// =====================================================================
function refreshFind() {
  editor.view.dispatch(editor.state.tr.setMeta(findKey, true));
  const n = find.results.length;
  $('findCount').textContent = find.term ? (n ? `${find.index + 1} of ${n}` : 'No results') : '';
}
function goToMatch(i) {
  const n = find.results.length;
  if (!n) return;
  find.index = ((i % n) + n) % n;
  const r = find.results[find.index];
  const tr = editor.state.tr.setSelection(TextSelection.create(editor.state.doc, r.from, r.to)).setMeta(findKey, true).scrollIntoView();
  editor.view.dispatch(tr);
  refreshFind();
}
function openFind(withReplace) {
  $('findbar').hidden = false;
  if (withReplace) $('replaceRow').hidden = false;
  const sel = editor.state.doc.textBetween(editor.state.selection.from, editor.state.selection.to, ' ');
  if (sel && sel.length < 100 && !sel.includes('\n')) $('findInput').value = sel;
  const inp = withReplace && $('findInput').value ? $('replaceInput') : $('findInput');
  inp.focus();
  inp.select();
  setFindTerm($('findInput').value);
}
function closeFind() {
  $('findbar').hidden = true;
  find.term = '';
  refreshFind();
  editor.commands.focus();
}
function setFindTerm(t) {
  find.term = t;
  find.index = 0;
  refreshFind();
  // Jump to the first match at or after the cursor.
  if (find.results.length) {
    const from = editor.state.selection.from;
    const i = find.results.findIndex((r) => r.from >= from);
    goToMatch(i === -1 ? 0 : i);
  }
}
$('findInput').addEventListener('input', (e) => setFindTerm(e.target.value));
$('findInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); goToMatch(find.index + (e.shiftKey ? -1 : 1)); }
});
$('replaceInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); replaceOne(); }
});
$('findPrev').innerHTML = icon('chevronUp');
$('findNext').innerHTML = icon('chevronDown');
$('findClose').innerHTML = icon('x');
$('findToggleReplace').innerHTML = icon('replace');
$('findPrev').onclick = () => goToMatch(find.index - 1);
$('findNext').onclick = () => goToMatch(find.index + 1);
$('findClose').onclick = () => closeFind();
$('findCase').onclick = () => {
  find.caseSensitive = !find.caseSensitive;
  $('findCase').classList.toggle('active', find.caseSensitive);
  setFindTerm(find.term);
};
$('findToggleReplace').onclick = () => {
  $('replaceRow').hidden = !$('replaceRow').hidden;
  $('findToggleReplace').classList.toggle('active', !$('replaceRow').hidden);
  if (!$('replaceRow').hidden) $('replaceInput').focus();
};
function replaceOne() {
  const r = find.results[find.index];
  if (!r) return;
  const rep = $('replaceInput').value;
  const idx = find.index;
  editor.view.dispatch(editor.state.tr.insertText(rep, r.from, r.to));
  refreshFind();
  if (find.results.length) goToMatch(Math.min(idx, find.results.length - 1));
}
function replaceAll() {
  if (!find.results.length) return;
  const rep = $('replaceInput').value;
  const count = find.results.length;
  const tr = editor.state.tr;
  for (let i = find.results.length - 1; i >= 0; i--) tr.insertText(rep, find.results[i].from, find.results[i].to);
  editor.view.dispatch(tr);
  refreshFind();
  toast(`Replaced ${count} ${count === 1 ? 'match' : 'matches'}`);
}
$('replaceOne').onclick = replaceOne;
$('replaceAll').onclick = replaceAll;

// =====================================================================
// Outline, word count, zoom, focus mode
// =====================================================================
function toggleOutline(force) {
  const o = $('outline');
  o.hidden = force !== undefined ? !force : !o.hidden;
  tb.outlineBtn && tb.outlineBtn.classList.toggle('active', !o.hidden);
  try { localStorage.setItem('outline', o.hidden ? '0' : '1'); } catch { /* ignore */ }
  if (!o.hidden) renderOutline();
}
let outlineTimer = null;
function renderOutline() {
  const list = $('outlineList');
  if ($('outline').hidden) return;
  const items = [];
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === 'heading') {
      const t = node.textContent.trim();
      if (t) items.push({ level: node.attrs.blockStyle === 'title' ? 1 : node.attrs.level, text: t, pos });
      return false;
    }
    return node.type.name !== 'paragraph';
  });
  if (!items.length) {
    list.innerHTML = '<div class="empty">Headings you add to the document will appear here.</div>';
    return;
  }
  list.replaceChildren(...items.map((it) => {
    const a = document.createElement('a');
    a.className = `l${it.level}`;
    a.textContent = it.text;
    a.title = it.text;
    a.addEventListener('mousedown', (e) => e.preventDefault());
    a.addEventListener('click', () => {
      editor.chain().focus().setTextSelection(it.pos + 1).run();
      const dom = editor.view.nodeDOM(it.pos);
      if (dom && dom.scrollIntoView) dom.scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
    return a;
  }));
}

function refreshWordCount() {
  const total = editor.storage.characterCount.words();
  const { from, to, empty } = editor.state.selection;
  let txt = `${total.toLocaleString()} ${total === 1 ? 'word' : 'words'}`;
  if (!empty) {
    const sel = editor.state.doc.textBetween(from, to, ' ', ' ').split(/\s+/).filter(Boolean).length;
    if (sel) txt = `${sel.toLocaleString()} of ${txt}`;
  }
  $('wordCount').textContent = txt;
}

let zoom = 100;
function setZoom(z) {
  zoom = Math.max(50, Math.min(200, z));
  $('pageWrap').style.zoom = zoom / 100;
  $('zoomVal').textContent = `${zoom}%`;
  try { localStorage.setItem('zoom', String(zoom)); } catch { /* ignore */ }
  hideLinkBubble();
}
function stepZoom(dir) {
  if (dir > 0) setZoom(ZOOMS.find((z) => z > zoom) || 200);
  else setZoom([...ZOOMS].reverse().find((z) => z < zoom) || 50);
}
$('zoomIn').innerHTML = icon('plus');
$('zoomOut').innerHTML = icon('minus');
$('zoomIn').onclick = () => stepZoom(1);
$('zoomOut').onclick = () => stepZoom(-1);
$('zoomVal').onclick = () => setZoom(100);

function toggleFocusMode() {
  const on = !document.body.classList.contains('focus');
  document.body.classList.toggle('focus', on);
  api.setFocusMode(on);
  if (on) toast(`Focus mode. Press Esc or ${mod()}${settings.platform === 'darwin' ? '⇧' : 'Shift+'}F to exit.`);
  refreshToolbar();
  editor.commands.focus();
}

let toastTimer = null;
function toast(msg, ms = 2600) {
  const t = $('toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, ms);
}

// =====================================================================
// Page geometry (screen + print)
// =====================================================================
function pageDims() {
  const p = meta.page;
  let [w, h] = PAPER[p.size] || PAPER.letter;
  if (p.orientation === 'landscape') [w, h] = [h, w];
  return { w, h, m: p.margins };
}
function applyPageStyle() {
  const { w, h, m } = pageDims();
  const page = $('page');
  page.style.width = `${w}in`;
  page.style.minHeight = `${h}in`;
  page.style.padding = `${m.top}in ${m.right}in ${m.bottom}in ${m.left}in`;
  const sizeName = { letter: 'letter', a4: 'A4', legal: 'legal' }[meta.page.size] || 'letter';
  $('pageStyle').textContent = `@page { size: ${sizeName} ${meta.page.orientation}; margin: ${m.top}in ${m.right}in ${m.bottom}in ${m.left}in; }`;
}

// =====================================================================
// Conversion helpers
// =====================================================================
const turndown = new TurndownService({ headingStyle: 'atx', codeBlockStyle: 'fenced', bulletListMarker: '-', emDelimiter: '*', hr: '---' });
turndown.use(gfm);
const escapeMarkdown = turndown.escape.bind(turndown);
turndown.escape = (text) => escapeDollars(escapeMarkdown(text));
marked.use(markedEquations);
turndown.addRule('listItemTight', {
  filter: 'li',
  replacement: (content, node, options) => {
    const parent = node.parentNode;
    let prefix = `${options.bulletListMarker} `;
    if (parent.nodeName === 'OL') {
      const start = Number(parent.getAttribute('start')) || 1;
      prefix = `${start + Array.prototype.indexOf.call(parent.children, node)}. `;
    }
    const pad = ' '.repeat(prefix.length);
    const body = content.replace(/^\n+/, '').replace(/\n+$/, '').replace(/\n{2,}/g, '\n').replace(/\n/g, `\n${pad}`);
    return `${prefix}${body}${node.nextSibling ? '\n' : ''}`;
  },
});
turndown.addRule('strikeDouble', { filter: ['del', 's', 'strike'], replacement: (c) => `~~${c}~~` });
turndown.addRule('subSup', { filter: ['sub', 'sup'], replacement: (c, n) => `<${n.nodeName.toLowerCase()}>${c}</${n.nodeName.toLowerCase()}>` });
turndown.addRule('taskItem', {
  filter: (node) => node.nodeName === 'LI' && node.getAttribute('data-type') === 'taskItem',
  replacement: (content, node) => {
    const checked = node.getAttribute('data-checked') === 'true';
    const body = content.replace(/^\s*\[[ xX]\]\s*/, '').trim().replace(/\n{2,}/g, '\n').replace(/\n/g, '\n    ');
    return `- [${checked ? 'x' : ' '}] ${body}\n`;
  },
});
turndown.addRule('underline', { filter: ['u'], replacement: (c) => `<u>${c}</u>` });
turndown.addRule('highlightMark', { filter: ['mark'], replacement: (c) => `==${c}==` });
turndown.addRule('styledSpan', { filter: (n) => n.nodeName === 'SPAN', replacement: (c) => c });
turndown.addRule('taskCheckbox', { filter: (n) => n.nodeName === 'INPUT' && n.type === 'checkbox', replacement: () => '' });
turndown.addRule('taskLabel', { filter: (n) => n.nodeName === 'LABEL' && n.parentNode && n.parentNode.getAttribute && n.parentNode.getAttribute('data-type') === 'taskItem', replacement: () => '' });

function htmlToMarkdown(html) {
  const equations = equationsForMarkdown(html);
  const d = new DOMParser().parseFromString(`<body>${equations.html}</body>`, 'text/html');
  // GFM tables need plain cells: drop editor column sizing and unwrap cell paragraphs.
  d.querySelectorAll('colgroup').forEach((c) => c.remove());
  d.querySelectorAll('td, th').forEach((cell) => {
    const paras = [...cell.children].filter((c) => c.tagName === 'P');
    if (paras.length && paras.length === cell.children.length) cell.innerHTML = paras.map((p) => p.innerHTML).join('<br>');
  });
  d.querySelectorAll('div[data-page-break]').forEach((el) => { const p = d.createElement('p'); p.textContent = 'FOLIOPAGEBREAKTOKEN'; el.replaceWith(p); });
  const md = turndown.turndown(d.body.innerHTML).replace(/^FOLIOPAGEBREAKTOKEN$/gm, '<div style="page-break-after: always"></div>');
  return `${equations.restore(md.replace(/\n{3,}/g, '\n\n').trim())}\n`;
}

function markdownToHtml(md) {
  const html = marked.parse(md.replace(/==([^=\n]+)==/g, '<mark>$1</mark>'), { gfm: true, breaks: false });
  const d = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  d.querySelectorAll('li').forEach((li) => {
    let cb = li.querySelector(':scope > input[type=checkbox]');
    if (!cb) {
      const p = li.firstElementChild;
      if (p && p.tagName === 'P') cb = p.querySelector(':scope > input[type=checkbox]');
    }
    if (!cb) return;
    const checked = cb.checked || cb.hasAttribute('checked');
    cb.remove();
    li.setAttribute('data-type', 'taskItem');
    li.setAttribute('data-checked', checked ? 'true' : 'false');
    const ul = li.parentElement;
    if (ul && ul.tagName === 'UL') ul.setAttribute('data-type', 'taskList');
    if (li.firstChild && li.firstChild.nodeType === 3) li.firstChild.textContent = li.firstChild.textContent.replace(/^\s+/, '');
  });
  d.querySelectorAll('div[style*="page-break"]').forEach((el) => el.setAttribute('data-page-break', ''));
  return d.body.innerHTML;
}

function textToHtml(txt) {
  const lines = txt.replace(/\r\n?/g, '\n').split('\n');
  if (lines.length && lines[lines.length - 1] === '') lines.pop();
  return lines.map((l) => `<p>${esc(l)}</p>`).join('') || '<p></p>';
}

function parseHtmlDocument(text) {
  const d = new DOMParser().parseFromString(text, 'text/html');
  let m = {};
  const tag = d.querySelector('meta[name="folio-meta"]');
  if (tag) { try { m = JSON.parse(tag.getAttribute('content')); } catch { m = {}; } }
  d.querySelectorAll('script, style, link, meta, title').forEach((el) => el.remove());
  return { html: d.body ? d.body.innerHTML : text, meta: m };
}

function mergeMeta(m) {
  const base = defaultMeta();
  if (!m || typeof m !== 'object') return base;
  const page = { ...base.page, ...(m.page || {}) };
  page.margins = { ...base.page.margins, ...((m.page && m.page.margins) || {}) };
  if (!PAPER[page.size]) page.size = 'letter';
  if (page.orientation !== 'landscape') page.orientation = 'portrait';
  return { ...base, ...m, page };
}

// =====================================================================
// Load / save
// =====================================================================
const FORMAT_LABEL = { folio: '', docx: 'WORD', md: 'MARKDOWN', txt: 'TEXT', html: 'HTML' };

function setDocInfo() {
  const name = doc.name || 'Untitled document';
  $('docName').textContent = name;
  const f = FORMAT_LABEL[doc.format] || '';
  $('docFormat').hidden = !f || !doc.path;
  $('docFormat').textContent = f;
  document.title = name;
}

function isDirty() { return changeCounter !== savedCounter; }

function setSaveState(kind) {
  const el = $('saveState');
  el.classList.toggle('unsaved', kind === 'unsaved');
  if (kind === 'saving') el.textContent = 'Saving…';
  else if (kind === 'saved') el.textContent = doc.path ? `Saved${settings.platform !== 'darwin' ? ` · ${doc.name}` : ''}` : '';
  else if (kind === 'unsaved') el.textContent = doc.path ? `Edited${settings.platform !== 'darwin' ? ` · ${doc.name}` : ''}` : `Not saved yet · ${mod()}S to save`;
  else el.textContent = '';
}

let lastSentDirty = null;
let lastSentEmpty = null;
let autosaveTimer = null;
function onDocChanged() {
  const dirty = isDirty();
  const empty = editor.isEmpty;
  if (dirty !== lastSentDirty || empty !== lastSentEmpty) {
    api.setState({ dirty, empty });
    lastSentDirty = dirty;
    lastSentEmpty = empty;
  }
  setSaveState(dirty ? 'unsaved' : 'saved');
  refreshWordCount();
  clearTimeout(outlineTimer);
  outlineTimer = setTimeout(renderOutline, 250);
  scheduleAutosave();
}

function canAutosave() {
  if (!settings.autosave || !doc.path) return false;
  return doc.format === 'folio' || doc.format === 'md' || doc.format === 'txt' || doc.overwriteOk;
}
function scheduleAutosave() {
  clearTimeout(autosaveTimer);
  if (!isDirty() || !canAutosave()) return;
  autosaveTimer = setTimeout(() => { if (isDirty() && canAutosave()) save({ silent: true }); }, 1500);
}

function suggestedName() {
  let t = '';
  editor.state.doc.descendants((n) => {
    if (t) return false;
    if (n.isTextblock && n.textContent.trim()) { t = n.textContent.trim(); return false; }
    return true;
  });
  t = t.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').slice(0, 60).trim();
  return t || 'Untitled document';
}

// Word export: reshape the HTML into forms the .docx converter understands.
function htmlForDocx(html) {
  const d = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  const B = d.body;
  // Checklists become paragraphs with ballot boxes (text presentation, not emoji).
  B.querySelectorAll('ul[data-type="taskList"]').forEach((ul) => {
    const frag = d.createDocumentFragment();
    const walk = (list, depth) => {
      list.querySelectorAll(':scope > li').forEach((li) => {
        const box = li.getAttribute('data-checked') === 'true' ? '\u2611\uFE0E' : '\u2610\uFE0E';
        const content = li.querySelector(':scope > div');
        const paras = content ? [...content.children] : [];
        paras.forEach((child, i) => {
          if (child.matches('ul[data-type="taskList"]')) { walk(child, depth + 1); return; }
          const p = d.createElement('p');
          if (depth) p.style.marginLeft = `${depth * 0.35}in`;
          if (child.tagName === 'P') {
            p.innerHTML = `${i === 0 ? `${box} ` : ''}${child.innerHTML}`;
            if (child.getAttribute('style')) p.setAttribute('style', `${child.getAttribute('style')};${p.getAttribute('style') || ''}`);
            frag.appendChild(p);
          } else {
            frag.appendChild(child.cloneNode(true));
          }
        });
      });
    };
    walk(ul, 0);
    ul.replaceWith(frag);
  });
  // Tables: full width, visible borders, no editor-only column sizing.
  B.querySelectorAll('table').forEach((t) => {
    const cols = [...t.querySelectorAll('colgroup col')].map((c) => parseFloat(c.style.width) || 0);
    t.querySelectorAll('colgroup').forEach((c) => c.remove());
    const total = cols.reduce((a, b) => a + b, 0);
    t.setAttribute('style', 'width: 100%; border-collapse: collapse;');
    t.setAttribute('border', '1');
    t.querySelectorAll('tr').forEach((tr) => {
      [...tr.children].forEach((cell, i) => {
        let style = 'border: 1px solid #999999; padding: 4pt 6pt; vertical-align: top;';
        if (total && cols.every((c) => c > 0) && cols[i]) style += ` width: ${Math.round((cols[i] / total) * 100)}%;`;
        if (cell.tagName === 'TH') style += ' background-color: #f2f2f2; font-weight: bold;';
        cell.setAttribute('style', style);
      });
    });
  });
  // Title style size.
  B.querySelectorAll('h1[data-style="title"]').forEach((h) => {
    h.setAttribute('style', `${h.getAttribute('style') || ''};font-size: 26pt; font-weight: normal;`);
  });
  // Highlights as background-colored spans.
  B.querySelectorAll('mark').forEach((m) => {
    const span = d.createElement('span');
    const bg = m.getAttribute('data-color') || '#fff0a3';
    span.setAttribute('style', `background-color: ${bg}`);
    span.innerHTML = m.innerHTML;
    m.replaceWith(span);
  });
  // Bundled font names -> plain family names Word can match.
  B.querySelectorAll('[style*="font-family"]').forEach((el) => {
    el.style.fontFamily = el.style.fontFamily.replace(/ Variable/g, '');
  });
  // Page breaks.
  B.querySelectorAll('div[data-page-break]').forEach((el) => {
    const p = d.createElement('div');
    p.className = 'page-break';
    p.setAttribute('style', 'page-break-after: always;');
    el.replaceWith(p);
  });
  // Only embedded images go into the Word file; never fetch anything from the web.
  B.querySelectorAll('img').forEach((img) => { if (!/^data:/i.test(img.getAttribute('src') || '')) img.remove(); });
  // Resizable images: keep the chosen size.
  B.querySelectorAll('img').forEach((img) => {
    const w = img.getAttribute('width');
    const h = img.getAttribute('height');
    if (w && !img.style.width) img.style.width = `${w}px`;
    if (h && !img.style.height) img.style.height = `${h}px`;
  });
  return B.innerHTML;
}

// Only build the conversions the target format needs ('all' when the format isn't known yet).
function buildPayload(target = 'all') {
  const html = equationsForHtml(editor.getHTML());
  const need = (f) => target === 'all' || target === f;
  const word = need('docx') ? equationsForWord(html) : null;
  return {
    html,
    docxHtml: word && htmlForDocx(word.html),
    equations: word && word.equations,
    text: need('txt') ? `${editor.getText({ blockSeparator: '\n' })}\n` : null,
    markdown: need('md') ? htmlToMarkdown(html) : null,
    meta,
    suggestedName: suggestedName(),
  };
}

let saving = false;
let saveQueued = null;
async function save({ saveAs = false, silent = false, closeAfter = false } = {}) {
  if (saving) { if (!silent) saveQueued = { saveAs, silent, closeAfter }; return; }
  saving = true;
  const counterAtSave = changeCounter;
  if (!silent) setSaveState('saving');
  let res;
  try {
    const unknownTarget = saveAs || !doc.path || ((doc.format === 'docx' || doc.format === 'html') && !doc.overwriteOk);
    res = await api.save(buildPayload(unknownTarget ? 'all' : doc.format), saveAs, silent);
  } catch (err) {
    res = { ok: false, error: String(err) };
  }
  saving = false;
  if (res && res.ok) {
    const formatChanged = res.format !== doc.format || res.path !== doc.path;
    doc.path = res.path;
    doc.name = res.name;
    doc.format = res.format;
    if (!silent) doc.overwriteOk = true;
    if (formatChanged && res.format !== 'folio' && !silent) {
      const note = { md: 'Saved as Markdown. Colors, fonts, and sizes aren’t kept in this format.', txt: 'Saved as plain text. Formatting isn’t kept in this format.' }[res.format];
      if (note) toast(note, 4200);
    }
    savedCounter = counterAtSave;
    setDocInfo();
    onDocChanged();
    if (closeAfter) { api.closeWindow(); return; }
  } else {
    setSaveState(isDirty() ? 'unsaved' : 'saved');
    if (res && res.error && silent) toast(`Autosave failed: ${res.error}`, 5000);
  }
  if (saveQueued) { const q = saveQueued; saveQueued = null; save(q); }
}

async function exportAs(format) {
  if (format === 'pdf') applyPageStyle();
  const res = await api.exportAs(buildPayload(format), format);
  if (res && res.ok) toast(`Exported ${res.path.split(/[\\/]/).pop()}`);
}

function resetHistory() {
  const s = editor.state;
  const fresh = EditorState.create({ doc: s.doc, plugins: s.plugins, selection: TextSelection.atStart(s.doc) });
  editor.view.updateState(fresh);
}

api.onLoad((d) => {
  let html = '';
  let m = {};
  try {
    if (d.kind === 'html') { html = d.content; m = d.meta || {}; }
    else if (d.kind === 'htmlDocument') ({ html, meta: m } = parseHtmlDocument(d.content));
    else if (d.kind === 'markdown') html = markdownToHtml(d.content);
    else if (d.kind === 'text') html = textToHtml(d.content);
  } catch (err) {
    toast(`Couldn’t read this file: ${err.message}`, 5000);
    return;
  }
  loading = true;
  meta = mergeMeta(m);
  applyPageStyle();
  editor.commands.setContent(html || '<p></p>', { emitUpdate: false });
  resetHistory();
  loading = false;
  doc.path = d.path;
  doc.name = d.name;
  doc.format = d.format;
  doc.overwriteOk = false;
  changeCounter = d.recovered ? 1 : 0;
  savedCounter = 0;
  recoveryCounter = 0;
  setDocInfo();
  lastSentDirty = null;
  onDocChanged();
  editor.commands.focus('start');
  $('scroller').scrollTop = 0;
  if (d.recovered) toast('Recovered an unsaved document from your last session.', 5000);
  if (d.format === 'docx') toast('Opened a Word file. Export or save to keep your changes.', 3500);
});

function setDark(on) { document.documentElement.dataset.theme = on ? 'dark' : 'light'; }
api.onDark(setDark);

api.onInit((s) => {
  settings = { ...settings, ...s };
  setDark(s.dark);
  document.body.classList.add(`platform-${s.platform}`);
  buildToolbar();
  buildTableBar();
  refreshToolbar();
  setDocInfo();
  setSaveState('');
  refreshWordCount();
});
api.onAutosave((v) => { settings.autosave = v; scheduleAutosave(); });
api.onSpellcheck((v) => { editor.view.dom.setAttribute('spellcheck', v ? 'true' : 'false'); });

// Crash protection: keep a draft of unsaved work.
setInterval(() => {
  if (!isDirty() || recoveryCounter === changeCounter) return;
  recoveryCounter = changeCounter;
  api.writeRecovery({ html: editor.getHTML(), meta, path: doc.path });
}, 4000);

// Dropping a document file onto the window opens it (images are handled by the editor).
const DOC_EXT = /\.(folio|docx|md|markdown|txt|html?)$/i;
window.addEventListener('dragover', (e) => {
  if (e.dataTransfer && [...e.dataTransfer.items].some((i) => i.kind === 'file')) e.preventDefault();
});
window.addEventListener('drop', (e) => {
  const files = [...(e.dataTransfer?.files || [])];
  const docs = files.filter((f) => DOC_EXT.test(f.name));
  if (docs.length) {
    e.preventDefault();
    e.stopPropagation();
    api.openFiles(docs);
  } else if (files.length && !files.some((f) => f.type.startsWith('image/'))) {
    e.preventDefault();
  }
}, true);

// Clicking the gray area below the text puts the cursor at the end.
$('page').addEventListener('mousedown', (e) => {
  if (e.target === $('page')) {
    e.preventDefault();
    editor.commands.focus('end');
  }
});

// Restore view preferences.
try {
  const z = Number(localStorage.getItem('zoom'));
  if (z) setZoom(z);
  if (localStorage.getItem('outline') === '1') setTimeout(() => toggleOutline(true), 0);
} catch { /* ignore */ }

applyPageStyle();

// Expose for automated tests.
window.__folio = { editor, buildPayload, htmlToMarkdown, markdownToHtml, find, runCommand };
