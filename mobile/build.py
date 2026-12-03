#!/usr/bin/env python3
"""Собирает мобильную версию в ОДИН html-файл (для артефакта): dist/artifact.html.
Подставляет физику, конфиги и звук из src/ (убирая export) + mobile/main.js."""
import json
import re, pathlib

root = pathlib.Path(__file__).resolve().parent.parent
src = root / "src"


def strip_exports(code: str) -> str:
    code = re.sub(r"^export\s+(?=(class|const|let|function)\b)", "", code, flags=re.M)
    code = re.sub(r"^import .*?;\s*$", "", code, flags=re.M)
    return code


def module(path, names):
    code = strip_exports((src / path).read_text(encoding="utf-8"))
    return f"const {{{', '.join(names)}}} = (() => {{\n{code}\nreturn {{{', '.join(names)}}};\n}})();\n"


import sys as _sys
PAID = "--paid" in _sys.argv   # платная сборка: без моделей с некоммерческой лицензией
parts = [
    f"const PAID_BUILD = {'true' if PAID else 'false'};\n",
    module("vehicle.js", ["Vehicle"]),
    module("config.js", ["CARS", "CAR_ORDER", "DEFAULT_TUNE", "PRESETS", "PAINTS", "TG_BOT"]),
    "const ENGINE_WORKLET_SRC = " + json.dumps((root / "src" / "engine-worklet.js").read_text(encoding="utf-8")) + ";",
    module("audio.js", ["AudioFX", "ENGINE_DEFAULT", "engineHarmonics", "Gearbox"]),
    (root / "mobile" / "sgu.js").read_text(encoding="utf-8"),
    (root / "mobile" / "fx.js").read_text(encoding="utf-8"),
    (root / "mobile" / "plates.js").read_text(encoding="utf-8"),
    (root / "mobile" / "neon.js").read_text(encoding="utf-8"),
    (root / "mobile" / "engine.js").read_text(encoding="utf-8"),
    (root / "mobile" / "forest.js").read_text(encoding="utf-8"),
    (root / "mobile" / "economy.js").read_text(encoding="utf-8"),
    (root / "mobile" / "maps.js").read_text(encoding="utf-8"),
    (root / "mobile" / "shali.js").read_text(encoding="utf-8"),
    (root / "mobile" / "sky.js").read_text(encoding="utf-8"),
    (root / "mobile" / "grozny.js").read_text(encoding="utf-8"),
    (root / "mobile" / "highway.js").read_text(encoding="utf-8"),
    (root / "mobile" / "city.js").read_text(encoding="utf-8"),
    (root / "mobile" / "extras.js").read_text(encoding="utf-8"),
    (root / "mobile" / "traffic.js").read_text(encoding="utf-8"),
    (root / "mobile" / "music.js").read_text(encoding="utf-8"),
    (root / "mobile" / "garage.js").read_text(encoding="utf-8"),
    (root / "mobile" / "main.js").read_text(encoding="utf-8"),
]
script = "\n".join(parts).replace("</script>", "<\\/script>")
html = (root / "mobile" / "template.html").read_text(encoding="utf-8")
out = html.replace("/*__SCRIPT__*/", script)
(dist := root / "dist").mkdir(exist_ok=True)
# index.html — веб-версия для хостинга (GitHub Pages, Vercel и т.п.): модели грузятся из assets/cars/
(root / "index.html").write_text(out, encoding="utf-8")
# play.html — для ПК: модели встроены прямо в файл (base64), открывается двойным щелчком без сервера
import base64
local = out
_total = sum(f.stat().st_size for f in (root / "assets" / "cars").glob("*.glb"))
EMBED = _total < 80e6   # модели в полном качестве весят много — тогда play.html грузит их рядом из assets/ (нужен сервер)
for glb in (sorted((root / "assets" / "cars").glob("*.glb")) if EMBED else []):
    rel = f"assets/cars/{glb.name}"
    if rel in local:
        local = local.replace(rel, "data:model/gltf-binary;base64," + base64.b64encode(glb.read_bytes()).decode())
for glb in sorted((root / "assets" / "traffic").glob("*.glb")):   # трафик лёгкий — встраиваем всегда
    rel = f"assets/traffic/{glb.name}"
    if rel in local:
        local = local.replace(rel, "data:model/gltf-binary;base64," + base64.b64encode(glb.read_bytes()).decode())
for mf in sorted((root / "assets" / "music").glob("*.mp4")):
    rel = f"assets/music/{mf.name}"
    if rel in local:
        local = local.replace(rel, "data:video/mp4;base64," + base64.b64encode(mf.read_bytes()).decode())
(root / "play.html").write_text(local, encoding="utf-8")
print(f"play.html: {len(local)/1e6:.1f} МБ " + ("(модели внутри)" if EMBED else f"(модели {_total/1e6:.0f} МБ — не встроены, грузятся из assets/)"))
# artifact.html — для артефакта (модели лежат в ассетах артефакта)
import json
amap = json.loads((root / "mobile" / "artifact_assets.json").read_text(encoding="utf-8"))
art = out.replace('const IS_ARTIFACT = false;', 'const IS_ARTIFACT = true;', 1)
for k, v in amap.items():
    assert k in art, k
    art = art.replace(k, v)
(dist / "artifact.html").write_text(art, encoding="utf-8")
print(f"play.html + dist/artifact.html: {len(out)/1024:.1f} KB, моделей в ассетах: {len(amap)}")
