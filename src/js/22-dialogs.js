/* ---------- dialogs: join, settings ---------- */
function syncOpenDialogs() {
  if ($("joinDlg").open) idCard($("joinCard"), "Vastgezet via de QR-code die je scande");
  if ($("setDlg").open) fillSettings(true);
  if ($("manDlg").open) fillManage();
  if ($("portalDlg").open) fillPortal(true);
}
/* Naam opslaan. Een gereserveerde naam (Mustafa) lukt alleen op een apparaat met de beheersleutel. */
function fillMyPhoto() {
  const a = $("myAv"), url = personImg(me.office, me.name), own = !!assetUrl(personKey(me.office, me.name));
  if (url) setAvImg(a, url); else paintOffice(a, me.office);
  $("myAvLbl").textContent = own ? "Je eigen foto" : url ? "Standaard-avatar" : "Nog geen foto";
  $("myAvSub").textContent = me.name ? "Zichtbaar bij je berichten en op de ranglijst." : "Vul eerst je naam in en tik op Klaar.";
  $("myPhoto").disabled = !me.name || !!idProblem();
  $("myPhotoDel").classList.toggle("hidden", !own);
}
$("myPhoto").onclick = () => {
  const typed = clip($("myName").value, 24);
  if (typed !== me.name && !setName(typed, $("setErr"))) return;
  if (!me.name) return;
  chooseImage(personKey(me.office, me.name), AVATAR_SIDE, ASSET_INLINE, true, "Profielfoto ingesteld").then(fillMyPhoto);
};
$("myPhotoDel").onclick = () => publishAsset(personKey(me.office, me.name), "").then(() => { flashHint("Profielfoto weggehaald", true); fillMyPhoto(); }).catch(() => flashHint("Dat lukte niet."));
function setName(v, errEl) {
  const n = clip(v, 24);
  if (!nameAllowed(n)) {
    if (errEl) { errEl.textContent = "De naam " + n + " is gereserveerd voor de beheerder van dit gesprek. Kies een andere naam."; errEl.classList.remove("hidden"); }
    return false;
  }
  if (errEl) errEl.classList.add("hidden");
  /* een eigen profielfoto verhuist mee naar de nieuwe naam */
  const oldKey = personKey(me.office, me.name), oldData = oldKey && assets.get(oldKey) && assets.get(oldKey).d;
  me.name = n; saveMe(); store.set("rp.name", me.name);
  const newKey = personKey(me.office, me.name);
  if (oldData && newKey && newKey !== oldKey && !assetUrl(newKey)) publishAsset(newKey, oldData).then(() => publishAsset(oldKey, "")).catch(() => {});
  return true;
}
function openJoin() { $("jName").value = nameAllowed(me.name) ? me.name : ""; $("jErr").classList.add("hidden"); idCard($("joinCard"), "Vastgezet via de QR-code die je scande"); if (!$("joinDlg").open) $("joinDlg").showModal(); }
$("joinDlg").addEventListener("cancel", e => e.preventDefault());
$("joinForm").addEventListener("submit", e => {
  if (!setName($("jName").value, $("jErr"))) { e.preventDefault(); $("jName").focus(); return; }
  me.seen = 1; saveMe(); render({ forceBottom: true });
});

function fillSettings(keepInputs) {
  idCard($("setCard"), admin ? "Jij bent beheerder van dit gesprek" : "Vastgezet via de QR-code van jouw kantoor");
  $("admPick").classList.toggle("hidden", !admin);
  $("toManage").classList.toggle("hidden", !admin);
  $("toManage").textContent = canPortal() ? "Beheerportaal openen" : "Kantoren en QR-codes beheren";
  $("setOffWrap").classList.toggle("hidden", !!admin);
  if (admin) {
    const box = $("admOpts"); box.replaceChildren();
    for (const o of activeOffices()) {
      const lab = el("label", "opt" + (o.id === me.office ? " on" : ""));
      const inp = el("input"); inp.type = "radio"; inp.name = "admOffice"; inp.value = o.id; inp.checked = o.id === me.office;
      inp.onchange = () => { me.office = o.id; saveMe(); for (const x of box.children) x.classList.toggle("on", x.querySelector("input").checked); idCard($("setCard"), "Jij bent beheerder van dit gesprek"); render(); };
      const t = el("span", "t"); t.append(el("b", null, o.n), el("span", null, officeKeys.has(o.id) ? "Ondertekend met de kantoorsleutel" : "Ondertekend als beheerder"));
      lab.append(inp, avEl(o.id), t, el("span", "radio")); box.append(lab);
    }
  }
  if (!keepInputs) { $("myName").value = me.name; $("sound").checked = !!prefs.sound; $("setErr").classList.add("hidden"); }
  fillMyPhoto(); fillSong();
  const so = $("setOffices"); so.replaceChildren();
  for (const o of activeOffices()) {
    const r = el("div", "orow"); const t = el("div", "t"); const b = el("b", null, o.n);
    if (o.id === me.office) b.append(el("span", "you", "jij"));
    t.append(b); r.append(avEl(o.id), t); so.append(r);
  }
  if (!roster) so.append(el("p", "note", "Kantoorgegevens worden geladen…"));
}
function openSettings() { fillSettings(false); $("setDlg").showModal(); }
$("setX").onclick = () => $("setDlg").close();
$("setForm").addEventListener("submit", e => {
  prefs.sound = $("sound").checked; store.set("rp.prefs", prefs);
  if (!setName($("myName").value, $("setErr"))) { e.preventDefault(); $("myName").focus(); return; }
  render();
});
$("setBtn").onclick = openSettings;
$("who").onclick = openSettings;
$("who").onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openSettings(); } };
$("toManage").onclick = () => { $("setDlg").close(); if (canPortal()) openPortal(); else openManage(); };
/* Op het beginscherm van een telefoon draait de app met eigen opslag. Daarom zetten we de volledige
   link (met je kantoorsleutel) heel even terug in de adresbalk, zodat het beginscherm hem meekrijgt. */
$("homeBtn").onclick = async () => {
  const link = myLink();
  if (!link) { flashHint(idProblem() || "Er is geen link om op te slaan."); return; }
  setUrl(link);
  $("setDlg").close();
  await ask("Op beginscherm zetten", "Kies nu in je browser Delen of het menu en dan 'Zet op beginscherm'. De link in de adresbalk bevat je kantoorsleutel: deel hem niet. Over twee minuten halen we hem weer weg.", "", "Klaar", true);
  setTimeout(hideKeyFromUrl, 2 * 60e3);
};
$("clearBtn").onclick = () => {
  if (!confirm("Geschiedenis op dit apparaat wissen? Berichten van de laatste 12 uur komen terug zolang ze op de server staan.")) return;
  msgs.clear(); deleted.clear(); reacts.clear(); rendered.clear(); firstRender = true; persist();
  $("setDlg").close(); render(); sinceTs = 0; connect();
};

/* ---------- prompt ---------- */
function ask(title, lead, value, okLabel, info) {
  return new Promise(res => {
    $("askTitle").textContent = title; $("askLead").textContent = lead; $("askIn").value = value || ""; $("askOk").textContent = okLabel || "OK";
    $("askIn").classList.toggle("hidden", !!info); $("askCancel").classList.toggle("hidden", !!info);
    const d = $("askDlg");
    const done = v => { d.removeEventListener("close", onClose); res(v); };
    const onClose = () => done(d.returnValue === "ok" ? clip($("askIn").value, 28) : null);
    d.returnValue = ""; d.addEventListener("close", onClose);
    d.showModal(); if (!info) setTimeout(() => $("askIn").focus(), 30);
  });
}
$("askCancel").onclick = () => $("askDlg").close("");

