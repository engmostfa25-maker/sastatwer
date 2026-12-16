# برنامج ويندوز (Tatweer SAS desktop)

نفس كونسول الصالة، نفس الـAPI، على ويندوز، بقاعدة بيانات محلية تشتغل من غير نت.

## إيه اللي جوه
- `src-tauri/` — هيكل Tauri: نافذة، SQLite (tauri-plugin-sql)، تحديث تلقائي (tauri-plugin-updater).
- `scripts/build-web.js` — بيجمع ملفات الموقع نفسها (gym.html, login.html, outbox.js …) في `web/` ويحط سكربت واحد في أول الصفحة.
- `web-src/desktop-shim.js` — بيعرّف `window.__TAURI__.sql` عشان `outbox-storage.js` يكتب في SQLite، وبيحوّل `/api/...` لأصل الـAPI، وبيعمل ping كل ٢٠ ثانية عشان `navigator.onLine` يقول الحقيقة.
- `scripts/smoke-test.ps1` — بيتنفذ على ويندوز في CI: يثبت الـmsi، يفتح البرنامج، ويتأكد إن الصفحة وصلت SQLite، وبياخد سكرين.

## بناء المثبت
```
cd desktop
npm install
npm run tauri build
```
بيطلع في `src-tauri/target/release/bundle/`: `msi\*.msi` و `nsis\*-setup.exe`.

البناء الرسمي بيحصل على ويندوز في GitHub Actions: `.github/workflows/windows-desktop.yml`.

## التحديث التلقائي
`plugins.updater` في `src-tauri/tauri.conf.json` بيقرأ `latest.json` من آخر release.
البناء لازم يكون موقّع: `TAURI_SIGNING_PRIVATE_KEY` و `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` في أسرار المستودع.
