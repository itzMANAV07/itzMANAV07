import base64, collections, datetime, io, json, os, urllib.request
from html import escape
from PIL import Image, ImageOps

USER = "itzMANAV07"

def get(url, api=True):
    h = {"User-Agent": USER}
    if api and os.getenv("GITHUB_TOKEN"):
        h["Authorization"] = "Bearer " + os.environ["GITHUB_TOKEN"]
    return urllib.request.urlopen(urllib.request.Request(url, headers=h), timeout=30).read()

u = json.loads(get(f"https://api.github.com/users/{USER}"))
repos = json.loads(get(f"https://api.github.com/users/{USER}/repos?per_page=100"))
langs = collections.Counter(r["language"] for r in repos if r["language"] and not r["fork"])
primary = langs.most_common(1)[0][0] if langs else "-"
since = datetime.datetime.strptime(u["created_at"], "%Y-%m-%dT%H:%M:%SZ").strftime("%b %Y")

img = Image.open(io.BytesIO(get(u["avatar_url"], api=False))).convert("RGB").resize((310, 310))
buf = io.BytesIO()
ImageOps.grayscale(img).save(buf, "PNG")
avatar = base64.b64encode(buf.getvalue()).decode()

def t(x, y, s, size, fill="#8b949e", extra=""):
    return f'<text x="{x}" y="{y}" font-size="{size}" fill="{fill}" {extra}>{escape(str(s))}</text>'

bold = 'font-weight="bold"'
location = (u.get("location") or "India").split(",")[0].strip()
cols = [(54, "ROLE", "CS Student"), (290, "LOCATION", location[:14]), (525, "MEMBER SINCE", since),
        (760, "PRIMARY LANGUAGE", primary[:14]), (990, "PUBLIC REPOS", u["public_repos"])]
body = "".join(t(x, 540, a, 15) + t(x, 578, b, 23, "#e6edf3", bold) for x, a, b in cols)
body += "".join(f'<path d="M{x} 526V590" stroke="#484f58" stroke-width="2" stroke-dasharray="2 5"/>' for x in (268, 503, 738, 968))

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630" font-family="Consolas,Menlo,monospace">
<rect x="1" y="1" width="1198" height="628" rx="20" fill="#0d1117" stroke="#30363d" stroke-width="2"/>
{t(48, 55, "GITHUB CARD / PROFILE", 28, "#e6edf3", bold)}
{t(1152, 52, "@" + USER, 19, extra='text-anchor="end"')}
<path d="M48 83H1152M48 505H1152" stroke="#e6edf3" stroke-width="2"/>
<clipPath id="c"><circle cx="225" cy="290" r="155"/></clipPath>
<image href="data:image/png;base64,{avatar}" x="70" y="135" width="310" height="310" clip-path="url(#c)"/>
{t(460, 285, u.get("name") or "Manav", 96, "#e6edf3", bold)}
{t(460, 355, "@" + USER, 36)}
{t(460, 400, "Aspiring Developer · Web Technologies", 22, "#58a6ff")}
{body}
</svg>'''
open("profile-card.svg", "w", encoding="utf-8").write(svg)
