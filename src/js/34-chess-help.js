/* ---------- uitleg ---------- */
const MATE_EXAMPLE = "R5k1/5ppp/8/8/8/8/5PPP/6K1 b - - 1 1";
const PRACTICE = { fen: "6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1", sol: "a1a8" };
function helpContent() {
  const f = document.createDocumentFragment();
  f.append(el("div", "gsec", "Zo werkt het"));
  const ol = el("ol", "howto");
  const step = (n, title, text, ...ill) => { const li = el("li"); li.append(el("span", "num", String(n))); const t = el("div", "txt"); t.append(el("b", null, title)); if (text) t.append(el("p", null, text)); ill.forEach(x => x && t.append(x)); li.append(t); ol.append(li); };
  const ex = el("div", "exboard"); const eb = buildBoard({ ch: makeChess(MATE_EXAMPLE), small: true }); eb.setLast({ from: "a1", to: "a8" }); eb.render(); ex.append(eb.el, el("div", "boardcap", "Schaakmat: de witte toren geeft schaak en de zwarte koning kan nergens meer heen."));
  step(1, "Zet de koning van de tegenstander schaakmat.", "Schaakmat betekent: de koning staat schaak (hij wordt aangevallen) en kan op geen enkele manier meer ontsnappen.", ex);
  step(2, "‘Mat in 2’ betekent: jij doet 2 zetten.", "Na jouw tweede zet moet de koning mat staan. Tussendoor doet de tegenstander een zet; dat doet de app voor je. Van maandag tot en met donderdag is het mat in 2, van vrijdag tot en met zondag mat in 3.");
  step(3, "Jij speelt met de kleur die onderaan staat.", "Boven het bord zie je of je met wit of zwart speelt. De laatste zet van de tegenstander is geel gekleurd.");
  step(4, "Zo zet je een stuk.", "Tik op een stuk: de bolletjes laten zien waar het naartoe mag. Tik daarna op een bolletje. Slepen mag ook.");
  step(5, "Een foute zet kost 20 punten.", "Het stuk schuift dan terug en je mag het opnieuw proberen, zo vaak als je wilt. Los je de puzzel op, dan krijg je altijd minstens 10 punten.");
  step(6, "Vast? Gebruik een hint.", "De eerste hint laat zien welk stuk je moet zetten, de tweede ook waar het naartoe moet. Elke hint kost 10 punten.");
  f.append(ol);
  const pcs = el("div", "tipbox"); pcs.append(el("b", null, "Hoe lopen de stukken?"));
  const grid = el("div", "pieces");
  [["k", "Koning", "1 stapje in elke richting."], ["q", "Dame", "Zo ver als ze wil: recht én schuin."], ["r", "Toren", "Zo ver als hij wil, recht vooruit, achteruit of opzij."], ["b", "Loper", "Zo ver als hij wil, alleen schuin."], ["n", "Paard", "In de vorm van een L. Mag als enige over andere stukken springen."], ["p", "Pion", "1 stap vooruit (vanaf de start mag 2). Slaat schuin vooruit."]]
    .forEach(([c, n, t]) => { const r = el("div", "prow"); r.append(pieceSvg("w" + c, "pico")); const d = el("div"); d.append(el("b", null, n), el("span", null, t)); r.append(d); grid.append(r); });
  pcs.append(grid); f.append(pcs);
  const tips = el("div", "tipbox"); tips.append(el("b", null, "Tips"));
  const ul = el("ul"); ["Kijk eerst naar zetten die schaak geven.", "Durf iets weg te geven: een offer is vaak juist de oplossing.", "Kijk naar welke vakjes de koning nog kan vluchten, en sluit ze af.", "Er is precies één goede zet. Alleen bij je laatste zet telt elke zet die mat geeft."].forEach(t => ul.append(el("li", null, t)));
  tips.append(ul); f.append(tips);
  const pts = el("div", "tipbox"); pts.append(el("b", null, "Punten"));
  const ul2 = el("ul"); ["Binnen 45 seconden opgelost: 100 punten. Daarna gaat er elke 5 seconden 1 punt af (je krijgt er altijd minstens 10 als je hem oplost).", "Een hint kost 10 punten, een foute zet 20. Je mag zo vaak opnieuw proberen als je wilt.", "Je mag één keer per dag spelen. Ga je weg uit de puzzel, dan stopt de tijd."].forEach(t => ul2.append(el("li", null, t)));
  pts.append(ul2); f.append(pts);
  f.append(el("p", "credits", "Puzzels uit de openbare puzzeldatabase van Lichess (CC0). Schaakstukken: Cburnett en Rfc1394 via Wikimedia Commons (CC BY-SA 3.0), aangepast door shaack (cm-chessboard)."));
  return f;
}
function viewHelp() {
  gTitle("Uitleg", true);
  const b = gBody(); b.replaceChildren();
  b.append(helpContent());
  const btns = el("div", "gbtns");
  const back = el("button", "bp", helpFrom === "play" ? "Terug naar de puzzel" : "Terug"); back.type = "button";
  back.onclick = () => { if (helpFrom === "play") { gPaused = false; showView("play"); } else showView("start"); };
  btns.append(back); b.append(btns);
}
function nameField() {
  const lab = el("label", "lbl", "Je naam op de ranglijst"); lab.htmlFor = "gName";
  const inp = el("input"); inp.type = "text"; inp.id = "gName"; inp.maxLength = 24; inp.placeholder = "Bijv. Robin"; inp.value = me.name; inp.autocomplete = "nickname";
  const err = el("p", "gmsg err hidden"); err.id = "gNameErr"; err.setAttribute("role", "alert");
  inp.onchange = () => setName(inp.value, err);
  const w = el("div"); w.append(lab, inp, err); return w;
}
function startClick() { const inp = $("gName"); if (inp && !setName(inp.value, $("gNameErr"))) { inp.focus(); return; } startGame(); }
function viewStart() {
  gTitle("Dagelijkse uitdaging", false);
  const b = gBody(); b.replaceChildren();
  const c = el("div", "gcenter");
  const mk = el("div", "gmark"); mk.append(pieceSvg("wn", "knight")); c.append(mk);
  c.append(el("div", "gdate", fmtDayLong(gPuzzle.d)), el("h3", "gh", "Schaakpuzzel: mat in " + gPuzzle.n), el("p", "lead", "Jij speelt met " + sideLabel(makeChess(gPuzzle.fen, gPuzzle.moves, 1).turn()) + ". Zet de koning van de tegenstander schaakmat in " + gPuzzle.n + " zetten."));
  const prob = idProblem();
  const top = el("div", "gbtns");
  if (prob) top.append(el("div", "banner", prob));
  else { const s1 = el("button", "bp", "Start de puzzel van vandaag"); s1.type = "button"; s1.onclick = startClick; top.append(s1); }
  const p1 = el("button", "bs", "Eerst oefenen: mat in 1"); p1.type = "button"; p1.onclick = () => showView("practice"); top.append(p1);
  c.append(top); b.append(c);
  b.append(helpContent());
  const btns = el("div", "gbtns");
  if (!prob) { btns.append(nameField()); const go = el("button", "bp", "Start de puzzel van vandaag"); go.type = "button"; go.onclick = startClick; btns.append(go); }
  const lb = el("button", "bs", "Bekijk de ranglijst"); lb.type = "button"; lb.onclick = () => showView("board");
  btns.append(lb); b.append(btns);
}

/* ---------- oefenpuzzel: mat in 1 (telt niet mee) ---------- */
function viewPractice() {
  gTitle("Oefenen", true);
  const b = gBody(); b.replaceChildren();
  const c = el("div", "gcenter");
  c.append(el("h3", "gh", "Oefenen: mat in 1"), el("p", "lead", "Jij speelt met wit. Zet de zwarte koning in één zet schaakmat. Deze puzzel telt niet mee en er loopt geen tijd."));
  b.append(c);
  const ch = makeChess(PRACTICE.fen);
  let busy = false, done = false;
  const msg = el("p", "gmsg", "Tip: de zwarte koning zit vast achter zijn eigen pionnen.");
  const fb = el("div", "pdone hidden");
  const board = buildBoard({
    ch, orient: "w", player: "w", interactive: true, locked: () => busy || done,
    onMove(from, to) {
      const mv = ch.move({ from, to, promotion: "q" });
      if (ch.isCheckmate()) {
        done = true; board.setLast(mv); board.render(mv);
        msg.className = "gmsg ok"; msg.textContent = "Schaakmat! 🎉";
        fb.replaceChildren(el("span", null, "Zo werkt het. De puzzel van vandaag gaat precies zo, alleen met meer zetten."));
        const go = el("button", "bp", playedToday() ? "Bekijk je resultaat" : "Start de puzzel van vandaag"); go.type = "button";
        go.onclick = () => playedToday() ? showView("result") : (idProblem() ? showView("start") : startGame());
        fb.append(go); fb.classList.remove("hidden");
      } else {
        busy = true; board.setWrong(to); board.render(mv);
        msg.className = "gmsg err"; msg.textContent = "Net niet: dat is geen mat. Probeer het nog eens.";
        setTimeout(() => { ch.undo(); board.setWrong(null); board.render(); busy = false; }, 800);
      }
    }
  });
  const wrap = el("div", "cwrap"); wrap.append(board.el);
  b.append(wrap, msg, fb);
  board.render();
}

