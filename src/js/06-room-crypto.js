/* ---------- crypto: room ---------- */
async function seal(obj) {
  const iv = rnd(12);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, room.aes, te.encode(JSON.stringify(obj))));
  return "rp3." + b64u.to(cat(iv, ct));
}
async function unseal(str) {
  if (typeof str !== "string" || !str.startsWith("rp3.") || str.length > 6000) return null;
  try {
    const b = b64u.from(str.slice(4));
    const o = JSON.parse(td.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.slice(0, 12) }, room.aes, b.slice(12))));
    return o && typeof o === "object" ? o : null;
  } catch (e) { return null; }
}
async function topicOf(key) { return "raampost3_" + hex(await sha("raampost3/topic/" + key)).slice(0, 40); }

