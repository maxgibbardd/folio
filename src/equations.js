// Equations: typed as LaTeX, drawn with KaTeX, stored in the document as an inline "equation" node.
import katex from 'katex';
import { Node, InputRule } from '@tiptap/core';
import { Plugin, PluginKey, NodeSelection, TextSelection } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

// =====================================================================
// Drawing
// =====================================================================

// An equation alone in its paragraph is drawn full size, like Word does. Some LaTeX (\begin{align}) only
// works in that mode, so fall back to it.
function render(latex, output, display) {
  const opts = { output, strict: 'ignore', throwOnError: true };
  if (!display) {
    try { return katex.renderToString(latex, { ...opts, displayMode: false }); } catch { /* try below */ }
  }
  return katex.renderToString(latex, { ...opts, displayMode: true });
}

function fragment(html) {
  const t = document.createElement('template');
  t.innerHTML = html;
  return t.content;
}

// Draws into el. Returns null, or a message if the LaTeX can't be read.
export function draw(el, latex, display = false) {
  try {
    el.replaceChildren(fragment(render(latex, 'htmlAndMathml', display)).querySelector('.katex'));
    return null;
  } catch (err) {
    return explain(err);
  }
}

function explain(err) {
  const msg = String(err.message || err).replace(/^KaTeX parse error: /, '');
  const unknown = msg.match(/Undefined control sequence: (\\\S+)/);
  if (unknown) return `Folio doesn’t know ${unknown[1]}`;
  if (/Expected '\}'|got 'EOF'|Unexpected end of input/.test(msg)) return 'Not finished yet. Check for a missing }';
  if (/Double superscript/.test(msg)) return 'Two exponents in a row. Use { } to stack them: x^{2^n}';
  if (/Double subscript/.test(msg)) return 'Two subscripts in a row. Use { } to stack them: x_{a_b}';
  return 'This doesn’t read as an equation yet';
}

// MathML, which browsers draw by themselves. Used in saved and exported files.
function mathElement(latex, display) {
  try {
    const math = fragment(render(latex, 'mathml', display)).querySelector('math');
    math.removeAttribute('display'); // would force it onto its own centered line
    if (display) math.setAttribute('displaystyle', 'true');
    return math;
  } catch {
    return null;
  }
}

function equationElement(latex, display = false) {
  const el = document.createElement('span');
  el.setAttribute('data-equation', latex);
  el.append(mathElement(latex, display) || latex);
  return el;
}

// LaTeX carried along by equations pasted from the web (KaTeX, MathJax, Wikipedia).
function latexFrom(el) {
  const tex = el.querySelector('annotation[encoding="application/x-tex"]')?.textContent || el.getAttribute('alttext') || '';
  return tex.trim().replace(/^\{\\displaystyle\s([\s\S]*)\}$/, '$1').trim();
}

const isAlone = (parent) => {
  let equations = 0;
  let other = false;
  parent.forEach((n) => {
    if (n.type.name === 'equation') equations++;
    else if (!n.isText || n.text.trim()) other = true;
  });
  return equations === 1 && !other;
};

// =====================================================================
// Editor node
// =====================================================================
export const Equation = Node.create({
  name: 'equation',
  group: 'inline',
  inline: true,
  atom: true,
  priority: 1000,
  addOptions() { return { onEdit: () => {} }; },
  addAttributes() { return { latex: { default: '', rendered: false } }; },
  parseHTML() {
    const fromMath = (el) => { const latex = latexFrom(el); return latex ? { latex } : false; };
    return [
      { tag: 'span[data-equation]', priority: 100, getAttrs: (el) => ({ latex: el.getAttribute('data-equation') }) },
      { tag: 'span.katex', priority: 100, getAttrs: fromMath },
      { tag: 'math', priority: 100, getAttrs: fromMath },
    ];
  },
  renderHTML({ node }) { return equationElement(node.attrs.latex); },
  renderText({ node }) { return node.attrs.latex; },
  addNodeView() {
    return ({ node, decorations, getPos }) => {
      const dom = document.createElement('span');
      dom.className = 'equation';
      dom.contentEditable = 'false';
      let drawn = null;
      const show = (n, decos) => {
        const display = decos.some((d) => d.spec.display);
        const key = `${display}|${n.attrs.latex}`;
        if (key === drawn) return;
        drawn = key;
        const problem = draw(dom, n.attrs.latex, display);
        dom.classList.toggle('broken', !!problem);
        dom.title = problem || '';
        if (problem) dom.textContent = n.attrs.latex;
      };
      show(node, decorations);
      dom.addEventListener('click', (ev) => {
        if (!ev.shiftKey && !ev.metaKey && !ev.ctrlKey) this.options.onEdit(getPos());
      });
      return {
        dom,
        update(n, decos) {
          if (n.type.name !== 'equation') return false;
          show(n, decos);
          return true;
        },
        ignoreMutation: () => true,
      };
    };
  },
  addKeyboardShortcuts() {
    return {
      'Mod-Shift-m': () => { this.options.onEdit(); return true; },
      Enter: () => {
        const { selection } = this.editor.state;
        if (!(selection instanceof NodeSelection) || selection.node.type !== this.type) return false;
        this.options.onEdit(selection.from);
        return true;
      },
    };
  },
  // $$x^2$$ turns into an equation as you type it.
  addInputRules() {
    return [new InputRule({
      find: /\$\$([^$\s](?:[^$]*[^$\s])?)\$\$$/,
      handler: ({ state, range, match }) => {
        const latex = match[1];
        if (!/[\w\\]/.test(latex) || draw(document.createElement('span'), latex)) return null;
        state.tr.replaceWith(range.from, range.to, this.type.create({ latex }, null, marksFor(state.doc.resolve(range.from + 1).marks())));
        return undefined;
      },
    })];
  },
  addProseMirrorPlugins() {
    const { type } = this;
    const alone = (doc) => {
      const decos = [];
      doc.descendants((node, pos) => {
        if (!node.isTextblock) return true;
        if (node.childCount && isAlone(node)) {
          node.forEach((n, offset) => { if (n.type === type) decos.push(Decoration.node(pos + 1 + offset, pos + 1 + offset + n.nodeSize, {}, { display: true })); });
        }
        return false;
      });
      return DecorationSet.create(doc, decos);
    };
    const key = new PluginKey('equation');
    return [new Plugin({
      key,
      state: {
        init: (_config, state) => alone(state.doc),
        apply: (tr, old) => (tr.docChanged ? alone(tr.doc) : old),
      },
      props: {
        decorations(state) { return key.getState(state); },
      },
    })];
  },
});

const marksFor = (marks) => marks.filter((m) => m.type.name !== 'code');

// Put an equation at the selection, or change the one at pos. Empty LaTeX removes it.
export function setEquation(editor, latex, pos = null) {
  const { state, view } = editor;
  const type = state.schema.nodes.equation;
  const tr = state.tr;
  if (pos !== null) {
    const node = state.doc.nodeAt(pos);
    if (!node || node.type !== type) return;
    if (!latex) tr.delete(pos, pos + node.nodeSize);
    else if (latex !== node.attrs.latex) tr.setNodeMarkup(pos, null, { latex });
    tr.setSelection(TextSelection.create(tr.doc, latex ? pos + node.nodeSize : pos));
  } else if (latex) {
    tr.replaceSelectionWith(type.create({ latex }, null, marksFor(state.storedMarks || state.selection.$from.marks())), false);
  }
  view.dispatch(tr.scrollIntoView());
}

// =====================================================================
// Files
// =====================================================================

// Saved HTML: draw equations that sit alone at full size.
const aloneInHtml = (el) => /^(P|H[1-6])$/.test(el.parentNode.nodeName)
  && [...el.parentNode.childNodes].every((n) => n === el || (n.nodeType === 3 && !n.data.trim()));

// Equations can sit inside formatting (a color, a size); look at the outermost element around only them.
function holder(el) {
  let out = el;
  while (!/^(P|H[1-6]|TD|TH|LI|DIV|BODY)$/.test(out.parentNode.nodeName) && [...out.parentNode.childNodes].every((n) => n === out || (n.nodeType === 3 && !n.data.trim()))) out = out.parentNode;
  return out;
}
const isDisplay = (el) => aloneInHtml(holder(el));

function withEquations(html, change) {
  if (!html.includes('data-equation')) return html;
  const d = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  const found = [...d.querySelectorAll('span[data-equation]')].map((el) => ({ el, latex: el.getAttribute('data-equation'), display: isDisplay(el) }));
  found.forEach((f, i) => change(f, i, d));
  return d.body.innerHTML;
}

export const equationsForHtml = (html) => withEquations(html, ({ el, latex, display }) => { if (display) el.replaceWith(equationElement(latex, true)); });

// Word: leave a marker per equation; docx-math.js swaps in the Word version.
export function equationsForWord(html) {
  const equations = [];
  const marked = withEquations(html, ({ el, latex, display }, i, d) => {
    equations.push({ omml: latexToOmml(latex, display), display });
    const span = d.createElement('span');
    span.textContent = `\uE0F0${i}\uE0F1`;
    el.replaceWith(span);
  });
  return { html: marked, equations };
}

// Markdown: $x^2$ in a line, $$x^2$$ alone. Markers keep the LaTeX from being escaped.
export function equationsForMarkdown(html) {
  const list = [];
  const asHtml = [];
  const marked = withEquations(html, ({ el, latex, display }, i, d) => {
    let tex = latex.replace(/\s*\n\s*/g, ' ').trim();
    if (el.closest('td, th')) tex = tex.replace(/\\\|/g, '\\Vert ').replace(/\|/g, '\\vert ');
    tex = tex.trim();
    const plain = d.createElement('span');
    plain.setAttribute('data-equation', latex);
    plain.textContent = `$${tex}$`;
    asHtml.push(plain.outerHTML);
    list.push(display ? `$$${tex}$$` : `$${tex}$`);
    el.replaceWith(d.createTextNode(`\uE0F0${i}\uE0F1`));
  });
  const fill = (text, from) => text.replace(/\uE0F0(\d+)\uE0F1/g, (_m, i) => from[Number(i)]);
  // Tables Markdown can't express are written as HTML, where $ means nothing.
  return { html: marked, restore: (md) => md.split(/(<table[\s\S]*?<\/table>)/).map((text, i) => fill(text, i % 2 ? asHtml : list)).join('') };
}

// $...$ only counts as math when it hugs its content and isn't part of a word, so prices stay prices.
const INLINE_MATH = /^\$(?![\s$])((?:\\[\s\S]|[^\\$\n])*?[^\s\\$]|(?:\\[\s\S]|[^\\$\n])*?\\[^\s])\$(?![\w$])/;
const DISPLAY_MATH = /^\$\$(?=\S|\s*\n)(?!\$)((?:\\[\s\S]|[^\\$])+?)(?<=\S|\n\s*)\$\$(?!\$)/;
const matchMath = (src) => DISPLAY_MATH.exec(src) || INLINE_MATH.exec(src);

export const markedEquations = {
  extensions: [{
    name: 'equation',
    level: 'inline',
    start: (src) => { const i = src.search(/\$/); return i < 0 ? undefined : i; },
    tokenizer(src) {
      const m = matchMath(src);
      return m && m[1].trim() ? { type: 'equation', raw: m[0], latex: m[1].trim() } : undefined;
    },
    renderer: ({ latex }) => { const el = document.createElement('span'); el.setAttribute('data-equation', latex); return el.outerHTML; },
  }],
};

// Text that happens to look like $math$ is escaped so it's still text when the file is opened again.
export function escapeDollars(text) {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const m = text[i] === '$' && matchMath(text.slice(i));
    if (m) { out += m[0].replace(/\$/g, '\\$'); i += m[0].length - 1; } else out += text[i];
  }
  return out;
}

// =====================================================================
// LaTeX -> Word math (OMML), by way of KaTeX's MathML
// =====================================================================
const xml = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const NARY = '∑∏∐∫∬∭∮⋃⋂⋁⋀⨁⨂⨀⨄⨆';
const ENDS_OPERAND = /^[=<>≤≥≠≈≡∼≅∝→⇒⇔←,;+−±∓]$/;
const ACCENTS = { '^': '\u0302', ˆ: '\u0302', '~': '\u0303', '˜': '\u0303', ˉ: '\u0305', '¯': '\u0305', '˙': '\u0307', '¨': '\u0308', '`': '\u0300', ˋ: '\u0300', '´': '\u0301', ˊ: '\u0301', '˘': '\u0306', ˇ: '\u030C', '⃗': '\u20D7' };
const VARIANTS = { normal: ['', 'p'], bold: ['', 'b'], italic: ['', 'i'], 'bold-italic': ['', 'bi'], 'double-struck': ['double-struck', 'p'], script: ['script', 'p'], fraktur: ['fraktur', 'p'], 'sans-serif': ['sans-serif', 'p'], monospace: ['monospace', 'p'] };

const mRun = (text, { scr = '', sty = '', nor = false } = {}) => {
  if (!text) return '';
  const props = nor ? '<m:nor/>' : `${scr ? `<m:scr m:val="${scr}"/>` : ''}${sty ? `<m:sty m:val="${sty}"/>` : ''}`;
  return `<m:r>${props ? `<m:rPr>${props}</m:rPr>` : ''}<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/>\uE0F2</w:rPr><m:t xml:space="preserve">${xml(text)}</m:t></m:r>`;
};
const mTag = (n, body) => `<m:${n}>${body}</m:${n}>`;
const mProps = (n, props) => mTag(`${n}Pr`, Object.entries(props).map(([k, v]) => (v === true ? `<m:${k} m:val="1"/>` : `<m:${k} m:val="${xml(v)}"/>`)).join(''));

const tagOf = (el) => el.localName;
const textOf = (el) => el.textContent;
const isOp = (el, test) => !!el && tagOf(el) === 'mo' && test(textOf(el));
const unwrap = (el) => { let e = el; while (e && /^(mrow|mstyle|mpadded)$/.test(tagOf(e)) && e.children.length === 1) [e] = e.children; return e; };
const isFence = (el) => !!el && tagOf(el) === 'mo' && el.getAttribute('fence') === 'true' && !el.hasAttribute('minsize'); // not \big(
const isScripted = (el) => /^(msub|msup|msubsup|munder|mover|munderover)$/.test(tagOf(el));
const naryOf = (el) => (isOp(el, (t) => t && NARY.includes(t)) ? el : isScripted(el) && isOp(unwrap(el.children[0]), (t) => t && NARY.includes(t)) ? unwrap(el.children[0]) : null);
// KaTeX writes function names as <mi>sin</mi><mo>(function application)</mo>.
const isApply = (el) => isOp(el, (t) => t === '\u2061');
const isName = (el, next) => isApply(next) || (isScripted(el) && /\u2061$/.test(textOf(el.children[0])));

// Rows are only grouping unless they have stretchy brackets (one side can be missing, as in cases).
function flatten(els) {
  return els.flatMap((el) => {
    if (/^(mstyle|mpadded|semantics)$/.test(tagOf(el))) return flatten([...el.children].filter((c) => tagOf(c) !== 'annotation'));
    if (tagOf(el) !== 'mrow') return [el];
    const c = [...el.children];
    return c.length > 1 && (isFence(c[0]) || isFence(c[c.length - 1])) ? [el] : flatten(c);
  });
}

// What follows list[i] up to the next + or =; just the next term (or bracketed group) if single.
function operandAfter(list, i, single) {
  const operand = [];
  let depth = 0;
  for (const next of list.slice(i + 1)) {
    if (isOp(next, (t) => t === '(' || t === '[')) depth++;
    else if (isOp(next, (t) => t === ')' || t === ']')) { if (!depth) break; depth--; } else if (!depth && isOp(next, (t) => ENDS_OPERAND.test(t))) break;
    operand.push(next);
    if (single && !depth && !(tagOf(next) === 'mspace') && !isApply(next)) break;
  }
  return operand;
}

function sequence(els) {
  const list = flatten(els);
  let out = '';
  for (let i = 0; i < list.length; i++) {
    const el = list[i];
    const op = naryOf(el);
    if (op) {
      // Word keeps what is being summed inside the sum.
      const operand = operandAfter(list, i, false);
      i += operand.length;
      out += nary(el, op, operand);
    } else if (isName(el, list[i + 1])) {
      // sin, log, lim: Word has a structure for a function and what it applies to.
      if (isApply(list[i + 1])) i++;
      const operand = operandAfter(list, i, true);
      i += operand.length;
      out += mTag('func', mTag('fName', one(el)) + mTag('e', sequence(operand) || mRun('\u200B')));
    } else {
      out += one(el);
    }
  }
  return out;
}

const of = (el) => (el ? sequence([el]) : '');
const e = (el) => mTag('e', of(el));

function nary(el, op, operand) {
  const t = tagOf(el);
  const c = [...el.children];
  const sub = /^(msub|munder|msubsup|munderover)$/.test(t) ? c[1] : null;
  const sup = /^(msup|mover)$/.test(t) ? c[1] : c[2] || null;
  return mTag('nary', mProps('nary', {
    chr: textOf(op), limLoc: /^(munder|mover|munderover)$/.test(t) ? 'undOvr' : 'subSup', ...(sub ? {} : { subHide: true }), ...(sup ? {} : { supHide: true }),
  }) + mTag('sub', of(sub)) + mTag('sup', of(sup)) + mTag('e', sequence(operand) || mRun('\u200B')));
}

function fenced(el) {
  const c = [...el.children];
  const begChr = isFence(c[0]) ? textOf(c.shift()) : '';
  const endChr = isFence(c[c.length - 1]) ? textOf(c.pop()) : '';
  return mTag('d', mProps('d', { begChr, endChr }) + mTag('e', sequence(c)));
}

function overUnder(el, top) {
  const [b, mark] = el.children;
  const m = unwrap(mark);
  const sign = m && tagOf(m) === 'mo' ? textOf(m) : '';
  if (sign === '‾' || sign === '_' || sign === '\u0332') return mTag('bar', mProps('bar', { pos: top ? 'top' : 'bot' }) + e(b));
  if (top && el.getAttribute('accent') === 'true' && ACCENTS[sign]) return mTag('acc', mProps('acc', { chr: ACCENTS[sign] }) + e(b));
  if (/^[⏞⏟→←↔⏠⏡]$/.test(sign) && m.getAttribute('stretchy') === 'true') return mTag('groupChr', mProps('groupChr', { chr: sign, pos: top ? 'top' : 'bot', vertJc: top ? 'bot' : 'top' }) + e(b));
  return mTag(top ? 'limUpp' : 'limLow', e(b) + mTag('lim', of(mark)));
}

function table(el) {
  const rows = [...el.children].filter((r) => /^m(labeled)?tr$/.test(tagOf(r)));
  const width = Math.max(1, ...rows.map((r) => r.children.length));
  const align = (el.getAttribute('columnalign') || '').split(/\s+/);
  const cols = Array.from({ length: width }, (_x, i) => mTag('mc', mTag('mcPr', `<m:count m:val="1"/><m:mcJc m:val="${align[i] || align[align.length - 1] || 'center'}"/>`))).join('');
  return mTag('m', mTag('mPr', mTag('mcs', cols)) + rows.map((r) => mTag('mr', Array.from({ length: width }, (_x, i) => e(r.children[i])).join(''))).join(''));
}

function space(el) {
  const w = parseFloat(el.getAttribute('width')) || 0;
  return w <= 0 ? '' : mRun(w >= 1.5 ? '\u2003\u2003' : w >= 0.75 ? '\u2003' : w >= 0.2 ? '\u2005' : '\u2009');
}

function one(el) {
  const c = [...el.children];
  const variant = VARIANTS[el.getAttribute('mathvariant')];
  switch (tagOf(el)) {
    case 'mi': {
      const t = textOf(el);
      if (variant) return mRun(t, { scr: variant[0], sty: variant[1] });
      return mRun(t, [...t].length > 1 ? { sty: 'p' } : {});
    }
    case 'mn': return variant ? mRun(textOf(el), { scr: variant[0], sty: variant[1] }) : mRun(textOf(el), { sty: 'p' });
    case 'mo': return mRun(textOf(el).replace(/[\u2061-\u2064]/g, ''), { sty: 'p' });
    case 'mtext': return textOf(el).trim() ? mRun(textOf(el), { nor: true }) : mRun(textOf(el));
    case 'mspace': return space(el);
    case 'msup': return mTag('sSup', e(c[0]) + mTag('sup', of(c[1])));
    case 'msub': return mTag('sSub', e(c[0]) + mTag('sub', of(c[1])));
    case 'msubsup': return mTag('sSubSup', e(c[0]) + mTag('sub', of(c[1])) + mTag('sup', of(c[2])));
    case 'mfrac': return mTag('f', mProps('f', { type: /^0(px|em|pt)?$/.test(el.getAttribute('linethickness') || '') ? 'noBar' : 'bar' }) + mTag('num', of(c[0])) + mTag('den', of(c[1])));
    case 'msqrt': return mTag('rad', mProps('rad', { degHide: true }) + mTag('deg', '') + mTag('e', sequence(c)));
    case 'mroot': return mTag('rad', mTag('deg', of(c[1])) + e(c[0]));
    case 'mover': return overUnder(el, true);
    case 'munder': return overUnder(el, false);
    case 'munderover': return mTag('limUpp', mTag('e', mTag('limLow', e(c[0]) + mTag('lim', of(c[1])))) + mTag('lim', of(c[2])));
    case 'mtable': return table(el);
    case 'mphantom': return mTag('phant', mProps('phant', { show: '0' }) + mTag('e', sequence(c)));
    case 'menclose': {
      const n = el.getAttribute('notation') || '';
      const strikes = { ...(n.includes('updiagonal') ? { strikeBLTR: true } : {}), ...(n.includes('downdiagonal') ? { strikeTLBR: true } : {}) };
      const open = Object.keys(strikes).length ? { hideTop: true, hideBot: true, hideLeft: true, hideRight: true } : {};
      return n.includes('box') || Object.keys(strikes).length ? mTag('borderBox', mProps('borderBox', { ...open, ...strikes }) + mTag('e', sequence(c))) : sequence(c);
    }
    case 'mrow': return fenced(el);
    case 'annotation': return '';
    default: return sequence(c);
  }
}

export function latexToOmml(latex, display = false) {
  const math = mathElement(latex, display);
  return (math && sequence([...math.children])) || mRun(latex, { nor: true });
}

// =====================================================================
// The panel for typing an equation
// =====================================================================
// □ marks the places to fill in; the first takes the selected text.
const PIECES = [
  ['Exponent', 'x^{n}', '^{□}'], ['Subscript', 'x_{n}', '_{□}'], ['Fraction', '\\tfrac{a}{b}', '\\frac{□}{□}'], ['Square root', '\\sqrt{x}', '\\sqrt{□}'],
  ['Root', '\\sqrt[n]{x}', '\\sqrt[□]{□}'], ['Tall brackets', '(x)', '\\left(□\\right)'], ['Sum', '\\sum', '\\sum_{□}^{□} '], ['Integral', '\\int', '\\int_{□}^{□} '],
  ['Limit', '\\lim', '\\lim_{□ \\to □} '], ['Vector', '\\vec{v}', '\\vec{□}'], ['Matrix', '\\tiny\\begin{bmatrix}a&b\\\\c&d\\end{bmatrix}', '\\begin{bmatrix} □ & □ \\\\ □ & □ \\end{bmatrix}'], ['Cases', '\\tiny\\begin{cases}a\\\\b\\end{cases}', '\\begin{cases} □ & □ \\\\ □ & □ \\end{cases}'],
];
const SYMBOLS = ['\\times', '\\div', '\\cdot', '\\pm', '\\ne', '\\approx', '\\le', '\\ge', '\\infty', '\\to', '\\partial', '\\in'];
const GREEK = ['\\alpha', '\\beta', '\\gamma', '\\delta', '\\epsilon', '\\theta', '\\lambda', '\\mu', '\\pi', '\\rho', '\\sigma', '\\tau', '\\phi', '\\psi', '\\omega', '\\Gamma', '\\Delta', '\\Theta', '\\Lambda', '\\Pi', '\\Sigma', '\\Phi', '\\Psi', '\\Omega'];
const SLOT = /\{\s*\}|\[\s*\]/g;

// Returns { el, focus, insert, value, problem }. onDone runs on Enter or Done; onCancel on Esc or Cancel.
export function equationPanel({ latex = '', editing = false, onDone, onCancel, onResize = () => {} }) {
  const el = document.createElement('div');
  el.className = 'eq-panel';
  el.innerHTML = `
    <div class="eq-preview" aria-live="polite"></div>
    <textarea class="eq-input" rows="1" spellcheck="false" autocomplete="off" aria-label="Equation" placeholder="Type an equation, like x^{2^n}"></textarea>
    <div class="eq-keys"></div>
    <div class="eq-foot"><span class="eq-hint"></span><button class="btn" data-act="cancel">Cancel</button><button class="btn primary" data-act="done">${editing ? 'Update' : 'Insert'}</button></div>`;
  const preview = el.querySelector('.eq-preview');
  const input = el.querySelector('.eq-input');
  const hint = el.querySelector('.eq-hint');
  let problem = null;

  function refresh() {
    const tex = input.value.trim();
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight + 2, 110)}px`;
    // Empty boxes show up in the preview, so you can see what's left to fill in.
    const shown = tex.replace(/(?<=[_^}\]]|\\[a-zA-Z]+)\{\s*\}/g, '{\\square}').replace(/(?<=\}|&|\\\\)  (?=&|\\\\|\\end)/g, ' \\square ');
    problem = tex ? draw(preview, shown, true) : null;
    // \frac{a} or x^ is still waiting for a part: show an empty box where it goes.
    const waiting = !!problem && ['{\\square}', '{\\square}{\\square}'].some((end) => !draw(preview, shown + end, true));
    if (waiting) problem = 'Keep going: fill in the empty box with { }';
    if (!tex) preview.textContent = '';
    preview.classList.toggle('stale', !!problem && !waiting);
    hint.classList.remove('bad');
    hint.textContent = problem || (tex ? 'Enter to finish' : 'Use { } to group: x^{10}');
    onResize();
  }

  // execCommand keeps the box's own undo working.
  function write(text) {
    input.focus();
    if (text) document.execCommand('insertText', false, text); else document.execCommand('delete');
  }
  function insert(template) {
    const start = input.selectionStart;
    const picked = input.value.slice(start, input.selectionEnd);
    const before = input.value.slice(0, start);
    let t = template;
    if (picked) t = t.replace('□', () => picked);
    // \pi followed by a letter would read as one word.
    if (/^\\[a-zA-Z]+$/.test(t) && input.value[input.selectionEnd] !== ' ') t += ' ';
    if (/^[a-zA-Z]/.test(t) && /\\[a-zA-Z]+$/.test(before)) t = ` ${t}`;
    const slot = t.indexOf('□');
    const text = t.replace(/□/g, '');
    write(text);
    if (slot >= 0) input.setSelectionRange(start + slot, start + slot);
    refresh();
  }
  // Tab goes to the next empty spot, or out of the current { }.
  function nextSlot(back) {
    const at = input.selectionStart;
    const spots = [...input.value.matchAll(SLOT)].map((m) => m.index + 1);
    for (const m of input.value.matchAll(/(?<=(?:\}|&|\\\\) ) (?=&|\\\\|\\end)|(?<=\\to )(?=\})/g)) spots.push(m.index);
    spots.sort((a, b) => a - b);
    const go = back ? spots.filter((s) => s < at).pop() : spots.find((s) => s > at);
    if (go !== undefined) { input.setSelectionRange(go, go); return true; }
    if (back) return false;
    const rest = input.value.slice(at).search(/[}\]]/);
    if (rest < 0) return false;
    input.setSelectionRange(at + rest + 1, at + rest + 1);
    return true;
  }
  function done() {
    if (problem) { hint.classList.add('bad'); input.focus(); return; }
    onDone(input.value.trim());
  }

  input.addEventListener('input', refresh);
  input.addEventListener('keydown', (ev) => {
    if (ev.isComposing) return;
    const { selectionStart: s, selectionEnd: t, value } = input;
    const mod = ev.ctrlKey || ev.metaKey;
    let used = true;
    if (ev.key === 'Enter' && !ev.shiftKey) done();
    else if (ev.key === 'Tab') used = nextSlot(ev.shiftKey);
    else if (mod && !ev.shiftKey && !ev.altKey && ev.key === '.') insert('^{□}');
    else if (mod && !ev.shiftKey && !ev.altKey && ev.key === ',') insert('_{□}');
    else if (!mod && ev.key === '{' && value[s - 1] !== '\\') insert('{□}');
    else if (!mod && ev.key === '}' && s === t && value[s] === '}') input.setSelectionRange(s + 1, s + 1);
    else if (ev.key === 'Backspace' && !mod && s === t && value.slice(s - 1, s + 1) === '{}') { input.setSelectionRange(s - 1, s + 1); write(''); } else used = false;
    if (used) ev.preventDefault();
  });
  el.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); onCancel(); }
  });

  const keys = el.querySelector('.eq-keys');
  const addKeys = (list, cls) => {
    const row = document.createElement('div');
    row.className = `eq-row ${cls}`;
    for (const [title, label, template] of list) {
      const b = document.createElement('button');
      b.type = 'button';
      b.title = title;
      b.tabIndex = -1;
      draw(b, label);
      b.addEventListener('mousedown', (ev) => ev.preventDefault());
      b.addEventListener('click', () => insert(template));
      row.append(b);
    }
    keys.append(row);
  };
  const plain = (tex) => [tex, tex, tex];
  addKeys(PIECES, 'pieces');
  addKeys(SYMBOLS.map(plain), 'symbols');
  addKeys(GREEK.map(plain), 'greek');

  el.querySelector('[data-act=cancel]').addEventListener('click', onCancel);
  el.querySelector('[data-act=done]').addEventListener('click', done);
  input.value = latex;
  return {
    el,
    input,
    insert,
    value: () => input.value.trim(),
    focus() { refresh(); input.focus(); input.setSelectionRange(input.value.length, input.value.length); },
  };
}
