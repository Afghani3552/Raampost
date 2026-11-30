/* ---------- avatars ---------- */
const PALETTE = ["#5851db", "#0a7cff", "#e1306c", "#f77737", "#16a34a", "#0891b2", "#9333ea", "#dc2626", "#ca8a04", "#0d9488"];
function initials(name) { const w = String(name).replace(/[^\p{L}\p{N} ]/gu, " ").trim().split(/\s+/).filter(Boolean); if (!w.length) return "?"; return (w[0][0] + (w.length > 1 ? w[w.length - 1][0] : (w[0][1] || ""))).toUpperCase(); }
function colorOf(key) { let h = 0; for (const c of String(key)) h = (h * 31 + c.charCodeAt(0)) | 0; return PALETTE[(h >>> 0) % PALETTE.length]; }
function paintAv(node, name, key) { node.textContent = initials(name); node.style.background = colorOf(key || name); }
function setAvImg(node, url) { node.textContent = ""; node.style.background = 'center / cover no-repeat url("' + url + '"), var(--other)'; }
/* kantoor: logo als dat er is, anders letters */
function paintOffice(node, oid) { const url = assetUrl("o:" + oid); if (url) setAvImg(node, url); else paintAv(node, oName(oid), oid); }
function avEl(oid, cls) { const a = el("div", "av" + (cls ? " " + cls : "")); paintOffice(a, oid); a.setAttribute("aria-hidden", "true"); return a; }
/* medewerker: eigen foto, anders een standaard-avatar, anders het kantoor */
function personAv(oid, name, cls) {
  const a = el("div", "av" + (cls ? " " + cls : "")), url = personImg(oid, name);
  if (url) setAvImg(a, url); else paintOffice(a, oid);
  a.setAttribute("aria-hidden", "true"); return a;
}
function groupAv(ids) {
  if (!ids.length) { const a = el("div", "av"); a.textContent = "R"; a.style.background = "linear-gradient(180deg,#a033ff,#0a7cff)"; return a; }
  if (ids.length === 1) return avEl(ids[0]);
  const g = el("div", "gav"); g.append(avEl(ids[0]), avEl(ids[1])); return g;
}

