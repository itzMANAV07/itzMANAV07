import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
import { ROOT, THEMES, Card, r, esc, rng, hashStr, wrap, loadData, mix } from './lib/core.mjs';

const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'profile/config.json'), 'utf8'));

// ============================================================ data (real or sample)
const iso = (d) => d.toISOString().slice(0, 10);
function sampleData() {
  const rand = rng(7), end = new Date(); end.setUTCHours(0, 0, 0, 0);
  const start = new Date(end); start.setUTCDate(start.getUTCDate() - 364 - end.getUTCDay());
  const days = []; let run = 0;
  for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    const wk = d.getUTCDay() % 6 === 0 ? 0.35 : 0.7;
    run = rand() < (run ? 0.85 : 0.5) * wk + (run ? 0.1 : 0) ? run + 1 : 0;
    days.push({ date: iso(d), count: run ? 1 + Math.floor(rand() * rand() * 12) : 0 });
  }
  for (let i = 140; i < 163; i++) days[i].count ||= 1 + Math.floor(rand() * 5); // one long sample streak
  const weeks = []; for (let i = 0; i < days.length; i += 7) weeks.push({ days: days.slice(i, i + 7) });
  return { sample: true, totals: { commits: 412, prs: 37, issues: 12, stars: 58, repos: 21 },
    calendar: { total: days.reduce((a, d) => a + d.count, 0), weeks },
    languages: [{ name: 'Python', size: 46 }, { name: 'C', size: 24 }, { name: 'JavaScript', size: 14 }, { name: 'HTML', size: 10 }, { name: 'CSS', size: 6 }] };
}
const real = loadData();
const D = real || sampleData();
const SAMPLE = !real;
const days = D.calendar.weeks.flatMap((w) => w.days);

function streaks() {
  let best = { len: 0 }, cur = null;
  days.forEach((d, i) => {
    if (d.count > 0) { cur = cur ? { ...cur, len: cur.len + 1, end: i } : { start: i, end: i, len: 1 }; if (cur.len >= best.len) best = { ...cur }; }
    else cur = null;
  });
  let i = days.length - 1; if (i >= 0 && days[i].count === 0) i--;
  let len = 0, e = i; while (i >= 0 && days[i].count > 0) { len++; i--; }
  return { best, current: { len, start: i + 1, end: e } };
}
const fmt = (i) => new Date(days[i].date + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const num = (n) => Number(n).toLocaleString('en-US');

// ============================================================ pixel font 5x7
const G = {
  A: '01110,10001,10001,11111,10001,10001,10001', B: '11110,10001,10001,11110,10001,10001,11110',
  C: '01110,10001,10000,10000,10000,10001,01110', D: '11110,10001,10001,10001,10001,10001,11110',
  E: '11111,10000,10000,11110,10000,10000,11111', F: '11111,10000,10000,11110,10000,10000,10000',
  G: '01110,10001,10000,10111,10001,10001,01111', H: '10001,10001,10001,11111,10001,10001,10001',
  I: '01110,00100,00100,00100,00100,00100,01110', J: '00111,00010,00010,00010,00010,10010,01100',
  K: '10001,10010,10100,11000,10100,10010,10001', L: '10000,10000,10000,10000,10000,10000,11111',
  M: '10001,11011,10101,10101,10001,10001,10001', N: '10001,11001,10101,10011,10001,10001,10001',
  O: '01110,10001,10001,10001,10001,10001,01110', P: '11110,10001,10001,11110,10000,10000,10000',
  Q: '01110,10001,10001,10001,10101,10010,01101', R: '11110,10001,10001,11110,10100,10010,10001',
  S: '01111,10000,10000,01110,00001,00001,11110', T: '11111,00100,00100,00100,00100,00100,00100',
  U: '10001,10001,10001,10001,10001,10001,01110', V: '10001,10001,10001,10001,10001,01010,00100',
  W: '10001,10001,10001,10101,10101,11011,10001', X: '10001,10001,01010,00100,01010,10001,10001',
  Y: '10001,10001,01010,00100,00100,00100,00100', Z: '11111,00001,00010,00100,01000,10000,11111',
};

// ============================================================ photo -> 40x40 grid
async function photoGrid() {
  const N = 40, mask = new Array(N * N).fill(false), L = new Array(N * N).fill(0);
  const p = path.join(ROOT, cfg.photo);
  if (fs.existsSync(p)) {
    const img = sharp(p).rotate(), m = await img.metadata();
    const cr = { size: 0.85, x: 0.5, y: 0.35, ...(cfg.photoCrop || {}) };
    const s = Math.round(Math.min(m.width, m.height) * cr.size);
    const { data } = await sharp(p).rotate().extract({ left: Math.round((m.width - s) * cr.x), top: Math.round((m.height - s) * cr.y), width: s, height: s })
      .resize(N, N, { fit: 'cover' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const px = (i) => [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]];
    const corner = []; for (const [cx, cy] of [[0, 0], [N - 5, 0], [0, N - 5], [N - 5, N - 5]]) for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) corner.push(px((cy + y) * N + cx + x));
    const bg = [0, 1, 2].map((k) => corner.reduce((a, c) => a + c[k], 0) / corner.length);
    for (let i = 0; i < N * N; i++) {
      const c = px(i), dist = Math.hypot(c[0] - bg[0], c[1] - bg[1], c[2] - bg[2]);
      mask[i] = dist > 34; L[i] = (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
    }
    const v = L.filter((_, i) => mask[i]).sort((a, b) => a - b);
    const lo = v[Math.floor(v.length * 0.05)] ?? 0, hi = v[Math.floor(v.length * 0.95)] ?? 1;
    for (let i = 0; i < N * N; i++) L[i] = Math.min(1, Math.max(0, (L[i] - lo) / Math.max(0.05, hi - lo)));
    return { N, mask, L, placeholder: false };
  }
  console.warn(`No photo at ${cfg.photo}, so the header uses a placeholder silhouette. Add your photo there and re-run.`);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const head = ((x - 20) / 8.5) ** 2 + ((y - 15) / 10) ** 2, body = ((x - 20) / 16) ** 2 + ((y - 41) / 15) ** 2;
    const i = y * N + x; mask[i] = head <= 1 || (y >= 27 && body <= 1);
    L[i] = Math.min(1, Math.max(0, 0.75 - 0.25 * (head <= 1 ? head : body) + (x < 20 ? 0.12 : -0.1)));
  }
  return { N, mask, L, placeholder: true };
}
const PHOTO = await photoGrid();

// ============================================================ cards
function header(th) {
  const c = new Card(1280, 420, th, 13, `${cfg.name}: ${cfg.role}. ${cfg.location}`);
  const t = c.th, sh = c.sh;
  // photo
  const { N, mask, L } = PHOTO, P = 8.5, S = 7, gx = 40, gy = 40;
  let d = ''; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) d += `M${r(gx + x * P)} ${r(gy + y * P)}h${S}v${S}h-${S}z`;
  c.push(`<path d="${d}" fill="${t.sq[0]}"/>`);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x; if (!mask[i]) continue;
    const q = Math.round((th === 'light' ? 1 - L[i] : L[i]) * 6);
    c.rect(gx + x * P, gy + y * P, S, S, sh[q], { rx: 1.5, a: ['pop', 0.15 + (x + y) * 0.035] });
  }
  // name on a contribution-style grid
  const name = cfg.name.toUpperCase().slice(0, 8), nc = name.length * 6 - 1;
  const cols = Math.max(nc + 6, 34), rows = 9, X0 = 440, W = 800, pitch = W / cols, sq = pitch * 0.8, Y0 = 50;
  const start = Math.floor((cols - nc) / 2), rand = rng(hashStr(name));
  const on = new Set(), cells = [];
  [...name].forEach((ch, li) => (G[ch] || '00000,00000,00000,00000,00000,00000,00000').split(',').forEach((row, ry) =>
    [...row].forEach((b, rx) => { if (b === '1') { on.add(`${start + li * 6 + rx},${ry + 1}`); cells.push([start + li * 6 + rx, ry + 1]); } })));
  let g = ''; for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) g += `M${r(X0 + x * pitch)} ${r(Y0 + y * pitch)}h${r(sq)}v${r(sq)}h-${r(sq)}z`;
  c.push(`<path d="${g}" fill="${t.sq[0]}"/>`);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const q = rand(), lv = q < 0.5 ? 0 : q < 0.8 ? 1 : 2;
    if (lv) c.rect(X0 + x * pitch, Y0 + y * pitch, sq, sq, t.sq[lv], { rx: 2, a: ['pop', 0.1 + x * 0.04 + rand() * 0.15] });
  }
  for (const [x, y] of cells) c.rect(X0 + x * pitch, Y0 + y * pitch, sq, sq, t.sq[4], { rx: 2, a: ['pop', 2.6 + x * 0.07 + y * 0.01] });
  // soft light sweep, only on the name's squares
  const gh = rows * pitch;
  c.push(`<defs><linearGradient id="sg" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".75"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
    `<mask id="nm"><rect x="${X0}" y="${Y0}" width="${W}" height="${r(gh)}" fill="#000"/>${cells.map(([x, y]) => `<rect x="${r(X0 + x * pitch)}" y="${r(Y0 + y * pitch)}" width="${r(sq)}" height="${r(sq)}" fill="#fff"/>`).join('')}</mask></defs>`);
  c.css += `.sw{opacity:0;animation:sweep ${c.T}s linear infinite}@keyframes sweep{0%,42%{transform:translateX(0);opacity:0}44%{opacity:1}58%{opacity:1}60%,100%{transform:translateX(${W + 360}px);opacity:0}}`;
  c.push(`<g mask="url(#nm)"><rect class="sw" x="${X0 - 180}" y="${Y0}" width="180" height="${r(gh)}" fill="url(#sg)"/></g>`);
  // role + location
  const yb = Y0 + gh + 52, rs = Math.min(24, W / (cfg.role.length * 0.6));
  c.text(X0, yb, cfg.role, { size: rs, w: 700, a: ['fade', 4.2] });
  c.text(X0, yb + 38, cfg.location, { size: 18, fill: t.sub, a: ['fade', 4.6] });
  if (PHOTO.placeholder) c.text(gx, 408, 'placeholder photo', { size: 11, fill: t.sub });
  return c;
}

function about(th) {
  const items = cfg.about, rowH = 62, top = 150, h = top + (items.length - 1) * rowH + 60;
  const c = new Card(1280, h, th, 12, 'git log --graph: about me, newest first'), t = c.th;
  c.title('about');
  c.text(40, 96, '$', { size: 20, w: 700, fill: t.sq[3], a: ['fade', 0.2] });
  c.text(66, 96, 'git log --graph --oneline', { size: 20, fill: t.sub, a: ['fade', 0.3] });
  items.forEach((it, i) => {
    const y = top + i * rowH, b = 0.8 + i * 0.9;
    const hash = crypto.createHash('sha1').update(it.message + it.date).digest('hex').slice(0, 7);
    if (i < items.length - 1) c.rect(68, y + 9, 4, rowH - 18, t.sq[2], { a: ['grow', b + 0.3] });
    c.rect(61, y - 9, 18, 18, i === 0 ? t.sq[4] : t.sq[3], { a: ['pop', b] });
    c.text(110, y + 7, hash, { size: 20, w: 700, fill: t.sq[3], a: ['fade', b + 0.15] });
    if (i === 0) {
      c.rect(212, y - 14, 160, 28, t.sq[3], { rx: 5, a: ['fade', b + 0.2] });
      c.text(292, y + 5, '(HEAD -> main)', { size: 16, w: 700, fill: t.bg, anchor: 'middle', a: ['fade', b + 0.25] });
    }
    c.text(400, y + 7, it.message, { size: Math.min(20, 720 / (it.message.length * 0.6)), a: ['fade', b + 0.3] });
    c.text(1240, y + 6, it.date, { size: 18, fill: t.sub, anchor: 'end', a: ['fade', b + 0.35] });
  });
  return c;
}

function stack(th) {
  const tools = cfg.stack.slice(0, 16), rows = Math.ceil(tools.length / 8), h = 70 + rows * 150 + 10;
  const c = new Card(1280, h, th, 12, `Tech stack: ${tools.join(', ')}`), t = c.th;
  c.title('stack');
  tools.forEach((n, i) => {
    const x = 51 + (i % 8) * 150, y = 62 + Math.floor(i / 8) * 150, cx = x + 64;
    c.push(`<g ${c.a('flip', 0.3 + i * 0.18)}>`);
    c.rect(x, y, 128, 128, t.sq[0], { rx: 10, stroke: t.border });
    c.icon(n, cx, y + 52, 46, t.sq[3]);
    c.text(cx, y + 106, n, { size: Math.min(16, 112 / (n.length * 0.6)), anchor: 'middle' });
    c.push('</g>');
  });
  return c;
}

function stats(th) {
  const c = new Card(630, 400, th, 11, 'GitHub stats: commits, pull requests, issues, stars and repos (log scale)'), t = c.th;
  c.title('stats');
  const T = D.totals, items = [['commits', T.commits], ['PRs', T.prs], ['issues', T.issues], ['stars', T.stars], ['repos', T.repos]];
  const mx = Math.max(1, ...items.map((i) => i[1])), base = 340, sz = 24, pt = 28;
  items.forEach(([label, v], i) => {
    const cx = 99 + i * 108, n = v <= 0 ? 0 : Math.max(1, Math.round((9 * Math.log1p(v)) / Math.log1p(mx)));
    const d0 = 0.4 + i * 0.35;
    for (let k = 0; k < n; k++) {
      const col = t.sq[n === 1 ? 3 : 1 + Math.round((k / (n - 1)) * 3)];
      for (let j = 0; j < 2; j++) c.rect(cx - 26 + j * pt, base - (k + 1) * pt + 4, sz, sz, col, { rx: 3, a: ['drop', d0 + k * 0.07 + j * 0.02] });
    }
    c.text(cx, base - n * pt - 6, num(v), { size: 18, w: 700, anchor: 'middle', a: ['fade', d0 + n * 0.07 + 0.2] });
    c.text(cx, base + 26, label, { size: 14, fill: t.sub, anchor: 'middle', a: ['fade', 0.3 + i * 0.1] });
  });
  c.text(28, 384, 'log scale', { size: 12, fill: t.sub });
  if (SAMPLE) c.sample();
  return c;
}

function allocate(list) {
  const top = list.slice(0, 5).map((l) => ({ ...l })), rest = list.slice(5).reduce((a, b) => a + b.size, 0);
  if (rest > 0) top.push({ name: 'Other', size: rest, other: true });
  const tot = top.reduce((a, b) => a + b.size, 0) || 1;
  top.forEach((x) => { x.exact = (x.size / tot) * 100; x.n = Math.floor(x.exact); });
  let left = 100 - top.reduce((a, b) => a + b.n, 0);
  [...top].sort((a, b) => b.exact - b.n - (a.exact - a.n)).slice(0, left).forEach((x) => x.n++);
  return top.filter((x) => x.n > 0);
}
function languages(th) {
  const c = new Card(630, 400, th, 11, 'Languages: each square is 1% of my code'), t = c.th;
  c.title('languages');
  const L = allocate(D.languages), rank = [6, 4, 3, 2, 1];
  const colour = (l, i) => (l.other ? t.sq[0] : c.sh[rank[i]]);
  let k = 0;
  L.forEach((l, i) => { for (let j = 0; j < l.n; j++, k++) {
    c.rect(40 + (k % 10) * 26, 80 + Math.floor(k / 10) * 26, 22, 22, colour(l, i), { rx: 3, stroke: l.other ? t.border : undefined, a: ['pop', 0.3 + k * 0.035] }); } });
  L.forEach((l, i) => {
    const y = 110 + i * 40, d = 0.5 + i * 0.3;
    c.rect(330, y - 14, 18, 18, colour(l, i), { rx: 3, stroke: l.other ? t.border : undefined, a: ['pop', d] });
    c.text(358, y, l.name, { size: 18, a: ['fade', d + 0.1] });
    c.text(596, y, `${l.n}%`, { size: 18, w: 700, anchor: 'end', a: ['fade', d + 0.1] });
  });
  c.text(28, 384, '1 square = 1%', { size: 12, fill: t.sub });
  if (SAMPLE) c.sample();
  return c;
}

function streak(th) {
  const c = new Card(1280, 330, th, 14, 'Contribution graph for the last year with the longest streak highlighted'), t = c.th;
  c.title('contributions');
  const st = streaks(), P = 15.4, S = 12.4, gx = 40, gy = 122;
  const max = Math.max(1, ...days.map((d) => d.count)), lvl = (n) => (n <= 0 ? 0 : Math.min(4, Math.ceil(n / (max / 4))));
  let lastM = -9, lastX = -99; const pos = [];
  D.calendar.weeks.forEach((w, wi) => w.days.forEach((d) => {
    const dt = new Date(d.date + 'T00:00:00Z'), row = dt.getUTCDay(), x = gx + wi * P, y = gy + row * P;
    pos.push([x, y]);
    c.rect(x, y, S, S, t.sq[lvl(d.count)], { rx: 2, a: ['pop', 0.2 + wi * 0.035 + row * 0.01] });
    if (row === 0 && dt.getUTCMonth() !== lastM && x - lastX > 40) {
      lastM = dt.getUTCMonth(); lastX = x;
      c.text(x, gy - 10, dt.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }), { size: 12, fill: t.sub, a: ['fade', 0.4 + wi * 0.035] });
    } else if (row === 0) lastM = dt.getUTCMonth();
  }));
  // longest streak lights up, one day at a time
  if (st.best.len) {
    const step = Math.min(0.12, 3 / st.best.len);
    for (let i = st.best.start, k = 0; i <= st.best.end; i++, k++) {
      const [x, y] = pos[i]; c.rect(x - 1, y - 1, S + 2, S + 2, t.sq[3], { rx: 3, stroke: t.text, sw: 1.6, a: ['pop', 3 + k * step] });
    }
  }
  // legend
  c.text(gx, gy + 7 * P + 26, 'less', { size: 12, fill: t.sub });
  t.sq.forEach((col, i) => c.rect(gx + 40 + i * 17, gy + 7 * P + 14, 12, 12, col, { rx: 2 }));
  c.text(gx + 40 + 5 * 17 + 4, gy + 7 * P + 26, 'more', { size: 12, fill: t.sub });
  c.text(gx + 300, gy + 7 * P + 26, 'outlined: longest streak', { size: 12, fill: t.sub });
  // numbers
  c.rect(890, 30, 2, 270, t.border);
  const total = D.calendar.total ?? days.reduce((a, d) => a + d.count, 0);
  const rows = [
    [num(total), 'total contributions', 'last 12 months'],
    [`${st.current.len} ${st.current.len === 1 ? 'day' : 'days'}`, 'current streak', st.current.len ? `${fmt(st.current.start)} - ${fmt(st.current.end)}` : 'no active streak'],
    [`${st.best.len} ${st.best.len === 1 ? 'day' : 'days'}`, 'longest streak', st.best.len ? `${fmt(st.best.start)} - ${fmt(st.best.end)}` : 'none yet'],
  ];
  rows.forEach(([big, label, dates], i) => {
    const y = 92 + i * 82, d = 1 + i * 0.5;
    c.text(920, y, big, { size: 34, w: 700, fill: i === 2 ? t.sq[3] : t.text, a: ['fade', d] });
    c.text(920, y + 22, label, { size: 15, a: ['fade', d + 0.1] });
    c.text(920, y + 42, dates, { size: 13, fill: t.sub, a: ['fade', d + 0.15] });
  });
  if (SAMPLE) c.sample();
  return c;
}

function projectsHead(th) {
  const c = new Card(1280, 110, th, 11, 'Projects'), t = c.th, rand = rng(11);
  c.text(40, 60, 'Projects', { size: 32, w: 700, a: ['fade', 0.2] });
  c.text(40, 88, 'things I am building and learning with', { size: 16, fill: t.sub, a: ['fade', 0.4] });
  for (let x = 0; x < 21; x++) for (let y = 0; y < 4; y++) {
    const q = rand(), lv = q < 0.35 ? 0 : q < 0.6 ? 1 : q < 0.8 ? 2 : q < 0.93 ? 3 : 4;
    c.rect(862 + x * 18, 19 + y * 18, 14, 14, t.sq[lv], { rx: 2.5, a: ['pop', 0.2 + x * 0.06 + y * 0.03] });
  }
  return c;
}

function project(p, i, th) {
  const c = new Card(630, 230, th, 11, `${p.name}: ${p.description}`), t = c.th, rand = rng(hashStr(p.name));
  c.rect(36, 36, 16, 16, t.sq[3], { rx: 3, a: ['pop', 0.2] });
  c.text(62, 52, p.name, { size: Math.min(26, 440 / (p.name.length * 0.6)), w: 700, a: ['fade', 0.3] });
  for (let x = 0; x < 4; x++) for (let y = 0; y < 2; y++) {
    const q = rand(), lv = q < 0.25 ? 0 : q < 0.5 ? 1 : q < 0.75 ? 2 : q < 0.92 ? 3 : 4;
    c.rect(542 + x * 13, 36 + y * 13, 10, 10, t.sq[lv], { rx: 2, a: ['pop', 0.3 + (x + y) * 0.1 + i * 0.05] });
  }
  wrap(p.description, 54).slice(0, 3).forEach((l, k) => c.text(36, 100 + k * 26, l, { size: 16, a: ['fade', 0.6 + k * 0.15] }));
  c.rect(36, 178, 14, 14, t.sq[3], { rx: 3, a: ['pop', 1.1] });
  c.text(58, 191, p.language, { size: 15, fill: t.sub, a: ['fade', 1.15] });
  let x = 58 + p.language.length * 9 + 26;
  (p.tags || []).slice(0, 3).forEach((tag, k) => {
    const w = tag.length * 8.4 + 22; if (x + w > 520) return;
    c.rect(x, 174, w, 26, t.sq[1], { rx: 6, a: ['pop', 1.3 + k * 0.15] });
    c.text(x + w / 2, 192, tag, { size: 14, anchor: 'middle', a: ['fade', 1.4 + k * 0.15] });
    x += w + 10;
  });
  if (p.sample) c.sample();
  return c;
}

const LINKS = [['instagram', 'Instagram'], ['github', 'GitHub'], ['linkedin', 'LinkedIn'], ['email', 'Email']]
  .filter(([k]) => cfg.links[k]).map(([k, label]) => ({ k, label, href: k === 'email' ? `mailto:${cfg.links[k]}` : cfg.links[k] }));
function linkCard(l, i, th) {
  const c = new Card(300, 110, th, 10, `${l.label} link`), t = c.th, d0 = i * 0.3;
  c.rect(24, 24, 54, 54, t.sq[0], { rx: 8, stroke: t.border, a: ['pop', d0 + 0.2] });
  c.icon(l.k === 'email' ? 'Gmail' : l.label, 51, 51, 30, t.sq[3], { a: ['pop', d0 + 0.4] });
  c.text(96, 58, l.label, { size: 22, w: 700, a: ['fade', d0 + 0.5] });
  for (let k = 0; k < 8; k++) c.rect(96 + k * 14, 70, 10, 10, t.sq[Math.min(4, 1 + Math.floor(k / 2))], { rx: 2, a: ['pop', d0 + 0.7 + k * 0.1] });
  return c;
}

function footer(th) {
  const c = new Card(1280, 220, th, 11, 'git push origin main: Everything up-to-date'), t = c.th;
  c.text(50, 70, '$', { size: 26, w: 700, fill: t.sq[3] });
  c.text(80, 70, 'git push origin main', { size: 26 });
  c.rect(78, 44, 340, 34, t.bg, { a: ['type', 0.4] });
  const n = 36;
  for (let i = 0; i < n; i++) c.rect(80 + i * 22, 100, 18, 18, t.sq[1 + Math.min(3, Math.floor((i / n) * 4))], { rx: 3, a: ['pop', 1.6 + i * 0.07] });
  c.text(80 + n * 22 + 10, 115, '100%', { size: 16, w: 700, fill: t.sub, a: ['fade', 4.4] });
  c.text(50, 170, 'Everything up-to-date', { size: 26, w: 700, fill: t.sq[3], a: ['fade', 4.8] });
  if (cfg.footerNote) c.text(50, 200, cfg.footerNote, { size: 14, fill: t.sub, a: ['fade', 5.2] });
  return c;
}

// ============================================================ build everything
const defs = [
  { id: 'header', alt: `${cfg.name}: ${cfg.role}, ${cfg.location}`, fn: header },
  { id: 'about', alt: 'About me as a git log graph', fn: about },
  { id: 'stack', alt: `Tech stack: ${cfg.stack.join(', ')}`, fn: stack },
  { id: 'stats', alt: 'GitHub stats: commits, pull requests, issues, stars and repos', fn: stats },
  { id: 'languages', alt: 'Most used languages', fn: languages },
  { id: 'streak', alt: 'Contribution graph with my longest streak highlighted', fn: streak },
  { id: 'projects', alt: 'Projects', fn: projectsHead },
  ...cfg.projects.slice(0, 4).map((p, i) => ({ id: `project-${i + 1}`, alt: `${p.name}: ${p.description}`, fn: (th) => project(p, i, th) })),
  ...LINKS.map((l, i) => ({ id: `link-${l.k}`, alt: `${l.label}`, fn: (th) => linkCard(l, i, th) })),
  { id: 'footer', alt: 'git push origin main. Everything up-to-date.', fn: footer },
];
fs.mkdirSync(path.join(ROOT, 'profile/cards'), { recursive: true });
for (const d of defs) for (const th of Object.keys(THEMES)) {
  fs.writeFileSync(path.join(ROOT, `profile/cards/${d.id}-${th}.svg`), await d.fn(th).svg());
}
const alt = Object.fromEntries(defs.map((d) => [d.id, d.alt]));
const item = (id, w, href) => ({ id, alt: alt[id], w, href });
const rows = [
  [item('header', '100%')], [item('about', '100%')], [item('stack', '100%')],
  [item('stats', '49%'), item('languages', '49%')], [item('streak', '100%')], [item('projects', '100%')],
  ...[0, 2].map((i) => cfg.projects.slice(i, i + 2).map((p, k) => item(`project-${i + k + 1}`, '49%', p.link))),
  LINKS.map((l) => item(`link-${l.k}`, '23%', l.href)), [item('footer', '100%')],
].filter((x) => x.length);
fs.writeFileSync(path.join(ROOT, 'profile/cards/manifest.json'), JSON.stringify(rows, null, 1));

const pic = (i) => {
  const p = `<picture>\n<source media="(prefers-color-scheme: dark)" srcset="profile/cards/${i.id}-dark.svg">\n<img src="profile/cards/${i.id}-light.svg" alt="${esc(i.alt)}" width="${i.w}">\n</picture>`;
  return i.href ? `<a href="${esc(i.href)}">\n${p}\n</a>` : p;
};
fs.writeFileSync(path.join(ROOT, 'README.md'),
  `<!-- Generated by profile/render.mjs. Edit profile/config.json instead. -->\n<div align="center">\n\n${rows.map((row) => `<p align="center">\n${row.map(pic).join('\n')}\n</p>`).join('\n\n')}\n\n</div>\n`);
console.log(`Rendered ${defs.length * 2} cards (${SAMPLE ? 'sample data' : 'real data'}) and README.md`);
