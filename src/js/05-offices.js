/* ---------- offices ---------- */
const offices = () => roster ? roster.offices : [];
const office = id => offices().find(o => o.id === id);
const activeOffices = () => offices().filter(o => !o.rm);
const oName = id => { const o = office(id); return o ? o.n : (id && id === me.office ? "Jouw kantoor" : "Onbekend kantoor"); };
const others = () => activeOffices().filter(o => o.id !== me.office).map(o => o.id);
function joinNames(ids) { const n = ids.map(oName); return n.length <= 1 ? (n[0] || "") : n.slice(0, -1).join(", ") + " en " + n[n.length - 1]; }
function activeKeyOf(id) { const o = office(id); return o && !o.rm ? (o.keys.find(k => !k.u) || null) : null; }
function sanitizeRoster(r) {
  return {
    v: Number(r.v), t: Number(r.t) || 0, a: r.a,
    offices: (Array.isArray(r.offices) ? r.offices : []).filter(o => o && RE_OID.test(String(o.id))).slice(0, MAX_OFFICES * 2).map(o => ({
      id: String(o.id), n: clip(o.n, 28) || "Kantoor", rm: Number(o.rm) || 0,
      keys: (Array.isArray(o.keys) ? o.keys : []).filter(k => k && typeof k.p === "string").slice(0, 4).map(k => ({ p: k.p, u: Number(k.u) || 0 }))
    }))
  };
}
function setRoster(raw) { rosterRaw = raw; roster = sanitizeRoster(raw); if (admin && !office(me.office) && activeOffices()[0]) { me.office = activeOffices()[0].id; saveMe(); } }

/* gespreksinstellingen: alleen geldig met een handtekening van de beheersleutel */
function sanitizeCfg(raw) {
  let c = {}; try { c = JSON.parse(raw.c) || {}; } catch (e) {}
  const pin = c.pin && typeof c.pin === "object" ? { text: clip(c.pin.text, 280), t: Number(c.pin.t) || 0 } : null;
  const vast = Number.isInteger(c.vast) && c.vast >= 0 && c.vast < 12 ? c.vast : -1;
  const vastFor = typeof c.vastFor === "string" && /^[A-Za-z0-9_-]{4,12}:[a-z]{1,24}$/.test(c.vastFor) ? c.vastFor : "";
  return { v: Number(raw.v), title: clip(c.title, 40), pin: pin && pin.text ? pin : null, daily: c.daily !== false, clr: Number(c.clr) || 0, vast, vastFor, egg: c.egg !== false,
    eggStart: Number.isInteger(c.eggStart) && c.eggStart >= 0 && c.eggStart <= 25 ? c.eggStart : 3 };
}
function setCfg(raw) { cfgRaw = raw; cfg = sanitizeCfg(raw); }
const dailyOn = () => !cfg || cfg.daily;

function signer() {
  const k = officeKeys.get(me.office);
  const ak = activeKeyOf(me.office);
  if (k && (!roster || (ak && ak.p === k.pub))) return { priv: k.priv, by: "o" };
  if (admin && me.office) return { priv: admin.key.priv, by: "admin" };
  return null;
}
function idProblem() {
  if (!me.office) return admin ? "Kies in Gegevens bij welk kantoor je zit." : "Scan de QR-code van jouw kantoor om mee te chatten.";
  if (!roster) return "";
  const o = office(me.office);
  if (!o) return admin ? "" : "Jouw kantoor hoort (nog) niet bij dit gesprek.";
  if (o.rm) return "Jouw kantoor is uit dit gesprek gehaald.";
  if (!signer()) return "De QR-code van jouw kantoor is vernieuwd. Scan de nieuwe code om weer te kunnen chatten.";
  return "";
}
/* Het beheerportaal: alleen met de beheersleutel op dit apparaat én de naam Mustafa. */
const canPortal = () => !!admin && isReserved(me.name);
/* Een gereserveerde naam mag alleen een apparaat met de beheersleutel gebruiken. */
const nameAllowed = name => !isReserved(name) || !!admin;
const saveMe = () => room && store.set(K("me"), me);
const saveAdmin = () => room && admin && store.set(K("admin"), { k: admin.key.seed, offices: admin.offices, saved: !!admin.saved });

