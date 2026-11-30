/* ---------- verbinding met de berichtenserver ---------- */
let sinceTs = 0;                 // tijd (seconden) van het nieuwste event dat deze pagina zag
let watchdog = 0;
function setStatus(s) { connStatus = s; $("dot").className = "dot" + (s === "online" ? " on" : s === "offline" ? " off" : ""); renderHeader(); updateHint(); }
function connect() {
  clearTimeout(retryTimer);
  if (es) { es.close(); es = null; }
  if (!room) return;
  if (!navigator.onLine) { setStatus("offline"); return; }
  setStatus("connecting");
  connectedAt = Date.now();
  /* Eerste keer: alles wat de server nog heeft (12 uur). Daarna alleen wat er sinds het laatst
     geziene event bij kwam, met twee minuten overlap. Dubbele berichten worden genegeerd. */
  const since = sinceTs ? String(Math.max(1, sinceTs - 120)) : "all";
  let mine;
  try { mine = es = new EventSource(SERVER + "/" + room.topic + "/sse?since=" + since); }
  catch (e) { scheduleRetry(); return; }
  const touch = () => {
    if (es !== mine) return;
    lastSeen = Date.now(); touchLive();
    if (connStatus !== "online") { retry = 0; setStatus("online"); flushOutbox(); setTimeout(needCheck, 4000); }
  };
  mine.addEventListener("open", touch);
  mine.addEventListener("keepalive", touch);
  mine.onopen = touch;
  mine.onmessage = e => { touch(); const data = e.data; enqueueIn(() => handleEvent(data)); };
  /* Bij een fout zelf opnieuw verbinden (met oplopende wachttijd), zodat de browser niet steeds
     de hele geschiedenis opnieuw ophaalt. */
  mine.onerror = () => { if (es === mine) scheduleRetry(); };
  setTimeout(() => maybeRebroadcast(false), 5000 + Math.random() * 6000);
  setTimeout(rebroadcastScores, 9000 + Math.random() * 9000);
}
function scheduleRetry() {
  if (es) { es.close(); es = null; }
  clearTimeout(retryTimer);
  setStatus(navigator.onLine ? "connecting" : "offline");
  if (!navigator.onLine) return;
  retry = Math.min(retry + 1, 6);
  retryTimer = setTimeout(connect, Math.min(60e3, 1000 * Math.pow(2, retry)) + Math.random() * 1000);
}
/* De server stuurt elke 45 seconden een teken van leven. Blijft dat uit, dan is de verbinding
   stilletjes weggevallen (vaak na slaapstand of bij wisselend netwerk). */
watchdog = setInterval(() => { if (room && es && connStatus === "online" && Date.now() - lastSeen > 80e3) connect(); }, 15e3);
setInterval(() => maybeRebroadcast(false), 15 * 60e3);
addEventListener("online", () => { if (!room) return; connect(); flushOutbox(); });
addEventListener("offline", () => { if (room) { if (es) { es.close(); es = null; } setStatus("offline"); } });
document.addEventListener("visibilitychange", () => {
  if (document.hidden) return;
  unread = 0; document.title = baseTitle;
  if (!room) return;
  if (!es || Date.now() - lastSeen > 30e3) connect();
  flushOutbox();
});

