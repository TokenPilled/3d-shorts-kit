"""Asset finder: find free 3D models without an account, check them and bring them into the catalog (see workshop/ASSETS.md).

  node workshop/run_python.js workshop/asset_search.py packs [slug ...]        download Kenney packs (CC0), only the GLB models. Without slug: default list
  node workshop/run_python.js workshop/asset_search.py index                   rebuild the stock index (Poly Haven API + downloaded packs)
  node workshop/run_python.js workshop/asset_search.py search <word> [word ...]  best hits (English words), with id
  node workshop/run_python.js workshop/asset_search.py sheet <thing> <id> [id ...]   download candidates, check, render in the style -> contact sheet
  node workshop/run_python.js workshop/asset_search.py take <thing> <id> [hero|backdrop] [height] [texture|flat]   put into the catalog entry
  node workshop/run_python.js workshop/asset_search.py list                     what is in the catalog

Sources only without account and key, only CC0: Poly Haven (API, all models CC0) and Kenney packs (license file is checked).
Safety: downloads go to assets/quarantine/ first, only .gltf/.glb/.bin/.png/.jpg are allowed, size limit, glTF structure and all
references are checked (no addresses to the outside, no paths out of the folder). Models are data, not code.
In the film: engine/props.js -> await catalogItem('<thing>', { height }).
"""


# Initialize cache paths before loading voice, model or imaging libraries.
import sys as _sys
from pathlib import Path as _Path
_sys.path.insert(0, str(_Path(__file__).resolve().parent))
import paths as _paths
import hashlib
import http.cookiejar
import io
import json
import re
import shutil
import struct
import subprocess
import sys
import urllib.parse
import urllib.request
import zipfile
from pathlib import Path

WORKS = Path(__file__).resolve().parent
ROOT = WORKS.parent                      # root of the render server
ASSETS = WORKS / "assets"
PACKS, STOCK, QUAR, SHEETS = (ASSETS / n for n in ("packs", "stock", "quarantine", "sheets"))
INDEX, CATALOG = ASSETS / "stock_index.json", ASSETS / "catalog.json"
STYLEIMAGE = ROOT / "styles" / "boxfigure" / "reference" / "object.png"   # style reference image on the contact sheet (without it if missing)
UA = "Mozilla/5.0 (video-kit asset_search)"
ALLOWED = {".gltf", ".glb", ".bin", ".png", ".jpg", ".jpeg"}
MAX_FILE, MAX_MODEL = 60_000_000, 150_000_000
STANDARD_PACKS = [
    "furniture-kit", "food-kit", "city-kit-commercial", "city-kit-suburban", "city-kit-industrial", "car-kit", "nature-kit",
    "survival-kit", "pirate-kit", "castle-kit", "holiday-kit", "factory-kit", "space-kit", "train-kit", "watercraft-kit",
    "graveyard-kit", "fantasy-town-kit", "mini-shop", "mini-arcade", "mini-characters", "retro-urban-kit", "blaster-kit",
]


class Error(Exception):
    pass


def fetch(url, opener=None, timeout=120, **head):
    req = urllib.request.Request(url, headers={"User-Agent": UA, **head})
    with (opener.open(req, timeout=timeout) if opener else urllib.request.urlopen(req, timeout=timeout)) as r:
        return r.read()


def web(p):
    return "/" + p.resolve().relative_to(ROOT).as_posix()


def safer_rel(rel):
    p = Path(rel)
    if p.is_absolute() or ".." in p.parts or ":" in rel or rel.startswith(("/", "\\")):
        raise Error(f"unsafe path: {rel}")
    if p.suffix.lower() not in ALLOWED:
        raise Error(f"file type not allowed: {rel}")
    return p


# ---------- Checks ----------
def check_refs(j, folder, root):
    for kind in ("buffers", "images"):
        for x in j.get(kind, []):
            u = x.get("uri")
            if not u or u.startswith("data:"):
                continue
            if re.match(r"^[a-z][a-z0-9+.-]*:", u, re.I) or u.startswith(("/", "\\")):
                raise Error(f"reference to the outside: {u}")
            p = (folder / urllib.parse.unquote(u)).resolve()
            if not p.is_relative_to(root.resolve()):
                raise Error(f"reference out of the folder: {u}")
            if not p.exists():
                raise Error(f"reference missing: {u}")
            if p.suffix.lower() not in ALLOWED:
                raise Error(f"reference to wrong file type: {u}")


def check_model(f, root):
    b = f.read_bytes()
    if len(b) > MAX_FILE:
        raise Error(f"too big: {f.name}")
    if f.suffix.lower() == ".glb":
        if len(b) < 20 or b[:4] != b"glTF":
            raise Error(f"not a GLB: {f.name}")
        ver, length = struct.unpack_from("<II", b, 4)
        clen, ctyp = struct.unpack_from("<II", b, 12)
        if ver != 2 or length != len(b) or ctyp != 0x4E4F534A:
            raise Error(f"GLB header wrong: {f.name}")
        j = json.loads(b[20:20 + clen])
    else:
        j = json.loads(b.decode("utf8"))
    if not str(j.get("asset", {}).get("version", "")).startswith("2"):
        raise Error(f"not glTF 2: {f.name}")
    check_refs(j, f.parent, root)
    return j


def release(q, target):
    if target.exists():
        shutil.rmtree(target)
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.move(str(q), str(target))


# ---------- Kenney ----------
def kenney_pack(slug):
    if not re.fullmatch(r"[a-z0-9-]+", slug):
        raise Error(f"invalid pack name: {slug}")
    target = PACKS / f"kenney_{slug}"
    if (target / "LICENSE.txt").exists():
        return f"{slug}: already there"
    cj = http.cookiejar.CookieJar()
    op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
    side = f"https://kenney.nl/assets/{slug}"
    fetch(side, op)
    link = json.loads(fetch(f"https://kenney.nl/download-link/{f'assets/{slug}'.encode().hex()}", op, Referer=side)).get("url", "")
    if not link.startswith("https://kenney.nl/download/"):
        raise Error(f"{slug}: no download link")
    z = zipfile.ZipFile(io.BytesIO(fetch(link, op, timeout=600, Referer=side)))
    names = z.namelist()
    lic = [n for n in names if n.lower().endswith("license.txt")]
    text = z.read(lic[0]).decode("utf8", "replace") if lic else ""
    if not re.search(r"CC0|Creative Commons Zero|public domain", text, re.I):
        raise Error(f"{slug}: no CC0 license found")
    glbs = [n for n in names if n.lower().endswith(".glb")]
    if not glbs:
        raise Error(f"{slug}: no GLB models in the pack")
    folder = {}
    for n in glbs:
        folder[n.rsplit("/", 1)[0]] = folder.get(n.rsplit("/", 1)[0], 0) + 1
    top_dir = max(folder, key=folder.get)
    q = QUAR / f"kenney_{slug}"
    shutil.rmtree(q, ignore_errors=True)
    q.mkdir(parents=True)
    for n in names:
        if not n.startswith(top_dir + "/") or n.endswith("/"):
            continue
        rel = n[len(top_dir) + 1:]
        try:
            p = safer_rel(rel)
        except Error:
            continue
        if z.getinfo(n).file_size > MAX_FILE:
            continue
        (q / p).parent.mkdir(parents=True, exist_ok=True)
        (q / p).write_bytes(z.read(n))
    (q / "LICENSE.txt").write_text(text, encoding="utf8")
    ok, path = 0, 0
    for f in list(q.rglob("*.glb")):
        try:
            check_model(f, q)
            ok += 1
        except Error as e:
            f.unlink()
            path += 1
            print(f"  sorted out: {e}")
    release(q, target)
    return f"{slug}: {ok} models" + (f", {path} sorted out" if path else "")


# ---------- Poly Haven ----------
def ph_fetch(pid):
    if not re.fullmatch(r"[A-Za-z0-9_-]+", pid):
        raise Error(f"invalid id: {pid}")
    target = STOCK / f"ph_{pid}"
    existing = list(target.glob("*.gltf")) if target.exists() else []
    if existing:
        return existing[0]
    g = json.loads(fetch(f"https://api.polyhaven.com/files/{pid}"))["gltf"]["1k"]["gltf"]
    file_list = [(Path(urllib.parse.urlparse(g["url"]).path).name, g)] + list(g.get("include", {}).items())
    if sum(x.get("size", 0) for _, x in file_list) > MAX_MODEL:
        raise Error(f"{pid}: too big")
    q = QUAR / f"ph_{pid}"
    shutil.rmtree(q, ignore_errors=True)
    for rel, x in file_list:
        p = safer_rel(rel)
        if not x["url"].startswith("https://dl.polyhaven.org/"):
            raise Error(f"{pid}: foreign address {x['url']}")
        data = fetch(x["url"])
        if x.get("md5") and hashlib.md5(data).hexdigest() != x["md5"]:
            raise Error(f"{pid}: checksum wrong for {rel}")
        (q / p).parent.mkdir(parents=True, exist_ok=True)
        (q / p).write_bytes(data)
    top_dir = q / file_list[0][0]
    check_model(top_dir, q)
    release(q, target)
    return target / file_list[0][0]


# ---------- Index and search ----------
def norm(w):
    w = re.sub(r"[^a-z0-9]", "", w.lower())
    return w[:-1] if len(w) > 3 and w.endswith("s") and not w.endswith("ss") else w


def words(*texts):
    parts = [x for t in texts for x in re.split(r"[\s_\-/.,()]+", re.sub(r"([a-z])([A-Z])", r"\1 \2", str(t)))]
    return sorted({norm(x) for x in parts if norm(x) and not norm(x).isdigit()})


def index():
    on = []
    try:
        ph = json.loads(fetch("https://api.polyhaven.com/assets?t=models"))
        for pid, a in ph.items():
            on.append({"id": f"ph:{pid}", "source": "Poly Haven", "name": a.get("name", pid), "license": "CC0",
                        "author": ", ".join(a.get("authors", {})), "side": f"https://polyhaven.com/a/{pid}",
                        "polys": a.get("polycount"), "words": words(a.get("name", ""), *a.get("tags", []),
                                                                    *[c for c in a.get("categories", []) if not c.startswith("collection")])})
    except Exception as e:
        print(f"Poly Haven not reachable ({e}), only local packs.")
    for pack in sorted(p for p in PACKS.glob("*") if p.is_dir()):
        for f in sorted(pack.rglob("*.glb")):
            on.append({"id": f"{pack.name}:{f.relative_to(pack).with_suffix('').as_posix()}",
                        "source": "Kenney" if pack.name.startswith("kenney_") else pack.name, "name": f.stem,
                        "license": "CC0", "author": "Kenney (kenney.nl)" if pack.name.startswith("kenney_") else "",
                        "side": f"https://kenney.nl/assets/{pack.name[7:]}" if pack.name.startswith("kenney_") else "",
                        "file": web(f), "words": words(f.stem, pack.name.replace("kenney_", ""))})
    INDEX.parent.mkdir(parents=True, exist_ok=True)   # a missing assets folder used to cause FileNotFoundError
    INDEX.write_text(json.dumps(on, ensure_ascii=False, indent=0), encoding="utf8")
    ph = sum(e['source'] == 'Poly Haven' for e in on)
    print(f"{len(on)} models in the index ({ph} Poly Haven, {len(on) - ph} from packs).")
    if len(on) == ph:
        print("No packs downloaded yet: once  node workshop/run_python.js workshop/asset_search.py packs")


def load_index():
    if not INDEX.exists():
        print("No stock index yet, building it (once, needs internet for Poly Haven) ...")
        try:
            index()
        except OSError as e:
            raise Error(f"Stock index missing and could not be built ({e}). First: node workshop/run_python.js workshop/asset_search.py index")
    return {e["id"]: e for e in json.loads(INDEX.read_text(encoding="utf8"))}


def search(q, n=15):
    q = [norm(w) for w in q if norm(w)]
    hits = []
    for e in load_index().values():
        nw, s = set(words(e["name"])), 0
        for w in q:
            s += 3 if w in nw else 2 if w in e["words"] else 1 if any(w in x for x in e["words"] if len(w) > 3) else 0
        if s:
            hits.append((s, e))
    hits.sort(key=lambda t: -t[0])
    for s, e in hits[:n]:
        print(f"{e['id']:<55} {e['source']:<10} {e['name']}  [{', '.join(e['words'][:8])}]")
    if not hits:
        print("Nothing found (exit 0). Try other English words or build it yourself (ACCEPTANCE.md).")


def grab(id_):
    e = load_index().get(id_)
    if not e:
        raise Error(f"unknown id: {id_} (run search first)")
    if id_.startswith("ph:"):
        return e, web(ph_fetch(id_[3:]))
    return e, e["file"]


# ---------- Contact sheet ----------
def sheet(thing, ids):
    from PIL import Image, ImageDraw, ImageFont
    safe = re.sub(r"[^\w-]", "_", thing)
    folder = SHEETS / safe
    # Keep prior previews until the next successful candidate render replaces them.
    folder.mkdir(parents=True)
    mapping, frames = {}, []
    for k, i in enumerate(ids, 1):
        try:
            e, file = grab(i)
        except (Error, OSError, KeyError) as x:
            print(f"{k}: {i} skipped ({x})")
            continue
        module = folder / f"k{k}.js"
        module.write_text("import { catalogItemModule } from '/workshop/engine/props.js';\n"
                         f"export default ctx => catalogItemModule(ctx, {json.dumps(file)}, {{ height: 1 }});\n", encoding="utf8")
        r = subprocess.run(["node", str(WORKS / "accept.js"), str(module), str(STYLEIMAGE.relative_to(ROOT))],
                           cwd=ROOT, capture_output=True, text=True, encoding="utf8", errors="replace")
        b = folder / "acceptance" / f"k{k}" / "b.png"
        if r.returncode or not b.exists():
            print(f"{k}: {i} does not render: {(r.stdout + r.stderr).strip()[-300:]}")
            continue
        mapping[k] = {"id": i, "file": file, "name": e["name"]}
        frames.append((k, b))
        print(f"{k}: {i} ok")
    if not frames:
        raise Error("no candidate rendered")
    W, H = 360, 640
    columns = min(4, len(frames) + 1)
    lines = -(-(len(frames) + 1) // columns)
    bg = Image.new("RGB", (columns * W, lines * H), "#111")
    d = ImageDraw.Draw(bg)
    try:
        font = ImageFont.truetype("arial.ttf", 56)
    except OSError:
        font = ImageFont.load_default()
    for n, (k, b) in enumerate(([(0, STYLEIMAGE)] if STYLEIMAGE.exists() else []) + frames):
        im = Image.open(b).convert("RGB")
        im.thumbnail((W, H))
        x, y = (n % columns) * W, (n // columns) * H
        bg.paste(im, (x + (W - im.width) // 2, y + (H - im.height) // 2))
        d.text((x + 14, y + 8), "Style" if k == 0 else str(k), fill="#ffd23f", font=font, stroke_width=4, stroke_fill="#000")
    off = SHEETS / f"{safe}.png"
    bg.save(off)
    (SHEETS / f"{safe}.json").write_text(json.dumps(mapping, ensure_ascii=False, indent=1), encoding="utf8")
    print(f"SHEET {off}  (field \"Style\" = reference, numbers = candidates, mapping in {safe}.json)")


# ---------- Catalog ----------
def load_catalog():
    if not CATALOG.exists():
        return {}
    raw = CATALOG.read_text(encoding="utf8").strip()
    return json.loads(raw) if raw else {}


def take(thing, id_, role="hero", height=1.0, coat="texture"):
    e, file = grab(id_)
    k = load_catalog()
    preview_name = re.sub(r"[^\w-]", "_", thing) + ".png"
    k[thing] = {"id": id_, "file": file, "role": role, "height": float(height), "coat": coat,
               "source": e["source"], "license": e["license"], "author": e["author"], "side": e["side"],
               "keywords": e["words"], "preview": str(SHEETS / preview_name)}
    CATALOG.write_text(json.dumps(dict(sorted(k.items())), ensure_ascii=False, indent=1), encoding="utf8")
    print(f"Catalog: {thing} = {id_} ({e['license']}, {e['source']}). In the film: await catalogItem('{thing}')")


def main(a):
    if a and a[0] in ("-h", "--help"):
        print(__doc__.strip())
        return
    if not a or a[0] not in ("packs", "index", "search", "sheet", "take", "list"):
        sys.exit(__doc__)
    try:
        if a[0] == "packs":
            for s in a[1:] or STANDARD_PACKS:
                try:
                    print(kenney_pack(s), flush=True)
                except (Error, OSError, ValueError, zipfile.BadZipFile) as e:
                    print(f"{s}: ERROR {e}", flush=True)
            index()
        elif a[0] == "index":
            index()
        elif a[0] == "search":
            search(a[1:])
        elif a[0] == "sheet":
            sheet(a[1], a[2:])
        elif a[0] == "take":
            take(*a[1:])
        elif a[0] == "list":
            catalog = load_catalog()
            if not catalog:
                print("Catalog is empty (add assets or see workshop/ASSETS.md).")
            else:
                for d, e in catalog.items():
                    print(f"{d:<20} {e['role']:<8} {e['id']:<50} {e['license']}")
    except Error as e:
        sys.exit(f"ERROR {e}")


if __name__ == "__main__":
    main(sys.argv[1:])
