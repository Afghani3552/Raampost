// Controleert dat de eigen P-256-berekening (openbare sleutel uit d) precies gelijk is aan WebCrypto.
// Draaien: node tests/p256.test.mjs
import fs from "fs";
import { webcrypto as crypto } from "crypto";

const src = fs.readFileSync(new URL("../src/js/02-sign.js", import.meta.url), "utf8");
const start = src.indexOf("const P256 = (() => {");
const end = src.indexOf("})();", start) + 5;
if (start < 0 || end < 5) throw new Error("P256-blok niet gevonden");
const hex = u8 => Array.from(u8, b => b.toString(16).padStart(2, "0")).join("");
const P256 = new Function("hex", src.slice(start, end) + "\nreturn P256;")(hex);
const b64 = s => Buffer.from(s, "base64url");

let ok = 0;
const N = Number(process.env.N || 200);
for (let i = 0; i < N; i++) {
  const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const j = await crypto.subtle.exportKey("jwk", kp.privateKey);
  const [x, y] = P256.pub(new Uint8Array(b64(j.d)));
  if (Buffer.from(x).toString("base64url") !== j.x || Buffer.from(y).toString("base64url") !== j.y) {
    console.error("FOUT bij sleutel", i, j.d);
    process.exit(1);
  }
  ok++;
}
// randgevallen: d = 1 geeft G, d = 0 en d >= n worden geweigerd
const one = new Uint8Array(32); one[31] = 1;
const [gx] = P256.pub(one);
if (hex(gx) !== "6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296") { console.error("FOUT: 1·G"); process.exit(1); }
for (const bad of [new Uint8Array(32), Uint8Array.from(Buffer.from("ffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551", "hex"))]) {
  let threw = false; try { P256.pub(bad); } catch (e) { threw = true; }
  if (!threw) { console.error("FOUT: ongeldige d werd geaccepteerd"); process.exit(1); }
}
console.log(`p256 ok: ${ok} sleutels gelijk aan WebCrypto, randgevallen ok`);
