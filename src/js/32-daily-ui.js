/* ---------- daily challenge: strip in chat ---------- */
const I_TROPHY = "M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3";
const I_CLOCK = "M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z";
function useSvg(id, cls, vb) { const s = document.createElementNS(NS, "svg"); s.setAttribute("class", cls); s.setAttribute("viewBox", vb || "0 0 40 40"); s.setAttribute("aria-hidden", "true"); const u = document.createElementNS(NS, "use"); u.setAttribute("href", "#" + id); s.append(u); return s; }
const pieceSvg = (code, cls) => useSvg("cp-" + code, cls || "pc");
function renderDaily() {
  if (!room) return;
  $("daily").classList.toggle("hidden", !dailyOn());
  if (!dailyOn()) { if ($("gameDlg").open) closeGame(); return; }
  const d = dayKey(), st = standings(d), lead = st.offs[0];
  const leadTxt = lead ? oName(lead.o) + " staat voor" + (st.offs.length > 1 && st.offs[1].rank === lead.rank ? " (gedeeld)" : "") + " · " + st.players.length + (st.players.length === 1 ? " speler" : " spelers") : "Nog niemand heeft vandaag gespeeld";
  const mine = myScore(d) || (gs && gs.d === d && gs.status === "done" ? { s: gs.res.s, st: gs.res.st } : null);
  let sub, go, grey = false;
  if (mine) { const r = st.players.find(x => x.p === playerId); sub = "Jij: " + (mine.st === "gaveup" ? "niet gelukt" : mine.s + " punten" + (r ? ", #" + r.rank : "")) + " · " + leadTxt; go = "Ranglijst"; grey = true; }
  else if (playingToday()) { sub = "Je puzzel staat op pauze (" + fmtClock(gs.ms) + ")"; go = "Verder"; }
  else { sub = lead ? "🏆 " + leadTxt : "Schaakpuzzel · " + leadTxt; go = "Speel"; }
  $("dSub").textContent = sub; $("dGo").textContent = go; $("dGo").classList.toggle("grey", grey);
}
$("daily").onclick = () => openGame();
setInterval(() => { if (room) renderDaily(); }, 60e3);

/* ---------- daily challenge: dialog ---------- */
let gView = "", gTab = "offs", gPaused = false, gTick = 0, gLast = 0, gPuzzle = null, gSaveAt = 0, helpFrom = "start";
const gBody = () => $("gBody");
function gTitle(s, back) { $("gTitle").textContent = s; $("gBack").classList.toggle("hidden", !back); }
async function openGame(view) {
  if (!room) return;
  const d = dayKey();
  if (gs && gs.d !== d && gs.status === "playing") { gs = null; saveGame(); }
  gPuzzle = await dailyPuzzle(d);
  if (gs && gs.d === d && gs.status === "playing" && gs.g !== gPuzzle.g) { gs = null; saveGame(); }
  if (!$("gameDlg").open) $("gameDlg").showModal();
  if (view) return showView(view);
  if (playingToday()) { gPaused = true; return showView("play"); }
  if (playedToday()) return showView("result");
  showView("start");
}
function closeGame() { stopTimer(); if ($("gameDlg").open) $("gameDlg").close(); renderDaily(); }
$("gX").onclick = closeGame;
$("gameDlg").addEventListener("close", () => { stopTimer(); if (gs && gs.status === "playing") { gPaused = true; saveGame(); } renderDaily(); });
$("gBack").onclick = () => {
  if (gView === "help" && helpFrom === "play") { gPaused = false; return showView("play"); }
  showView(playedToday() ? "result" : playingToday() ? "play" : "start");
};
function showView(v) {
  gView = v;
  if (v !== "play") stopTimer();
  ({ start: viewStart, play: viewPlay, result: viewResult, board: viewBoard, help: viewHelp, practice: viewPractice })[v]();
  gBody().scrollTop = 0;
}
function refreshGameView() { if ($("gameDlg").open && (gView === "board" || gView === "result")) showView(gView); }

