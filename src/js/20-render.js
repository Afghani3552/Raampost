/* ---------- render ---------- */
const fmtTime = t => new Date(t).toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit" });
function fmtSep(t) {
  const d = new Date(t), n = new Date(), y = new Date(); y.setDate(n.getDate() - 1);
  if (d.toDateString() === n.toDateString()) return "Vandaag " + fmtTime(t);
  if (d.toDateString() === y.toDateString()) return "Gisteren " + fmtTime(t);
  const opt = { weekday: "short", day: "numeric", month: "short" };
  if (d.getFullYear() !== n.getFullYear()) opt.year = "numeric";
  return d.toLocaleDateString("nl-NL", opt) + " " + fmtTime(t);
}
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
const onlyEmoji = s => s.length <= 12 && /^(?:[\p{Extended_Pictographic}\p{Emoji_Modifier}‍️⃣\s])+$/u.test(s) && /\p{Extended_Pictographic}/u.test(s);
let renderQueued = false;
function scheduleRender() { if (!renderQueued) { renderQueued = true; requestAnimationFrame(() => { renderQueued = false; render(); }); } }
function convTitle() { if (cfg && cfg.title) return cfg.title; const o = others(); if (!roster) return "Raampost"; if (!o.length) return admin ? "Voeg een kantoor toe" : "Raampost"; return joinNames(o); }

function renderHeader() {
  if (!room) return;
  const o = others();
  $("hName").textContent = convTitle();
  $("hAvWrap").replaceChildren(groupAv(o));
  const n = activeOffices().length;
  $("hSub").textContent = connStatus === "offline" ? "Geen internetverbinding" : connStatus !== "online" ? "Verbinden…" : !roster ? "Kantoorgegevens laden…" : (n > 2 ? n + " kantoren · versleuteld" : "Verbonden · versleuteld");
  $("qrBtn").title = canPortal() ? "Beheerportaal" : admin ? "Kantoren en QR-codes" : "Collega's uitnodigen";
}
function idCard(node, lockText) {
  node.replaceChildren();
  node.append(me.office ? avEl(me.office) : groupAv([]));
  const t = el("div", "t");
  t.append(el("span", null, "Je chat als"), el("b", null, me.office ? (roster || office(me.office) ? oName(me.office) : "Kantoorgegevens laden…") : "Nog geen kantoor"));
  const l = el("div", "lock"); l.append(icon(I_LOCK), document.createTextNode(lockText)); t.append(l);
  node.append(t);
}

function render(opt = {}) {
  if (!room) return;
  renderHeader();
  syncOpenDialogs();
  const prob = idProblem();
  $("idWarn").classList.toggle("hidden", !prob); $("idWarn").textContent = prob;
  $("txt").disabled = !!prob; $("heartBtn").disabled = !!prob; $("emoBtn").disabled = !!prob;
  $("txt").placeholder = prob ? "Je kunt nu niet versturen" : "Bericht…";
  const main = $("main");
  const nearBottom = main.scrollHeight - main.scrollTop - main.clientHeight < 160;
  const items = [...msgs.values()].filter(m => !isDeleted(m)).sort(byTime);
  const frag = document.createDocumentFragment();

  const intro = el("div", "intro"), oth = others();
  intro.append(groupAv(oth));
  intro.append(el("b", null, convTitle()));
  const n = activeOffices().length;
  intro.append(el("span", null, !roster ? "Kantoorgegevens worden geladen. Dat kan even duren als nog niemand anders online is." : items.length ? (n > 2 ? n + " kantoren · " : "") + "end-to-end versleuteld en ondertekend" : "Nog geen berichten. Zeg hallo!"));
  const qb = el("button", "bs", canPortal() ? "Beheerportaal" : admin ? "Kantoren en QR-codes" : "Collega's uitnodigen"); qb.type = "button"; qb.onclick = openQrMain; intro.append(qb);
  frag.append(intro);
  if (cfg && cfg.pin) {
    const pin = el("div", "banner info pinned"); pin.setAttribute("role", "note");
    pin.append(el("span", "pin-ic", "📌"), el("span", null, cfg.pin.text));
    frag.append(pin);
  }

  let newFromOther = false, lastMineIdx = -1;
  for (let i = items.length - 1; i >= 0; i--) if (items[i].o === me.office) { lastMineIdx = i; break; }
  for (let i = 0; i < items.length; i++) {
    const m = items[i], prev = items[i - 1], next = items[i + 1];
    const sepBefore = !prev || m.t - prev.t > SEP_MS || !sameDay(prev.t, m.t);
    const sepAfter = !next || next.t - m.t > SEP_MS || !sameDay(m.t, next.t);
    if (sepBefore) frag.append(el("div", "sep", fmtSep(m.t)));
    const joinPrev = prev && !sepBefore && prev.o === m.o && prev.name === m.name && m.t - prev.t < GROUP_MS;
    const joinNext = next && !sepAfter && next.o === m.o && next.name === m.name && next.t - m.t < GROUP_MS;
    const pos = joinPrev ? (joinNext ? "mid" : "last") : (joinNext ? "first" : "single");
    const mine = !!me.office && m.o === me.office;
    const label = [m.name, oName(m.o)].filter(Boolean).join(" · ");
    if (!joinPrev && (!mine || (m.name && m.name !== me.name))) frag.append(el("div", "nm" + (mine ? " mine" : ""), label));
    const isNew = !firstRender && !rendered.has(m.id);
    if (isNew && !mine) newFromOther = true;
    const r = reacts.get(m.id) || {};
    const hearts = Object.keys(r).filter(k => r[k] && r[k].v).length;
    const row = el("div", "row " + (mine ? "mine" : "theirs") + (joinPrev ? "" : " start") + (isNew ? " new" : "") + (m.st === "pending" || m.st === "retry" || m.st === "limit" ? " pending" : "") + (hearts ? " rx-on" : ""));
    if (!mine) row.append(personAv(m.o, m.name, pos === "last" || pos === "single" ? "" : "sp"));
    const bw = el("div", "bw");
    const b = el("div", "b " + pos + (onlyEmoji(m.text) ? " emoji" : ""), m.text);
    b.dataset.id = m.id;
    bw.append(b);
    if (hearts) {
      const rx = el("button", "rx"); rx.type = "button"; rx.title = Object.keys(r).filter(k => r[k].v).map(oName).join(", ");
      rx.append(document.createTextNode("❤️" + (hearts > 1 ? " " + hearts : "")));
      rx.onclick = () => toggleLike(m);
      b.append(rx);
    }
    const acts = el("div", "acts");
    const hb = el("button"); hb.type = "button"; hb.title = liked(m.id, me.office) ? "Niet meer leuk" : "Vind ik leuk"; hb.setAttribute("aria-label", hb.title); hb.append(icon(I_HEART)); hb.onclick = () => toggleLike(m);
    const mb = el("button"); mb.type = "button"; mb.title = "Meer"; mb.setAttribute("aria-label", "Meer opties"); mb.append(icon(I_MORE)); mb.onclick = () => openSheet(m);
    acts.append(hb, mb);
    bw.append(acts);
    row.append(bw);
    frag.append(row);
    if (m.st === "failed" || m.st === "limit" || m.st === "retry") {
      const s = el("button", "status err", m.st === "limit" ? "Daglimiet van de server bereikt. Gaat later vanzelf. Tik om nu te proberen." : m.st === "retry" ? "Nog niet verzonden, we proberen het opnieuw. Tik om nu te proberen." : "Niet verzonden. Tik om opnieuw te proberen.");
      s.type = "button"; s.onclick = () => retryNow(m.id); frag.append(s);
    } else if (i === lastMineIdx && i >= items.length - 3) {
      frag.append(el("div", "status", m.st === "pending" ? "Wordt verzonden…" : "Verzonden"));
    }
  }
  $("list").replaceChildren(frag);
  items.forEach(m => rendered.add(m.id));
  if (firstRender || opt.forceBottom || nearBottom) { main.scrollTop = main.scrollHeight; $("jump").classList.add("hidden"); }
  else if (newFromOther) $("jump").classList.remove("hidden");
  firstRender = false;
  if (winOpen) renderWin();
  renderDaily();
  refreshGameView();
}
function popHeart(id) {
  const b = document.querySelector('.b[data-id="' + CSS.escape(id) + '"]');
  if (!b) return;
  const s = icon(I_HEART, "pop"); s.setAttribute("fill", "#ed4956"); s.setAttribute("stroke", "none");
  b.append(s); setTimeout(() => s.remove(), 800);
}
$("main").addEventListener("scroll", () => { const m = $("main"); if (m.scrollHeight - m.scrollTop - m.clientHeight < 160) $("jump").classList.add("hidden"); }, { passive: true });
$("jump").onclick = () => { $("main").scrollTo({ top: $("main").scrollHeight, behavior: "smooth" }); $("jump").classList.add("hidden"); };

/* double tap = like, long press / right click = menu */
let tapAt = 0, tapId = "", pressTimer = 0, pressXY = null, pressFired = false;
$("list").addEventListener("pointerdown", e => {
  const b = e.target.closest(".b"); if (!b || e.target.closest(".rx")) return;
  pressFired = false; pressXY = [e.clientX, e.clientY];
  if (e.pointerType !== "mouse") pressTimer = setTimeout(() => { pressFired = true; const m = msgs.get(b.dataset.id); if (m) { if (navigator.vibrate) try { navigator.vibrate(15); } catch (_) {} openSheet(m); } }, 480);
});
$("list").addEventListener("pointermove", e => { if (pressXY && Math.hypot(e.clientX - pressXY[0], e.clientY - pressXY[1]) > 10) clearTimeout(pressTimer); });
$("list").addEventListener("pointercancel", () => clearTimeout(pressTimer));
$("list").addEventListener("pointerup", e => {
  clearTimeout(pressTimer);
  const b = e.target.closest(".b"); if (!b || pressFired || e.target.closest(".rx")) return;
  if (pressXY && Math.hypot(e.clientX - pressXY[0], e.clientY - pressXY[1]) > 10) return;
  const now = Date.now();
  if (tapId === b.dataset.id && now - tapAt < 320) { tapAt = 0; const m = msgs.get(b.dataset.id); if (m) { getSelection().removeAllRanges(); toggleLike(m, true); } }
  else { tapAt = now; tapId = b.dataset.id; }
});
$("list").addEventListener("contextmenu", e => { const b = e.target.closest(".b"); if (!b) return; e.preventDefault(); if (matchMedia("(hover:hover)").matches) { const m = msgs.get(b.dataset.id); if (m) openSheet(m); } });

/* sheets (message + office actions) */
function sheet(preview, opts) {
  $("sheetPreview").textContent = preview;
  const list = $("sheetList"); list.replaceChildren();
  for (const [label, cls, fn] of opts.concat([["Annuleren", "", () => {}]])) { const b = el("button", cls, label); b.type = "button"; b.onclick = () => { $("sheet").close(); fn(); }; list.append(b); }
  $("sheet").showModal();
}
$("sheet").addEventListener("click", e => { if (e.target === $("sheet")) $("sheet").close(); });
function openSheet(m) {
  const o = [];
  if (!idProblem()) o.push([liked(m.id, me.office) ? "Vind ik niet meer leuk" : "Vind ik leuk", "", () => toggleLike(m)]);
  o.push(["Kopiëren", "", () => { navigator.clipboard && navigator.clipboard.writeText(m.text).then(() => flashHint("Gekopieerd", true)).catch(() => {}); }]);
  if (m.o === me.office && !idProblem()) o.push(["Verwijderen voor iedereen", "red", () => removeMsg(m, false)]);
  else if (admin) o.push([canPortal() ? "Verwijderen voor iedereen (Mustafa)" : "Verwijderen voor iedereen (beheerder)", "red", () => removeMsg(m, true)]);
  const pk = personKey(m.o, m.name);
  if (admin && pk && assetUrl(pk) && m.o !== me.office) o.push(["Profielfoto van " + m.name + " weghalen (beheerder)", "red", () => publishAsset(pk, "").then(() => flashHint("Profielfoto weggehaald", true)).catch(() => flashHint("Dat lukte niet."))]);
  sheet(m.text, o);
}

