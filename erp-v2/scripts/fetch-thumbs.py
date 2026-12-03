"""Course thumbnails (owner 2026-12-03): abstract / minimal pictures from the Pixabay API (free licence), saved as square files in public/thumbs/.
Needs PIXABAY_API_KEY in erp-v2/.env.local.  Run: python3 scripts/fetch-thumbs.py [count]   — writes public/thumbs/NNN.jpg + src/data/thumbs.json (credits)."""
import json, os, sys, time, io, subprocess, urllib.parse
from PIL import Image

def curl(url):  # Pixabay's CDN turns Python's own HTTP client away (403) — curl is let through
    return subprocess.run(["curl", "-sfL", "--max-time", "40", url], check=True, capture_output=True).stdout

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
key = next(l.split("=", 1)[1].strip() for l in open(os.path.join(root, ".env.local")) if l.startswith("PIXABAY_API_KEY="))
want = int(sys.argv[1]) if len(sys.argv) > 1 else 120
queries = ["abstract minimal", "abstract gradient", "3d abstract shapes", "soft pastel background", "fluid art abstract", "geometric abstract"]
colors = ["red", "orange", "yellow", "green", "turquoise", "blue", "lilac", "pink"]
BAD = {"man", "woman", "girl", "boy", "people", "person", "face", "text", "logo", "child", "baby", "model", "hand", "wedding", "animal", "dog", "cat", "bird", "flower", "tree", "city", "food"}
found, by_color = {}, {c: [] for c in colors}
for c in colors:
    for q in queries:
        url = "https://pixabay.com/api/?" + urllib.parse.urlencode({"key": key, "q": q, "colors": c, "image_type": "photo", "per_page": 30, "safesearch": "true", "min_width": 700, "order": "popular"})
        d = json.loads(curl(url))
        for h in d["hits"]:
            tags = {t.strip().lower() for t in h["tags"].split(",")}
            if h["id"] in found or tags & BAD: continue
            found[h["id"]] = h; by_color[c].append(h)
    # round-robin over the colours so the pool is varied
picked, i = [], 0
while len(picked) < want and any(by_color.values()):
    c = colors[i % len(colors)]; i += 1
    if by_color[c]: picked.append((c, by_color[c].pop(0)))
out = os.path.join(root, "public", "thumbs"); os.makedirs(out, exist_ok=True)
from concurrent.futures import ThreadPoolExecutor
def one(item):
    n, (c, h) = item
    im = Image.open(io.BytesIO(curl(h["webformatURL"]))).convert("RGB")
    s = min(im.size); l, t = (im.width - s) // 2, (im.height - s) // 2
    im = im.crop((l, t, l + s, t + s)).resize((320, 320), Image.LANCZOS)
    name = f"{n:03d}.jpg"; im.save(os.path.join(out, name), quality=82, optimize=True)
    print("saved", name, flush=True)
    return {"file": name, "color": c, "pixabayId": h["id"], "by": h["user"], "page": h["pageURL"]}
with ThreadPoolExecutor(8) as ex: manifest = list(ex.map(one, enumerate(picked, 1)))
json.dump(manifest, open(os.path.join(root, "src", "data", "thumbs.json"), "w"), indent=1, ensure_ascii=False)
print("saved", len(manifest), {c: sum(1 for m in manifest if m["color"] == c) for c in colors})
