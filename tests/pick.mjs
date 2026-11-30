import fs from 'fs'; import crypto from 'crypto';
const html = fs.readFileSync(process.argv[2], 'utf8'), key = process.argv[3], d = process.argv[4];
const grab = n => html.match(new RegExp('const ' + n + ' = `\\n([\\s\\S]*?)\\n`'))[1].trim().split('\n').map(l => { const [id, fen, mv] = l.split('|'); return { id, fen, moves: mv.split(' ') }; });
const CH2 = grab('CHESS_M2'), CH3 = grab('CHESS_M3');
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const h = crypto.createHash('sha256').update('raampost3/schaak/' + key).digest();
const rng = mulberry32(((h[0] << 24) | (h[1] << 16) | (h[2] << 8) | h[3]) >>> 0);
const shuffle = n => { const a = Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const m2 = shuffle(CH2.length), m3 = shuffle(CH3.length);
const [y, m, dd] = d.split('-').map(Number), wd = new Date(y, m - 1, dd).getDay(), dn = Math.floor(Date.UTC(y, m - 1, dd) / 864e5);
const n = (wd === 5 || wd === 6 || wd === 0) ? 3 : 2, list = n === 3 ? CH3 : CH2, p = list[(n === 3 ? m3 : m2)[dn % list.length]];
console.log(JSON.stringify({ n, ...p }));
