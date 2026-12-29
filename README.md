# Pania Studio

ออฟฟิศ 3D สำหรับดูสถานะผู้ช่วย AI ใน T3 Code หน้าจอ มุมกล้อง และการทำงานเหมือน T3 Office ต้นฉบับ เปลี่ยนตัวละคร ฉาก และภาพเป็นแบบ Pania Land
Fork จาก [T3 Office](https://github.com/felixgollnhuber/t3-office) โดย Felix Gollnhuber ภายใต้ MIT License
ไม่ใช่ผลิตภัณฑ์ทางการของ T3 Code

## เริ่มใช้งานบน Windows

ต้องมี Node.js 22.13 ขึ้นไป (ทดสอบด้วย 24.18.0) และ Godot 4.7.2 สำหรับส่งออกโมเดลจาก Client ตั้ง `GODOT_BIN` หากโปรแกรมอยู่คนละตำแหน่ง

```powershell
cd E:\PaniaLand\studio
. 'E:\PaniaLand\Build-Env.ps1'
npm ci --ignore-scripts
npm run assets:import
npm start
```

ค่าเริ่มต้นเปิดข้อมูลจำลอง ไม่อ่านบทสนทนาจริงและไม่เรียก GitHub
เปิด URL ที่แสดงใน terminal (ปกติ http://127.0.0.1:5173)

หน้าแรกคือ Cafe Office แบบ isometric พนักงานใช้โมเดล Human ปัจจุบันของเกม ภาพเรียบเต็มความละเอียด ไม่ใช่ pixel art
ปรับความคมชัดได้ใน Settings หรือ `?sharpness=1` (ค่าเริ่มต้นเลือกให้เอง)

**ชื่อบนหัว** เป็นตัวย่อตำแหน่งตามงานที่ทำ คนที่ตำแหน่งซ้ำมีเลขต่อท้าย ผู้ช่วยขึ้นต้นด้วย `Asst.`

| ย่อ | ตำแหน่ง | ย่อ | ตำแหน่ง |
|---|---|---|---|
| TL | Team Lead | GDEV | Game Developer |
| BE | Backend Developer | FE | Frontend Developer |
| MOB | Mobile Developer | TOOL | Tools Developer |
| DEV | Developer | QA | Quality Assurance |
| CR | Code Reviewer | SEC | Security Engineer |
| OPS | DevOps Engineer | DBA | Database Administrator |
| UX | UX/UI Designer | LD | Level Designer |
| GD | Game Designer | ART | Game Artist |
| AUD | Audio Designer | TW | Technical Writer |
| DA | Data Analyst | | |

**AI usage** (มุมขวาบน แทน DJ booth เดิม) แสดงโควตาของ AI แต่ละเจ้าตามหน้า Limits ของแอปมือถือ T3 Code:
เหลือ/ใช้ไปกี่เปอร์เซ็นต์ ขีดบนแถบคือจุดที่ควรอยู่หากใช้สม่ำเสมอ ลายเฉียงคือส่วนที่จะได้คืนเมื่อรีเซ็ต
เพลง lo-fi ยังอยู่ ใช้ปุ่ม `m` เล่น/หยุด, `n` เพลงถัดไป, `l` ถูกใจ หรือเปิดใน Settings

โมเดลส่งออกไว้ใน `public/pania-people/` ไม่แก้ต้นฉบับและไม่รวมไว้ใน public Git หากไม่มีไฟล์นี้จะใช้คนทรงกล่องของต้นฉบับแทน
เครื่องใหม่ต้องมี `../client` หรือรัน `npm run assets:import -- <path-to-client>`
ดูแหล่งที่มาและขอบเขตลิขสิทธิ์ใน [Pania assets](docs/PANIA-ASSETS.md)

```powershell
npm start -- --live             # อ่านข้อมูล T3 และ usage ในเครื่อง
npm start -- --live --github    # เพิ่มการอ่าน GitHub ผ่าน gh ที่ล็อกอินไว้
npm start -- --no-open          # ไม่เปิด browser อัตโนมัติ
npm start -- --port 5180        # เลือกพอร์ต
```

`--live` อนุญาตให้อ่านชื่อ thread, prompts, tool calls, paths และ usage จาก
`~/.t3`, `~/.claude/projects`, `~/.codex/sessions` แบบ read-only
ไม่ได้สั่งงาน agent หรือแก้ข้อมูลเกม ยังใช้ schema ของ upstream และยังไม่ได้ทดสอบกับฐานข้อมูลจริงบนเครื่องนี้

## สิ่งที่ปรับใน fork

- ชื่อแอปและหน้าออฟฟิศเป็น Pania Studio; ทีมจำลองเป็น Client, Server, Website และ Studio
- อัปเดต Vite เป็น 8.3.7 แก้ช่องโหว่ที่ตรวจพบใน dependency เดิม
- ผูกพอร์ตกับ 127.0.0.1 ตรวจ Host, Origin, Fetch Metadata และ HTTP method ก่อน API ทุกตัว
- ต้องเปิดอ่านข้อมูลจริงและ GitHub โดยระบุ flag; CORS ปิด
- ถอนตัวเล่น YouTube และเครื่องมือดาวน์โหลดชุดเพลง; radio สังเคราะห์เดิมยังอยู่
- สภาพอากาศจำลองเป็นค่าเริ่มต้น หากเลือก Real จะส่งพิกัดให้ Open-Meteo
- จำกัด cache/ความถี่การสแกน usage; ตรวจ URL และ escape attributes
- GitHub Pages ต้องสั่งเอง ไม่มีการ deploy เมื่อ push

## พัฒนาและตรวจสอบ

```powershell
. 'E:\PaniaLand\Build-Env.ps1'
npm run dev
npm run build
npm test
node tests/ui-smoke.mjs   # ต้อง build ก่อน และมี Microsoft Edge
npm audit
```

สำหรับ dev mode ใช้ `$env:PANIA_LOCAL_DATA='1'` และ `$env:PANIA_GITHUB='1'` เฉพาะ process เมื่อต้องการแต่ละ integration
Build อยู่ใน `dist/` บน E: คีย์ลัด `,` เปิด settings, `b` ดู usage, `c` สลับกล้องอัตโนมัติ
หน้าจอเป็น English/German ตาม upstream
GitHub pinboard ใช้ `office.config.json` ตามตัวอย่าง ไฟล์จริงถูก gitignore
อย่าเปิดพอร์ตผ่าน tunnel หรือ reverse proxy; แอปไม่มี login สำหรับผู้ใช้หลายคน
โปรแกรมหรือผู้ใช้อื่นที่เข้าถึง loopback ของเครื่องเดียวกันยังอ่าน API ได้เมื่อเปิด `--live`

## เอกสาร

- [ผลตรวจความปลอดภัย](docs/SECURITY-REVIEW.md)
- [ตัวละครและ assets จริง](docs/PANIA-ASSETS.md)
- [ขอบเขตงานและการส่งมอบ](docs/HANDOFF.md)
- [เอกสาร upstream เดิม](docs/UPSTREAM-README.md) — บางคำสั่งและฟีเจอร์เปลี่ยนแล้วใน fork
- [MIT License](LICENSE) — รักษาเครดิตเจ้าของเดิม
