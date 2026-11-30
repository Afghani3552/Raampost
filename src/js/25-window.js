/* ---------- window mode ---------- */
function latest() { const items = [...msgs.values()].filter(m => !isDeleted(m)).sort(byTime); return items[items.length - 1]; }
function fitWin() {
  const box = $("winBox"), t = $("winText");
  const W = box.clientWidth - 8, H = box.clientHeight - 16;
  let lo = 18, hi = 400;
  while (hi - lo > 2) { const mid = (lo + hi) >> 1; t.style.fontSize = mid + "px"; if (t.scrollHeight <= H && t.scrollWidth <= W) lo = mid; else hi = mid; }
  t.style.fontSize = lo + "px";
}
function renderWin() {
  const m = latest();
  let text, from, mine, who;
  if (winDraft) { text = winDraft; from = "Concept, nog niet verstuurd"; mine = true; who = me.office; }
  else if (m) { text = m.text; mine = m.o === me.office; who = m.o; from = [m.name, oName(m.o)].filter(Boolean).join(" · ") + " · " + fmtTime(m.t); }
  else { text = "Hallo overkant!"; from = ""; mine = true; who = me.office; }
  $("win").classList.toggle("mine", mine);
  paintAv($("winAv"), oName(who), who);
  $("winText").textContent = text; $("winFrom").textContent = from;
  fitWin();
}
function openWin() { winOpen = true; $("win").classList.remove("hidden"); renderWin(); if (matchMedia("(hover:hover)").matches) $("winIn").focus(); }
function closeWin() { winOpen = false; $("win").classList.add("hidden"); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }
$("winBtn").onclick = openWin;
$("winClose").onclick = closeWin;
$("winFull").onclick = () => { const d = document.documentElement; if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); else if (d.requestFullscreen) d.requestFullscreen().catch(() => {}); };
document.addEventListener("fullscreenchange", () => { $("winFull").textContent = document.fullscreenElement ? "Klein scherm" : "Volledig scherm"; setTimeout(fitWin, 60); });
if (!document.documentElement.requestFullscreen) $("winFull").classList.add("hidden");
$("winIn").addEventListener("input", e => { winDraft = e.target.value; renderWin(); });
$("winForm").addEventListener("submit", e => { e.preventDefault(); if (sendText($("winIn").value)) { $("winIn").value = ""; winDraft = ""; renderWin(); } });
document.addEventListener("keydown", e => { if (e.key === "Escape" && winOpen && !document.fullscreenElement) closeWin(); });
new ResizeObserver(() => winOpen && fitWin()).observe($("winBox"));


