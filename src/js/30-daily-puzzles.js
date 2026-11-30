/* ---------- daily challenge: puzzles ---------- */
const RE_DAY = /^\d{4}-\d{2}-\d{2}$/, RE_PID = /^[A-Za-z0-9_-]{8,24}$/;
const dayKey = (d = new Date()) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const dayParts = d => d.split("-").map(Number);
const dayOffset = (d, n) => { const [y, m, dd] = dayParts(d); return dayKey(new Date(y, m - 1, dd + n)); };
const dayNumber = d => { const [y, m, dd] = dayParts(d); return Math.floor(Date.UTC(y, m - 1, dd) / 864e5); };
const fmtDayLong = d => { const [y, m, dd] = dayParts(d); return new Date(y, m - 1, dd).toLocaleDateString("nl-NL", { weekday: "long", day: "numeric", month: "long" }); };
const fmtClock = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
const fmtPts = n => (Math.round(n * 10) / 10).toLocaleString("nl-NL", { maximumFractionDigits: 1 });
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
/* Schaakpuzzels uit de openbare Lichess-puzzeldatabase (CC0, database.lichess.org).
   Per regel: puzzel-id|FEN|zetten in UCI. De eerste zet is die van de tegenstander; daarna volgt de oplossing.
   Elke puzzel is vooraf gecontroleerd: legaal, echt mat in N, en de oplossingszetten zijn de enige winnende zetten. */
/*%%CHESSDATA%%*/
const parsePz = s => s.trim().split("\n").map(l => { const [id, fen, mv] = l.split("|"); return { id, fen, moves: mv.split(" ") }; });
let CH2 = null, CH3 = null, chessPerm = null;
async function chessOrder() {
  if (chessPerm && chessPerm.k === room.key) return chessPerm;
  CH2 = CH2 || parsePz(CHESS_M2); CH3 = CH3 || parsePz(CHESS_M3);
  const h = await sha("raampost3/schaak/" + room.key);
  const rng = mulberry32(((h[0] << 24) | (h[1] << 16) | (h[2] << 8) | h[3]) >>> 0);
  const shuffle = n => { const a = Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  chessPerm = { k: room.key, m2: shuffle(CH2.length), m3: shuffle(CH3.length) };
  return chessPerm;
}
/* Spelregister: nieuwe dagelijkse spellen komen hier. Elk spel heeft id, title en make(d). */
const GAMES = {
  schaak: {
    id: "schaak", title: "Schaakpuzzel",
    async make(d) {
      const order = await chessOrder();
      const [y, m, dd] = dayParts(d), wd = new Date(y, m - 1, dd).getDay();
      const n = (wd === 5 || wd === 6 || wd === 0) ? 3 : 2;
      const list = n === 3 ? CH3 : CH2, p = list[order["m" + n][dayNumber(d) % list.length]];
      return { n, fen: p.fen, moves: p.moves, lid: p.id };
    }
  },
  ramen: { id: "ramen", title: "Hond of kat?" }   /* oud spel: blijft bestaan zodat eerdere scores geldig blijven */
};
const GAME_ORDER = ["schaak"];
const puzzleCache = new Map();
async function dailyPuzzle(d) {
  if (puzzleCache.has(d)) return puzzleCache.get(d);
  const h = await sha("raampost3/puzzle/" + room.key + "/" + d);
  const game = GAMES[GAME_ORDER[dayNumber(d) % GAME_ORDER.length]];
  const p = { d, pz: b64u.to(h.slice(0, 9)), g: game.id, game, ...(await game.make(d)) };
  puzzleCache.set(d, p);
  return p;
}
const scoreFor = (ms, hints, fouten) => Math.max(10, 100 - Math.floor(Math.max(0, ms - 45000) / 5000) - 10 * hints - 20 * (fouten || 0));

