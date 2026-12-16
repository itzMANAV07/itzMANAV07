// Local preview: shows every card in light and dark at GitHub's README width (888px).
//   node profile/preview.mjs                 -> serves http://localhost:4173/profile/data/preview.html
//   node profile/preview.mjs --inline out.html -> writes one standalone file (SVGs embedded), no server
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { ROOT, esc } from './lib/core.mjs';

const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'profile/cards/manifest.json'), 'utf8'));
const inlineIdx = process.argv.indexOf('--inline');

function page(src) {
  const panel = (theme) => `<section class="${theme}"><h2>${theme} mode</h2><div class="md">` +
    manifest.map((row) => `<p>${row.map((i) => {
      const img = `<img src="${src(i.id, theme)}" alt="${esc(i.alt)}" width="${i.w}">`;
      return i.href ? `<a href="${esc(i.href)}">${img}</a>` : img;
    }).join('\n')}</p>`).join('\n') + '</div></section>';
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>README preview</title>
<style>
body{margin:0;padding:24px;font:14px system-ui,sans-serif;background:#6e7681;display:flex;flex-wrap:wrap;gap:24px;align-items:flex-start;justify-content:center}
section{width:888px;max-width:100%;box-sizing:border-box;padding:24px 32px;border-radius:8px}
section.light{background:#fff;color:#1f2328}section.dark{background:#0d1117;color:#e6edf3}
h2{margin:0 0 16px;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:.08em;opacity:.6}
.md p{margin:0 0 16px;text-align:center}.md img{vertical-align:top;max-width:100%}
</style></head><body>${panel('light')}${panel('dark')}</body></html>`;
}

if (inlineIdx > -1) {
  const out = process.argv[inlineIdx + 1] || 'preview-inline.html';
  const uri = (id, th) => 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(ROOT, `profile/cards/${id}-${th}.svg`)).toString('base64');
  fs.writeFileSync(out, page(uri));
  console.log('Wrote', out);
} else {
  fs.mkdirSync(path.join(ROOT, 'profile/data'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'profile/data/preview.html'), page((id, th) => `../cards/${id}-${th}.svg`));
  const MIME = { '.html': 'text/html', '.svg': 'image/svg+xml', '.json': 'application/json' };
  const port = process.env.PORT || 4173;
  http.createServer((req, res) => {
    const f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  }).listen(port, () => console.log(`Preview: http://localhost:${port}/profile/data/preview.html`));
}
