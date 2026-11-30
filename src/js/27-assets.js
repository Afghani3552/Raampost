/* ---------- afbeeldingen: logo's, profielfoto's, standaard-avatars en de easter-egg-foto ---------- */
/* Afbeeldingen gaan versleuteld via dezelfde berichtenserver als de chat. Een kleine afbeelding past
   in één bericht; een grotere wordt in stukken verstuurd. De handtekening dekt een hash van het geheel,
   dus wie een afbeelding doorgeeft kan hem niet veranderen.
   Sleutels:  o:<kantoor-id>   kantoorlogo (beheerder)
              p:<0..11>        standaard-avatar (beheerder)
              egg              foto bij de easter egg (beheerder)
              u:<kantoor>:<naam>  profielfoto van een medewerker (kantoorsleutel, of beheerder om weg te halen) */
const ASSET_INLINE = 2200, ASSET_CHUNK = 2600, POOL_MAX = 12, AVATAR_SIDE = 64;
const RE_UKEY = /^u:([A-Za-z0-9_-]{4,12}):([a-z]{1,24})$/;
const assets = new Map();          // key -> {key,v,n,h,t,by,o,a,as,sig,d,parts,at}
const chunkBuf = new Map();        // key@v -> [{i,d}] voor stukken die vóór hun kop binnenkwamen
const assetArr = a => ["asset", a.key, a.v, a.n, a.h, a.o || "", a.by];
function isAdminKey(key) { return key === "egg" || /^o:[A-Za-z0-9_-]{4,12}$/.test(key) || /^p:(?:[0-9]|1[01])$/.test(key); }
function assetUrl(key) { const a = assets.get(key); return a && a.d ? "data:image/jpeg;base64," + a.d : ""; }
const personKey = (o, name) => { const n = normName(name).slice(0, 24); return o && n ? "u:" + o + ":" + n : ""; };
function fnv(s) { let h = 0x811c9dc5; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

let assetTimer = 0;
function persistAssets() {
  clearTimeout(assetTimer);
  assetTimer = setTimeout(() => {
    if (!room) return;
    const out = {};
    for (const [k, a] of assets) if (a.d || a.n === 0) out[k] = { key: a.key, v: a.v, n: a.n, h: a.h, t: a.t, by: a.by, o: a.o, a: a.a, as: a.as, sig: a.sig, d: a.d };
    store.set(K("assets"), out);
  }, 200);
}
function loadAssets() {
  assets.clear(); chunkBuf.clear();
  const s = store.get(K("assets"), {}) || {};
  for (const k in s) { const a = s[k]; if (a && a.key === k) assets.set(k, { ...a, parts: null, at: 0 }); }
}

async function verifyAsset(a) {
  const arr = assetArr(a);
  if (isAdminKey(a.key)) {
    if (a.by !== "admin" || typeof a.a !== "string" || await adminHash(a.a).catch(() => "") !== room.ah) return false;
    return verifyArr(a.a, arr, a.sig);
  }
  const m = RE_UKEY.exec(a.key); if (!m) return false;
  if (a.by === "admin") return !!roster && verifyArr(roster.a, arr, a.sig);
  if (a.o !== m[1] || a.by !== "o") return false;
  const off = office(a.o); if (!off || off.rm) return false;
  let ok = false;
  for (const k of off.keys) { if (k.u && a.t > k.u) continue; if (await verifyArr(k.p, arr, a.sig)) { ok = true; break; } }
  if (!ok) return false;
  if (RESERVED_NAMES.includes(m[2])) return typeof a.as === "string" && verifyArr(roster.a, arr, a.as);
  return true;
}
async function handleAsset(a, evTime) {
  if (typeof a.key !== "string" || a.key.length > 50 || !Number.isInteger(a.v) || !Number.isInteger(a.n) || a.n < 0 || a.n > 8 || typeof a.h !== "string" || typeof a.sig !== "string") return null;
  if (typeof a.d === "string" && (a.n !== 1 || a.d.length > ASSET_INLINE + 200)) return null;
  const cur = assets.get(a.key);
  if (cur && (cur.v > a.v || (cur.v === a.v && (cur.d || cur.n === 0 || cur.parts)))) {
    if (cur.v === a.v && cur.parts && typeof a.d === "string" && !cur.parts[0]) { cur.parts[0] = a.d; return finishAsset(cur); }
    return null;
  }
  if (!isAdminKey(a.key) && !roster) { if (pending.length < 2000) pending.push([a, evTime]); return null; }
  if (!(await verifyAsset(a))) return null;
  const now = assets.get(a.key);
  if (now && now.v >= a.v && (now.d || now.n === 0 || now.parts)) return null;   // intussen al verwerkt
  const e = { key: a.key, v: a.v, n: a.n, h: a.h, t: Number(a.t) || 0, by: a.by, o: a.o || "", a: a.a, as: a.as, sig: a.sig, d: "", parts: a.n ? new Array(a.n).fill(null) : null, at: Date.now() };
  if (typeof a.d === "string") e.parts[0] = a.d;
  const buf = chunkBuf.get(a.key + "@" + a.v);
  if (buf) { for (const c of buf) if (c.i < a.n && !e.parts[c.i]) e.parts[c.i] = c.d; chunkBuf.delete(a.key + "@" + a.v); }
  assets.set(a.key, e);
  return finishAsset(e);
}
function handleChunk(c) {
  if (typeof c.key !== "string" || !Number.isInteger(c.v) || !Number.isInteger(c.i) || c.i < 0 || c.i > 7 || typeof c.d !== "string" || c.d.length > ASSET_CHUNK + 50) return null;
  const e = assets.get(c.key);
  if (e && e.v === c.v) { if (!e.parts || e.parts[c.i] || c.i >= e.n) return null; e.parts[c.i] = c.d; return finishAsset(e); }
  if (e && e.v > c.v) return null;
  const k = c.key + "@" + c.v;
  if (!chunkBuf.has(k)) { if (chunkBuf.size > 40) chunkBuf.delete(chunkBuf.keys().next().value); chunkBuf.set(k, []); }
  chunkBuf.get(k).push({ i: c.i, d: c.d });
  return null;
}
async function finishAsset(e) {
  if (e.n === 0) { e.d = ""; e.parts = null; persistAssets(); return { changed: true, asset: e.key }; }
  if (!e.parts || e.parts.some(p => p == null)) { scheduleAssetCheck(); return null; }
  const data = e.parts.join("");
  if (b64u.to(await sha(data)) !== e.h || !/^[A-Za-z0-9+/=]+$/.test(data)) { assets.delete(e.key); return null; }
  e.d = data; e.parts = null; persistAssets();
  return { changed: true, asset: e.key };
}
/* Onvolledige afbeelding (stukken gemist)? Na anderhalve minuut vragen we het andere apparaten. */
let assetCheckTimer = 0;
function scheduleAssetCheck() { clearTimeout(assetCheckTimer); assetCheckTimer = setTimeout(() => needCheck(true), 90e3); }
const incompleteAssets = () => [...assets.values()].filter(a => a.parts && Date.now() - a.at > 60e3);

/* ---------- versturen ---------- */
async function publishAsset(key, data) {
  const v = Date.now(), h = data ? b64u.to(await sha(data)) : "";
  const inline = !!data && data.length <= ASSET_INLINE;
  const parts = []; if (data && !inline) for (let i = 0; i < data.length; i += ASSET_CHUNK) parts.push(data.slice(i, i + ASSET_CHUNK));
  const a = { k: "asset", key, v, n: data ? (inline ? 1 : parts.length) : 0, h, t: v };
  if (a.n > 8) throw new Error("te groot");
  if (isAdminKey(key) || (admin && !key.startsWith("u:" + me.office + ":"))) {
    if (!admin) throw new Error("geen beheerder");
    a.by = "admin"; a.a = admin.key.pub; a.sig = await signArr(admin.key.priv, assetArr(a));
  } else {
    const s = signer(); if (!s) { const e = new Error("noid"); e.noid = true; throw e; }
    if (RESERVED_NAMES.includes(key.split(":")[2]) && !admin) { const e = new Error("noid"); e.noid = true; throw e; }
    a.o = me.office; a.by = s.by;
    if (s.by === "admin") a.a = admin.key.pub;
    a.sig = await signArr(s.priv, assetArr(a));
    if (RESERVED_NAMES.includes(key.split(":")[2]) && s.by !== "admin") a.as = await signArr(admin.key.priv, assetArr(a));
  }
  if (inline) a.d = data;
  await enqueueIn(async () => { await handleAsset(a, v); for (let i = 0; i < parts.length; i++) await handleChunk({ key, v, i, d: parts[i] }); });
  persistAssets(); render();
  queue(a);
  parts.forEach((d, i) => queue({ k: "ach", key, v, i, d }));
}
/* Een asset opnieuw posten (voor een apparaat dat hem mist). Geeft het aantal posts terug. */
async function repostAsset(e, budget) {
  if (!e || (!e.d && e.n !== 0)) return 0;
  const inline = e.n === 1 && e.d.length <= ASSET_INLINE;
  const a = { k: "asset", key: e.key, v: e.v, n: e.n, h: e.h, t: e.t, by: e.by, sig: e.sig };
  if (e.o) a.o = e.o; if (e.a) a.a = e.a; if (e.as) a.as = e.as; if (inline) a.d = e.d;
  const posts = [a];
  if (e.d && !inline) for (let i = 0, j = 0; i < e.d.length; i += ASSET_CHUNK, j++) posts.push({ k: "ach", key: e.key, v: e.v, i: j, d: e.d.slice(i, i + ASSET_CHUNK) });
  if (posts.length > budget) return 0;
  for (const p of posts) await post(p);
  return posts.length;
}

/* ---------- foto kiezen en verkleinen ---------- */
function pickFile(accept) {
  return new Promise(res => {
    const inp = $("filePick"); inp.value = ""; inp.accept = accept || "image/*";
    inp.onchange = () => res(inp.files && inp.files[0] || null);
    inp.click();
  });
}
function loadImg(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); res(img); };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error("Dit bestand kan niet als afbeelding worden geopend.")); };
    img.src = url;
  });
}
/* Maakt een JPEG (base64) die onder maxChars blijft. square = vierkant bijsnijden (avatars en logo's). */
async function toJpeg(file, side, maxChars, square) {
  if (!file || !/^image\//.test(file.type || "image/")) throw new Error("Kies een afbeelding.");
  const img = await loadImg(file);
  const w0 = img.naturalWidth, h0 = img.naturalHeight;
  if (!w0 || !h0) throw new Error("Lege afbeelding.");
  for (const f of [1, 0.85, 0.7, 0.55]) {
    const s = Math.round(side * f);
    let sw = w0, sh = h0, sx = 0, sy = 0, cw, ch;
    if (square) { const m = Math.min(w0, h0); sw = sh = m; sx = (w0 - m) / 2; sy = (h0 - m) / 2; cw = ch = s; }
    else { const k = Math.min(1, s / Math.max(w0, h0)); cw = Math.max(1, Math.round(w0 * k)); ch = Math.max(1, Math.round(h0 * k)); }
    const c = document.createElement("canvas"); c.width = cw; c.height = ch;
    const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, cw, ch);
    g.imageSmoothingQuality = "high"; g.drawImage(img, sx, sy, sw, sh, 0, 0, cw, ch);
    for (const q of [0.85, 0.75, 0.65, 0.55, 0.45, 0.35]) {
      const d = c.toDataURL("image/jpeg", q).split(",")[1] || "";
      if (d && d.length <= maxChars) return d;
    }
  }
  throw new Error("De afbeelding is te groot of te gedetailleerd.");
}
async function chooseImage(key, side, maxChars, square, label) {
  const file = await pickFile();
  if (!file) return false;
  try { const d = await toJpeg(file, side, maxChars, square); await publishAsset(key, d); flashHint(label, true); return true; }
  catch (e) { flashHint(e.noid ? (idProblem() || "Je kunt nu niets versturen.") : (e.message || "Dat lukte niet.")); return false; }
}

/* ---------- welke avatar krijgt iemand? ---------- */
/* 1. eigen profielfoto  2. de vaste standaard-avatar, als die aan deze persoon is gegeven
   3. een standaard-avatar uit de set  4. het logo van het kantoor  5. letters (zoals altijd) */
function poolSlots() { const s = []; for (let i = 0; i < POOL_MAX; i++) if (assetUrl("p:" + i)) s.push(i); return s; }
const vastSlot = () => cfg && Number.isInteger(cfg.vast) && cfg.vast >= 0 && assetUrl("p:" + cfg.vast) ? cfg.vast : -1;
function personImg(o, name) {
  const pk = personKey(o, name); if (!pk) return "";
  const own = assetUrl(pk); if (own) return own;
  const pid = pk.slice(2), vs = vastSlot();
  if (vs >= 0 && cfg.vastFor === pid) return assetUrl("p:" + vs);
  const pool = poolSlots().filter(i => i !== vs);
  return pool.length ? assetUrl("p:" + pool[fnv(room.key + pid) % pool.length]) : "";
}
/* Iedereen die dit apparaat kent: wie een bericht stuurde, meespeelde of een profielfoto heeft. */
function knownPeople() {
  const out = new Map();
  const add = (o, name, t) => { const pk = personKey(o, name); if (!pk || !office(o) || office(o).rm) return; const x = out.get(pk.slice(2)); if (!x || t > x.t) out.set(pk.slice(2), { o, name, t }); };
  for (const m of msgs.values()) if (!isDeleted(m)) add(m.o, m.name, m.t);
  for (const d in scores) for (const p in scores[d]) { const s = scores[d][p]; add(String(s.o), s.name, s.t); }
  if (me.office && me.name) add(me.office, me.name, Date.now());
  return out;
}
/* De vaste avatar gaat altijd naar iemand zonder eigen foto. Alleen een beheerapparaat kiest wie,
   en zet dat in de ondertekende instellingen, zodat iedereen dezelfde persoon ziet. */
let vastAt = 0;
function ensureVast(force) {
  if (!admin || !room || !cfg) return;
  const vs = vastSlot(); if (vs < 0) return;
  if (!force && Date.now() - vastAt < 60e3) return;
  const people = knownPeople();
  const okNow = cfg.vastFor && people.has(cfg.vastFor) && !assetUrl("u:" + cfg.vastFor);
  if (okNow && !force) return;
  const cands = [...people.keys()].filter(pid => !assetUrl("u:" + pid) && (!force || pid !== cfg.vastFor));
  vastAt = Date.now();
  if (!cands.length) return cfg.vastFor && !okNow ? publishCfg({ vastFor: "" }) : undefined;
  return publishCfg({ vastFor: cands[Math.floor(Math.random() * cands.length)] });
}
const vastName = () => { const p = cfg && cfg.vastFor ? knownPeople().get(cfg.vastFor) : null; return p ? [p.name, oName(p.o)].filter(Boolean).join(" · ") : ""; };

