/* ---------- handtekeningen (ECDSA P-256) ---------- */
const EC = { name: "ECDSA", namedCurve: "P-256" }, SIG = { name: "ECDSA", hash: "SHA-256" };

/* Een kantoor- of beheersleutel reist in de link als alleen het geheime getal d (32 bytes, 43 tekens).
   Het openbare deel (x, y) = d·G rekenen we hier zelf uit, zodat de QR-code veel kleiner kan.
   Het is dezelfde sleutel als voorheen: alleen de verpakking in de link is korter. */
const P256 = (() => {
  const p = 0xffffffff00000001000000000000000000000000ffffffffffffffffffffffffn;
  const n = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;
  const G = [0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296n, 0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5n, 1n];
  const mod = a => { a %= p; return a < 0n ? a + p : a; };
  const pow = (b, e) => { let r = 1n; b = mod(b); while (e > 0n) { if (e & 1n) r = r * b % p; b = b * b % p; e >>= 1n; } return r; };
  const dbl = P => {
    const [X, Y, Z] = P; if (Z === 0n || Y === 0n) return [0n, 1n, 0n];
    const YY = Y * Y % p, S = 4n * X * YY % p, ZZ = Z * Z % p, M = 3n * mod(X - ZZ) * (X + ZZ) % p;
    const X3 = mod(M * M - 2n * S);
    return [X3, mod(M * (S - X3) - 8n * YY * YY), 2n * Y * Z % p];
  };
  const add = (P, Q) => {
    if (P[2] === 0n) return Q; if (Q[2] === 0n) return P;
    const [X1, Y1, Z1] = P, [X2, Y2, Z2] = Q, Z1Z1 = Z1 * Z1 % p, Z2Z2 = Z2 * Z2 % p;
    const U1 = X1 * Z2Z2 % p, U2 = X2 * Z1Z1 % p, S1 = Y1 * Z2 % p * Z2Z2 % p, S2 = Y2 * Z1 % p * Z1Z1 % p;
    if (U1 === U2) return S1 === S2 ? dbl(P) : [0n, 1n, 0n];
    const H = mod(U2 - U1), R = mod(S2 - S1), HH = H * H % p, HHH = H * HH % p, V = U1 * HH % p;
    const X3 = mod(R * R - HHH - 2n * V);
    return [X3, mod(R * (V - X3) - S1 * HHH), Z1 * Z2 % p * H % p];
  };
  const big = u8 => BigInt("0x" + (hex(u8) || "0"));
  const bytes = x => { const h = x.toString(16).padStart(64, "0"); const u = new Uint8Array(32); for (let i = 0; i < 32; i++) u[i] = parseInt(h.slice(i * 2, i * 2 + 2), 16); return u; };
  function pub(d32) {
    const d = big(d32); if (d <= 0n || d >= n) throw new Error("key");
    let R = [0n, 1n, 0n];
    for (let i = 255; i >= 0; i--) { R = dbl(R); if ((d >> BigInt(i)) & 1n) R = add(R, G); }
    const zi = pow(R[2], p - 2n), zi2 = zi * zi % p;
    return [bytes(R[0] * zi2 % p), bytes(R[1] * zi2 % p * zi % p)];
  }
  return { pub };
})();

async function genKey() {
  const kp = await crypto.subtle.generateKey(EC, true, ["sign", "verify"]);
  const j = await crypto.subtle.exportKey("jwk", kp.privateKey);
  const pub = new Uint8Array(await crypto.subtle.exportKey("raw", kp.publicKey));
  return { priv: kp.privateKey, pub: b64u.to(pub), seed: b64u.to(b64u.from(j.d)) };
}
const keyCache = new Map();
/* Laadt een sleutel uit de link of de opslag: 43 tekens (alleen d) of 128 tekens (oude vorm d‖x‖y). */
async function loadKey(secret) {
  if (keyCache.has(secret)) return keyCache.get(secret);
  const u = b64u.from(secret);
  let d, x, y;
  if (u.length === 32) { d = u; [x, y] = P256.pub(u); }
  else if (u.length === 96) { d = u.slice(0, 32); x = u.slice(32, 64); y = u.slice(64); }
  else throw new Error("key");
  const jwk = { kty: "EC", crv: "P-256", d: b64u.to(d), x: b64u.to(x), y: b64u.to(y), ext: true };
  const priv = await crypto.subtle.importKey("jwk", jwk, EC, false, ["sign"]);
  const k = { priv, pub: b64u.to(cat(new Uint8Array([4]), x, y)), seed: b64u.to(d) };
  keyCache.set(secret, k);
  return k;
}
const pubCache = new Map();
async function pubKey(b) { let k = pubCache.get(b); if (!k) { k = await crypto.subtle.importKey("raw", b64u.from(b), EC, false, ["verify"]); pubCache.set(b, k); } return k; }
async function signArr(priv, arr) { return b64u.to(new Uint8Array(await crypto.subtle.sign(SIG, priv, te.encode(JSON.stringify(arr))))); }
async function verifyArr(pub, arr, sig) {
  try { if (typeof sig !== "string" || typeof pub !== "string") return false; return await crypto.subtle.verify(SIG, await pubKey(pub), b64u.from(sig), te.encode(JSON.stringify(arr))); }
  catch (e) { return false; }
}
async function adminHash(pubB64) { return b64u.to((await shaB(b64u.from(pubB64))).slice(0, 16)); }
const rosterArr = r => ["roster", r.v, r.t, r.a, JSON.stringify(r.offices)];
const cfgArr = c => ["cfg", c.v, c.t, c.a, c.c];
function arrOf(o) {
  if (o.k === "msg") return ["msg", o.id, o.o, o.name, o.text, o.t, o.by];
  if (o.k === "react") return ["react", o.id, o.o, o.v, o.t, o.by];
  if (o.k === "del") return ["del", o.id, o.o, o.t, o.by];
  if (o.k === "score") return ["score", o.g, o.d, o.pz, o.p, o.name, o.o, o.s, o.ms, o.h, o.st, o.t, o.by];
  return null;
}

