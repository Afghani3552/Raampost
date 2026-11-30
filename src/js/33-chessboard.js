/* ---------- schaakbord ---------- */
const FILES = "abcdefgh";
const PNAME = { k: "koning", q: "dame", r: "toren", b: "loper", n: "paard", p: "pion" };
const uci = m => ({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] || undefined });
const nlSan = s => s.replace(/[QRBN]/g, c => ({ Q: "D", R: "T", B: "L", N: "P" })[c]);
function makeChess(fen, moves, plies) { const ch = new ChessLib.Chess(fen); if (moves) for (let i = 0; i < plies; i++) ch.move(uci(moves[i])); return ch; }
function buildBoard(opt) {
  const ch = opt.ch, orient = opt.orient || "w";
  const root = el("div", "cboard" + (opt.small ? " small" : "") + (opt.interactive ? "" : " static"));
  root.setAttribute("role", "grid"); root.setAttribute("aria-label", "Schaakbord");
  const sqs = new Map();
  for (let ri = 0; ri < 8; ri++) for (let fi = 0; fi < 8; fi++) {
    const r = orient === "w" ? 7 - ri : ri, f = orient === "w" ? fi : 7 - fi, name = FILES[f] + (r + 1);
    const s = el(opt.interactive ? "button" : "div", "sq " + ((f + r) % 2 ? "light" : "dark"));
    if (opt.interactive) s.type = "button";
    s.dataset.sq = name;
    if (!opt.small) { if (fi === 0) s.append(el("span", "crd crk", String(r + 1))); if (ri === 7) s.append(el("span", "crd cfl", FILES[f])); }
    sqs.set(name, s); root.append(s);
  }
  const st = { sel: null, last: null, hint: [], wrong: null };
  const fr = sq => [FILES.indexOf(sq[0]), +sq[1] - 1];
  function render(anim) {
    const b = ch.board();
    let kingSq = null;
    const inCheck = ch.inCheck(), turn = ch.turn();
    for (const [name, s] of sqs) {
      const [f, r] = fr(name), p = b[7 - r][f];
      const old = s.querySelector(".pc"); if (old) old.remove();
      if (p) { s.append(pieceSvg(p.color + p.type)); if (p.type === "k" && p.color === turn) kingSq = name; }
      s.classList.toggle("last", !!st.last && (st.last.from === name || st.last.to === name));
      s.classList.toggle("sel", st.sel === name);
      s.classList.toggle("hl", st.hint.includes(name));
      s.classList.toggle("wrong", st.wrong === name);
      s.classList.remove("tgt", "tgtc", "check", "dragging");
      if (opt.interactive) s.setAttribute("aria-label", name + (p ? ", " + (p.color === "w" ? "witte " : "zwarte ") + PNAME[p.type] : ", leeg"));
    }
    if (inCheck && kingSq) sqs.get(kingSq).classList.add("check");
    if (st.sel) for (const m of ch.moves({ square: st.sel, verbose: true })) sqs.get(m.to).classList.add(m.captured ? "tgtc" : "tgt");
    if (anim) slide(anim);
  }
  function slide(m) {
    const pc = sqs.get(m.to) && sqs.get(m.to).querySelector(".pc"); if (!pc) return;
    const [f1, r1] = fr(m.from), [f2, r2] = fr(m.to);
    let dx = f1 - f2, dy = r2 - r1; if (orient === "b") { dx = -dx; dy = -dy; }
    pc.style.transition = "none"; pc.style.transform = "translate(" + dx * 100 + "%," + dy * 100 + "%)";
    pc.getBoundingClientRect();
    requestAnimationFrame(() => { pc.style.transition = "transform .28s cubic-bezier(.3,.7,.3,1)"; pc.style.transform = ""; });
  }
  const legal = (from, to) => ch.moves({ square: from, verbose: true }).some(m => m.to === to);
  const own = name => { const p = ch.get(name); return p && p.color === ch.turn() && p.color === opt.player; };
  if (opt.interactive) {
    let drag = null;
    const locked = () => opt.locked && opt.locked();
    const sqAt = (x, y) => { const e = document.elementFromPoint(x, y); const s = e && e.closest ? e.closest(".sq") : null; return s && root.contains(s) ? s.dataset.sq : null; };
    const tryMove = (from, to) => { st.sel = null; if (legal(from, to)) { opt.onMove(from, to); return true; } render(); return false; };
    root.addEventListener("pointerdown", e => {
      const s = e.target.closest(".sq"); if (!s || locked()) return;
      e.preventDefault();
      const name = s.dataset.sq;
      if (st.sel && st.sel !== name && legal(st.sel, name)) { tryMove(st.sel, name); return; }
      if (own(name)) { st.sel = name; render(); drag = { from: name, x: e.clientX, y: e.clientY, id: e.pointerId, ghost: null }; try { root.setPointerCapture(e.pointerId); } catch (_) {} }
      else { st.sel = null; render(); }
    });
    root.addEventListener("pointermove", e => {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.ghost) {
        if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
        const p = ch.get(drag.from); if (!p) return;
        drag.ghost = pieceSvg(p.color + p.type, "pc ghost");
        drag.ghost.style.width = drag.ghost.style.height = sqs.get(drag.from).getBoundingClientRect().width + "px";
        root.append(drag.ghost); sqs.get(drag.from).classList.add("dragging");
      }
      const rb = root.getBoundingClientRect();
      drag.ghost.style.left = (e.clientX - rb.left) + "px"; drag.ghost.style.top = (e.clientY - rb.top) + "px";
    });
    const endDrag = e => {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      const d = drag; drag = null;
      if (d.ghost) { d.ghost.remove(); sqs.get(d.from).classList.remove("dragging"); const to = e && e.type === "pointerup" ? sqAt(e.clientX, e.clientY) : null; if (to && to !== d.from) tryMove(d.from, to); else render(); }
    };
    root.addEventListener("pointerup", endDrag); root.addEventListener("pointercancel", endDrag);
    root.addEventListener("keydown", e => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const s = e.target.closest(".sq"); if (!s || locked()) return;
      e.preventDefault();
      const name = s.dataset.sq;
      if (st.sel && legal(st.sel, name)) { tryMove(st.sel, name); return; }
      st.sel = own(name) ? name : null; render();
    });
  }
  return {
    el: root, render,
    setLast(m) { st.last = m ? { from: m.from, to: m.to } : null; },
    setHint(a) { st.hint = a || []; },
    setWrong(sq) { st.wrong = sq || null; },
    clearSel() { st.sel = null; }
  };
}
function sideLabel(c) { return c === "w" ? "wit" : "zwart"; }
function solutionLine(pz) {
  const ch = makeChess(pz.fen, null, 0); ch.move(uci(pz.moves[0]));
  const out = [];
  pz.moves.slice(1).forEach((m, i) => { const r = ch.move(uci(m)); out.push({ san: nlSan(r.san), mine: i % 2 === 0 }); });
  return { line: out, ch };
}

