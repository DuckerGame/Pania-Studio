# ผลตรวจ T3 Office → Pania Studio

วันที่ 29 ธันวาคม 2026; upstream commit `b14eb1c1f02933df071f62f32f79ed954dceadd8`
ผู้พัฒนาและตรวจหลัก: Codex; ผู้ตรวจอิสระ: security_review subagent

## ข้อสรุป

ไม่พบหลักฐานตรงของไวรัส, backdoor, คำสั่ง reboot/shutdown หรือการฝังตัวในระบบ
ใน source ที่ตรวจ แต่พบช่องโหว่ dependency และจุดอ่อนด้านการป้องกันข้อมูลส่วนตัว
จึงแก้ก่อนนำ fork มาใช้งาน ผลนี้ไม่ใช่การรับรองว่าปลอดภัย 100%

## ข้อค้นพบและการแก้ไข

| ระดับ | สิ่งที่พบใน upstream | การแก้ใน Pania Studio |
|---|---|---|
| Critical | Vite 8.3.4 อยู่ในช่วงที่มี network-exposed dev-server RCE | Pin Vite 8.3.7 และอัปเดต lockfile; audit เหลือ 0 |
| สูง | Custom API ไม่มี Host/Origin guard ของตัวเอง และอ่าน transcripts/paths/usage | ติด middleware ก่อนทุก API ทั้ง dev/preview ตรวจ loopback, Host+port, Origin, Fetch Metadata, method; ปิด CORS |
| กลาง | YouTube iframe API ถูกโหลดเป็น script ใน origin เดียวกับข้อมูลส่วนตัว | ถอน external script และ playlist; ไม่มี embedded recordings ใน UI |
| กลาง | Cache เก็บ arbitrary thread/timezone keys ไม่จำกัด; force refresh ทำงานซ้อน | จำกัด 256/64 entries, จำกัด ID, validate timezone, coalesce scans และ cooldown 10 วินาที |
| ต่ำ | POST focus เปิด T3 บน macOS ได้โดยไม่มี Origin check | บังคับ same-origin POST; ระบบอื่นตอบ unsupported |
| ต่ำ / hardening | URL/color/thread-ID บางค่าเข้า HTML attributes โดยตรง | ตรวจ GitHub HTTPS URL/สี hex และ escape ID |
| ต่ำ | สคริปต์ analyze-set รับ video ID เป็นส่วนของ path โดยไม่ validate | ถอน downloader/analyzer scripts ที่ไม่ใช้ |

รายละเอียด dependency: [GHSA-p4f5-76q4-ffq7 / CVE-2026-140097](https://github.com/advisories/GHSA-p4f5-76q4-ffq7)
ช่องโหว่นี้มีเงื่อนไขว่า dev server เปิดให้เครือข่ายเข้าถึง ไม่ใช่หลักฐานว่าเจ้าของ upstream ฝัง backdoor

ระหว่าง review แพตช์ ผู้ตรวจพบว่า Connect จับเส้นทางแบบไม่แยกตัวพิมพ์และรับ absolute-form URL
ขณะที่ guard รุ่นแรกตรวจ raw path จึงแก้ให้ตรวจ path ด้วย casing เดียวกันและปฏิเสธ non-origin-form
เพิ่ม regression tests แล้ว ผู้ตรวจอิสระ recheck และไม่พบ blocker คงเหลือในขอบเขตนี้

## สิ่งที่ตรวจเกี่ยวกับ hack/virus/reboot

- ตรวจ command execution, file reads/writes, outbound requests, HTML injection sinks,
  startup/install scripts, lockfile และ GitHub workflows ใน source
- `process.kill(pid, 0)` เป็นการตรวจว่า process ยังอยู่ ไม่ใช่คำสั่ง kill/reboot
- คำสั่ง runtime ใช้ `execFile` พร้อม arguments แยก: GitHub CLI และการเปิด T3 บน macOS
- SQLite ใช้ `readOnly: true` และ `PRAGMA query_only = ON`
- ไม่พบ registry startup, scheduled tasks, persistence payload, shell ดาวน์โหลดรันเงียบ
  หรือ endpoint แปลกที่ส่ง transcript ออกตาม source ที่ตรวจ
- Root package ไม่มี preinstall/install/postinstall; dependency fsevents มี install script
  จึงติดตั้งด้วย `--ignore-scripts` (build บน Windows ผ่าน)
- ทดสอบ UI จำลองโดยบล็อกและบันทึกคำขอภายนอก: ไม่พบ external requests หรือ page errors

## ค่าเริ่มต้นหลังแก้

ไม่อ่านข้อมูล T3 จริงจนกว่าจะใช้ `--live`; GitHub ต้องใช้ `--github` แยก
Weather เป็น simulation; เลือก Real จึงส่งพิกัดให้ Open-Meteo
ฟอนต์โหลดจากไฟล์ local; ไม่มี YouTube script; GitHub Pages ต้องสั่งเอง
รักษา MIT License และเครดิต Felix Gollnhuber

## หลักฐานการทดสอบ

- Node 24.18.0 / Windows / build-cache-temp อยู่ E: ผ่าน Build-Env.ps1
- `npm ci --ignore-scripts`: ผ่านก่อนแก้ dependency
- `npm install vite@8.3.7 --save-exact --ignore-scripts --no-fund`: ผ่าน
- `npm run build`: typecheck + production build ผ่าน
- `npm test`: 4 tests ผ่าน รวม HTTP requests หลายกรณีใน dev/preview,
  Host/Origin ต่าง origin/port, opaque Origin, Fetch Metadata, methods,
  uppercase paths, absolute-form, ปิด/เปิด live ด้วย empty temporary T3 home,
  local-data opt-in, config ที่พยายามเปิด LAN/CORS และ HTML URL/color sanitization
- `node tests/ui-smoke.mjs`: ผ่านบน headless Microsoft Edge;
  title/HUD แสดง Pania Studio, ไม่พบ page errors หรือคำขอภายนอกใน demo session
- `npm audit`: ก่อนแก้ 1 Critical; หลังแก้ 0 known vulnerabilities
- รายงาน audit JSON ในเครื่อง: `E:/PaniaLand/builds/studio-dependency-audit*.json`
- Independent review: upstream source, แพตช์ และ recheck route guard; ผู้ตรวจไม่ได้รันทดสอบเอง

## ข้อจำกัดที่ยังเหลือ

- ไม่ได้ audit source/binary ของทุก transitive dependency หรือรัน antivirus/forensics
- ไม่ได้ทดสอบข้อมูล T3 จริงหรือ compatibility ของ SQLite schema รุ่นที่ติดตั้งบนเครื่องนี้
- ไม่มี login: local processes/users ที่เข้าถึง loopback ยังอ่านได้เมื่อเปิด live
  ห้ามเผยแพร่ผ่าน tunnel/proxy หรือเปิดเป็นบริการหลายผู้ใช้
- Dev server ใช้เพื่อพัฒนา; ใช้ `npm start` สำหรับการใช้งานปกติ
- GitHub Actions ยังอ้าง action version tags ตาม upstream ไม่ได้ pin commit SHA
- Live macOS focus และพฤติกรรมบน Linux/macOS ยังไม่ได้ทดสอบ
- Audit 0 หมายถึงไม่พบ advisory ที่รู้จัก ณ วันที่ตรวจ ไม่ได้พิสูจน์ว่าไม่มี malware

2026-12-29 follow-up: no dependencies changed for the current-runtime art viewer.
Local server/security regression tests passed 4/4. A fresh npm audit attempt
failed to resolve registry.npmjs.org (ENOTFOUND); the previous audit result is not
a new online verification.
