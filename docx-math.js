'use strict';
// Equations in Word files. Word stores math as OMML; Folio stores LaTeX.
// Export: the editor leaves a marker in the text for each equation and sends its OMML, which goes in here.
// Import: each Word equation becomes a marker before the file is converted, then a Folio equation after.
const JSZip = require('jszip');
const { DOMParser } = require('@xmldom/xmldom');

// Markers are private-use characters, so they can't clash with anything typed.
const OPEN = '\uE0F0';
const CLOSE = '\uE0F1';
const RUN_PROPS = '\uE0F2'; // where an equation's OMML takes the size and color of the text around it
const MARKER = new RegExp(`${OPEN}(\\d+)${CLOSE}`, 'g');
const M_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/math';

const escapeAttr = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------------------------------------------------------------- export
async function addEquations(buffer, equations) {
  const zip = await JSZip.loadAsync(buffer);
  const file = 'word/document.xml';
  let xml = await zip.file(file).async('string');
  xml = xml.replace(/<w:p[ >](?:(?!<\/w:p>)[\s\S])*<\/w:p>/g, (para) => {
    if (!para.includes(OPEN)) return para;
    const align = (para.match(/<w:jc w:val="(\w+)"/) || [])[1];
    const jc = { center: 'center', right: 'right', end: 'right' }[align] || 'left';
    return para.replace(/<w:r[ >](?:(?!<\/w:r>)[\s\S])*<\/w:r>/g, (run) => {
      if (!run.includes(OPEN)) return run;
      const props = (run.match(/<w:rPr>[\s\S]*?<\/w:rPr>/) || [''])[0];
      const text = [...run.matchAll(/<w:t(?: [^>]*)?>([\s\S]*?)<\/w:t>/g)].map((t) => t[1]).join('');
      const keep = ['color', 'sz', 'szCs'].map((n) => (props.match(new RegExp(`<w:${n} [^>]*/>`)) || [''])[0]).join('');
      return text.split(MARKER).map((part, i) => {
        if (i % 2 === 0) return part ? `<w:r>${props}<w:t xml:space="preserve">${part}</w:t></w:r>` : '';
        const eq = equations[Number(part)];
        if (!eq) return '';
        const math = `<m:oMath>${eq.omml.split(RUN_PROPS).join(keep)}</m:oMath>`;
        return eq.display ? `<m:oMathPara><m:oMathParaPr><m:jc m:val="${jc}"/></m:oMathParaPr>${math}</m:oMathPara>` : math;
      }).join('');
    });
  });
  if (!/<w:document[^>]*xmlns:m=/.test(xml)) xml = xml.replace('<w:document', `<w:document xmlns:m="${M_NS}"`);
  zip.file(file, xml);
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

// ---------------------------------------------------------------- import
async function takeEquations(buffer) {
  const zip = await JSZip.loadAsync(buffer);
  const equations = [];
  for (const file of ['word/document.xml', 'word/footnotes.xml', 'word/endnotes.xml']) {
    if (!zip.file(file)) continue;
    const xml = await zip.file(file).async('string');
    if (!/<m:oMath[ >]/.test(xml)) continue;
    zip.file(file, xml
      .replace(/<m:oMathParaPr>[\s\S]*?<\/m:oMathParaPr>|<\/?m:oMathPara(?: [^>]*)?>/g, '')
      .replace(/<m:oMath(?: [^>]*)?>[\s\S]*?<\/m:oMath>/g, (math) => {
        let latex = '';
        try { latex = ommlToLatex(math); } catch { /* leave it out */ }
        if (!latex) return '';
        equations.push(latex);
        return `<w:r><w:t xml:space="preserve">${OPEN}${equations.length - 1}${CLOSE}</w:t></w:r>`;
      }));
  }
  if (!equations.length) return { buffer, restore: (html) => html };
  return {
    buffer: await zip.generateAsync({ type: 'nodebuffer' }),
    restore: (html) => html.replace(MARKER, (_m, i) => `<span data-equation="${escapeAttr(equations[Number(i)])}"></span>`),
  };
}

// ---------------------------------------------------------------- OMML -> LaTeX
const SYMBOLS = {
  α: 'alpha', β: 'beta', γ: 'gamma', δ: 'delta', ε: 'varepsilon', ϵ: 'epsilon', ζ: 'zeta', η: 'eta', θ: 'theta', ϑ: 'vartheta', ι: 'iota', κ: 'kappa',
  λ: 'lambda', μ: 'mu', ν: 'nu', ξ: 'xi', π: 'pi', ρ: 'rho', σ: 'sigma', ς: 'varsigma', τ: 'tau', υ: 'upsilon', φ: 'varphi', ϕ: 'phi', χ: 'chi', ψ: 'psi', ω: 'omega',
  Γ: 'Gamma', Δ: 'Delta', Θ: 'Theta', Λ: 'Lambda', Ξ: 'Xi', Π: 'Pi', Σ: 'Sigma', Υ: 'Upsilon', Φ: 'Phi', Ψ: 'Psi', Ω: 'Omega',
  '×': 'times', '÷': 'div', '±': 'pm', '∓': 'mp', '⋅': 'cdot', '·': 'cdot', '∘': 'circ', '≤': 'le', '≥': 'ge', '≠': 'ne', '≈': 'approx', '≡': 'equiv', '∼': 'sim', '≅': 'cong', '∝': 'propto',
  '∞': 'infty', '∂': 'partial', '∇': 'nabla', '→': 'to', '←': 'leftarrow', '↔': 'leftrightarrow', '⇒': 'Rightarrow', '⇐': 'Leftarrow', '⇔': 'Leftrightarrow', '↦': 'mapsto',
  '∈': 'in', '∉': 'notin', '⊂': 'subset', '⊆': 'subseteq', '⊃': 'supset', '⊇': 'supseteq', '∪': 'cup', '∩': 'cap', '∅': 'emptyset', '∀': 'forall', '∃': 'exists', '¬': 'neg', '∧': 'wedge', '∨': 'vee',
  '…': 'ldots', '⋯': 'cdots', '⋮': 'vdots', '⋱': 'ddots', ℏ: 'hbar', ℓ: 'ell', '∠': 'angle', '⊥': 'perp', '∥': 'parallel', '⟨': 'langle', '⟩': 'rangle', '∑': 'sum', '∏': 'prod', '∫': 'int',
};
const NARY = { '∑': '\\sum', '∏': '\\prod', '∐': '\\coprod', '∫': '\\int', '∬': '\\iint', '∭': '\\iiint', '∮': '\\oint', '⋃': '\\bigcup', '⋂': '\\bigcap', '⋁': '\\bigvee', '⋀': '\\bigwedge', '⨁': '\\bigoplus', '⨂': '\\bigotimes' };
const ACCENTS = { '\u0302': ['hat', 'widehat'], '\u0303': ['tilde', 'widetilde'], '\u0304': ['bar', 'overline'], '\u0305': ['bar', 'overline'], '\u0307': ['dot', 'dot'], '\u0308': ['ddot', 'ddot'], '\u0300': ['grave', 'grave'], '\u0301': ['acute', 'acute'], '\u0306': ['breve', 'breve'], '\u030C': ['check', 'check'], '\u20D7': ['vec', 'overrightarrow'] };
const FUNCTIONS = new Set('arccos arcsin arctan arg cos cosh cot coth csc deg det dim exp gcd hom inf ker lim liminf limsup ln log max min Pr sec sin sinh sup tan tanh'.split(' '));
const SPACES = { '\u2009': '\\,', '\u2006': '\\,', '\u2005': '\\;', '\u2004': '\\;', '\u2002': '\\enspace ', '\u2003': '\\quad ', ' ': '~', '\u00A0': '~' };
const DELIMS = { '{': '\\{', '}': '\\}', '⟨': '\\langle ', '⟩': '\\rangle ', '〈': '\\langle ', '〉': '\\rangle ', '⌊': '\\lfloor ', '⌋': '\\rfloor ', '⌈': '\\lceil ', '⌉': '\\rceil ', '‖': '\\|', '∥': '\\|' };
const MATRIX = { '()': 'pmatrix', '[]': 'bmatrix', '{}': 'Bmatrix', '||': 'vmatrix', '‖‖': 'Vmatrix' };
const FONTS = { 'double-struck': 'mathbb', script: 'mathcal', fraktur: 'mathfrak', 'sans-serif': 'mathsf', monospace: 'mathtt' };

const kids = (el) => Array.from(el.childNodes).filter((n) => n.nodeType === 1);
const name = (el) => el.localName || el.nodeName.replace(/^.*:/, '');
const child = (el, n) => el && kids(el).find((k) => name(k) === n);
function prop(el, n) { // value of a property such as <m:dPr><m:begChr m:val="["/></m:dPr>, or null if it isn't there
  const p = child(child(el, `${name(el)}Pr`), n);
  return p ? (p.getAttribute('m:val') || p.getAttribute('w:val') || '') : null;
}
const isOn = (v) => v !== null && !/^(0|off|false)$/.test(v);

function ommlToLatex(xml) {
  const doc = new DOMParser({ errorHandler: { warning() {}, error() {}, fatalError(m) { throw new Error(m); } } })
    .parseFromString(`<x xmlns:m="${M_NS}" xmlns:w="w">${xml}</x>`, 'text/xml');
  return tidy(all(doc.documentElement));
}

const tidy = (s) => s.replace(/(\\[a-zA-Z]+) +(?=[^a-zA-Z ]|$)/g, '$1').replace(/ {2,}/g, ' ').replace(/([}\d]) +(?=\(|\\[,;]|\\(?!end)[a-zA-Z])/g, '$1').trim();
const all = (el) => (el ? kids(el).map(latex).join('') : '');
const part = (el, n) => tidy(all(child(el, n)));
const isSingle = (s) => /^(?:[^\\{}^_]|\\[a-zA-Z]+|\\[^a-zA-Z])$/.test(s);
const script = (s) => (/^[^\\{}^_]$/.test(s) ? s : `{${s}}`);
const base = (s) => (isSingle(s) || /^\\(?:mathbb|mathbf|mathrm|mathcal|operatorname|hat|bar|vec)\{[^{}]*\}$/.test(s) || /^(?:\\left)?[([](?:(?![()[\]]).)*[)\]]$/.test(s) ? s : `{${s}}`);

function chars(text) {
  return [...text].map((c) => {
    if (SYMBOLS[c]) return `\\${SYMBOLS[c]} `;
    if (NARY[c]) return `${NARY[c]} `;
    if (SPACES[c]) return SPACES[c];
    if (c === '−' || c === '–') return '-';
    if (c === '′') return "'";
    if (c === '∣') return '|';
    if ('%$#_{}'.includes(c)) return `\\${c}`;
    if (c === '\\') return '\\backslash ';
    return c;
  }).join('');
}

function run(el) {
  const raw = kids(el).filter((k) => name(k) === 't').map((t) => t.textContent).join('');
  const text = raw.replace(/[\u{1D400}-\u{1D7FF}\u210E]/gu, (c) => c.normalize('NFKC')).replace(/[\u200B\u2061-\u2064]/g, '');
  if (!text) return '';
  const props = child(el, 'rPr');
  const val = (n) => { const p = child(props, n); return p ? (p.getAttribute('m:val') || '') : null; };
  if (isOn(val('nor'))) return `\\text{${text.replace(/\u00A0/g, ' ').replace(/[%$#_{}&]/g, '\\$&').replace(/\\(?![%$#_{}&])/g, '\\textbackslash ')}}`;
  if (FONTS[val('scr')]) return `\\${FONTS[val('scr')]}{${chars(text).trim()}}`;
  const sty = val('sty');
  if (sty === 'b' && /^[A-Za-z0-9]+$/.test(text)) return `\\mathbf{${text}}`;
  if (sty === 'bi') return `\\boldsymbol{${chars(text).trim()}}`;
  if (FUNCTIONS.has(text.trim())) return `\\${text.trim()} `;
  if (sty === 'p' && /^[A-Za-z]{2,}$/.test(text)) return `\\operatorname{${text}}`;
  if (sty === 'p' && /^[A-Za-z]$/.test(text)) return `\\mathrm{${text}}`;
  return chars(text);
}

const rows = (el) => kids(el).filter((k) => name(k) === 'mr').map((r) => kids(r).filter((k) => name(k) === 'e').map((e) => tidy(all(e))).join(' & '));
const arrayRows = (el) => kids(el).filter((k) => name(k) === 'e').map((e) => tidy(all(e)));
const env = (n, r) => `\\begin{${n}} ${r.join(' \\\\ ')} \\end{${n}}`;

function delimited(el) {
  const given = (n, fallback) => { const v = prop(el, n); return v === null ? fallback : v; };
  const open = given('begChr', '(');
  const close = given('endChr', ')');
  const cells = kids(el).filter((k) => name(k) === 'e');
  const inner = cells.length === 1 ? kids(cells[0]).filter((k) => name(k) !== 'ctrlPr' && !(name(k) === 'r' && !run(k))) : [];
  if (inner.length === 1) {
    const [only] = inner;
    if (open === '{' && !close && name(only) === 'm') return env('cases', rows(only));
    if (open === '{' && !close && name(only) === 'eqArr') return env('cases', arrayRows(only));
    if (name(only) === 'm' && MATRIX[open + close]) return env(MATRIX[open + close], rows(only));
    if (name(only) === 'f' && prop(only, 'type') === 'noBar' && open === '(' && close === ')') return `\\binom{${part(only, 'num')}}{${part(only, 'den')}}`;
  }
  const body = cells.map((e) => tidy(all(e))).join(` ${given('sepChr', '|')} `);
  const tall = /\\(?:frac|sum|prod|int|sqrt|begin|binom|over|under)/.test(body) || !open || !close;
  const mark = (c) => (c ? DELIMS[c] || c : '.');
  return tall ? `\\left${mark(open)}${/^[a-zA-Z]/.test(body) && /[a-zA-Z]$/.test(mark(open)) ? ' ' : ''}${body}\\right${mark(close)}` : `${mark(open)}${body}${mark(close)}`;
}

// \lim, \max and friends take limits directly; so do braces.
const takesLimits = (s) => /^\\(?:lim|max|min|sup|inf|limsup|liminf|det|gcd|Pr)$/.test(s);

function latex(el) {
  const n = name(el);
  switch (n) {
    case 'r': return run(el);
    case 'sSup': {
      const sup = part(el, 'sup');
      return /^'+$/.test(sup) ? `${base(part(el, 'e'))}${sup}` : `${base(part(el, 'e'))}^${script(sup)}`;
    }
    case 'sSub': return `${base(part(el, 'e'))}_${script(part(el, 'sub'))}`;
    case 'sSubSup': return `${base(part(el, 'e'))}_${script(part(el, 'sub'))}^${script(part(el, 'sup'))}`;
    case 'sPre': return `{}_${script(part(el, 'sub'))}^${script(part(el, 'sup'))}${part(el, 'e')}`;
    case 'f': {
      const [a, b] = [part(el, 'num'), part(el, 'den')];
      const type = prop(el, 'type');
      if (type === 'lin') return `${isSingle(a) ? a : `{${a}}`}/${isSingle(b) ? b : `{${b}}`}`;
      return type === 'noBar' ? `\\genfrac{}{}{0pt}{}{${a}}{${b}}` : `\\frac{${a}}{${b}}`;
    }
    case 'rad': {
      const deg = isOn(prop(el, 'degHide')) ? '' : part(el, 'deg');
      return `\\sqrt${deg ? `[${deg}]` : ''}{${part(el, 'e')}}`;
    }
    case 'nary': {
      const chr = prop(el, 'chr') || '∫';
      const [sub, sup] = [part(el, 'sub'), part(el, 'sup')];
      const op = NARY[chr] || chr;
      const limits = /int$/.test(op) && prop(el, 'limLoc') === 'undOvr' && (sub || sup) ? '\\limits' : '';
      return `${op}${limits}${sub ? `_${script(sub)}` : ''}${sup ? `^${script(sup)}` : ''} ${part(el, 'e')}`;
    }
    case 'd': return delimited(el);
    case 'func': return `${part(el, 'fName')} ${part(el, 'e')}`;
    case 'limLow': {
      const [e, lim] = [part(el, 'e'), part(el, 'lim')];
      return takesLimits(e) || /^\\underbrace/.test(e) ? `${e}_${script(lim)} ` : `\\underset{${lim}}{${e}}`;
    }
    case 'limUpp': {
      const [e, lim] = [part(el, 'e'), part(el, 'lim')];
      return /^\\overbrace/.test(e) ? `${e}^${script(lim)} ` : `\\overset{${lim}}{${e}}`;
    }
    case 'acc': {
      const e = part(el, 'e');
      const a = ACCENTS[prop(el, 'chr') || '\u0302'];
      return a ? `\\${a[isSingle(e) ? 0 : 1]}{${e}}` : e;
    }
    case 'bar': return `\\${prop(el, 'pos') === 'top' ? 'overline' : 'underline'}{${part(el, 'e')}}`;
    case 'groupChr': {
      const e = part(el, 'e');
      const top = prop(el, 'pos') === 'top';
      const cmd = { '⏟': 'underbrace', '⏞': 'overbrace', '→': top ? 'overrightarrow' : 'underrightarrow', '←': top ? 'overleftarrow' : 'underleftarrow' }[prop(el, 'chr') || '⏟'];
      return cmd ? `\\${cmd}{${e}}` : e;
    }
    case 'm': {
      const jc = kids(child(child(el, 'mPr'), 'mcs') || el).map((mc) => { const j = child(child(mc, 'mcPr'), 'mcJc'); return j ? j.getAttribute('m:val') : ''; });
      return env(jc[0] === 'right' && jc[1] === 'left' ? 'aligned' : 'matrix', rows(el));
    }
    case 'eqArr': return env('aligned', arrayRows(el));
    case 'borderBox': {
      const [up, down] = [isOn(prop(el, 'strikeBLTR')), isOn(prop(el, 'strikeTLBR'))];
      return `\\${up && down ? 'xcancel' : up ? 'cancel' : down ? 'bcancel' : 'boxed'}{${part(el, 'e')}}`;
    }
    case 'phant': return `\\phantom{${part(el, 'e')}}`;
    default: return /Pr$/.test(n) ? '' : all(el);
  }
}

module.exports = { addEquations, takeEquations, ommlToLatex };
