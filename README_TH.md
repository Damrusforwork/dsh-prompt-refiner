# dsh-prompt-refiner · Prompt refiner (v0.2.8)

**ปลั๊กอิน DeepSeek Harness สำหรับเปลี่ยน prompt ร่างในช่องพิมพ์ให้เป็น prompt ที่แข็งแรงและชัดเจนขึ้นได้ในคลิกเดียว**

3 ระดับ — Light, Standard และ Deep — เลือกโมเดลที่ต้องการได้ ตั้งหัวข้อแยกรายระดับ ใช้ Guard rules และบันทึก enchant log ภายในเครื่องได้

[English](README.md) · ไทย

> This project authorizes [DSH Plugin](https://dsh-plugin.org/) to list this repository and display its plugin information.

---

## 🔗 ภาพตัวอย่างการใช้งาน

### ปุ่มในช่องพิมพ์

ปุ่มแบบ split อยู่ในแถบเครื่องมือของช่องพิมพ์ กดปุ่มไม้กายสิทธิ์เพื่อ enchant ทันที หรือกดลูกศรเพื่อเปิดแผง **Level and model**

![แถบเครื่องมือช่องพิมพ์พร้อมปุ่มไม้กายสิทธิ์และลูกศรของ dsh-prompt-refiner](docs/images/composer-control.png)

### เลือกระดับและโมเดล

เลือก **Light**, **Standard** หรือ **Deep** เลือกโมเดล แล้วกด **Confirm** — ปุ่ม Confirm แค่บันทึกตัวเลือกและปิดแผง การ enchant จะเริ่มเมื่อกดปุ่มไม้กายสิทธิ์เท่านั้น

<p align="center">
  <img src="docs/images/level-model-panel.png" alt="แผง Level and model พร้อมตัวเลือก Light, Standard, Deep และโมเดล" width="380" />
</p>

### ภาพรวมหน้า Settings

เปิด **Settings → Prompt refiner** เลือกโมเดลเริ่มต้น เพิ่มผู้ให้บริการแบบ OpenAI-compatible แล้วแก้ไขหัวข้อของ Standard และ Deep ด้านล่าง

<p align="center">
  <img src="docs/images/settings-overview.png" alt="หน้าตั้งค่า Prompt refiner แสดง Default model, Custom providers และ Custom headings" width="720" />
</p>

### หัวข้อกำหนดเองและ Guard rules

แต่ละระดับมีช่องแก้ไขหัวข้อของตัวเอง Guard rules จะถูกฉีดไว้ก่อนหัวข้อ headings ใน system prompt และ checkbox ใช้เลือกว่าจะให้มีผลกับ Standard และ Deep

<p align="center">
  <img src="docs/images/settings-headings-guard.png" alt="Deep headings และ Guard rules ค่าเริ่มต้น 5 ข้อ พร้อม checkbox Apply to Standard และ Apply to Deep" width="720" />
</p>

### บันทึก enchant log

เปิดใช้งานการบันทึก เลือกโฟลเดอร์ (หรือกด **Open log folder**) และเลือกชนิดไฟล์ JSONL, Markdown หรือทั้งสองแบบ แถบ Save ติดอยู่ด้านล่างเสมอ

<p align="center">
  <img src="docs/images/settings-log.png" alt="ตั้งค่า Enchant log พร้อมปุ่มเลือกโฟลเดอร์ Open log folder ชนิดไฟล์ Log title จำนวนตัวอักษรสูงสุด และปุ่ม Save/Discard" width="720" />
</p>

## ฟีเจอร์

- **3 ระดับ** — Light (ปรับถ้อยคำ), Standard (5 หัวข้อสั้น: Goal, Context, Scope / Deferred, Acceptance, Final report), Deep (10 หัวข้อชุดเดิม + กติกาหลักฐาน เฟส เจ้าของงาน และเกณฑ์ยอมรับ)
- **หัวข้อกำหนดเองแยกรายระดับ** — Standard และ Deep มีช่องกรอกของตัวเอง ค่าเริ่มต้นแสดงเป็นข้อความจริงที่แก้ได้ ถ้าเว้นว่างจะกลับไปใช้ค่าเริ่มต้นของระดับนั้น — Light ไม่ใช้หัวข้อ
- **Guard rules** — ช่องกติกา 5 ข้อถูกฉีดใน system prompt ก่อนหัวข้อ headings ค่าเริ่มต้นเป็นภาษาไทยแต่ข้อ 3 ใช้ marker กลาง `[[NEEDS_INFO]]`; มี checkbox เลือกใช้กับ Standard และ Deep เมื่อเปิดใช้ Guard rules มีลำดับเหนือกว่ากฎทั่วไปเรื่อง “ห้ามมีคำนำ” สำหรับข้อความ “ความเข้าใจของฉัน” คำถาม หรือตัวเลือกที่ Guard rules กำหนด
- **กด Save ชัดเจน** — เมื่อแก้ไขจะมีสถานะ **Unsaved changes** และค่าจะมีผลเมื่อกด **Save settings** เท่านั้น ปุ่ม Save จะจางและกดไม่ได้จนกว่าจะมีการเปลี่ยนแปลง; แถบติดด้านล่างมี **Discard changes** ด้วย
- **Undo และ Stop** — Undo คืน prompt เดิม; Stop ยกเลิกคำขอ enchant ที่กำลังทำงานโดยไม่เปลี่ยน draft
- **ผู้ให้บริการแบบ OpenAI-compatible** — กรอกชื่อ, Base URL, API key, ชื่อ env var ของ API key และ model ids พร้อมปุ่ม **Test** โดย Test ใช้ค่าจาก draft ที่ยังไม่ Save จึงทดสอบ provider ใหม่ก่อนบันทึกได้
- **Credential store** — API key ของ custom provider ถูกเก็บใน DSH credential store (record `dsh-prompt-refiner/<id>`) ไม่เก็บใน `settings.json`; คีย์ plaintext จากเวอร์ชันเก่าจะย้ายตอน Save, ยังรองรับ `apiKeyEnv` และ local provider เว้นว่างคีย์ได้
- **Enchant log (ไม่บังคับ)** — หนึ่งระเบียนต่อการ enchant สำเร็จ ไฟล์รายเดือน JSONL/Markdown แต่ละระเบียนมี `flags` และ `pendingFields` (นับ `[[NEEDS_INFO]]` และ marker ไทยเดิม `[ระบุเพิ่มเติม]` + `[รอระบุเพิ่มเติม]` เพื่อความเข้ากันได้ย้อนหลัง) ถ้าเขียน log ไม่สำเร็จจะได้ warning พร้อมข้อความที่ enchant แล้ว
- **ความปลอดภัยของ Settings** — บันทึกแบบ atomic (temp file แล้ว rename) พร้อม backup เมื่อไฟล์เดิมไม่มีคีย์ plaintext; ถ้า `settings.json` เสียจะรายงานแทนการคืนค่าเริ่มต้นเงียบ ๆ และมีการเตือนก่อน refresh/ปิดหน้าขณะยังไม่ Save
- **ความปลอดภัย** — ทุก route ต้องมี header `x-prompt-refiner: 1` และปฏิเสธคำขอข้าม origin; ตัวเลือกโฟลเดอร์และปลายทาง log จำกัดอยู่ใต้ home หรือ workspace (ตรวจ symlink/junction) และ custom endpoint อนุญาตแค่ http(s) โดยไม่สะท้อน raw response body

## เริ่มต้นใช้งาน

1. ติดตั้งปลั๊กอินจาก GitHub หรือโฟลเดอร์ภายในเครื่อง (ดู **การติดตั้ง** ด้านล่าง) แล้วโหลด DeepSeek Harness ใหม่
2. เปิด **Settings → Prompt refiner** ตั้งโมเดลเริ่มต้น ผู้ให้บริการ หัวข้อ Guard rules และการบันทึก log แล้วกด **Save settings**
3. พิมพ์ prompt ร่างในช่องพิมพ์ กด **ไม้กายสิทธิ์** เพื่อ enchant, กด **ลูกศร** เพื่อเลือกระดับ/โมเดล หรือกด **↩ / Stop** เพื่อย้อนกลับ/ยกเลิก
4. ตรวจดู enchant log ได้ที่ **Settings → Prompt refiner → Enchant log**

## ความเข้ากันได้

- รองรับ DeepSeek Harness **0.2.x** และ **0.3.x**
- บน DSH 0.3.x model catalog มาจาก `remote.models.catalog()` โดยค้นผ่าน `ctx.get('remote.models')` ถ้าไม่มีจะ fallback ไปใช้ `remote.session.modelCatalog()` สำหรับ DSH 0.2.x
- รายการ `inject` ของ client ยังคงเป็น `remote.session` จึง activate ได้ทั้งสองเวอร์ชัน
- ครอบคลุมด้วย `_verify/prompt-refiner/test-client-030.mjs` ทั้งสองรูปแบบ catalog

## การติดตั้ง

ยังไม่ได้เผยแพร่แพ็กเกจนี้บน npm; ติดตั้งจาก GitHub source หรือจากโฟลเดอร์ภายในเครื่อง

### ติดตั้งจาก GitHub

```bash
dsh plugin --profile web add github:Damrusforwork/dsh-prompt-refiner
```

ถ้าใช้โปรไฟล์อื่นให้เปลี่ยน `web` เป็นชื่อ profile ของคุณ (เช่น `desktop`) แล้วโหลด DSH ใหม่

### ติดตั้งจากโฟลเดอร์ภายในเครื่อง

Desktop app → Plugins → Add plugin หรือใช้ `plugin_manager` action `install_bundle` กับ absolute path ของโฟลเดอร์ แล้วโหลด DSH ใหม่

คู่มือติดตั้ง: [`docs/install-th.html`](docs/install-th.html) · [`docs/install-en.html`](docs/install-en.html)  
คู่มือใช้งาน: [`docs/manual-th.html`](docs/manual-th.html) · [`docs/manual-en.html`](docs/manual-en.html)

## สิทธิ์การเข้าถึงและบริการภายนอก

- **เครือข่าย** — Host ส่ง prompt ร่างและ system prompt ไปยังผู้ให้บริการโมเดลที่คุณเลือกเท่านั้น: โมเดล DSH ที่มีในระบบ หรือ custom endpoint แบบ OpenAI-compatible ที่คุณตั้งค่าเอง; endpoint ต้องเป็น http(s) เท่านั้น ปลั๊กอินไม่มี telemetry, analytics หรือการเรียก third-party อื่นเพิ่มเติม
- **ข้อมูลรับรอง** — API key ของ custom provider เก็บใน DSH credential store (record `dsh-prompt-refiner/<id>`) หรืออ่านจาก environment variable ที่ระบุใน `apiKeyEnv` — ไม่เขียนลง `settings.json` ไม่ส่งกลับ browser และไม่ส่งไปที่อื่นนอกจาก provider ที่ตั้งไว้; local provider เว้นว่างคีย์ได้ และคีย์ plaintext เก่าจะย้ายเข้า credential store เมื่อ Save
- **ไฟล์ในเครื่อง** — Host อ่านและเขียนเฉพาะข้อมูลของตัวเองใต้ `~/.dsh/prompt-refiner/` (`settings.json`, `settings.json.bak` และ log) รวมถึงโฟลเดอร์ log ที่คุณเลือก ตัวเลือกโฟลเดอร์และปลายทาง log จำกัดอยู่ใต้ home หรือ workspace พร้อมตรวจ symlink/junction และตัวเลือกโฟลเดอร์อ่านเฉพาะรายชื่อโฟลเดอร์ ปลั๊กอินไม่ขอสิทธิ์ admin หรือทั้งระบบ
- **การเข้าถึง draft** — Client อ่าน draft จากช่องพิมพ์ และหลัง enchant แทนที่ draft ผ่าน action ของ DSH composer; draft เดิมเก็บไว้ที่ Undo chip; Stop ไม่แก้ draft
- **log (เลือกเปิด)** — ปิดเป็นค่าเริ่มต้น เมื่อเปิดจะบันทึกข้อความ draft ก่อน/หลัง (ตัดที่ `maxChars`), metadata provider/model และจำนวน Guard; log อาจมีข้อมูลลับ — เก็บนอก git และเปิดใช้เมื่อจำเป็นเท่านั้น
- **Browser / API** — คำขอไปยัง same-origin Host routes เท่านั้น ต้องมี header `x-prompt-refiner: 1`, ปฏิเสธ cross-origin และจำกัดหนึ่ง enchant ต่อ session ทุก 2 วินาที; ไม่สะท้อน raw response body กลับ

## การทำงาน

- **Host** (`index.js`) เป็นเจ้าของทุกการเรียกโมเดล: `POST /api/prompt-refiner` รวมถึง route settings, test, browse และ open-log — credential ไม่ออกจาก Host
- **Client** (`client.js`) ลงทะเบียนใน `conversation.input.left` และ Settings slot อ่าน draft ด้วย `useInput` และเขียนผลด้วย `inputActions.setDraft`

Settings เก็บที่ `~/.dsh/prompt-refiner/settings.json` (แก้ด้วยมือได้ Host อ่านใหม่ทุกคำขอ) และ log (ถ้าเปิด) เขียนไฟล์รายเดือนใต้โฟลเดอร์ `logs/` หรือโฟลเดอร์ที่คุณเลือก

## ข้อจำกัด

- draft สูงสุด 24,000 ตัวอักษร; หนึ่งคำขอจำกัด 180 วินาที และ token ขาออกต่อระดับ 1,400 / 4,000 / 9,000
- enchant ได้หนึ่งครั้งต่อ 2 วินาทีต่อ session

## สัญญาอนุญาต

MIT — ดู [LICENSE](LICENSE)
