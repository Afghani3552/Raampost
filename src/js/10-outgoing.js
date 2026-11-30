/* ---------- versturen ---------- */
let limitUntil = 0;              // daglimiet van de server bereikt: tot dit moment niets proberen
const limited = () => Date.now() < limitUntil;
async function post(obj) {
  if (limited()) { const e = new Error("limit"); e.limit = true; throw e; }
  const body = await seal(obj);
  if (body.length > POST_MAX) { const e = new Error("too big"); e.fatal = true; throw e; }
  let r;
  try { r = await fetch(SERVER + "/" + room.topic, { method: "POST", body }); }
  catch (err) { const e = new Error("network"); e.net = true; throw e; }
  if (r.status === 429) { limitUntil = Date.now() + 15 * 60e3; updateHint(); const e = new Error("limit"); e.limit = true; throw e; }
  if (r.status === 413 || r.status === 400) { const e = new Error("http " + r.status); e.fatal = true; throw e; }
  if (!r.ok) throw new Error("http " + r.status);
}
/* Verdeelt een lijst objecten over zo min mogelijk berichten die onder de serverlimiet blijven. */
function chunks(list, wrap, max = 40) {
  const out = []; let cur = [];
  const size = l => 4 + Math.ceil((te.encode(JSON.stringify(wrap(l))).length + 28) / 3) * 4;   // "rp3." + base64(iv + json + tag)
  for (const x of list) {
    if (cur.length && (size(cur.concat([x])) > POST_MAX - 200 || cur.length >= max)) { out.push(cur); cur = []; }
    cur.push(x);
  }
  if (cur.length) out.push(cur);
  return out.filter(c => size(c) <= POST_MAX);
}
async function signObj(obj) {
  const s = signer(); if (!s) { const e = new Error("noid"); e.noid = true; throw e; }
  obj.by = s.by; obj.sig = await signArr(s.priv, arrOf(obj));
  /* de gereserveerde naam krijgt een tweede handtekening van de beheersleutel */
  if ((obj.k === "msg" || obj.k === "score") && isReserved(obj.name)) {
    if (!admin) { const e = new Error("noid"); e.noid = true; throw e; }
    if (obj.by !== "admin") obj.as = await signArr(admin.key.priv, arrOf(obj));
  }
  return obj;
}

/* ---------- wachtrij ---------- */
let flushing = false, flushTimer = 0;
function queue(obj, mid) {
  outbox.push({ id: newId(), obj, mid: mid || "", tries: 0, next: 0, t: Date.now() });
  saveOutbox(); flushOutbox();
}
const backoff = n => Math.min(5 * 60e3, 2000 * Math.pow(2, n)) + Math.random() * 1000;
function markMsg(mid, st) { const m = mid && msgs.get(mid); if (m && m.st !== "ok") { m.st = st; persist(); scheduleRender(); } }
function scheduleFlush(ms) { clearTimeout(flushTimer); flushTimer = setTimeout(flushOutbox, Math.max(500, ms)); }
async function flushOutbox() {
  if (flushing || !room || !outbox.length) return;
  if (!navigator.onLine) return;
  if (limited()) { scheduleFlush(limitUntil - Date.now() + 1000); return; }
  flushing = true;
  try {
    while (outbox.length && room) {
      const it = outbox[0];
      if (Date.now() < it.next) { scheduleFlush(it.next - Date.now()); break; }
      try {
        await post(it.obj);
        outbox.shift(); saveOutbox();
        markMsg(it.mid, "sent");
        if (it.obj.k === "score") feedSeen.set(it.obj.d + "|" + it.obj.p, Date.now());
        if (it.obj.k === "roster") rosterSeenAt = Date.now();
        if (it.obj.k === "cfg") cfgSeenAt = Date.now();
      } catch (e) {
        if (e.fatal || Date.now() - it.t > 3 * 864e5) { outbox.shift(); saveOutbox(); markMsg(it.mid, "failed"); continue; }
        if (e.limit) { markMsg(it.mid, "limit"); for (const x of outbox) if (x.mid) markMsg(x.mid, "limit"); scheduleFlush(limitUntil - Date.now() + 1000); break; }
        it.tries++; it.next = Date.now() + backoff(it.tries); saveOutbox();
        markMsg(it.mid, "retry");
        scheduleFlush(it.next - Date.now());
        break;
      }
    }
  } finally { flushing = false; }
}
setInterval(() => { if (outbox.length) flushOutbox(); }, 30e3);
function retryNow(mid) {
  const it = outbox.find(x => x.mid === mid);
  if (it) { it.next = 0; limitUntil = 0; markMsg(mid, "pending"); flushOutbox(); return; }
  const m = msgs.get(mid); if (m) deliver(m);
}

/* ---------- chat ---------- */
function sendText(text) {
  text = clip(text, MAX_LEN);
  if (!text) return false;
  maybeEgg(text);
  const prob = idProblem();
  if (prob) { flashHint(prob); return false; }
  if (!nameAllowed(me.name)) { flashHint("De naam " + me.name + " is gereserveerd. Kies in Gegevens een andere naam."); return false; }
  const m = { id: newId(), o: me.office, name: me.name, text, t: Date.now(), st: "pending" };
  msgs.set(m.id, m);
  persist(); render({ forceBottom: true });
  deliver(m);
  return true;
}
async function deliver(m) {
  m.st = "pending"; scheduleRender();
  try {
    const obj = await signObj({ k: "msg", id: m.id, o: m.o, name: m.name, text: m.text, t: m.t });
    m.by = obj.by; m.sig = obj.sig; if (obj.as) m.as = obj.as;
    queue(obj, m.id);
  } catch (e) { m.st = "failed"; if (e.noid) flashHint(idProblem() || "Je kunt nu niet versturen."); }
  persist(); scheduleRender();
}
async function sendControl(obj) {
  try { queue(await signObj(obj)); }
  catch (e) { flashHint(e.noid ? (idProblem() || "Je kunt nu niet versturen.") : "Kon de wijziging niet versturen."); }
}
const liked = (id, oid) => { const r = reacts.get(id); return !!(r && r[oid] && r[oid].v); };
function toggleLike(m, force) {
  const prob = idProblem(); if (prob) { flashHint(prob); return; }
  const v = force != null ? force : !liked(m.id, me.office);
  const t = Date.now();
  const r = reacts.get(m.id) || {}; r[me.office] = { v, t }; reacts.set(m.id, r);
  persist(); render();
  if (v) popHeart(m.id);
  sendControl({ k: "react", id: m.id, o: me.office, v: v ? 1 : 0, t });
}
async function removeMsg(m, asAdmin) {
  deleted.set(m.id, asAdmin ? "admin" : m.o); persist(); render();
  if (asAdmin) {
    const obj = { k: "del", id: m.id, o: m.o, t: Date.now(), by: "admin" };
    obj.sig = await signArr(admin.key.priv, arrOf(obj));
    delObjs.set(m.id, obj); queue(obj);
  } else {
    const obj = { k: "del", id: m.id, o: m.o, t: Date.now() };
    try { await signObj(obj); delObjs.set(m.id, obj); queue(obj); }
    catch (e) { flashHint(idProblem() || "Je kunt nu niet versturen."); }
  }
}

/* ---------- kantorenlijst en instellingen opnieuw rondsturen ---------- */
/* De server vergeet alles na 12 uur. Wie de ondertekende lijst heeft, zet hem terug als hij
   langer dan 6 uur niet langs kwam. Elk apparaat wacht een willekeurig moment, en wie hem dan
   al ziet langskomen, hoeft niets meer te doen. */
function maybeRebroadcast(force) {
  if (!room || connStatus !== "online" || limited()) return;
  const now = Date.now();
  if (now - lastRebroadcast < 10 * 60e3) return;
  const doRoster = rosterRaw && (force || now - rosterSeenAt > 6 * 3600e3);
  const doCfg = cfgRaw && now - cfgSeenAt > 6 * 3600e3;
  if (!doRoster && !doCfg) return;
  lastRebroadcast = now;
  if (doRoster) post(rosterRaw).then(() => { rosterSeenAt = Date.now(); }).catch(() => {});
  if (doCfg) post(cfgRaw).then(() => { cfgSeenAt = Date.now(); }).catch(() => {});
}

/* ---------- gemiste berichten doorgeven tussen apparaten ---------- */
/* Een apparaat dat langer dan ~12 uur weg was (of nieuw is), vraagt of iemand die online is de
   gemiste berichten wil doorgeven. Het antwoord bestaat uit de originele, ondertekende berichten:
   wie ze doorgeeft, kan ze dus niet veranderen. Eén apparaat antwoordt; de rest ziet dat en zwijgt. */
let lastNeedAt = 0;
const myNeeds = new Set(), answered = new Set(), respondLog = [];
function needCheck() {
  if (!room || DEMO || connStatus !== "online" || limited()) return;
  const now = Date.now();
  if (now - lastNeedAt < 10 * 60e3) return;
  const gap = !liveAtOpen || now - liveAtOpen > CACHE_MS - 30 * 60e3;
  if (roster && !gap && !incompleteAssets().length) return;
  lastNeedAt = now;
  const id = newId(); myNeeds.add(id);
  const since = liveAtOpen ? liveAtOpen - 10 * 60e3 : 0;
  /* welke afbeeldingen dit apparaat al heeft (sleutel@versie), zodat anderen alleen het ontbrekende sturen */
  const ha = [...assets.values()].filter(a => a.d || a.n === 0).sort((x, y) => y.v - x.v).slice(0, 80).map(a => a.key + "@" + a.v);
  post({ k: "need", id, since, rv: roster ? roster.v : 0, cv: cfg ? cfg.v : 0, ha, t: now }).catch(() => {});
}
function handleNeed(o, evTime) {
  if (typeof o.id !== "string" || myNeeds.has(o.id) || answered.has(o.id)) return null;
  if (!evTime || Date.now() - evTime > 3 * 60e3) return null;          // oud verzoek uit de geschiedenis
  const now = Date.now();
  while (respondLog.length && now - respondLog[0] > 3600e3) respondLog.shift();
  if (respondLog.length >= 6) return null;
  const since = Number(o.since) || 0, rv = Number(o.rv) || 0, cv = Number(o.cv) || 0;
  const offer = () => {
    const l = [];
    if (rosterRaw && roster && roster.v > rv) l.push(rosterRaw);
    if (cfgRaw && cfg && cfg.v > cv) l.push(cfgRaw);
    const list = [...msgs.values()].filter(m => m.sig && m.st === "ok" && m.t > since && !isDeleted(m)).sort(byTime).slice(-60);
    for (const m of list) { const x = { k: "msg", id: m.id, o: m.o, name: m.name, text: m.text, t: m.t, by: m.by, sig: m.sig }; if (m.as) x.as = m.as; l.push(x); }
    for (const d of delObjs.values()) if (d.t > since) l.push(d);
    return l;
  };
  const have = new Map();
  for (const x of Array.isArray(o.ha) ? o.ha.slice(0, 100) : []) if (typeof x === "string") { const i = x.lastIndexOf("@"); have.set(x.slice(0, i), Number(x.slice(i + 1)) || 0); }
  const prio = k => k.startsWith("o:") ? 0 : k.startsWith("p:") ? 1 : k.startsWith("u:") ? 2 : 3;
  const missingAssets = () => [...assets.values()].filter(a => (a.d || a.n === 0) && !((have.get(a.key) || 0) >= a.v)).sort((x, y) => prio(x.key) - prio(y.key));
  if (!offer().length && !missingAssets().length) return null;
  const delay = (admin ? 300 : 900) + Math.random() * 3000;
  setTimeout(async () => {
    if (answered.has(o.id) || !room || limited()) return;
    answered.add(o.id); respondLog.push(Date.now());
    try {
      for (const c of chunks(offer(), l => ({ k: "hist", re: o.id, l })).slice(0, 5)) await post({ k: "hist", re: o.id, l: c });
      let budget = 16;
      for (const a of missingAssets()) { if (budget <= 0) break; budget -= await repostAsset(a, budget); }
    } catch (e) {}
  }, delay);
  return null;
}

