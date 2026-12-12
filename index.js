// SG Astra cloud functions (needs the Firebase Blaze plan). Sends push alerts to teachers and admin.
const { onDocumentCreated } = require("firebase-functions/v2/firestore");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { setGlobalOptions } = require("firebase-functions/v2");
const admin = require("firebase-admin");

admin.initializeApp();
setGlobalOptions({ region: "asia-south1", maxInstances: 5 });
const db = admin.firestore();

async function send(tokens, title, body, data) {
  tokens = [...new Set(tokens.filter(Boolean))];
  if (!tokens.length) return;
  for (let i = 0; i < tokens.length; i += 500) {
    const chunk = tokens.slice(i, i + 500);
    const res = await admin.messaging().sendEachForMulticast({
      tokens: chunk,
      notification: { title, body },
      data: Object.fromEntries(Object.entries(data || {}).map(([k, v]) => [k, String(v)])),
      android: { priority: "high", notification: { channelId: "sga_alerts", sound: "default" } },
    });
    const dead = [];
    res.responses.forEach((r, j) => {
      const code = (r.error && r.error.code) || "";
      if (!r.success && /registration-token-not-registered|invalid-registration-token/.test(code)) dead.push(chunk[j]);
    });
    await Promise.all(dead.map((t) => db.collection("tokens").doc(t).delete()));
  }
}

const tokensOf = async (q) => (await q.get()).docs.map((d) => d.data().tok);

// A student pressed SOS: alert the student's teachers (all teachers if none are assigned) and the admin.
exports.onSos = onDocumentCreated("sos/{id}", async (ev) => {
  const d = ev.data && ev.data.data();
  if (!d) return;
  const col = db.collection("tokens");
  let teachers;
  if (Array.isArray(d.tids) && d.tids.length) {
    teachers = [];
    for (let i = 0; i < d.tids.length; i += 10) {
      teachers = teachers.concat(await tokensOf(col.where("role", "==", "teacher").where("pid", "in", d.tids.slice(i, i + 10))));
    }
  } else {
    teachers = await tokensOf(col.where("role", "==", "teacher"));
  }
  const adminTokens = await tokensOf(col.where("role", "==", "admin"));
  await send(teachers.concat(adminTokens), "🚨 Emergency: " + (d.name || "Student"), "Student pressed SOS. Tap to see the live location.", { tab: "Emergency", sos: ev.params.id });
});

// ---- Automatic attendance on the server: marks Present (inside the radius) and Absent (after the grace time).
const attId = (k) => encodeURIComponent(k).replace(/%/g, "~");
exports.attendanceTick = onSchedule({ schedule: "every 1 minutes", timeZone: "Asia/Kolkata" }, async () => {
  const now = new Date(Date.now() + 5.5 * 3600e3); // India time, read with the UTC getters
  const dow = now.getUTCDay();
  const min = now.getUTCHours() * 60 + now.getUTCMinutes();
  const date = new Date().toISOString().slice(0, 10); // same UTC date the app uses for attendance keys
  const batches = (await db.collection("batches").get()).docs.map((d) => d.data());
  for (const b of batches) {
    const s = b.sch;
    if (!s || !s.on || !b.loc || b.loc.lat == null || !Array.isArray(s.days) || !s.days.includes(dow)) continue;
    const st = s.st, en = s.st + s.dur, grace = s.grace || 10;
    if (min < st - 3 || min > en) continue;
    for (const sid of b.sids || []) {
      const key = date + "|" + b.id + "|" + sid;
      const ref = db.collection("att").doc(attId(key));
      const cur = await ref.get();
      if (cur.exists && cur.data().s === "m") continue; // a teacher marked this by hand
      const ci = await db.collection("checkins").doc(date + "_" + b.id + "_" + sid).get();
      if (ci.exists && ci.data().ok) {
        if (!cur.exists || cur.data().v !== 1) await ref.set({ k: key, v: 1, s: "a" });
      } else if (min >= st + grace && !cur.exists) {
        await ref.set({ k: key, v: 0, s: "a" });
      }
    }
  }
  const cutoff = Date.now() - 3600e3;
  for (const c of ["live", "locreq"]) {
    const old = await db.collection(c).where(c === "live" ? "ut" : "until", "<", cutoff).get();
    await Promise.all(old.docs.map((d) => d.ref.delete()));
  }
});
