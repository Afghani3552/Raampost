/* ---------- beheer: kantorenlijst en instellingen ---------- */
async function publishRoster(list) {
  const r = { k: "roster", v: (roster ? roster.v : 0) + 1, t: Date.now(), a: admin.key.pub, offices: list };
  r.sig = await signArr(admin.key.priv, rosterArr(r));
  await enqueueIn(() => handleRoster(r, Date.now()));
  persist(); render();
  queue(r);
}
async function publishCfg(patch) {
  const cur = cfg ? { title: cfg.title, pin: cfg.pin, daily: cfg.daily, clr: cfg.clr, vast: cfg.vast, vastFor: cfg.vastFor, egg: cfg.egg, eggStart: cfg.eggStart } : { title: "", pin: null, daily: true, clr: 0, vast: -1, vastFor: "", egg: true, eggStart: 3 };
  const next = { ...cur, ...patch };
  const c = { k: "cfg", v: (cfg ? cfg.v : 0) + 1, t: Date.now(), a: admin.key.pub, c: JSON.stringify(next) };
  c.sig = await signArr(admin.key.priv, cfgArr(c));
  await enqueueIn(() => handleCfg(c, Date.now()));
  persist(); render();
  queue(c);
}
const cloneOffices = () => JSON.parse(JSON.stringify(roster ? roster.offices : []));
async function addOffice(name) {
  if (activeOffices().length >= MAX_OFFICES) { alert("Er kunnen maximaal " + MAX_OFFICES + " kantoren in één gesprek."); return null; }
  const k = await genKey(); let id; do { id = b64u.to(rnd(6)); } while (office(id));
  admin.offices[id] = k.seed; saveAdmin(); officeKeys.set(id, k);
  const list = cloneOffices(); list.push({ id, n: name, keys: [{ p: k.pub, u: 0 }], rm: 0 });
  await publishRoster(list);
  return id;
}
async function renameOffice(id, name) { const list = cloneOffices(); const o = list.find(x => x.id === id); if (!o) return; o.n = name; await publishRoster(list); }
async function rotateOffice(id) {
  const k = await genKey(), now = Date.now();
  admin.offices[id] = k.seed; saveAdmin(); officeKeys.set(id, k);
  const list = cloneOffices(); const o = list.find(x => x.id === id); if (!o) return;
  o.keys = [{ p: k.pub, u: 0 }].concat(o.keys.map(x => ({ p: x.p, u: x.u || now }))).slice(0, 4);
  const idr = store.get(K("id"), null);
  if (idr && idr.o === id) store.set(K("id"), { o: id, k: k.seed });
  await publishRoster(list);
}
async function removeOffice(id) { const list = cloneOffices(); const o = list.find(x => x.id === id); if (!o) return; o.rm = Date.now(); delete admin.offices[id]; saveAdmin(); officeKeys.delete(id); await publishRoster(list); }

