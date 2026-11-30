/* ---------- binnenkomende berichten ---------- */
/* Alles wat binnenkomt gaat door één wachtrij, in de volgorde van de server. Zo kan een oudere
   kantorenlijst nooit een nieuwere overschrijven doordat de controle toevallig eerder klaar is. */
let inQ = Promise.resolve();
const enqueueIn = fn => (inQ = inQ.then(fn).catch(e => console.warn("Raampost:", e)));

async function handleRoster(r, evTime) {
  const v = Number(r.v);
  if (!Number.isInteger(v) || v < 1) return null;
  if (roster && v <= roster.v) {
    if (v === roster.v && evTime) rosterSeenAt = Math.max(rosterSeenAt, evTime);
    if (v < roster.v) maybeRebroadcast(true);
    return null;
  }
  if (typeof r.a !== "string" || await adminHash(r.a).catch(() => "") !== room.ah) return null;
  if (!Array.isArray(r.offices) || !(await verifyArr(r.a, rosterArr(r), r.sig))) return null;
  if (roster && v <= roster.v) return null;          // intussen al een nieuwere binnen
  setRoster({ k: "roster", v, t: r.t, a: r.a, offices: r.offices, sig: r.sig });
  if (evTime) rosterSeenAt = Math.max(rosterSeenAt, evTime);
  const p = pending; pending = [];
  for (const [o, t] of p) await processObj(o, t);
  return { changed: true, roster: true };
}
async function handleCfg(c, evTime) {
  const v = Number(c.v);
  if (!Number.isInteger(v) || v < 1 || typeof c.c !== "string" || c.c.length > 2000) return null;
  if (cfg && v <= cfg.v) { if (v === cfg.v && evTime) cfgSeenAt = Math.max(cfgSeenAt, evTime); return null; }
  if (typeof c.a !== "string" || await adminHash(c.a).catch(() => "") !== room.ah) return null;
  if (!(await verifyArr(c.a, cfgArr(c), c.sig))) return null;
  if (cfg && v <= cfg.v) return null;
  setCfg({ k: "cfg", v, t: Number(c.t) || 0, a: c.a, c: c.c, sig: c.sig });
  if (evTime) cfgSeenAt = Math.max(cfgSeenAt, evTime);
  return { changed: true, cfg: true };
}
async function verifyObj(o) {
  const arr = arrOf(o); if (!arr) return false;
  const t = Number(o.t); if (!Number.isFinite(t)) return false;
  if (o.by === "admin") return verifyArr(roster.a, arr, o.sig);
  if (o.by !== "o") return false;
  const off = office(o.o); if (!off) return false;
  if (off.rm && t > off.rm) return false;
  for (const k of off.keys) { if (k.u && t > k.u) continue; if (await verifyArr(k.p, arr, o.sig)) return true; }
  return false;
}
/* Een gereserveerde naam (Mustafa) telt alleen met een extra handtekening van de beheersleutel. */
async function nameOk(o) {
  if (!isReserved(o.name)) return true;
  if (o.by === "admin" || Number(o.t) < RESERVED_SINCE) return true;
  return typeof o.as === "string" && verifyArr(roster.a, arrOf(o), o.as);
}
async function processObj(o, evTime) {
  if (!o || typeof o !== "object") return null;
  if (o.k === "roster") return handleRoster(o, evTime);
  if (o.k === "cfg") return handleCfg(o, evTime);
  if (o.k === "need") return handleNeed(o, evTime);
  if (o.k === "asset") return handleAsset(o, evTime);
  if (o.k === "ach") return handleChunk(o);
  if (o.k === "hist" || o.k === "scores") {
    const l = o.k === "hist" ? o.l : o.l;
    if (!Array.isArray(l) || l.length > 80) return null;
    if (o.k === "hist" && typeof o.re === "string") answered.add(o.re);
    let any = null;
    for (const x of l) if (x && typeof x === "object" && x.k !== "hist" && x.k !== "scores" && x.k !== "need") {
      if (o.k === "scores" && x.k !== "score") continue;
      const r = await processObj(x, o.k === "scores" ? evTime : 0);
      if (r) any = { ...(any || {}), ...r, msg: undefined, changed: true };
    }
    return any;
  }
  if (!roster) { if (pending.length < 2000) pending.push([o, evTime]); return null; }
  if (!(await verifyObj(o))) return null;
  if ((o.k === "msg" || o.k === "score") && !(await nameOk(o))) return null;
  if (o.k === "score") {
    const key = o.d + "|" + o.p;
    if (evTime) feedSeen.set(key, Math.max(feedSeen.get(key) || 0, evTime));
    return ingestScore(o);
  }
  return ingest(o);
}
function ingest(o) {
  if (o.k === "msg") {
    const m = { id: clip(o.id, 40), o: String(o.o), name: clip(o.name, 24), text: clip(o.text, MAX_LEN), t: Number(o.t), st: "ok", by: o.by, sig: o.sig };
    if (o.as) m.as = o.as;
    if (!m.id || !m.text || m.text !== o.text || m.name !== o.name) return null;
    const ex = msgs.get(m.id);
    if (ex) {
      if (!ex.sig) { ex.by = m.by; ex.sig = m.sig; if (m.as) ex.as = m.as; }
      if (ex.st !== "ok") { ex.st = "ok"; return { changed: true }; }
      return null;
    }
    msgs.set(m.id, m);
    return { changed: true, msg: m };
  }
  if (o.k === "del") {
    const id = clip(o.id, 40), by = o.by === "admin" ? "admin" : String(o.o);
    if (!id || deleted.get(id) === by) return null;
    if (!deleted.has(id) || by === "admin") { deleted.set(id, by); delObjs.set(id, o); }
    return { changed: true };
  }
  if (o.k === "react") {
    const id = clip(o.id, 40), oid = String(o.o), t = Number(o.t);
    const r = reacts.get(id) || {};
    if (r[oid] && r[oid].t >= t) return null;
    r[oid] = { v: o.v === 1, t }; reacts.set(id, r);
    return { changed: true };
  }
  return null;
}
const isDeleted = m => { const by = deleted.get(m.id); return by === "admin" || (by && by === m.o) || (cfg && cfg.clr && m.t <= cfg.clr); };

async function handleEvent(data) {
  let ev; try { ev = JSON.parse(data); } catch (_) { return; }
  if (ev.event && ev.event !== "message") return;
  const secs = Number(ev.time) || 0;
  if (secs) sinceTs = Math.max(sinceTs, secs);
  const o = await unseal(ev.message);
  if (!o) return;
  const r = await processObj(o, secs * 1000);
  if (r) afterChange(r);
}
function afterChange(r) {
  if (r.msg && r.msg.o !== me.office && r.msg.t > connectedAt - 15000) notify();
  if (r.msg && r.msg.t > connectedAt - 15000 && Date.now() - r.msg.t < 120e3) maybeEgg(r.msg.text);
  if (r.asset || r.msg || r.cfg) setTimeout(() => ensureVast(false), 1500);
  if (r.score) persistScores();
  persist(); scheduleRender();
}

