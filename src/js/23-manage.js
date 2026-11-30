/* ---------- manage (admin) ---------- */
function fillManage() { fillOfficeRows($("manList")); }
function refreshAdminViews() { if ($("manDlg").open) fillManage(); if ($("portalDlg").open) fillPortal(true); }
function fillOfficeRows(box) {
  box.replaceChildren();
  for (const o of activeOffices()) {
    const r = el("div", "orow"), t = el("div", "t"), b = el("b", null, o.n);
    if (o.id === me.office) b.append(el("span", "you", "jij"));
    const has = officeKeys.has(o.id) && activeKeyOf(o.id) && officeKeys.get(o.id).pub === activeKeyOf(o.id).p;
    t.append(b, el("span", null, has ? "QR-code klaar om te printen" : "Maak een nieuwe QR-code om te printen"));
    r.append(avEl(o.id), t);
    if (has) { const q = el("button", "mini blue", "QR-code"); q.type = "button"; q.onclick = () => openOfficeQr(o.id, true); r.append(q); }
    else { const q = el("button", "mini", "Nieuwe QR"); q.type = "button"; q.onclick = async () => { if (confirm("Nieuwe QR-code maken voor " + o.n + "? Een eerder geprinte code van dit kantoor werkt daarna niet meer.")) { await rotateOffice(o.id); openOfficeQr(o.id, true); } }; r.append(q); }
    const m = el("button", "ib"); m.type = "button"; m.title = "Meer"; m.setAttribute("aria-label", "Meer opties voor " + o.n); m.append(icon(I_MORE)); m.onclick = () => officeMenu(o);
    r.append(m); box.append(r);
  }
  if (!roster) box.append(el("p", "note", "Kantoorgegevens worden geladen…"));
}
function officeMenu(o) {
  sheet(o.n, [
    ["Logo kiezen", "", () => chooseImage("o:" + o.id, 96, ASSET_INLINE, true, "Logo van " + o.n + " ingesteld").then(refreshAdminViews)],
    ...(assetUrl("o:" + o.id) ? [["Logo weghalen", "", () => publishAsset("o:" + o.id, "").then(refreshAdminViews).catch(() => flashHint("Dat lukte niet."))]] : []),
    ["Naam wijzigen", "", async () => { const n = await ask("Naam wijzigen", "Nieuwe naam voor dit kantoor.", o.n, "Opslaan"); if (n && n !== o.n) { await renameOffice(o.id, n); refreshAdminViews(); } }],
    ["Nieuwe QR-code maken", "", async () => { if (!confirm("Nieuwe QR-code maken voor " + o.n + "? De oude code werkt daarna niet meer. Iedereen van dit kantoor moet de nieuwe code scannen.")) return; await rotateOffice(o.id); openOfficeQr(o.id, true); }],
    ["Kantoor verwijderen", "red", async () => {
      if (o.id === me.office) { alert("Je kunt het kantoor waar je zelf bij zit niet verwijderen. Kies eerst een ander kantoor in Gegevens."); return; }
      if (!confirm(o.n + " uit het gesprek halen? Hun QR-code werkt dan niet meer. Eerdere berichten blijven zichtbaar.")) return;
      await removeOffice(o.id); refreshAdminViews();
    }]
  ]);
}
function openManage() { fillManage(); if (!$("manDlg").open) $("manDlg").showModal(); }
$("manX").onclick = () => $("manDlg").close();
$("addOffice").onclick = async () => {
  const n = await ask("Kantoor toevoegen", "Hoe heet het nieuwe kantoor? Het krijgt een eigen QR-code.", "", "Toevoegen");
  if (!n) return;
  const id = await addOffice(n);
  if (id) openOfficeQr(id, true);
};
$("copyAdmin").onclick = async () => {
  if (admin && !admin.saved) { admin.saved = true; saveAdmin(); }
  try { await navigator.clipboard.writeText(adminLink()); $("copyAdmin").textContent = "Gekopieerd. Bewaar hem veilig"; }
  catch (e) { await ask("Beheerderslink", "Kopieer deze link en bewaar hem veilig.", adminLink(), "Klaar"); }
};

