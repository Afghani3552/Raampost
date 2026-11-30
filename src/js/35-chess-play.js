/* ---------- de puzzel van vandaag ---------- */
let gBoard = null, gCh = null, gBusy = false;
function startGame() {
  if (playedToday() || idProblem()) return showView(playedToday() ? "result" : "start");
  gs = { d: gPuzzle.d, pz: gPuzzle.pz, g: gPuzzle.g, ply: 0, ms: 0, hints: 0, fouten: 0, hint: null, status: "playing", started: Date.now(), res: null, shared: false, intro: false };
  gPaused = false; saveGame(); showView("play"); renderDaily();
}
function setMsg(t, cls) { const m = $("gMsg"); if (m) { m.className = "gmsg" + (cls ? " " + cls : ""); m.textContent = t; } }
function viewPlay() {
  gTitle("Schaakpuzzel", false);
  const b = gBody(); b.replaceChildren();
  const pz = gPuzzle;
  gCh = makeChess(pz.fen, pz.moves, 1 + gs.ply);
  const player = makeChess(pz.fen, pz.moves, 1).turn();
  while (gs.status === "playing" && gCh.turn() !== player && 1 + gs.ply < pz.moves.length) { gCh.move(uci(pz.moves[1 + gs.ply])); gs.ply++; saveGame(); }
  const bar = el("div", "gbar");
  const clock = el("div", "gclock"); const ct = el("span", null, fmtClock(gs.ms)); ct.id = "gClock"; clock.append(icon(I_CLOCK), ct);
  const acts = el("div", "gacts");
  const qb = el("button", "mini", "Uitleg"); qb.type = "button"; qb.title = "Uitleg (de tijd stopt)"; qb.onclick = () => { helpFrom = "play"; gPaused = true; saveGame(); showView("help"); };
  const hb = el("button", "mini", "Hint −10"); hb.type = "button"; hb.id = "gHint"; hb.onclick = giveHint;
  const gb = el("button", "mini", "Opgeven"); gb.type = "button"; gb.onclick = () => { if (confirm("Opgeven? Je krijgt 0 punten voor vandaag en kunt niet opnieuw spelen.")) finish(false); };
  acts.append(qb, hb, gb); bar.append(clock, acts); b.append(bar);
  const info = el("div", "ginfo");
  const turn = el("span", "turn"); turn.append(el("i", "c" + player), document.createTextNode("Jij speelt met " + sideLabel(player)));
  const prog = el("span", "mate"); prog.id = "gProg";
  info.append(turn, prog); b.append(info);
  gBoard = buildBoard({ ch: gCh, orient: player, player, interactive: true, locked: () => gBusy || gPaused || !gs || gs.status !== "playing", onMove: playerMove });
  gBoard.el.id = "gBoard";
  const wrap = el("div", "cwrap"); wrap.append(gBoard.el);
  const pzv = el("div", "gpause" + (gPaused ? "" : " hidden")); pzv.id = "gPause";
  pzv.append(el("b", null, "Gepauzeerd"), el("span", null, "De tijd staat stil. Ga verder als je klaar bent om te puzzelen."));
  const resume = el("button", "bp", "Verder"); resume.type = "button"; resume.onclick = () => { gPaused = false; $("gPause").classList.add("hidden"); startTimer(); };
  pzv.append(resume); wrap.append(pzv);
  const msg = el("p", "gmsg"); msg.id = "gMsg";
  b.append(wrap, msg);
  const lastPly = gs.ply === 0 ? pz.moves[0] : pz.moves[gs.ply];
  gBoard.setLast(uci(lastPly));
  if (gs.hint && gs.hint.ply === gs.ply) { const e = uci(pz.moves[1 + gs.ply]); gBoard.setHint(gs.hint.stage === 1 ? [e.from] : [e.from, e.to]); }
  if (!gs.intro && !gPaused) { gs.intro = true; saveGame(); gBoard.render(uci(pz.moves[0])); } else gBoard.render();
  updatePlayBar();
  setMsg(gs.ply === 0 ? "De tegenstander zette net (geel). Jij bent aan zet." : "Jij bent aan zet.");
  if (!gPaused) startTimer();
}
function updatePlayBar() {
  const n = gPuzzle.n, my = Math.floor(gs.ply / 2) + 1;
  $("gProg").textContent = "Mat in " + n + " · zet " + Math.min(my, n) + " van " + n;
  const stage = gs.hint && gs.hint.ply === gs.ply ? gs.hint.stage : 0;
  $("gHint").disabled = gs.hints >= 3 || stage >= 2;
  $("gHint").textContent = gs.hints >= 3 ? "Geen hints" : stage === 1 ? "Nog een hint −10" : "Hint −10";
}
function playerMove(from, to) {
  const pz = gPuzzle, exp = pz.moves[1 + gs.ply], e = uci(exp);
  const lg = gCh.moves({ square: from, verbose: true }).find(m => m.to === to); if (!lg) return;
  const promotion = lg.promotion ? (e.from === from && e.to === to && e.promotion ? e.promotion : "q") : undefined;
  const mv = gCh.move({ from, to, promotion });
  const mate = gCh.isCheckmate();
  if (mv.lan === exp || mate) {
    gs.ply++; gs.hint = null; gBoard.setHint([]); gBoard.setLast(mv); gBoard.render(mv);
    if (mate) { setMsg("Schaakmat! 🎉", "ok"); saveGame(); return finish(true); }
    setMsg("Goed zo! De tegenstander denkt na…", "ok"); gBusy = true; saveGame(); updatePlayBar();
    setTimeout(() => {
      if (!gs || gs.status !== "playing") return;
      const om = gCh.move(uci(pz.moves[1 + gs.ply])); gs.ply++;
      gBoard.setLast(om); gBoard.render(om); gBusy = false; saveGame(); updatePlayBar();
      setMsg("Jij bent aan zet. Nog " + (gPuzzle.n - Math.floor(gs.ply / 2)) + (gPuzzle.n - Math.floor(gs.ply / 2) === 1 ? " zet" : " zetten") + " tot mat.");
    }, 700);
  } else {
    gs.fouten++; saveGame(); gBusy = true;
    gBoard.setWrong(to); gBoard.render(mv);
    setMsg("Dat is niet de goede zet (−20 punten). Probeer het nog eens." + (gs.fouten >= 2 && gs.hints < 3 ? " Een hint kan helpen." : ""), "err");
    setTimeout(() => {
      gCh.undo(); gBoard.setWrong(null);
      gBoard.setLast(uci(gs.ply === 0 ? gPuzzle.moves[0] : gPuzzle.moves[gs.ply]));
      gBoard.render(); gBusy = false;
    }, 850);
  }
}
function giveHint() {
  if (!gs || gs.status !== "playing" || gPaused || gBusy || gs.hints >= 3) return;
  const e = uci(gPuzzle.moves[1 + gs.ply]);
  if (!gs.hint || gs.hint.ply !== gs.ply) gs.hint = { ply: gs.ply, stage: 1 };
  else if (gs.hint.stage === 1) gs.hint.stage = 2;
  else return;
  gs.hints++;
  gBoard.setHint(gs.hint.stage === 1 ? [e.from] : [e.from, e.to]); gBoard.clearSel(); gBoard.render();
  setMsg(gs.hint.stage === 1 ? "Hint: zet het groen gekleurde stuk." : "Hint: zet het stuk naar het andere groene vakje.");
  updatePlayBar(); saveGame();
}
function startTimer() {
  stopTimer(); gLast = performance.now();
  gTick = setInterval(() => {
    const now = performance.now();
    if (!gs || gs.status !== "playing" || gPaused || document.hidden || !$("gameDlg").open || gView !== "play") { gLast = now; return; }
    gs.ms += now - gLast; gLast = now;
    const c = $("gClock"); if (c) c.textContent = fmtClock(gs.ms);
    if (now - gSaveAt > 2000) { gSaveAt = now; saveGame(); }
  }, 200);
}
function stopTimer() { clearInterval(gTick); gTick = 0; }
document.addEventListener("visibilitychange", () => {
  if (document.hidden && gs && gs.status === "playing" && gView === "play" && $("gameDlg").open) { gPaused = true; saveGame(); const p = $("gPause"); if (p) p.classList.remove("hidden"); }
});
async function finish(solved) {
  if (!gs || gs.status !== "playing") return;
  stopTimer();
  const ms = Math.round(gs.ms);
  gs.status = "done";
  gs.res = solved ? { s: scoreFor(ms, gs.hints, gs.fouten), ms, h: gs.hints, st: "solved", f: gs.fouten } : { s: 0, ms, h: gs.hints, st: "gaveup", f: gs.fouten };
  saveGame();
  const o = { k: "score", g: gs.g, d: gs.d, pz: gs.pz, p: playerId, name: me.name, o: me.office, s: gs.res.s, ms, h: gs.res.h, st: gs.res.st, t: Date.now() };
  try {
    await signObj(o);
    const day = scores[o.d] || (scores[o.d] = {});
    if (!day[playerId]) day[playerId] = o;
    persistScores();
    queue(o);
  } catch (e) { flashHint(idProblem() || "Je resultaat kon niet worden ondertekend."); }
  renderDaily();
  setTimeout(() => showView("result"), solved ? 1300 : 600);
}
function myResult() {
  const d = dayKey(), s = myScore(d), loc = gs && gs.d === d && gs.res ? gs.res : null;
  if (s) return { s: s.s, ms: s.ms, h: s.h, st: s.st, f: loc ? loc.f : undefined };
  return loc;
}
function shareText(r, rank, n) {
  const who = (me.name || "Iemand") + " van " + oName(me.office);
  if (r.st === "gaveup") return "♟️ " + who + " waagde zich aan de schaakpuzzel van vandaag, maar het mat bleef uit.";
  return "♟️ " + who + " loste de schaakpuzzel (mat in " + gPuzzle.n + ") op in " + fmtClock(r.ms) + " en scoort " + r.s + " punten!" + (rank && n > 1 ? " (#" + rank + " van " + n + ")" : "");
}
function viewResult() {
  gTitle("Dagelijkse uitdaging", false);
  const r = myResult(); if (!r) return showView("start");
  const b = gBody(); b.replaceChildren();
  const st = standings(dayKey()), mine = st.players.find(x => x.p === playerId);
  const c = el("div", "gcenter");
  c.append(el("div", "gdate", fmtDayLong(gPuzzle.d) + " · mat in " + gPuzzle.n));
  c.append(el("div", "gscore" + (r.s ? "" : " zero"), String(r.s)), el("div", "gunit", r.st === "gaveup" ? "punten · niet gelukt" : "punten"));
  const stats = el("div", "gstats");
  stats.append(el("span", null, (r.st === "gaveup" ? "Gestopt na " : "Opgelost in ") + fmtClock(r.ms)), el("span", null, r.h === 1 ? "1 hint" : r.h + " hints"));
  if (r.f != null) stats.append(el("span", null, r.f === 1 ? "1 fout" : r.f + " fouten"));
  c.append(stats);
  if (mine) {
    const p = el("p", "grank"); p.append(document.createTextNode("Je staat "), el("b", null, "#" + mine.rank), document.createTextNode(" van " + st.players.length + (st.players.length === 1 ? " speler" : " spelers")));
    const lead = st.offs[0];
    if (lead) p.append(el("br"), document.createTextNode(lead.o === me.office ? "Jouw kantoor staat voor 🏆" : oName(lead.o) + " staat voor met " + fmtPts(lead.avg) + " punten"));
    c.append(p);
  } else c.append(el("p", "grank", "Je resultaat wordt verstuurd…"));
  const sl = solutionLine(gPuzzle);
  c.append(el("div", "gdate sol", "De oplossing"));
  const line = el("p", "solline");
  sl.line.forEach((x, i) => { if (i) line.append(document.createTextNode("  ·  ")); line.append(x.mine ? el("b", null, x.san) : el("span", null, x.san)); });
  c.append(line);
  const fb = buildBoard({ ch: sl.ch, orient: makeChess(gPuzzle.fen, gPuzzle.moves, 1).turn(), small: true });
  fb.setLast(uci(gPuzzle.moves[gPuzzle.moves.length - 1])); fb.render();
  const wrap = el("div", "cwrap small"); wrap.append(fb.el); c.append(wrap);
  const a = el("a", "lilink", "Bekijk deze puzzel op Lichess ↗"); a.href = "https://lichess.org/training/" + encodeURIComponent(gPuzzle.lid); a.target = "_blank"; a.rel = "noopener";
  c.append(a);
  b.append(c);
  const btns = el("div", "gbtns");
  const sh = el("button", gs && gs.shared ? "bs" : "bp", gs && gs.shared ? "Gedeeld in de chat ✓" : "Deel in de chat"); sh.type = "button";
  sh.disabled = !!(gs && gs.shared) || !!idProblem();
  sh.onclick = () => { if (sendText(shareText(r, mine && mine.rank, st.players.length))) { if (gs && gs.d === dayKey()) { gs.shared = true; saveGame(); } closeGame(); } };
  const lb = el("button", "bs", "Bekijk de ranglijst"); lb.type = "button"; lb.onclick = () => showView("board");
  btns.append(sh, lb); b.append(btns);
  b.append(el("p", "lbnote", "Morgen staat er een nieuwe puzzel klaar. Delen is optioneel; er gaat niets automatisch naar de chat."));
}
function medal(rank) { if (rank <= 3) return el("span", "medal m" + rank, String(rank)); return el("span", "rk", String(rank)); }
function trophy() { const s = icon(I_TROPHY, "trophy"); s.setAttribute("aria-label", "Koploper"); return s; }
function ochip(oid) { const c = el("span", "ochip", initials(oName(oid))); const url = assetUrl("o:" + oid); if (url) setAvImg(c, url); else c.style.background = colorOf(oid); c.title = oName(oid); return c; }
function viewBoard() {
  gTitle("Ranglijst vandaag", true);
  const b = gBody(); b.replaceChildren();
  const d = dayKey(), st = standings(d);
  const seg = el("div", "seg"); seg.setAttribute("role", "tablist");
  [["offs", "Kantoren"], ["players", "Spelers"]].forEach(([k, t]) => { const x = el("button", gTab === k ? "on" : "", t); x.type = "button"; x.setAttribute("role", "tab"); x.setAttribute("aria-selected", gTab === k); x.onclick = () => { gTab = k; viewBoard(); }; seg.append(x); });
  b.append(seg);
  const list = el("div", "lb");
  if (!st.players.length) list.append(el("div", "lbempty", "Nog niemand heeft vandaag gespeeld. Wees de eerste!"));
  else if (gTab === "offs") {
    for (const x of st.offs) {
      const row = el("div", "lrow" + (x.rank === 1 ? " top1" : "") + (x.o === me.office ? " me" : ""));
      const t = el("div", "t"), nm = el("b", null, oName(x.o));
      if (x.rank === 1) nm.append(trophy());
      if (x.o === me.office) nm.append(el("span", "youtag", "jij"));
      t.append(nm, el("span", null, x.n + (x.n === 1 ? " speler" : " spelers") + " · beste score " + x.best));
      const sc = el("div", "sc", fmtPts(x.avg)); sc.append(el("span", null, "gemiddeld"));
      row.append(medal(x.rank), avEl(x.o), t, sc); list.append(row);
    }
  } else {
    for (const x of st.players) {
      const mine = x.p === playerId;
      const row = el("div", "lrow" + (mine ? " me" : ""));
      const t = el("div", "t"), nm = el("b", null, x.name || "Anoniem");
      nm.append(ochip(x.o)); if (mine) nm.append(el("span", "youtag", "jij"));
      t.append(nm, el("span", null, x.st === "gaveup" ? "Niet gelukt" : fmtClock(x.ms) + (x.h ? " · " + x.h + (x.h === 1 ? " hint" : " hints") : "")));
      const sc = el("div", "sc", String(x.s)); sc.append(el("span", null, "punten"));
      row.append(medal(x.rank), personAv(x.o, x.name), t, sc); list.append(row);
    }
  }
  b.append(list);
  const y = standings(dayOffset(d, -1)).offs[0];
  b.append(el("p", "lbnote", "Kantoorscore = gemiddelde van de 3 beste spelers van dat kantoor, zodat grote kantoren niet automatisch winnen. Je ziet de resultaten die dit apparaat heeft ontvangen; die van spelers die nog niet online zijn geweest, verschijnen later." + (y ? " Gisteren won " + oName(y.o) + "." : "")));
  if (!playedToday() && !idProblem()) { const go = el("button", "bp", playingToday() ? "Ga verder met je puzzel" : "Speel de puzzel van vandaag"); go.type = "button"; go.style.marginTop = "14px"; go.onclick = () => showView(playingToday() ? "play" : "start"); b.append(go); }
}
