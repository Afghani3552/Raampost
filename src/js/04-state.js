/* ---------- state ---------- */
let room = null;                 // {key, ah, topic, aes}
let roster = null, rosterRaw = null;
let cfg = null, cfgRaw = null;   // gespreksinstellingen van de beheerder (titel, mededeling, uitdaging aan/uit)
let me = { office: "", name: "", seen: 0 };
let admin = null;                // {key:{priv,pub,seed}, offices:{id:seed}, saved:bool}
const officeKeys = new Map();    // id -> {priv,pub,seed}
const msgs = new Map(), deleted = new Map(), reacts = new Map();
const delObjs = new Map();       // id -> ondertekend verwijderbericht (om door te kunnen geven)
let pending = [];
let prefs = store.get("rp.prefs", { sound: true });
let es = null, connStatus = "connecting", retry = 0, retryTimer = 0, lastSeen = 0, connectedAt = 0;
let rosterSeenAt = 0, cfgSeenAt = 0, lastRebroadcast = 0;
let unread = 0, rendered = new Set(), firstRender = true, winDraft = "", winOpen = false;
const baseTitle = document.title;
const K = s => "rp3." + s + "." + room.topic;

