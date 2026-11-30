/* ---------- opslag op dit apparaat ---------- */
let persistTimer = 0;
const byTime = (x, y) => (x.t - y.t) || (x.id < y.id ? -1 : 1);
function persist() {
  clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    if (!room) return;
    const list = [...msgs.values()].sort(byTime).slice(-HIST_MAX);
    const keep = new Set(list.map(m => m.id));
    const rx = {}; for (const [id, v] of reacts) if (keep.has(id)) rx[id] = v;
    const dx = [...delObjs.values()].filter(o => keep.has(o.id)).slice(-200);
    store.set(K("h"), { msgs: list, del: [...deleted].slice(-HIST_MAX), dx, rx, roster: rosterRaw, cfg: cfgRaw });
  }, 150);
}

/* Wachtrij met nog te versturen berichten. Blijft bewaard, zodat niets verloren gaat bij een
   herlaadbeurt, een wegvallende verbinding of een bereikte daglimiet. */
let outbox = [];                 // [{id, obj, mid, tries, next, t}]
const saveOutbox = () => room && store.set(K("out"), outbox);

/* Wanneer was dit apparaat voor het laatst verbonden? Nodig om te weten of er berichten gemist
   kunnen zijn die al van de server verdwenen zijn (na 12 uur). */
let lastLive = 0, liveAtOpen = 0;
function touchLive() { const now = Date.now(); if (now - lastLive > 60e3) { lastLive = now; if (room) store.set(K("live"), now); } }

