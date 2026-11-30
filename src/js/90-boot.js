/* ---------- create / boot ---------- */
function show(chat) {
  $("welcome").classList.toggle("hidden", chat);
  for (const id of ["top", "daily", "main", "cmp"]) $(id).classList.toggle("hidden", !chat);
}
function welcomeMsg(s) { show(false); if (s) $("welcomeText").textContent = s; }
$("startBtn").onclick = () => { $("nMine").value = ""; $("nOther").value = ""; $("nName").value = store.get("rp.name", ""); $("newDlg").showModal(); };
$("newX").onclick = () => $("newDlg").close();
$("newForm").addEventListener("submit", async e => {
  e.preventDefault();
  const mine = clip($("nMine").value, 28); if (!mine) { $("nMine").focus(); return; }
  const other = clip($("nOther").value, 28), myName = clip($("nName").value, 24);
  $("newGo").disabled = true;
  try { await createRoom(mine, other, myName); $("newDlg").close(); }
  catch (err) { alert("Het gesprek kon niet worden gemaakt: " + err.message); }
  $("newGo").disabled = false;
});
const rememberRoom = (rk, ah) => store.set("rp.last", { rk, ah });
async function createRoom(mineName, otherName, myName) {
  const rk = b64u.to(rnd(16));
  const adm = await genKey(), ah = await adminHash(adm.pub);
  const a = await genKey(), ida = b64u.to(rnd(6));
  const list = [{ id: ida, n: mineName, keys: [{ p: a.pub, u: 0 }], rm: 0 }], keys = { [ida]: a.seed };
  let idb = "";
  if (otherName) { const b = await genKey(); idb = b64u.to(rnd(6)); list.push({ id: idb, n: otherName, keys: [{ p: b.pub, u: 0 }], rm: 0 }); keys[idb] = b.seed; }
  const r = { k: "roster", v: 1, t: Date.now(), a: adm.pub, offices: list };
  r.sig = await signArr(adm.priv, rosterArr(r));
  const topic = await topicOf(rk);
  store.set("rp3.admin." + topic, { k: adm.seed, offices: keys, saved: false });
  store.set("rp3.id." + topic, { o: ida, k: a.seed });
  store.set("rp3.me." + topic, { office: ida, name: myName, seen: 1 });
  store.set("rp3.h." + topic, { msgs: [], del: [], rx: {}, roster: r });
  store.set("rp3.live." + topic, Date.now());          // nieuw gesprek: niets gemist, dus niets opvragen
  store.set("rp.name", myName);
  rememberRoom(rk, ah);
  await openRoom(rk, ah, []);
  queue(r);
  if (idb) openOfficeQr(idb, true); else if (canPortal()) openPortal(); else openManage();
}
/* Opent een gesprek. pairs = sleutels uit de link: [["<kantoor-id>", sleutel], ["admin", sleutel]]. */
async function openRoom(rk, ah, pairs) {
  const topic = await topicOf(rk);
  room = { key: rk, ah, topic, aes: await crypto.subtle.importKey("raw", await sha("raampost3/key/" + rk), "AES-GCM", false, ["encrypt", "decrypt"]) };
  for (const [mode, secret] of pairs) {
    try {
      const k = await loadKey(secret);
      if (mode === "admin") {
        if (await adminHash(k.pub) === ah) { const prev = store.get(K("admin"), {}) || {}; store.set(K("admin"), { k: k.seed, offices: prev.offices || {}, saved: !!prev.saved }); }
      } else {
        store.set(K("id"), { o: mode, k: k.seed });
        const m = store.get(K("me"), null);
        if (m && m.office !== mode && !store.get(K("admin"), null)) store.set(K("me"), { ...m, office: mode });
      }
    } catch (e) { console.warn("Raampost: sleutel uit de link ongeldig", e); }
  }
  const ar = store.get(K("admin"), null), idr = store.get(K("id"), null);
  if (ar) { try { const k = await loadKey(ar.k); if (await adminHash(k.pub) === ah) admin = { key: k, offices: {}, saved: !!ar.saved }; } catch (e) {} }
  if (admin) {
    for (const id in ar.offices || {}) { try { const k = await loadKey(ar.offices[id]); officeKeys.set(id, k); admin.offices[id] = k.seed; } catch (e) {} }
    saveAdmin();                 // zet sleutels uit de oude, lange vorm om naar de korte
  }
  if (idr && RE_OID.test(idr.o)) {
    try { const k = await loadKey(idr.k); officeKeys.set(idr.o, k); if (idr.k !== k.seed) store.set(K("id"), { o: idr.o, k: k.seed }); } catch (e) {}
  }
  if (!admin && !idr) { room = null; welcomeMsg("Deze link hoort bij een gesprek, maar mist de kantoorcode. Scan de QR-code van jouw kantoor opnieuw."); $("startBtn").textContent = "Start een eigen gesprek"; return; }
  rememberRoom(rk, ah);
  me = { office: "", name: store.get("rp.name", ""), seen: 0, ...store.get(K("me"), {}) };
  if (!admin) me.office = idr.o;
  else if (!me.office && idr) me.office = idr.o;
  if (!nameAllowed(me.name)) { me.name = ""; me.seen = 0; }   // gereserveerde naam zonder beheersleutel
  outbox = (store.get(K("out"), []) || []).filter(x => x && x.obj && typeof x.obj === "object").map(x => ({ ...x, next: 0 }));
  const queued = new Set(outbox.map(x => x.mid).filter(Boolean));
  const h = store.get(K("h"), null);
  if (h) {
    for (const m of h.msgs || []) if (m && m.id && m.text && m.o) {
      const st = queued.has(m.id) ? "pending" : (m.st === "pending" || m.st === "retry" || m.st === "limit") ? "failed" : (m.st || "ok");
      msgs.set(m.id, { ...m, st });
    }
    for (const d of h.del || []) if (Array.isArray(d)) deleted.set(d[0], d[1]);
    for (const d of h.dx || []) if (d && d.id) delObjs.set(d.id, d);
    if (h.rx) for (const id in h.rx) reacts.set(id, h.rx[id]);
    if (h.roster && h.roster.a) setRoster(h.roster);
    if (h.cfg && h.cfg.c) setCfg(h.cfg);
  }
  liveAtOpen = Number(store.get(K("live"), 0)) || 0;
  loadAssets();
  saveMe();
  scores = store.get(K("scores"), {}) || {};
  playerId = store.get(K("player"), "");
  if (!RE_PID.test(playerId)) { playerId = b64u.to(rnd(9)); store.set(K("player"), playerId); }
  gs = store.get(K("game"), null);
  /* V2: de sleutel hoort niet in de adresbalk te blijven staan. Alleen als deze browser niets blijvend
     kan opslaan (bijv. sommige privévensters) laten we hem staan, anders ben je na herladen alles kwijt. */
  keepKeyInUrl = !persisted(K(admin ? "admin" : "id"));
  if (keepKeyInUrl) setUrl(myLink()); else hideKeyFromUrl();
  show(true); autosize();
  render({ forceBottom: true });
  connect();
  if (!me.seen) openJoin();
}
function parseLink(raw) {
  const p = raw.split(".");
  if ((p[0] !== "3" && p[0] !== "4") || !RE_KEY.test(p[1] || "") || !RE_KEY.test(p[2] || "")) return null;
  if ((p.length - 3) % 2) return { bad: true };
  const pairs = [];
  for (let i = 3; i < p.length; i += 2) {
    const mode = p[i], secret = p[i + 1];
    if (!(mode === "admin" || RE_OID.test(mode)) || !RE_SECRET.test(secret)) return { bad: true };
    pairs.push([mode, secret]);
  }
  return { rk: p[1], ah: p[2], pairs };
}
/* Volledige link van het laatst geopende gesprek, uit de opslag van dit adres (voor het doorsturen). */
async function lastRoomLink() {
  const last = store.get("rp.last", null);
  if (!last || !RE_KEY.test(last.rk) || !RE_KEY.test(last.ah)) return "";
  const topic = await topicOf(last.rk), idr = store.get("rp3.id." + topic, null), ar = store.get("rp3.admin." + topic, null);
  let h = "4." + last.rk + "." + last.ah;
  if (idr && RE_OID.test(idr.o) && RE_SECRET.test(idr.k)) h += "." + idr.o + "." + idr.k;
  if (ar && RE_SECRET.test(ar.k)) h += ".admin." + ar.k;
  return h;
}
async function boot() {
  if (!window.crypto || !crypto.subtle) { welcomeMsg("Open deze pagina via https om versleuteld te kunnen chatten."); $("startBtn").disabled = true; return; }
  if (DEMO) { seedDemo().catch(e => welcomeMsg("De voorbeeldweergave kon niet starten: " + e.message)); return; }
  let raw = ""; try { raw = decodeURIComponent(location.hash.slice(1)); } catch (e) {}
  /* V1: staat de app inmiddels op een eigen adres, stuur dan door en neem de sleutels mee. */
  if (CANONICAL_URL && /^https?:$/.test(location.protocol) && !baseUrl().startsWith(CANONICAL_URL)) {
    const fwd = raw || await lastRoomLink();
    location.replace(CANONICAL_URL + (fwd ? "#" + fwd : ""));
    return;
  }
  if (!raw) {
    const last = store.get("rp.last", null);
    if (last && RE_KEY.test(last.rk) && RE_KEY.test(last.ah) && (await lastRoomLink()).split(".").length > 3) return openRoom(last.rk, last.ah, []);
    show(false); return;
  }
  const L = parseLink(raw);
  if (!L) { welcomeMsg("Deze link is ongeldig of hoort bij een oude versie van Raampost."); return; }
  if (L.bad) { welcomeMsg("Deze QR-code of link is niet compleet. Scan hem opnieuw."); return; }
  return openRoom(L.rk, L.ah, L.pairs);
}
/* Testhaak: alleen actief als de testomgeving vóór het laden window.__RP_TEST__ heeft gezet. */
if (window.__RP_TEST__ && typeof window.__RP_TEST__ === "object") window.__RP_TEST__.api = {
  get room() { return room; }, get me() { return me; }, get roster() { return roster; }, get cfg() { return cfg; },
  get outbox() { return outbox; }, get admin() { return !!admin; }, msgs, P256, loadKey, genKey, signArr, arrOf, post, parseLink, canPortal,
  assetUrl, personImg, assetN: k => (assets.get(k) || {}).n, knownPeople: () => [...knownPeople().keys()]
};
if (!DEMO) addEventListener("hashchange", () => location.reload());
boot().catch(e => { console.warn(e); welcomeMsg("Raampost kon niet starten: " + (e && e.message || e)); });
