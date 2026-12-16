import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import subsetFont from 'subset-font';
import * as SI from 'simple-icons';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export const THEMES = {
  light: { bg: '#FBF3EC', border: '#EAD3CC', text: '#1E0B0C', sub: '#7A5E5A',
    sq: ['#F1E2DD', '#F7C6BF', '#F08A80', '#E1141A', '#9A0B10'] },
  dark: { bg: '#140A0B', border: '#2E1A1C', text: '#FBF3EC', sub: '#A98F8B',
    sq: ['#24100F', '#5A0D12', '#9A1218', '#E1141A', '#FF5A5E'] },
};

export const r = (n) => +Number(n).toFixed(2);
export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const h2 = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (a) => '#' + a.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
export const mix = (a, b, t) => { const x = h2(a), y = h2(b); return toHex(x.map((v, i) => v + (y[i] - v) * t)); };

/** 7 shades of the accent: the four non-empty palette stops, interpolated. */
export function shades7(th) {
  const s = th.sq.slice(1);
  return Array.from({ length: 7 }, (_, i) => {
    const p = (i / 6) * 3, k = Math.min(2, Math.floor(p));
    return mix(s[k], s[k + 1], p - k);
  });
}

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const hashStr = (s) => { let h = 2166136261; for (const c of s) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
export const wrap = (s, max) => { const out = []; let line = ''; for (const w of String(s).split(/\s+/)) {
  if ((line + ' ' + w).trim().length > max && line) { out.push(line); line = w; } else line = (line + ' ' + w).trim(); }
  if (line) out.push(line); return out; };

// ---------- icons ----------
const bySlug = new Map();
for (const v of Object.values(SI)) if (v && v.slug && v.path) bySlug.set(v.slug, v);
const ALIAS = { 'c++': ['cplusplus'], 'c#': ['csharp'], java: ['openjdk'], css3: ['css', 'css3'], 'vs code': ['visualstudiocode'],
  'node.js': ['nodedotjs'], 'next.js': ['nextdotjs'], email: ['gmail'] };
const LINE = {
  code: 'M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16',
  linkedin: 'M4 4h16v16H4z M8 10.5V17 M8 7.2v.1 M12 17v-6.5 M12 13c0-1.8 1.4-2.8 3-2.8 1.8 0 3 1 3 3V17',
  'vs code': 'M17 3l4 2v14l-4 2L7 12.5z M17 3L8.5 11 M17 21l-8.5-8 M7 12.5L3 9.5v5l4-2',
  java: 'M5 10h11v5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z M16 11.5h1.5a2.3 2.3 0 0 1 0 4.6H16 M8.5 3.5c-1.2 1.4 1.2 2.6 0 4.2 M12.5 3.5c-1.2 1.4 1.2 2.6 0 4.2',
};
export function findIcon(name) {
  const k = name.toLowerCase();
  const cands = [...(ALIAS[k] || []), k.replace(/[^a-z0-9]/g, ''), k.replace(/\./g, 'dot').replace(/[^a-z0-9]/g, '')];
  for (const c of cands) if (bySlug.has(c)) return { path: bySlug.get(c).path };
  return { line: LINE[k] || LINE.code };
}

// ---------- data ----------
export function loadData() {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'profile/data/github.json'), 'utf8')); } catch { return null; }
}

// ---------- animation ----------
// Every animated element has its own keyframes (named by kind + start time) so the build
// ripples in at its own moment but every element clears at the same moment (87%..93% of the loop).
const KF = {
  pop: ['opacity:0;transform:scale(0)', 'opacity:1;transform:scale(1)', 0.4],
  fade: ['opacity:0;transform:translateY(10px)', 'opacity:1;transform:none', 0.6],
  drop: ['opacity:0;transform:translateY(-80px)', 'opacity:1;transform:none', 0.5],
  flip: ['opacity:0;transform:scaleX(0)', 'opacity:1;transform:scaleX(1)', 0.6],
  grow: ['transform:scaleY(0)', 'transform:scaleY(1)', 0.5],
  type: ['transform:scaleX(1)', 'transform:scaleX(0)', 0.9],
};

let fontCache = {};
const fontFile = (w) => (fontCache[w] ??= fs.readFileSync(path.join(ROOT, 'node_modules/@fontsource/jetbrains-mono/files', `jetbrains-mono-latin-${w}-normal.woff`)));

export class Card {
  constructor(w, h, theme, T, label) {
    this.w = w; this.h = h; this.th = THEMES[theme]; this.themeName = theme; this.T = T; this.label = label;
    this.body = []; this.kf = new Map(); this.ch = { 400: new Set(), 700: new Set() }; this.css = '';
    this.sh = shades7(this.th);
  }
  push(s) { this.body.push(s); }
  /** returns the class+style attributes for an element that builds at `delay` seconds into the loop */
  a(kind, delay) {
    const n = Math.max(0, Math.round(delay * 10)), name = kind + n;
    if (!this.kf.has(name)) {
      const [H, V, dur] = KF[kind];
      const s = Math.min(((n / 10) / this.T) * 100, 78), b = Math.min(s + (dur / this.T) * 100, 85);
      const hs = kind === 'type' ? `${H};animation-timing-function:steps(22,end)` : H;
      this.kf.set(name, `@keyframes ${name}{0%,${r(s)}%{${hs}}${r(b)}%,87%{${V}}93%,100%{${H}}}`);
    }
    return `class="a ${kind}" style="animation-name:${name}"`;
  }
  rect(x, y, w, h, fill, o = {}) {
    this.push(`<rect ${o.a ? this.a(...o.a) + ' ' : ''}x="${r(x)}" y="${r(y)}" width="${r(w)}" height="${r(h)}"${o.rx ? ` rx="${o.rx}"` : ''} fill="${fill}"${o.stroke ? ` stroke="${o.stroke}" stroke-width="${o.sw || 1}"` : ''}/>`);
  }
  text(x, y, s, o = {}) {
    const w = o.w || 400; for (const ch of s) this.ch[w].add(ch);
    this.push(`<text ${o.a ? this.a(...o.a) + ' ' : ''}x="${r(x)}" y="${r(y)}" font-size="${r(o.size || 16)}" font-weight="${w}" fill="${o.fill || this.th.text}"${o.anchor ? ` text-anchor="${o.anchor}"` : ''}>${esc(s)}</text>`);
  }
  title(s, d = 0.1) {
    this.rect(28, 26, 10, 10, this.th.sq[3], { a: ['pop', d] });
    this.text(46, 36, s, { size: 14, fill: this.th.sub, a: ['fade', d + 0.1] });
  }
  sample() { this.text(this.w - 18, this.h - 14, 'Sample data', { size: 12, fill: this.th.sub, anchor: 'end' }); }
  icon(name, cx, cy, size, fill, o = {}) {
    const ic = findIcon(name), s = size / 24, tr = `translate(${r(cx - size / 2)} ${r(cy - size / 2)}) scale(${r(s)})`;
    const an = o.a ? this.a(...o.a) + ' ' : '';
    if (ic.path) this.push(`<path ${an}transform="${tr}" d="${ic.path}" fill="${fill}"/>`);
    else this.push(`<g ${an}transform="${tr}"><path d="${ic.line}" fill="none" stroke="${fill}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></g>`);
  }
  async svg() {
    let faces = '';
    for (const w of [400, 700]) {
      const txt = [...this.ch[w]].join('');
      if (!txt) continue;
      const buf = await subsetFont(fontFile(w), txt, { targetFormat: 'woff2' });
      faces += `@font-face{font-family:JBM;font-weight:${w};src:url(data:font/woff2;base64,${buf.toString('base64')}) format("woff2")}`;
    }
    const css = `${faces}text{font-family:JBM,"JetBrains Mono",ui-monospace,Menlo,Consolas,monospace}` +
      `.a{animation-duration:${this.T}s;animation-iteration-count:infinite;animation-timing-function:ease-out;transform-box:fill-box;transform-origin:center}` +
      `.pop{animation-timing-function:cubic-bezier(.3,1.6,.5,1)}.grow{transform-origin:top}.type{transform-origin:right;transform:scaleX(0)}` +
      `${[...this.kf.values()].join('')}${this.css}@media (prefers-reduced-motion:reduce){.a,.sw{animation:none!important}}`;
    const t = this.th;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${this.w}" height="${this.h}" viewBox="0 0 ${this.w} ${this.h}" role="img" aria-label="${esc(this.label)}"><title>${esc(this.label)}</title><style>${css}</style>` +
      `<rect x=".5" y=".5" width="${this.w - 1}" height="${this.h - 1}" rx="12" fill="${t.bg}" stroke="${t.border}"/>${this.body.join('')}</svg>`;
  }
}
