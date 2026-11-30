/* ---------- configuratie ---------- */
const SERVER = "https://ntfy.sh";
const DEMO = false;
const APP_VERSION = "/*%%VERSION%%*/";
/* V1: zodra de app op een eigen adres staat (bijv. https://raampost.pages.dev/), vul je dat hier in.
   Oude adressen sturen bezoekers dan door, inclusief hun kantoor- en beheersleutel. */
const CANONICAL_URL = "";
const LIVE_URL = CANONICAL_URL || "https://afghani3552.github.io/Raampost/";
const MAX_LEN = 500, HIST_MAX = 600, GROUP_MS = 5 * 60e3, SEP_MS = 20 * 60e3, MAX_OFFICES = 12;
const POST_MAX = 3800;            // ntfy.sh maakt van berichten boven 4096 bytes een bijlage
const CACHE_MS = 12 * 3600e3;     // ntfy.sh bewaart berichten standaard 12 uur
/* Namen die alleen een apparaat met de beheersleutel mag gebruiken. */
const RESERVED_NAMES = ["mustafa"];
/* Berichten van vóór de invoering van de gereserveerde naam (30 nov 2026, 15:00 UTC) hebben nog geen
   beheerhandtekening. Die blijven gewoon zichtbaar, zodat oude geschiedenis niet verdwijnt. */
const RESERVED_SINCE = Date.UTC(2026, 10, 30, 15, 0);

/* ---------- opslag ---------- */
const $ = id => document.getElementById(id);
const memStore = new Map();
let lsOk = true; try { localStorage.setItem("rp.t", "1"); lsOk = localStorage.getItem("rp.t") === "1"; localStorage.removeItem("rp.t"); } catch (e) { lsOk = false; }
const store = {
  get(k, d) { try { let v = null; if (lsOk) try { v = localStorage.getItem(k); } catch (e) {} if (v == null && memStore.has(k)) v = memStore.get(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { const s = JSON.stringify(v); if (lsOk) try { localStorage.setItem(k, s); memStore.delete(k); return true; } catch (e) {} memStore.set(k, s); return false; },
  del(k) { memStore.delete(k); try { localStorage.removeItem(k); } catch (e) {} }
};
/* true als een waarde echt in localStorage staat (en een herlaadbeurt overleeft) */
function persisted(k) { if (!lsOk) return false; try { return localStorage.getItem(k) != null; } catch (e) { return false; } }
function setUrl(u) { if (DEMO) return; try { history.replaceState(null, "", u); } catch (e) {} }
const baseUrl = () => location.href.split("#")[0].split("?")[0];

/* ---------- hulpjes ---------- */
const te = new TextEncoder(), td = new TextDecoder();
const b64u = {
  to(u8) { let s = ""; for (const b of u8) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); },
  from(str) { str = String(str).replace(/-/g, "+").replace(/_/g, "/"); while (str.length % 4) str += "="; const s = atob(str); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
};
const shaB = async u8 => new Uint8Array(await crypto.subtle.digest("SHA-256", u8));
const sha = s => shaB(te.encode(s));
const hex = u8 => Array.from(u8, b => b.toString(16).padStart(2, "0")).join("");
const rnd = n => crypto.getRandomValues(new Uint8Array(n));
const cat = (...a) => { const o = new Uint8Array(a.reduce((s, x) => s + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
const newId = () => Date.now().toString(36) + b64u.to(rnd(6));
const clip = (s, n) => String(s == null ? "" : s).replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim().slice(0, n);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const NS = "http://www.w3.org/2000/svg";
function icon(d, cls) { const s = document.createElementNS(NS, "svg"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("class", cls || "ico"); const p = document.createElementNS(NS, "path"); p.setAttribute("d", d); s.append(p); return s; }
const I_HEART = "M12 20s-7-4.4-9.2-8.6C1.4 8.6 3 5 6.6 5c2.1 0 3.5 1.2 4.4 2.6h.1C12 6.2 13.4 5 15.5 5 19 5 20.6 8.6 19.2 11.4 17 15.6 12 20 12 20z";
const I_MORE = "M5 12h.01M12 12h.01M19 12h.01";
const I_QR = "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM18 18h3v3";
const I_LOCK = "M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5z";
/* 22 tekens = 16 bytes; sleutels: 43 tekens (32 bytes, linkversie 4) of 128 tekens (96 bytes, versie 3) */
const RE_KEY = /^[A-Za-z0-9_-]{22}$/, RE_SECRET = /^(?:[A-Za-z0-9_-]{43}|[A-Za-z0-9_-]{128})$/, RE_OID = /^[A-Za-z0-9_-]{4,12}$/;
const normName = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]/g, "");
const isReserved = name => RESERVED_NAMES.includes(normName(name));

/* fouten die nergens worden opgevangen: niet stil laten verdwijnen */
addEventListener("unhandledrejection", e => { console.warn("Raampost:", e.reason); });
addEventListener("error", e => { console.warn("Raampost:", e.message); });

