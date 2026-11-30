/* ---------- easter egg: "kk zooi" ---------- */
/* Wie "kk zooi" typt (of zo'n bericht live binnenkrijgt), ziet de foto die de beheerder koos, met
   confetti. Cheerio van Justen de Wildt speelt via de gewone YouTube-speler in een klein venster dat
   zichtbaar blijft tot het nummer klaar is of je op stoppen tikt. */
const EGG_VIDEO = "2V2hojY06xY";
const eggText = s => " " + String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ") + " ";
const isEgg = s => / kk ?zooi /.test(eggText(s));
function maybeEgg(text) { if (room && !(cfg && cfg.egg === false) && isEgg(text)) playEgg(); }
let eggHideTimer = 0, eggMusicTimer = 0, fxRun = 0;
function playEgg() {
  const box = $("egg"), pic = $("eggPic"), url = assetUrl("egg");
  if (url) { $("eggImg").src = url; pic.classList.remove("noimg"); }
  else { $("eggImg").removeAttribute("src"); pic.classList.add("noimg"); }
  box.classList.remove("hidden");
  pic.style.animation = "none"; void pic.offsetWidth; pic.style.animation = "";
  confetti();
  startMusic();
  clearTimeout(eggHideTimer); eggHideTimer = setTimeout(hideEgg, 7000);
}
function hideEgg() { $("egg").classList.add("hidden"); fxRun++; const c = $("eggFx"); c.getContext("2d").clearRect(0, 0, c.width, c.height); }
$("egg").onclick = hideEgg;
addEventListener("keydown", e => { if (e.key === "Escape" && !$("egg").classList.contains("hidden")) hideEgg(); });
function startMusic() {
  const box = $("eggMusic"), pl = $("eggPlayer");
  box.classList.remove("hidden");
  if (DEMO) { if (!pl.firstChild) pl.append(el("div", "demo", "Op de echte site speelt hier Cheerio van Justen de Wildt, via YouTube.")); }
  else if (!pl.querySelector("iframe")) {
    const f = document.createElement("iframe");
    f.src = "https://www.youtube-nocookie.com/embed/" + EGG_VIDEO + "?autoplay=1&playsinline=1&rel=0";
    f.allow = "autoplay; encrypted-media; picture-in-picture";
    f.referrerPolicy = "strict-origin-when-cross-origin";
    f.title = "Cheerio, Justen de Wildt";
    pl.append(f);
  }
  clearTimeout(eggMusicTimer); eggMusicTimer = setTimeout(stopMusic, 4 * 60e3);
}
function stopMusic() { clearTimeout(eggMusicTimer); $("eggPlayer").replaceChildren(); $("eggMusic").classList.add("hidden"); }
$("eggStop").onclick = stopMusic;

function confetti() {
  const c = $("eggFx"), g = c.getContext("2d"), dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = c.width = Math.round(innerWidth * dpr), H = c.height = Math.round(innerHeight * dpr);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const cols = ["#e1306c", "#f77737", "#fcaf45", "#5851db", "#0a7cff", "#16a34a", "#ffd400", "#ffffff"];
  const ps = [];
  const burst = (n, fromTop) => {
    for (let i = 0; i < n; i++) ps.push({
      x: fromTop ? Math.random() * W : W * (0.5 + (Math.random() - 0.5) * 0.2), y: fromTop ? -20 * dpr : H * 0.45,
      vx: (fromTop ? (Math.random() - 0.5) * 4 : (Math.random() - 0.5) * 26) * dpr, vy: (fromTop ? Math.random() * 3 + 2 : -Math.random() * 20 - 6) * dpr,
      w: (6 + Math.random() * 6) * dpr, h: (9 + Math.random() * 9) * dpr, r: Math.random() * 6.3, vr: (Math.random() - 0.5) * 0.32,
      c: cols[(Math.random() * cols.length) | 0], s: Math.random() < 0.2
    });
  };
  burst(reduce ? 30 : 170, false);
  const run = ++fxRun, t0 = performance.now();
  let second = false;
  const step = now => {
    if (run !== fxRun) return;
    const dt = now - t0;
    if (!second && dt > 900 && !reduce) { burst(140, true); second = true; }
    g.clearRect(0, 0, W, H);
    for (const p of ps) {
      p.vy += 0.42 * dpr; p.vx *= 0.985; p.vy = Math.min(p.vy, 9 * dpr);
      p.x += p.vx + Math.sin((dt + p.r * 300) / 300) * 0.8 * dpr; p.y += p.vy; p.r += p.vr;
      g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c;
      if (p.s) { g.beginPath(); g.arc(0, 0, p.w / 2, 0, 6.3); g.fill(); }
      else g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 1.7)) + 1);
      g.restore();
    }
    if (dt < 6800) requestAnimationFrame(step); else g.clearRect(0, 0, W, H);
  };
  requestAnimationFrame(step);
}

