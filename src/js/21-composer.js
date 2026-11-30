/* ---------- composer ---------- */
const txt = $("txt");
const EMOJI = ["❤️", "😂", "😍", "😮", "😢", "👍", "👋", "🎉", "🙌", "🔥", "☕", "🍻", "🍕", "👀"];
for (const e of EMOJI) { const b = el("button", null, e); b.type = "button"; b.setAttribute("aria-label", "Voeg " + e + " toe"); b.onclick = () => insertAtCursor(e); $("tray").append(b); }
function insertAtCursor(s) {
  const a = txt.selectionStart ?? txt.value.length, z = txt.selectionEnd ?? txt.value.length;
  txt.value = txt.value.slice(0, a) + s + txt.value.slice(z);
  const p = a + s.length; txt.focus(); txt.setSelectionRange(p, p); autosize();
}
$("emoBtn").onclick = () => $("tray").classList.toggle("hidden");
function autosize() {
  txt.style.height = "auto"; txt.style.height = Math.min(txt.scrollHeight, 128) + "px";
  const has = txt.value.trim().length > 0;
  $("sendBtn").classList.toggle("hidden", !has); $("heartBtn").classList.toggle("hidden", has);
  updateHint();
}
txt.addEventListener("input", autosize);
txt.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); $("form").requestSubmit(); } });
$("form").addEventListener("submit", e => {
  e.preventDefault();
  if (sendText(txt.value)) { txt.value = ""; autosize(); $("tray").classList.add("hidden"); }
  txt.focus();
});
$("heartBtn").onclick = () => sendText("❤️");
let flashTimer = 0, flashMsg = "", flashOk = false;
function flashHint(s, ok) { flashMsg = s; flashOk = !!ok; updateHint(); clearTimeout(flashTimer); flashTimer = setTimeout(() => { flashMsg = ""; updateHint(); }, 4500); }
function updateHint() {
  const h = $("hint"); h.replaceChildren();
  let left = null;
  if (flashMsg) left = el("span", flashOk ? null : "err", flashMsg);
  else if (connStatus === "offline") left = el("span", "err", "Geen internet. Berichten worden verstuurd zodra je weer online bent.");
  else if (limited()) left = el("span", "err", "De gratis berichtenserver heeft de daglimiet voor dit netwerk bereikt. Berichten gaan later vanzelf alsnog weg.");
  else if (connStatus === "connecting" && Date.now() - connectedAt > 5000) left = el("span", null, "Verbinden met het gesprek…");
  const n = txt.value.length;
  if (left || n > MAX_LEN - 100) { h.append(left || el("span")); h.append(el("span", null, n > MAX_LEN - 100 ? n + "/" + MAX_LEN : "")); }
}
setInterval(updateHint, 2000);

