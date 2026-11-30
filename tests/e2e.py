#!/usr/bin/env python3
"""End-to-end tests voor Raampost met een nagebootste ntfy-server.

Draaien:  python3 tools/build.py && python3 tests/e2e.py
Vereist:  pip install playwright zxing-cpp pillow && playwright install chromium
Omgeving: CHROME_PATH (optioneel) = pad naar een Chrome/Chromium-binary.
"""
import asyncio, functools, http.server, json, os, random, re, shutil, string, subprocess, sys, tempfile, threading, time, datetime
from urllib.parse import urlparse, parse_qs
from playwright.async_api import async_playwright
import zxingcpp
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = os.path.join(ROOT, "site")
PORT, OLD_PORT, NEW_PORT, UP_PORT = 8780, 8781, 8782, 8783
BASE = f"http://127.0.0.1:{PORT}/"
OUT = os.path.join(tempfile.gettempdir(), "raampost-e2e"); os.makedirs(OUT, exist_ok=True)

RESULTS = []
def check(name, cond, detail=""):
    RESULTS.append((name, bool(cond), detail))
    print(("  ok   " if cond else "  FOUT ") + name + (f"  ({detail})" if detail and not cond else ""), flush=True)


# ---------- nagebootste ntfy.sh ----------
class Ntfy:
    def __init__(self):
        self.store, self.mode, self.posts, self.oversize = {}, "ok", 0, 0
    async def handler(self, route, request):
        path = request.url.split("ntfy.sh/", 1)[1]
        topic = path.split("/")[0].split("?")[0]
        hdr = {"Access-Control-Allow-Origin": "*"}
        if request.method == "POST":
            self.posts += 1
            if self.mode == "fail": return await route.fulfill(status=503, body="down", headers=hdr)
            if self.mode == "limit": return await route.fulfill(status=429, body='{"code":42908}', headers=hdr)
            body = request.post_data or ""
            if len(body.encode()) > 4096: self.oversize += 1
            ev = {"id": "".join(random.choices(string.ascii_letters, k=12)), "time": int(time.time()), "event": "message", "topic": topic, "message": body}
            self.store.setdefault(topic, []).append(ev)
            return await route.fulfill(status=200, content_type="application/json", body=json.dumps(ev), headers=hdr)
        since = parse_qs(urlparse(request.url).query).get("since", ["all"])[0]
        evs = self.store.get(topic, [])
        if since != "all": evs = [e for e in evs if e["time"] >= int(since)]
        return await route.fulfill(status=200, content_type="application/json", body=json.dumps(evs), headers=hdr)

FAKE_ES = r"""
(() => {
  window.__RP_TEST__ = {};
  class FakeES {
    constructor(url) {
      const m = String(url).match(/ntfy\.sh\/([^/]+)\/sse\?since=([^&]+)/);
      this.topic = m[1]; this.since = m[2]; this.readyState = 0; this.seen = new Set();
      setTimeout(() => this.poll(true), 60);
    }
    addEventListener() {}
    async poll(first) {
      if (this.readyState === 2) return;
      if (window.__esDown) { this.readyState = 2; if (this.onerror) this.onerror({}); return; }
      if (first) { this.readyState = 1; if (this.onopen) this.onopen({}); }
      try {
        const r = await fetch("https://ntfy.sh/" + this.topic + "/json?poll=1&since=" + this.since);
        for (const ev of await r.json()) { if (this.seen.has(ev.id)) continue; this.seen.add(ev.id); if (this.onmessage && this.readyState === 1) this.onmessage({ data: JSON.stringify(ev) }); }
        if (this.onmessage && this.readyState === 1) this.onmessage({ data: JSON.stringify({ event: "keepalive", time: Math.floor(Date.now() / 1000) }) });
      } catch (e) {}
      setTimeout(() => this.poll(false), 250);
    }
    close() { this.readyState = 2; }
  }
  window.EventSource = FakeES;
})();
"""


# ---------- webserver voor de gebouwde site ----------
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def end_headers(self):
        self.send_header("Cache-Control", "no-store"); super().end_headers()

http.server.ThreadingHTTPServer.allow_reuse_address = True

def serve(folder, port):
    h = functools.partial(Quiet, directory=folder)
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", port), h)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


ERRORS = []
async def device(browser, ntfy, name, w=390, h=820, mock=True):
    ctx = await browser.new_context(viewport={"width": w, "height": h})
    if mock:
        await ctx.route("https://ntfy.sh/**", ntfy.handler)
        await ctx.add_init_script(FAKE_ES)
    pg = await ctx.new_page()
    attach(pg, name)
    return ctx, pg

def attach(pg, name):
    pg.on("pageerror", lambda e: ERRORS.append(f"{name}: {e}"))
    pg.on("dialog", lambda d: asyncio.ensure_future(d.accept()))

async def until(fn, timeout=12.0, step=0.25):
    end = time.time() + timeout
    while time.time() < end:
        try:
            if await fn(): return True
        except Exception:
            pass
        await asyncio.sleep(step)
    return False

async def list_text(pg): return await pg.inner_text("#list")
async def has_text(pg, s, timeout=12.0): return await until(lambda: _contains(pg, s), timeout)
async def _contains(pg, s): return s in await list_text(pg)

async def send(pg, text):
    await pg.fill("#txt", text); await pg.press("#txt", "Enter")

async def scan_qr(pg, sel="#qrBox"):
    fn = os.path.join(OUT, "qr.png")
    await pg.locator(sel).screenshot(path=fn)
    r = zxingcpp.read_barcodes(Image.open(fn))
    return r[0].text if r else ""

async def api(pg, expr):
    return await pg.evaluate("(() => { const a = window.__RP_TEST__.api; return " + expr + "; })()")

async def join(pg, link, name):
    await pg.goto(link)
    await pg.wait_for_selector("#joinDlg[open]", timeout=10000)
    await pg.fill("#jName", name); await pg.click("#joinForm button[type=submit]")


async def main():
    if not os.path.exists(os.path.join(SITE, "index.html")):
        sys.exit("Bouw eerst: python3 tools/build.py")
    srv = serve(SITE, PORT)
    ntfy = Ntfy()
    chrome = os.environ.get("CHROME_PATH") or ("/usr/bin/google-chrome" if os.path.exists("/usr/bin/google-chrome") else None)
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=chrome) if chrome else await p.chromium.launch()

        print("Gesprek maken en uitnodigen")
        ctxA, A = await device(browser, ntfy, "A", 1100, 820)
        await A.goto(BASE)
        await A.click("#startBtn"); await A.fill("#nMine", "Kantoor A"); await A.fill("#nOther", "Kantoor B"); await A.fill("#nName", "Mustafa")
        await A.click("#newGo")
        await A.wait_for_selector("#qrDlg[open]", timeout=10000)
        linkB = await scan_qr(A)
        check("QR van kantoor B is leesbaar", linkB.startswith(BASE + "#4."), linkB[:60])
        hashB = linkB.split("#", 1)[1] if "#" in linkB else ""
        check("link versie 4 is 101 tekens na de #", len(hashB) == 100 or len(hashB) == 101, str(len(hashB)))
        vb = await A.get_attribute("#qrBox svg", "viewBox")
        modules = int(vb.split()[2]) - 6
        check("QR-code is hooguit versie 8 (49 vakjes)", modules <= 49, str(modules))
        await A.click("#qrX")
        check("sleutel staat niet meer in de adresbalk (beheerder)", "#" not in A.url, A.url)
        check("beheerportaal beschikbaar voor Mustafa met beheersleutel", await api(A, "a.canPortal()"))

        print("Kantoor B sluit aan")
        ctxB, B = await device(browser, ntfy, "B")
        await B.goto(linkB)
        await B.wait_for_selector("#joinDlg[open]")
        await B.fill("#jName", "Mustafa"); await B.click("#joinForm button[type=submit]")
        check("naam Mustafa geweigerd zonder beheersleutel", await B.is_visible("#jErr") and "gereserveerd" in await B.inner_text("#jErr"))
        await B.fill("#jName", "Sanne"); await B.click("#joinForm button[type=submit]")
        check("B is binnen na een gewone naam", await until(lambda: B.evaluate("!document.getElementById('joinDlg').open")))
        check("sleutel staat niet meer in de adresbalk (kantoor)", "#" not in B.url, B.url)

        print("Chatten")
        await send(A, "Hallo B")
        check("B ontvangt bericht van A", await has_text(B, "Hallo B"))
        check("B ziet afzender Mustafa · Kantoor A (beheerhandtekening klopt)", "Mustafa · Kantoor A" in await list_text(B))
        await send(B, "Hoi A")
        check("A ontvangt bericht van B", await has_text(A, "Hoi A"))
        check("A ziet afzender Sanne · Kantoor B", "Sanne · Kantoor B" in await list_text(A))

        print("Vervalsingen")
        topic = await api(B, "a.room.topic")
        seedB = await B.evaluate(f"JSON.parse(localStorage.getItem('rp3.id.{topic}')).k")
        oidB = await api(B, "a.me.office")
        forge = """async ([seed, oid, name, text, fake]) => { const a = window.__RP_TEST__.api;
          const k = fake ? await a.genKey() : await a.loadKey(seed);
          const o = { k: "msg", id: "t" + Math.random().toString(36).slice(2), o: oid, name, text, t: Date.now(), by: "o" };
          o.sig = await a.signArr(k.priv, a.arrOf(o)); await a.post(o); return true; }"""
        await B.evaluate(forge, [seedB, oidB, "Bram", "echt bericht van B", False])
        check("controle: correct ondertekend bericht komt aan", await has_text(A, "echt bericht van B"))
        await B.evaluate(forge, [seedB, oidB, "Mustafa", "nep-Mustafa", False])
        await B.evaluate(forge, [seedB, oidB, "Bram", "nep-sleutel", True])
        await asyncio.sleep(2.5)
        t = await list_text(A)
        check("bericht met naam Mustafa zonder beheerhandtekening wordt geweigerd", "nep-Mustafa" not in t)
        check("bericht met verkeerde sleutel wordt geweigerd", "nep-sleutel" not in t)

        print("Beheerportaal")
        await A.click("#qrBtn")
        check("QR-knop opent het beheerportaal", await until(lambda: A.evaluate("document.getElementById('portalDlg').open")))
        # twee keer snel hernoemen -> nieuwe apparaten moeten de laatste versie krijgen
        for nm in ["B tijdelijk", "Kantoor B2"]:
            await A.locator("#pOffices .orow").nth(1).locator("button.ib").click()
            await A.click("#sheetList button:has-text('Naam wijzigen')")
            await A.fill("#askIn", nm); await A.click("#askOk")
            await asyncio.sleep(0.4)
        await A.fill("#pPin", "Borrel om 16:00"); await A.click("#pPinSave")
        await A.fill("#pTitle", "Raampost Test"); await A.click("#pTitleSave")
        await A.uncheck("#pDaily")
        await A.click("#portalX")
        check("mededeling verschijnt bij B", await has_text(B, "Borrel om 16:00"))
        check("gespreksnaam verschijnt bij B", await until(lambda: _eq(B, "#hName", "Raampost Test")))
        check("dagelijkse uitdaging verdwijnt bij B", await until(lambda: B.evaluate("document.getElementById('daily').classList.contains('hidden')")))
        check("B ziet de nieuwe kantoornaam", await until(lambda: api(B, "a.roster.offices.some(o => o.n === 'Kantoor B2')")))

        print("Nieuw apparaat krijgt de laatste kantorenlijst")
        ctxC, C = await device(browser, ntfy, "C")
        await join(C, linkB, "Chris")
        check("C heeft kantorenlijst versie 3", await until(lambda: _apieq(C, "a.roster && a.roster.v", 3)), str(await api(C, "a.roster && a.roster.v")))
        check("C chat als Kantoor B2", await until(lambda: api(C, "a.roster.offices.find(o => o.id === a.me.office).n === 'Kantoor B2'")))

        print("Herladen zonder sleutel in de adresbalk")
        await B.reload()
        check("B is na herladen nog binnen als Kantoor B2", await until(lambda: _apieq(B, "a.me.office", oidB)) and await has_text(B, "Hallo B"))

        print("Oude link (versie 3) blijft werken")
        pub = await B.evaluate("async s => (await window.__RP_TEST__.api.loadKey(s)).pub", seedB)
        import base64
        pubraw = base64.urlsafe_b64decode(pub + "=" * (-len(pub) % 4))
        draw = base64.urlsafe_b64decode(seedB + "=" * (-len(seedB) % 4))
        packed = base64.urlsafe_b64encode(draw + pubraw[1:]).decode().rstrip("=")
        parts = hashB.split(".")
        link3 = BASE + "#3." + parts[1] + "." + parts[2] + "." + oidB + "." + packed
        ctxD, D = await device(browser, ntfy, "D")
        await join(D, link3, "Daan")
        await send(D, "via oude link")
        check("bericht via een v3-link komt aan bij A", await has_text(A, "via oude link"))

        print("Wachtrij: storing, herladen en daglimiet")
        ntfy.mode = "fail"
        await send(B, "na storing")
        check("B toont dat het bericht nog niet weg is", await until(lambda: _in(B, "#list", "Nog niet verzonden")))
        ntfy.mode = "ok"
        check("bericht gaat vanzelf alsnog weg na de storing", await has_text(A, "na storing", 20))
        ntfy.mode = "fail"
        await send(B, "na herladen")
        await asyncio.sleep(1)
        await B.reload()
        ntfy.mode = "ok"
        check("bericht uit de wachtrij gaat weg na herladen", await has_text(A, "na herladen", 20))
        ntfy.mode = "limit"
        await send(B, "limiet bericht")
        check("B meldt de daglimiet", await until(lambda: _in(B, "#hint", "daglimiet")))
        ntfy.mode = "ok"
        await B.locator("#list .status.err").last.click()
        check("na de limiet: tikken verstuurt het bericht", await has_text(A, "limiet bericht", 15))

        print("Gemiste berichten doorgeven")
        ntfy.store.clear()                                  # alles is van de server verlopen
        ctxE, E = await device(browser, ntfy, "E")
        await join(E, linkB, "Eva")
        check("nieuw apparaat krijgt de kantorenlijst van een ander apparaat", await until(lambda: api(E, "!!a.roster && a.roster.v === 3"), 20))
        check("nieuw apparaat krijgt oude berichten van een ander apparaat", await has_text(E, "Hallo B", 20))
        await B.evaluate(f"localStorage.setItem('rp3.live.{topic}', String(Date.now() - 13 * 3600e3))")
        await B.close()
        await send(A, "terwijl B weg was")
        await asyncio.sleep(1.5)
        ntfy.store.clear()
        B = await ctxB.new_page(); attach(B, "B2")
        await B.goto(BASE)
        check("B opent het laatste gesprek via het kale adres", await until(lambda: _apieq(B, "a.me.office", oidB)))
        check("B krijgt na >12 uur weg de gemiste berichten", await has_text(B, "terwijl B weg was", 20))

        print("Moderatie")
        bubble = A.locator("#list .b", has_text="Hoi A").first
        await bubble.click(button="right")
        await A.click("#sheetList button:has-text('Verwijderen voor iedereen')")
        check("beheerder verwijdert bericht van B voor iedereen", await until(lambda: _not_in(B, "#list", "Hoi A")))
        await A.click("#setBtn"); await A.fill("#myName", "Piet"); await A.click("#setForm button[type=submit]")
        await A.click("#qrBtn")
        check("zonder naam Mustafa: geen portaal, wel kantorenbeheer", await until(lambda: A.evaluate("document.getElementById('manDlg').open && !document.getElementById('portalDlg').open")))
        await A.click("#manX")
        await A.click("#setBtn"); await A.fill("#myName", "Mustafa"); await A.click("#setForm button[type=submit]")
        await B.click("#setBtn"); await B.fill("#myName", "MUSTAFA "); await B.click("#setForm button[type=submit]")
        check("B kan in Gegevens geen Mustafa worden", await B.is_visible("#setErr"))
        await B.click("#setX")
        await A.click("#qrBtn"); await A.check("#pDaily"); await A.click("#pClear"); await A.click("#portalX")
        check("alles wissen voor iedereen", await until(lambda: B.evaluate("!document.querySelector('#list .b')")))
        check("uitdaging staat weer aan bij B", await until(lambda: B.evaluate("!document.getElementById('daily').classList.contains('hidden')")))

        print("Dagelijkse uitdaging")
        pz = json.loads(subprocess.check_output(["node", os.path.join(ROOT, "tests", "pick.mjs"), os.path.join(SITE, "index.html"), parts[1], datetime.date.today().isoformat()]).decode())
        await B.click("#daily"); await B.locator("text=Start de puzzel van vandaag").first.click()
        for i in range(1, len(pz["moves"]), 2):
            await B.wait_for_timeout(1300)
            u = pz["moves"][i]
            await B.locator(f'#gBoard .sq[data-sq="{u[:2]}"]').click(); await B.wait_for_timeout(120)
            await B.locator(f'#gBoard .sq[data-sq="{u[2:4]}"]').click()
        check("B lost de puzzel op", await until(lambda: B.locator(".gscore").count()))
        await B.click("#gX")
        await A.click("#daily")
        if await A.locator("text=Bekijk de ranglijst").count(): await A.locator("text=Bekijk de ranglijst").first.click()
        await A.wait_for_timeout(300)
        if await A.locator(".seg button").count(): await A.locator(".seg button").nth(1).click()
        check("score van B staat op de ranglijst van A", await until(lambda: _in(A, "#gameDlg", "Sanne")))
        await A.click("#gX")

        print("Voorbeeldversie (demo)")
        ctxX, X = await device(browser, ntfy, "demo", mock=False)
        real = []
        X.on("request", lambda r: real.append(r.url) if "ntfy.sh" in r.url else None)
        await X.goto(BASE + "demo.html")
        check("demo toont het voorbeeldgesprek", await has_text(X, "Hallo overkant", 10))
        check("demo doet geen verzoeken naar buiten", not real, ", ".join(real[:3]))
        check("demo toont het eigen bericht van Mustafa", await has_text(X, "Zin in koffie"))
        await X.click("#qrBtn")
        check("demo opent het beheerportaal", await until(lambda: X.evaluate("document.getElementById('portalDlg').open")))

        print("Verhuizen naar een eigen adres (V1)")
        tmp = tempfile.mkdtemp()
        old, new = os.path.join(tmp, "old"), os.path.join(tmp, "new")
        os.makedirs(old); os.makedirs(new)
        html = open(os.path.join(SITE, "index.html"), encoding="utf-8").read()
        open(os.path.join(new, "index.html"), "w", encoding="utf-8").write(html)
        open(os.path.join(old, "index.html"), "w", encoding="utf-8").write(html)
        s_old, s_new = serve(old, OLD_PORT), serve(new, NEW_PORT)
        OLD, NEW = f"http://127.0.0.1:{OLD_PORT}/", f"http://127.0.0.1:{NEW_PORT}/"
        ctxM, M = await device(browser, ntfy, "M")
        await join(M, OLD + "#" + hashB, "Mila")             # eerst op het oude adres, zonder doorsturen
        await until(lambda: _apieq(M, "a.me.office", oidB))
        canon = html.replace('const CANONICAL_URL = "";', f'const CANONICAL_URL = "{NEW}";', 1)
        check("bouw met eigen adres gemaakt", canon != html)
        open(os.path.join(old, "index.html"), "w", encoding="utf-8").write(canon)
        await M.goto(OLD)                                    # kaal oud adres: neemt opgeslagen sleutel mee
        check("oud adres stuurt door naar het nieuwe adres", await until(lambda: _startswith(M, NEW)))
        check("op het nieuwe adres meteen binnen als Kantoor B2", await until(lambda: _apieq(M, "a.me.office", oidB)))
        check("ook daar geen sleutel in de adresbalk", await until(lambda: _nohash(M)), M.url)
        ctxN, Nn = await device(browser, ntfy, "N")
        await Nn.goto(OLD + "#" + hashB)                     # geprinte QR met het oude adres
        check("geprinte QR met oud adres komt uit op het nieuwe adres", await until(lambda: _startswith(Nn, NEW)) and await until(lambda: Nn.evaluate("document.getElementById('joinDlg').open")))
        s_old.shutdown(); s_new.shutdown()

        print("Bijwerken vanaf de vorige versie (v3)")
        up = tempfile.mkdtemp()
        shutil.copy(os.path.join(ROOT, "tests", "fixtures", "raampost-v3.html"), os.path.join(up, "index.html"))
        s_up = serve(up, UP_PORT); UP = f"http://127.0.0.1:{UP_PORT}/"
        ctxU, U = await device(browser, ntfy, "U-oud", 1000, 800)
        await U.goto(UP)
        await U.click("#startBtn"); await U.fill("#nMine", "Oud A"); await U.fill("#nOther", "Oud B"); await U.fill("#nName", "Mustafa")
        await U.click("#newGo"); await U.wait_for_selector("#qrDlg[open]", timeout=10000)
        oldLinkB = await scan_qr(U); await U.click("#qrX")
        ctxV, V = await device(browser, ntfy, "V-oud")
        await join(V, oldLinkB, "Vera")
        await U.fill("#txt", "oud bericht"); await U.press("#txt", "Enter")
        check("vorige versie: B ontvangt bericht", await has_text(V, "oud bericht"))
        adminUrl = U.url
        shutil.copy(os.path.join(SITE, "index.html"), os.path.join(up, "index.html"))
        await U.goto(adminUrl); await U.reload()
        await V.reload()
        check("na bijwerken: beheerder is nog beheerder en Mustafa", await until(lambda: api(U, "a.canPortal()")))
        check("na bijwerken: geschiedenis is er nog", await has_text(U, "oud bericht") and await has_text(V, "oud bericht"))
        check("na bijwerken: oude sleutels zijn omgezet naar de korte vorm", await until(lambda: V.evaluate("Object.keys(localStorage).filter(k => k.startsWith('rp3.id.')).every(k => JSON.parse(localStorage.getItem(k)).k.length === 43)")))
        await send(V, "nieuw na bijwerken")
        check("na bijwerken: chatten werkt", await has_text(U, "nieuw na bijwerken"))
        ctxW, W = await device(browser, ntfy, "W")
        await join(W, oldLinkB, "Wim")
        check("na bijwerken: geprinte QR van de vorige versie werkt op een nieuw apparaat", await until(lambda: _apieq(W, "a.me.office", oldLinkB.split("#")[1].split(".")[3])) and await has_text(W, "nieuw na bijwerken"))
        s_up.shutdown()

        check("geen enkele post groter dan 4096 bytes", ntfy.oversize == 0, str(ntfy.oversize))
        check("geen JavaScript-fouten op de pagina's", not ERRORS, "; ".join(ERRORS[:3]))
        await browser.close()
    srv.shutdown()
    bad = [r for r in RESULTS if not r[1]]
    print(f"\n{len(RESULTS) - len(bad)}/{len(RESULTS)} geslaagd")
    if bad:
        for n, _, d in bad: print("  FOUT:", n, d)
        sys.exit(1)


async def _eq(pg, sel, val): return (await pg.inner_text(sel)).strip() == val
async def _in(pg, sel, val): return val.lower() in (await pg.inner_text(sel)).lower()
async def _not_in(pg, sel, val): return val not in await pg.inner_text(sel)
async def _apieq(pg, expr, val): return await api(pg, expr) == val
async def _startswith(pg, prefix): return pg.url.startswith(prefix)
async def _nohash(pg): return "#" not in pg.url


if __name__ == "__main__":
    asyncio.run(main())
