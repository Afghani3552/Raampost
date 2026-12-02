/* ---------- beheerportaal ---------- */
/* Opent alleen als dit apparaat de beheersleutel heeft én je naam Mustafa is. Alles wat hier
   verandert, wordt met de beheersleutel ondertekend; andere apparaten controleren die handtekening. */
function openPortal() {
  if (!canPortal()) { flashHint("Het beheerportaal is alleen voor Mustafa, op een apparaat met de beheersleutel."); return; }
  fillPortal(false);
  if (!$("portalDlg").open) $("portalDlg").showModal();
}
function pstat(label, value, warn) { const r = el("div", "pstat"); r.append(el("span", null, label), el("b", warn ? "pbad" : null, value)); return r; }
function fillPortal(keepInputs) {
  if (!canPortal()) { if ($("portalDlg").open) $("portalDlg").close(); return; }
  const n = outbox.length, live = [...msgs.values()].filter(m => !isDeleted(m)).length;
  $("pStatus").replaceChildren(
    pstat("Verbinding", connStatus === "online" ? "Online" : connStatus === "offline" ? "Geen internet" : "Verbinden…", connStatus !== "online"),
    pstat("Nog te versturen", n ? n + (n === 1 ? " bericht" : " berichten") : "Niets", n > 0),
    pstat("Daglimiet server", limited() ? "Bereikt, nieuwe poging om " + fmtTime(limitUntil) : "Niet bereikt", limited()),
    pstat("Kantorenlijst", roster ? "Versie " + roster.v + " · " + activeOffices().length + (activeOffices().length === 1 ? " kantoor" : " kantoren") : "Laden…", !roster),
    pstat("Laatste teken van de server", lastSeen ? fmtTime(lastSeen) : "Nog niet", !lastSeen),
    pstat("Berichten op dit apparaat", String(live)));
  fillOfficeRows($("pOffices"));
  if (!keepInputs) {
    $("pPin").value = cfg && cfg.pin ? cfg.pin.text : "";
    $("pTitle").value = cfg && cfg.title ? cfg.title : "";
    $("pAdminQrBox").classList.add("hidden"); $("pAdminQrBox").replaceChildren(); $("pAdminQr").textContent = "Toon beheer-QR";
  }
  $("pDaily").checked = dailyOn();
  $("pPinClear").disabled = !(cfg && cfg.pin);
  $("pSaved").textContent = admin.saved ? "· bewaard" : "· nog niet bewaard";
  $("pVer").textContent = APP_VERSION;
  fillPool(); fillEgg();
}
function fillPool() {
  const box = $("pPool"), vs = cfg ? cfg.vast : -1;
  box.replaceChildren();
  for (let i = 0; i < POOL_MAX; i++) {
    const url = assetUrl("p:" + i); if (!url) continue;
    const b = el("button", vs === i ? "vast" : ""); b.type = "button";
    b.style.backgroundImage = 'url("' + url + '")';
    b.setAttribute("aria-label", "Standaard-avatar " + (i + 1) + (vs === i ? ", vast" : ""));
    b.onclick = () => poolMenu(i); box.append(b);
  }
  const free = [...Array(POOL_MAX).keys()].find(i => !assetUrl("p:" + i));
  if (free !== undefined) {
    const add = el("button", "add", "+"); add.type = "button"; add.setAttribute("aria-label", "Standaard-avatar toevoegen");
    add.onclick = () => chooseImage("p:" + free, AVATAR_SIDE, ASSET_INLINE, true, "Standaard-avatar toegevoegd").then(() => fillPortal(true));
    box.append(add);
  }
  const vn = vastName();
  $("pVastInfo").textContent = vastSlot() < 0 ? "Nog geen vaste avatar." : vn ? "De vaste avatar gaat nu naar " + vn + "." : "De vaste avatar gaat naar iemand zodra er iemand zonder eigen foto in het gesprek is.";
  $("pVastReroll").classList.toggle("hidden", vastSlot() < 0);
}
function poolMenu(i) {
  const vs = cfg ? cfg.vast : -1;
  sheet("Standaard-avatar " + (i + 1), [
    [vs === i ? "Niet meer vast" : "Vastzetten: krijgt altijd iemand", "", () => portalDo(vs === i ? "Vaste avatar losgemaakt" : "Vaste avatar ingesteld", async () => { await publishCfg(vs === i ? { vast: -1, vastFor: "" } : { vast: i, vastFor: "" }); if (vs !== i) await ensureVast(true); })],
    ["Vervangen", "", () => chooseImage("p:" + i, AVATAR_SIDE, ASSET_INLINE, true, "Avatar vervangen").then(() => fillPortal(true))],
    ["Verwijderen", "red", () => portalDo("Avatar verwijderd", async () => { await publishAsset("p:" + i, ""); if (vs === i) await publishCfg({ vast: -1, vastFor: "" }); })]
  ]);
}
function fillEgg() {
  const t = $("pEggThumb"), url = assetUrl("egg");
  t.style.backgroundImage = url ? 'url("' + url + '")' : ""; t.textContent = url ? "" : "🎉";
  $("pEggDel").disabled = !url;
  $("pEgg").checked = !cfg || cfg.egg;
  if (document.activeElement !== $("pEggStart")) $("pEggStart").value = cfg ? cfg.eggStart : 3;
}
async function portalDo(label, fn) {
  try { await fn(); flashHint(label, true); }
  catch (e) { console.warn(e); flashHint("Dat lukte niet. Probeer het opnieuw."); }
  if ($("portalDlg").open) fillPortal(true);
}
$("portalX").onclick = () => $("portalDlg").close();
$("pVastReroll").onclick = () => portalDo("De vaste avatar gaat naar iemand anders", () => ensureVast(true));
$("pEggPick").onclick = () => chooseImage("egg", 360, ASSET_CHUNK * 7, false, "Foto voor de easter egg ingesteld").then(() => fillPortal(true));
$("pEggDel").onclick = () => portalDo("Foto weggehaald", () => publishAsset("egg", ""));
$("pEggStartSave").onclick = () => {
  const v = Math.round(Number($("pEggStart").value));
  if (!Number.isFinite(v) || v < 0 || v > 25) { flashHint("Kies een seconde van 0 tot 25."); return; }
  portalDo("Muziek begint nu op seconde " + v, async () => { await publishCfg({ eggStart: v }); stopMusic(); $("portalDlg").close(); playEgg(); });
};
$("pEggTry").onclick = () => { $("portalDlg").close(); playEgg(); };
$("pEgg").onchange = () => { const on = $("pEgg").checked; portalDo(on ? "Easter egg staat aan" : "Easter egg staat uit", () => publishCfg({ egg: on })); };
$("pAdd").onclick = async () => {
  const n = await ask("Kantoor toevoegen", "Hoe heet het nieuwe kantoor? Het krijgt een eigen QR-code.", "", "Toevoegen");
  if (!n) return;
  const id = await addOffice(n);
  if (id) openOfficeQr(id, true);
};
$("pPinSave").onclick = () => {
  const text = clip($("pPin").value, 280);
  if (!text) { $("pPin").focus(); return; }
  portalDo("Mededeling vastgezet voor iedereen", () => publishCfg({ pin: { text, t: Date.now() } }));
};
$("pPinClear").onclick = () => { $("pPin").value = ""; portalDo("Mededeling weggehaald", () => publishCfg({ pin: null })); };
$("pTitleSave").onclick = () => portalDo("Naam van het gesprek opgeslagen", () => publishCfg({ title: clip($("pTitle").value, 40) }));
$("pDaily").onchange = () => { const on = $("pDaily").checked; portalDo(on ? "Dagelijkse uitdaging staat aan" : "Dagelijkse uitdaging staat uit", () => publishCfg({ daily: on })); };
$("pClear").onclick = () => {
  if (!confirm("Alle berichten tot nu toe voor iedereen wissen? Dit kan niet ongedaan worden gemaakt.")) return;
  portalDo("Alle berichten zijn gewist", () => publishCfg({ clr: Date.now() }));
};
$("pAdminQr").onclick = () => {
  const box = $("pAdminQrBox"), show = box.classList.contains("hidden");
  box.replaceChildren(); if (show) box.append(qrSvg(adminLink()));
  box.classList.toggle("hidden", !show);
  $("pAdminQr").textContent = show ? "Verberg beheer-QR" : "Toon beheer-QR";
  if (show && !admin.saved) { admin.saved = true; saveAdmin(); fillPortal(true); }
};
$("pAdminCopy").onclick = async () => {
  try { await navigator.clipboard.writeText(adminLink()); $("pAdminCopy").textContent = "Gekopieerd"; }
  catch (e) { await ask("Beheerlink", "Kopieer deze link en bewaar hem veilig.", adminLink(), "Klaar"); }
  if (!admin.saved) { admin.saved = true; saveAdmin(); fillPortal(true); }
};

