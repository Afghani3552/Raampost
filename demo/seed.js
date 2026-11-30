
/* ---------- voorbeeldversie in Claude ---------- */
async function seedDemo() {
  try { for (const k of Object.keys(localStorage)) if (k.startsWith("rp3.")) localStorage.removeItem(k); } catch (e) {}
  await createRoom("Jouw kantoor", "De overkant", "Mustafa");
  if ($("qrDlg").open) $("qrDlg").close();
  if ($("manDlg").open) $("manDlg").close();
  const other = activeOffices().find(o => o.id !== me.office).id;
  const kB = officeKeys.get(other), kA = officeKeys.get(me.office);
  const send = async (key, obj) => { obj.by = "o"; obj.sig = await signArr(key.priv, arrOf(obj)); if (isReserved(obj.name)) obj.as = await signArr(admin.key.priv, arrOf(obj)); await post(obj); return obj; };
  const say = (key, oid, name, text, ago) => send(key, { k: "msg", id: newId(), o: oid, name, text, t: Date.now() - Math.round(ago * 60e3) });
  await say(kB, other, "Sanne", "Hallo overkant! 👋 We zagen jullie QR-code op het raam.", 52);
  await say(kB, other, "Sanne", "Wat een leuk idee dit 😄", 51.5);
  const mine = await say(kA, me.office, "Mustafa", "Haha welkom! Zin in koffie straks?", 47);
  await say(kB, other, "Bram", "Altijd! Om 15:00 bij de lift?", 45);
  await send(kB, { k: "react", id: mine.id, o: other, v: 1, t: Date.now() - 44 * 60e3 });
  await say(kB, other, "Lotte", "Wie wint er vandaag de Dagelijkse uitdaging? 🧩", 6);
  const pz = await dailyPuzzle(dayKey());
  for (const [name, ms, ago] of [["Lotte", 80000, 30], ["Sanne", 122000, 12]])
    await send(kB, { k: "score", g: pz.g, d: pz.d, pz: pz.pz, p: b64u.to(rnd(9)), name, o: other, s: scoreFor(ms, 0, 0), ms, h: 0, st: "solved", t: Date.now() - ago * 60e3 });
  const LINES = ["Haha, goed plan! 😄", "Zwaaien jullie even? 👋", "We zien jullie lampen branden 💡", "Klinkt goed!", "Tot zo bij het raam!", "❤️"];
  const NAMES = ["Sanne", "Bram", "Lotte"];
  let replies = 0;
  const reply = () => { if (replies >= 8) return; const i = replies++; setTimeout(() => say(kB, other, NAMES[i % 3], LINES[i % LINES.length], 0).then(() => scheduleRender()), 1800 + Math.random() * 1600); };
  $("form").addEventListener("submit", () => { if (txt.value.trim()) reply(); }, true);
  $("heartBtn").addEventListener("click", reply);
  $("winForm").addEventListener("submit", () => { if ($("winIn").value.trim()) reply(); }, true);
}
if (DEMO) {
  const bar = el("div", "demobar");
  const a = el("a", null, "Open de echte Raampost ↗"); a.href = LIVE_URL; a.target = "_blank"; a.rel = "noopener";
  bar.append(el("span", null, "Voorbeeldweergave in Claude: berichten blijven op dit scherm."), a);
  document.body.prepend(bar);
  $("printBtn").classList.add("hidden");
}
