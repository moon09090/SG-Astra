# SG Astra – progress file (read this first if you start a new chat)

Project: SG Astra coaching-institute app (Capacitor Android + Firebase). Repo moon09090/SG-Astra, branch `ui-upgrade`.
Firebase project id: sgastra-90b3c · admin login email: sgastra1888@gmail.com · login = ID + PIN.
Build: GitHub Actions -> patch_line.py (ends with exec(open("patch_fb.py").read())) -> patch_fb.py -> patch_voice.py -> patch_safety.py.

## DONE (all tested in a headless browser; Android-only parts are compile-checked only)
- Firebase realtime sync, role rules (firestore.rules), ID+PIN login, Saved/Not-saved tag
- Language Academy bug fixed; Glass Horizon layout + scroll-jump fix; 12 animated themes
- 56 AI tools with own forms, point-card answers, examples, refine, history, share, Report button
- Native voice (text-to-speech); animated vector icons (tabs, page titles)
- Play basics: Safety tab (reports, deletion requests), privacy card, legal pages (legal/), mic permission removed
- SOS: 3-second hold, GPS + battery + category, live location every 5 s (native service), staff banner + Emergency Feed + live map, resolve
- Push client + cloud functions code (functions/) – needs Blaze + google-services.json to go live
- Automatic attendance: admin AutoAttend tab (days/time/radius/classroom GPS), student check-in (app + background alarm),
  auto Present/Absent for everyone, manual override, Locate Student (class hours only), cloud function attendanceTick

## REMAINING
1. Focus Shield: usage-access app blocker, overlay, "Ask Teacher for Access" (15m/30m/1h), teacher approval, admin-only permanent block, tamper alerts, permission guide
2. Icons: replace remaining emoji in headings/buttons; icons for top tools; animated Home; launcher/Play icon
3. Play release: Capacitor 8 / API 36 upgrade (upgrade_api36.sh), new signing key (remove upload-keystore.jks from repo), store listing, Data safety + permission declarations (background location, foreground service location, usage access, overlay), closed test
4. Needs Blaze: deploy functions (functions/DEPLOY.txt), push alerts when apps are closed, AI key proxy

## Upload checklist (GitHub web) – branch ui-upgrade
Upload all .js, style.css, index.html, fb-entry.mjs, patch_*.py, *.java.txt. Do NOT upload apply.sh, legal/, functions/ (until Blaze), upgrade_api36.*.
Paste firestore.rules in Firebase console (Firestore > Rules). sw.js version -> sg-astra-v13.
