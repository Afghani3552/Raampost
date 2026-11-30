/* ---------- daily challenge: results store + sync ---------- */
let scores = {};                 // date -> {playerId: signed score object}
const feedSeen = new Map();      // "date|player" -> last time seen on the server (ms)
let playerId = "", gs = null, lastScoreCast = 0;
let scoreTimer = 0;
function persistScores() {
  clearTimeout(scoreTimer);
  scoreTimer = setTimeout(() => {
    if (!room) return;
    const min = dayOffset(dayKey(), -7);
    for (const d of Object.keys(scores)) if (d < min) delete scores[d];
    store.set(K("scores"), scores);
  }, 150);
}
const saveGame = () => room && store.set(K("game"), gs);
async function ingestScore(o) {
  const today = dayKey();
  if (!RE_DAY.test(String(o.d)) || o.d < dayOffset(today, -7) || o.d > dayOffset(today, 1)) return null;
  if (!GAMES[o.g] || !RE_PID.test(String(o.p)) || typeof o.name !== "string") return null;
  const s = o.s, ms = o.ms, h = o.h, t = o.t;
  if (!Number.isInteger(s) || s < 0 || s > 100 || !Number.isFinite(ms) || ms < 0 || ms > 864e5 || !Number.isInteger(h) || h < 0 || h > 3 || !Number.isFinite(t)) return null;
  if (o.st !== "solved" && o.st !== "gaveup") return null;
  if (o.pz !== (await dailyPuzzle(o.d)).pz) return null;
  const day = scores[o.d] || (scores[o.d] = {});
  const ex = day[o.p];
  if (ex && (ex.t < t || (ex.t === t && ex.sig <= o.sig))) return null;   // first official attempt wins
  day[o.p] = o;
  return { changed: true, score: o };
}
async function rebroadcastScores() {
  if (!room || !roster || connStatus !== "online" || limited() || !dailyOn()) return;
  const now = Date.now(), day = scores[dayKey()];
  if (!day || now - lastScoreCast < 4 * 60e3) return;
  const missing = Object.values(day).filter(o => { const s = feedSeen.get(o.d + "|" + o.p); return !s || now - s > 9 * 3600e3; });
  if (!missing.length) return;
  lastScoreCast = now;
  for (const chunk of chunks(missing.slice(0, 64), l => ({ k: "scores", l }), 10)) {
    try { await post({ k: "scores", l: chunk }); chunk.forEach(o => feedSeen.set(o.d + "|" + o.p, Date.now())); }
    catch (e) { lastScoreCast = 0; break; }
  }
}
setInterval(rebroadcastScores, 20 * 60e3);

function standings(d) {
  const day = scores[d] || {};
  const players = Object.values(day).map(o => ({ p: o.p, name: clip(o.name, 24), o: String(o.o), s: o.s, ms: o.ms, h: o.h, st: o.st, t: o.t }))
    .sort((a, b) => (b.s - a.s) || (a.ms - b.ms) || (a.t - b.t));
  let prev = null;
  players.forEach((x, i) => { x.rank = prev && prev.s === x.s && prev.ms === x.ms ? prev.rank : i + 1; prev = x; });
  const by = {};
  for (const x of players) (by[x.o] = by[x.o] || []).push(x);
  const offs = Object.entries(by).map(([o, l]) => { const top = l.slice(0, 3); return { o, n: l.length, avg: top.reduce((s, x) => s + x.s, 0) / top.length, best: l[0].s }; })
    .sort((a, b) => (b.avg - a.avg) || (b.best - a.best) || (b.n - a.n));
  prev = null;
  offs.forEach((x, i) => { x.rank = prev && Math.abs(prev.avg - x.avg) < 1e-9 && prev.best === x.best ? prev.rank : i + 1; prev = x; });
  return { players, offs };
}
const myScore = d => (scores[d] || {})[playerId] || null;
const playedToday = () => { const d = dayKey(); return !!myScore(d) || !!(gs && gs.d === d && gs.status === "done"); };
const playingToday = () => !!(gs && gs.d === dayKey() && gs.status === "playing");

