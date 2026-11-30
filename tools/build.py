#!/usr/bin/env python3
"""Bouwt Raampost uit src/ tot één statisch HTML-bestand.

Uitvoer:
  site/index.html  live versie (voor Cloudflare Pages of een andere statische host)
  site/demo.html   voorbeeldversie met nep-server (voor de demo in Claude)
  index.html       kopie van site/index.html (GitHub Pages serveert de root)

De build stopt met een fout als CSS-klassen tussen onderdelen botsen
(zie check_classes) of als de puzzeldata niet klopt.
"""
import csv, hashlib, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = lambda *a: os.path.join(ROOT, *a)
read = lambda *a: open(P(*a), encoding="utf-8").read()


def files(folder, ext):
    return sorted(f for f in os.listdir(P(folder)) if f.endswith(ext))


# ---------- CSS-klassen: gedeelde stijlen mogen niet per ongeluk een ander onderdeel raken ----------
# Elk CSS- en JS-bestand hoort bij een gebied. Een klasse die in de code van gebied X wordt gebruikt,
# moet gedefinieerd zijn in CSS van X of in de gedeelde basis. Zo voorkom je dat bijvoorbeeld de
# schaakcode per ongeluk een chat-klasse als .dot of .hint overneemt.
AREA_CSS = {
    "01-base": "shared", "02-header": "shared", "04-dialogs": "shared", "05-welcome": "shared",
    "03-chat": "chat", "06-window": "chat", "07-print": "chat", "08-offices": "chat", "11-portal": "chat", "12-egg": "chat",
    "09-chess": "game", "10-daily": "game",
}
GAME_JS = re.compile(r"^(3\d)-")
# Klassen die bewust in beide gebieden gebruikt worden (gedefinieerd in de chat-CSS, gedeeld door ontwerp).
SHARED_OK = {"hidden", "ico", "ib", "bp", "bs", "note", "lead", "sect", "lbl", "mini", "blue", "red", "on", "x",
             "dh", "db", "dfoot", "av", "pill", "sendT", "err", "ok",
             "banner"}  # banner: waarschuwingsbalk, bewust ook in het spel gebruikt


def css_classes(text):
    """Geeft (alle klassen, 'kale' klassen) terug. Kaal = de selector begint met alleen die klasse,
    zoals `.hint{...}`, en raakt dus elk element met die klasse, waar dan ook op de pagina."""
    text = re.sub(r"/\*.*?\*/", "", text, flags=re.S)
    text = re.sub(r"@(media|supports)[^{]*\{", "", text)
    every, bare = set(), set()
    for sel in re.findall(r"([^{}]+)\{", text):
        if sel.strip().startswith("@"):
            continue
        every.update(re.findall(r"\.(-?[A-Za-z_][\w-]*)", sel))
        for one in sel.split(","):
            first = re.split(r"[\s>+~]+", one.strip())[0]
            first = re.sub(r"::?[\w-]+(\([^)]*\))?", "", first)
            m = re.fullmatch(r"\.([A-Za-z_][\w-]*)", first)
            if m:
                bare.add(m.group(1))
    return every, bare


def js_classes(text):
    out = set()
    for m in re.finditer(r'\bel\(\s*"[a-z0-9]+"\s*,\s*"([^"]+)"', text):
        out.update(m.group(1).split())
    for m in re.finditer(r'classList\.(?:add|remove|toggle|contains)\(\s*"([\w-]+)"', text):
        out.add(m.group(1))
    for m in re.finditer(r'className\s*=\s*"([^"]+)"', text):
        out.update(m.group(1).split())
    for m in re.finditer(r'(?:icon|useSvg|pieceSvg)\([^)]*?,\s*"([\w -]+)"\s*\)', text):
        out.update(m.group(1).split())
    return {c for c in out if re.fullmatch(r"[A-Za-z_][\w-]*", c)}


def check_classes():
    defined = {"shared": set(), "chat": set(), "game": set()}
    bare = {"shared": set(), "chat": set(), "game": set()}
    where = {}
    for f in files("src/css", ".css"):
        area = AREA_CSS.get(f[:-4])
        if area is None:
            sys.exit(f"build: {f} heeft geen gebied in AREA_CSS")
        every, b = css_classes(read("src/css", f))
        defined[area] |= every
        bare[area] |= b
        for c in every:
            where.setdefault(c, set()).add(f)
    problems = []
    for c in sorted((bare["chat"] & defined["game"]) | (bare["game"] & defined["chat"])):
        if c not in SHARED_OK:
            problems.append(f"klasse .{c} staat kaal in de ene CSS en wordt ook in de andere gebruikt ({', '.join(sorted(where[c]))})")
    for f in files("src/js", ".js"):
        area = "game" if GAME_JS.match(f) else "chat"
        other = "chat" if area == "game" else "game"
        for c in sorted(js_classes(read("src/js", f))):
            if c in SHARED_OK:
                continue
            foreign = bare[other] | (bare["shared"] if area == "game" else set())
            if c in foreign and c not in defined[area]:
                problems.append(f"{f} gebruikt .{c}, maar een kale stijl daarvoor staat in {', '.join(sorted(where[c]))}")
    if problems:
        sys.exit("build: CSS-botsingen gevonden:\n  " + "\n  ".join(problems))


# ---------- schaakpuzzels ----------
def chess_data():
    def load(name):
        rows = list(csv.DictReader(open(P("data", "chess", name), encoding="utf-8")))
        out = []
        for r in rows:
            if not re.fullmatch(r"[A-Za-z0-9]{5}", r["id"]) or "`" in r["fen"] + r["moves"] or "|" in r["fen"]:
                sys.exit(f"build: ongeldige puzzelregel in {name}: {r}")
            out.append("|".join([r["id"], r["fen"], r["moves"].strip()]))
        if len(out) < 30:
            sys.exit(f"build: te weinig puzzels in {name}")
        return out
    m2, m3 = load("mate-in-2.csv"), load("mate-in-3.csv")
    return "const CHESS_M2 = `\n" + "\n".join(m2) + "\n`;\nconst CHESS_M3 = `\n" + "\n".join(m3) + "\n`;", len(m2), len(m3)


def version():
    """Versie = vingerafdruk van alle bronbestanden: dezelfde bron geeft altijd precies dezelfde build,
    zodat de controle in CI kan zien of index.html bij de bron hoort."""
    h = hashlib.sha256()
    for folder in ["src", "src/css", "src/js", "demo", "vendor", "data/chess"]:
        for f in sorted(os.listdir(P(folder))):
            fp = P(folder, f)
            if os.path.isfile(fp):
                h.update(f.encode()); h.update(open(fp, "rb").read())
    return "v" + h.hexdigest()[:8]


def assemble(demo):
    css = "".join(read("src/css", f) for f in files("src/css", ".css"))
    js_parts = [read("src/js", f) for f in files("src/js", ".js")]
    if demo:
        # de demo-code komt vlak voor boot (90-boot.js is het laatste bestand)
        js_parts.insert(len(js_parts) - 1, read("demo", "seed.js"))
    js = "".join(js_parts)
    data, n2, n3 = chess_data()
    js = js.replace("/*%%CHESSDATA%%*/", data)
    js = js.replace("/*%%VERSION%%*/", version())
    if demo:
        if "const DEMO = false;" not in js:
            sys.exit("build: DEMO-vlag niet gevonden")
        js = js.replace("const DEMO = false;", "const DEMO = true;", 1)
    qr = read("vendor", "qrcode-generator-1.4.4.min.js").replace("</script", "<\\/script")
    ch = read("vendor", "chess.js-1.4.0.min.js").replace("</script", "<\\/script")
    if "</script" in js.replace("<\\/script", ""):
        sys.exit("build: '</script' in de app-code")
    html = (read("src", "head.html") + "<style>\n" + css + "</style>\n</head>\n<body>\n" + read("src", "body.html")
            + (read("demo", "mock.html") if demo else "")
            + "<script>/* qrcode-generator 1.4.4, (c) 2009 Kazuhiko Arase, MIT licence */\n" + qr + "</script>\n"
            + "<script>/* chess.js 1.4.0, (c) 2025 Jeff Hlywa, BSD-2-Clause licence */\n" + ch + "</script>\n"
            + "<script>\n{\n\"use strict\";\n" + js + "}\n</script>\n</body>\n</html>")
    return html, n2, n3


def main():
    check_classes()
    live, n2, n3 = assemble(False)
    demo, _, _ = assemble(True)
    os.makedirs(P("site"), exist_ok=True)
    for path, content in [(P("site", "index.html"), live), (P("site", "demo.html"), demo), (P("index.html"), live)]:
        open(path, "w", encoding="utf-8").write(content)
    for name in os.listdir(P("static")) if os.path.isdir(P("static")) else []:
        data = open(P("static", name), "rb").read()
        open(P("site", name), "wb").write(data)
        open(P(name), "wb").write(data)
    print(f"build ok: live {len(live) // 1024} KB, demo {len(demo) // 1024} KB, puzzels {n2} + {n3}")


if __name__ == "__main__":
    main()
