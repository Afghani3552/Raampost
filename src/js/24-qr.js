/* ---------- QR ---------- */
/* Linkversie 4: #4.<gesprekssleutel>.<beheerhash>.<kantoor-id>.<kantoorsleutel (43 tekens)>
   Versie 3 (sleutel van 128 tekens) blijft geldig, zodat geprinte QR-codes blijven werken. */
const linkBase = () => CANONICAL_URL || baseUrl();
function officeLink(id) { if (DEMO) return LIVE_URL; const k = officeKeys.get(id); return k ? linkBase() + "#4." + room.key + "." + room.ah + "." + id + "." + k.seed : ""; }
function adminLink() { if (DEMO) return LIVE_URL; return linkBase() + "#4." + room.key + "." + room.ah + ".admin." + admin.key.seed; }
/* De link waarmee dit apparaat binnenkwam (kantoor, en voor de beheerder ook de beheersleutel). */
function myLink() {
  if (!room) return "";
  const k = officeKeys.get(me.office);
  let h = "#4." + room.key + "." + room.ah;
  if (k && me.office) h += "." + me.office + "." + k.seed;
  if (admin) h += ".admin." + admin.key.seed;
  return (k || admin) ? linkBase() + h : "";
}
/* V2: na het openen staat er geen sleutel meer in de adresbalk (wel als opslag niet blijvend is). */
let keepKeyInUrl = false;
function hideKeyFromUrl() { if (room && !keepKeyInUrl && location.hash) setUrl(baseUrl()); }
function qrSvg(text) {
  const q = qrcode(0, "M"); q.addData(text, "Byte"); q.make();
  const n = q.getModuleCount(), m = 3, s = n + m * 2;
  let d = "";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += "M" + (c + m) + " " + (r + m) + "h1v1h-1z";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 " + s + " " + s); svg.setAttribute("shape-rendering", "crispEdges");
  svg.setAttribute("role", "img"); svg.setAttribute("aria-label", "QR-code");
  const bg = document.createElementNS(NS, "rect"); bg.setAttribute("width", s); bg.setAttribute("height", s); bg.setAttribute("fill", "#fff");
  const p = document.createElementNS(NS, "path"); p.setAttribute("d", d); p.setAttribute("fill", "#000");
  svg.append(bg, p);
  return svg;
}
let qrOffice = "";
function fillPoster(id) {
  const name = oName(id), rest = activeOffices().filter(o => o.id !== id).map(o => o.id);
  $("posterTitle").textContent = id === me.office ? "Chat mee met " + name : "Hallo " + name + "!";
  $("posterSub").textContent = rest.length ? "Scan de code en chat met " + joinNames(rest) : "Scan de code om mee te chatten";
  const ol = $("posterSteps"); ol.replaceChildren();
  ["1. Richt je telefooncamera op de code", "2. Vul je naam in (mag leeg)", "3. Je chat automatisch mee als " + name].forEach(s => ol.append(el("li", null, s)));
  $("posterQr").replaceChildren(qrSvg(officeLink(id)));
}
function openOfficeQr(id, fromManage) {
  const url = officeLink(id); if (!url) return;
  qrOffice = id;
  if ($("manDlg").open) $("manDlg").close();
  if ($("portalDlg").open) $("portalDlg").close();
  $("qrTitle").textContent = oName(id);
  $("qrBack").classList.toggle("hidden", !fromManage || !admin);
  $("qrLead").textContent = id === me.office ? "Collega's van " + oName(id) + " scannen deze code om mee te chatten namens " + oName(id) + "." : "Hang deze code op het raam richting " + oName(id) + ". Wie hem scant, chat automatisch mee als " + oName(id) + " en kan dat niet zelf veranderen.";
  if (DEMO) { $("fileWarn").textContent = "Dit is de voorbeeldweergave in Claude. Deze QR-code opent de echte Raampost; maak daar je eigen gesprek en QR-codes."; $("fileWarn").classList.remove("hidden"); }
  else $("fileWarn").classList.toggle("hidden", /^https?:$/.test(location.protocol));
  $("qrBox").replaceChildren(qrSvg(url));
  $("qrUrl").textContent = url.length > 90 ? url.slice(0, 60) + "…" : url;
  $("copyBtn").textContent = "Link kopiëren";
  fillPoster(id);
  if (!$("qrDlg").open) $("qrDlg").showModal();
}
function openQrMain() {
  if (canPortal()) { openPortal(); return; }
  if (admin) { openManage(); return; }
  if (me.office && officeKeys.has(me.office)) openOfficeQr(me.office, false);
  else flashHint(idProblem() || "Er is geen QR-code beschikbaar.");
}
$("qrBtn").onclick = openQrMain;
$("qrX").onclick = () => $("qrDlg").close();
$("qrBack").onclick = () => { $("qrDlg").close(); if (canPortal()) openPortal(); else openManage(); };
$("copyBtn").onclick = async () => {
  try { await navigator.clipboard.writeText(officeLink(qrOffice)); $("copyBtn").textContent = "Gekopieerd"; }
  catch (e) { $("copyBtn").textContent = "Kopiëren lukte niet"; }
};
addEventListener("beforeprint", () => { if (room && qrOffice) fillPoster(qrOffice); });
$("printBtn").onclick = () => { fillPoster(qrOffice); $("qrDlg").close(); setTimeout(() => window.print(), 50); };
for (const d of ["qrDlg", "setDlg", "manDlg", "newDlg", "portalDlg"]) $(d).addEventListener("click", e => { if (e.target === $(d)) $(d).close(); });

