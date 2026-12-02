/* ---------- easter egg: "kk zooi" ---------- */
/* Wie "kk zooi" typt (of zo'n bericht live binnenkrijgt), ziet de foto die de beheerder koos, met
   confetti. Daarbij speelt een fragment van Cheerio van Justen de Wildt (max. 30 seconden) via de
   Spotify-speler. Heeft dit apparaat een eigen muziekbestand, dan speelt dat in plaats daarvan. */
const EGG_TRACK = "3L9mOOGtByXTKSQOyyko9o";      // Cheerio, Justen de Wildt (Spotify)
const EGG_MAX_MS = 30e3, EGG_START_S = 3;
const eggText = s => " " + String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ") + " ";
const isEgg = s => / kk ?zooi /.test(eggText(s));
function maybeEgg(text) { if (room && !(cfg && cfg.egg === false) && isEgg(text)) playEgg(); }
let eggHideTimer = 0, eggMusicTimer = 0, fxRun = 0;
function playEgg() {
  const box = $("egg"), pic = $("eggPic"), url = assetUrl("egg");
  if (url) { $("eggImg").src = url; pic.classList.remove("noimg"); }
  else { $("eggImg").removeAttribute("src"); pic.classList.add("noimg"); }
  /* nog geen foto gekozen? Mustafa kan hem hier meteen instellen */
  $("eggSet").classList.toggle("hidden", !!url || !canPortal());
  box.classList.remove("hidden");
  pic.style.animation = "none"; void pic.offsetWidth; pic.style.animation = "";
  confetti();
  startMusic();
  clearTimeout(eggHideTimer); eggHideTimer = setTimeout(hideEgg, 7000);
}
function hideEgg() { $("egg").classList.add("hidden"); fxRun++; const c = $("eggFx"); c.getContext("2d").clearRect(0, 0, c.width, c.height); }
$("egg").onclick = hideEgg;
$("eggSet").onclick = e => {
  e.stopPropagation(); clearTimeout(eggHideTimer);
  chooseImage("egg", 360, ASSET_CHUNK * 7, false, "Foto voor de easter egg ingesteld").then(ok => { if (ok) playEgg(); });
};
addEventListener("keydown", e => { if (e.key === "Escape" && !$("egg").classList.contains("hidden")) hideEgg(); });
let spApi = null, spLoading = false, spWaiters = [], spCtrl = null, musicRun = 0;
/* De Spotify iFrame API wordt pas geladen als de easter egg voor het eerst afgaat. */
function spotifyApi() {
  if (spApi) return Promise.resolve(spApi);
  return new Promise(res => {
    spWaiters.push(res);
    if (spLoading) return;
    spLoading = true;
    window.onSpotifyIframeApiReady = api => { spApi = api; spWaiters.splice(0).forEach(f => f(api)); };
    const s = document.createElement("script");
    s.src = "https://open.spotify.com/embed/iframe-api/v1"; s.async = true;
    s.onerror = () => { spLoading = false; spWaiters.splice(0).forEach(f => f(null)); };
    document.head.append(s);
    setTimeout(() => { if (!spApi) spWaiters.splice(0).forEach(f => f(null)); }, 8000);
  });
}
function startMusic() {
  const box = $("eggMusic"), pl = $("eggPlayer");
  box.classList.remove("hidden");
  if (eggSong && eggSong.blob) {
    /* eigen bestand van dit apparaat */
    let a = pl.querySelector("audio");
    if (!a) { a = document.createElement("audio"); a.controls = true; a.preload = "auto"; a.src = URL.createObjectURL(eggSong.blob); a.onended = stopMusic; pl.replaceChildren(a); }
    if (a.paused) a.play().catch(() => {});   // geblokkeerd? dan staat de afspeelknop klaar
    clearTimeout(eggMusicTimer);
    return;
  }
  if (DEMO) { if (!pl.firstChild) pl.append(el("div", "demo", "Op de echte site speelt hier een fragment van Cheerio van Justen de Wildt, via Spotify.")); return; }
  if (spCtrl || pl.querySelector(".sp")) return;            // speelt al
  const run = ++musicRun, wrap = el("div", "sp"), holder = el("div");
  wrap.append(holder); pl.replaceChildren(wrap);
  clearTimeout(eggMusicTimer); eggMusicTimer = setTimeout(stopMusic, 90e3);   // nooit afgespeeld? dan na 1,5 minuut weg
  spotifyApi().then(api => {
    if (run !== musicRun) return;
    if (!api) {
      /* API niet bereikbaar: gewone Spotify-speler, starten met de afspeelknop */
      const f = document.createElement("iframe");
      f.src = "https://open.spotify.com/embed/track/" + EGG_TRACK;
      f.allow = "autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"; f.loading = "eager"; f.title = "Cheerio, Justen de Wildt";
      wrap.replaceChildren(f);
      return;
    }
    api.createController(holder, { uri: "spotify:track:" + EGG_TRACK, width: "100%", height: 80 }, c => {
      if (run !== musicRun) { try { c.destroy(); } catch (e) {} return; }
      spCtrl = c;
      c.addListener("ready", () => { if (run === musicRun) c.play(); });
      /* maximaal 30 seconden, ook als het hele nummer zou spelen */
      /* 3 seconden later beginnen, zodat het fragment meteen bij het refrein zit */
      let skipped = false;
      c.addListener("playback_started", () => {
        if (!skipped) { skipped = true; try { const st = cfg ? cfg.eggStart : EGG_START_S; if (st > 0) c.seek(st); } catch (e) {} }
        clearTimeout(eggMusicTimer); eggMusicTimer = setTimeout(stopMusic, EGG_MAX_MS + 500);
      });
      c.addListener("playback_update", e => { const d = e && e.data; if (d && d.duration && !d.isPaused && d.position >= d.duration - 250) { clearTimeout(eggMusicTimer); eggMusicTimer = setTimeout(stopMusic, 800); } });
    });
  });
}
function stopMusic() {
  clearTimeout(eggMusicTimer); musicRun++;
  if (spCtrl) { try { spCtrl.pause(); spCtrl.destroy(); } catch (e) {} spCtrl = null; }
  const a = $("eggPlayer").querySelector("audio");
  if (a) { a.pause(); URL.revokeObjectURL(a.src); }
  $("eggPlayer").replaceChildren(); $("eggMusic").classList.add("hidden");
}
/* ---------- eigen muziekbestand ---------- */
/* Het bestand blijft alleen op dit apparaat (IndexedDB). Het wordt nooit verstuurd of gepubliceerd. */
let eggSong = null, idbP = null;
function idb() {
  return idbP || (idbP = new Promise((res, rej) => {
    try { const r = indexedDB.open("raampost", 1); r.onupgradeneeded = () => r.result.createObjectStore("files"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }
    catch (e) { rej(e); }
  }));
}
function idbDo(mode, fn) {
  return idb().then(db => new Promise((res, rej) => {
    const t = db.transaction("files", mode), q = fn(t.objectStore("files"));
    t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  }));
}
async function loadSong() { try { eggSong = await idbDo("readonly", s => s.get("egg-song")) || null; } catch (e) { eggSong = null; } fillSong(); }
const mb = n => (n / 1048576).toFixed(n < 10485760 ? 1 : 0).replace(".", ",") + " MB";
function fillSong() {
  if (!$("songInfo")) return;
  $("songWrap").classList.toggle("hidden", !!(cfg && cfg.egg === false));
  $("songInfo").textContent = eggSong && eggSong.blob
    ? "Eigen bestand: " + eggSong.name + " (" + mb(eggSong.size) + "). Speelt in plaats van Spotify. Het bestand blijft op dit apparaat en wordt niet gedeeld."
    : "Nu speelt een fragment van 30 seconden via Spotify. Wil je op dit apparaat het hele nummer, kies dan je eigen mp3- of mp4-bestand. Het bestand blijft op dit apparaat en wordt niet gedeeld.";
  $("songDel").classList.toggle("hidden", !(eggSong && eggSong.blob));
}
$("songPick").onclick = async () => {
  const f = await pickFile("audio/*,video/mp4,.mp3,.m4a,.mp4,.aac,.wav");
  if (!f) return;
  if (!/^(audio|video)\//.test(f.type || "") && !/\.(mp3|m4a|mp4|aac|wav)$/i.test(f.name)) { flashHint("Kies een mp3- of mp4-bestand."); return; }
  if (f.size > 150 * 1048576) { flashHint("Dit bestand is te groot (maximaal 150 MB)."); return; }
  try {
    const song = { blob: f, name: clip(f.name, 80), size: f.size, type: f.type };
    await idbDo("readwrite", s => s.put(song, "egg-song"));
    stopMusic(); eggSong = song; fillSong(); flashHint("Muziek opgeslagen op dit apparaat", true);
  } catch (e) { flashHint("Opslaan lukte niet in deze browser (bijvoorbeeld in een privévenster)."); }
};
$("songDel").onclick = async () => { try { await idbDo("readwrite", s => s.delete("egg-song")); } catch (e) {} stopMusic(); eggSong = null; fillSong(); };
$("songTry").onclick = () => { $("setDlg").close(); playEgg(); };
loadSong();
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

