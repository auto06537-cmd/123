# รายงานแก้ทุกเมนูสำหรับ Owner/Editor และเพิ่มโหมดทดลอง Localhost

- **วันที่ดำเนินการ:** 30 พฤศจิกายน 2569
- **Branch ฐาน:** `codex/setup-development` @ `6661341`
- **Branch งาน:** `codex/fix-local-navigation-demo`

---

## 1. สาเหตุและการแก้ไขทุกเมนู (API + UI)

1. **ปรับ API ธุรกิจที่เหลือทั้งหมด 16 เส้นทางจาก `denyUnlessAdmin` เป็น `authorizeWorkspaceAccess`:**
   - `GET` ใช้ `workspace:read_draft` และ `POST`/`PUT`/`DELETE` ใช้ `workspace:write` เพื่อให้ **Owner / Editor / Legacy Admin** ใช้งานตามสิทธิ์ชุดงานได้ครบทุกเมนู ขณะที่ **Viewer / ครู / คนนอกชุดงาน** ยังถูกปฏิเสธ **`403`**
   - เส้นทางที่แก้: `/api/year-overview`, `/api/subjects`, `/api/subjects/[id]`, `/api/rooms`, `/api/rooms/[id]`, `/api/teachers`, `/api/teachers/[id]`, `/api/teachers/[id]/busy`, `/api/teacher-schedule`, `/api/room-usage` (แก้หารด้วยศูนย์เมื่อชุดงานยังไม่มีคาบเวลาด้วย), `/api/print-data`, `/api/classgroups/[id]`, `/api/classgroups/[id]/calendar`, `/api/classgroups/[id]/requirements`, `/api/periods/[id]`, `/api/schedules/[id]`
2. **ป้องกัน client-side exception และแสดงข้อความผิดพลาดภาษาไทย + ปุ่มลองใหม่ทุกหน้า:**
   - ปรับ `/`, `/year-overview`, `/teacher-schedule`, `/room-usage`, `/subjects`, `/rooms`, `/teachers`, `/classgroups`, `/periods`, `/locked-slots`, `/print` ให้ตรวจ `response.ok` และ `Array.isArray(...)` ก่อนนำไปเรนเดอร์เสมอ
   - หน้า `/` ไม่แสดงตัวเลขศูนย์ปลอมเมื่อโหลด API ไม่สำเร็จ แต่แสดงกล่องแจ้งเตือนพร้อมปุ่ม `ลองใหม่`

---

## 2. ปุ่ม “เข้าโหมดทดลอง” บน `/login` (Localhost เท่านั้น)

- เพิ่ม `lib/local-demo.ts` และ `POST /api/auth/demo-login` ออกเซสชันปกติ (`UserSession` + `user_session` cookie) เข้าสู่บัญชี Owner ทดลอง (`demo-owner@localhost.test`) และชุดงานตัวอย่าง `ชุดงานทดลอง 1/2569 (Demo)` ในฐาน SQLite ทดสอบ
- **เงื่อนไขความปลอดภัยฝั่งเซิร์ฟเวอร์ (ปิดเป็นค่าเริ่มต้น):**
  - ต้องตั้ง `ENABLE_LOCAL_DEMO_MODE=true` **และ** `APP_ORIGIN` เป็น `http://localhost:...` หรือ `http://127.0.0.1:...` เท่านั้น **และ** `DATABASE_URL` เป็น `file:` SQLite ภายในเครื่อง **และ** ตรวจ `Origin` ตรงกับ `APP_ORIGIN`
  - บน Staging/Production (HTTPS หรือโดเมนอื่น หรือไม่ได้เปิด flag) ปุ่มไม่แสดงและ `POST /api/auth/demo-login` คืน `404` โดยไม่ออกเซสชัน (มีชุดทดสอบยืนยันใน `app/api/auth/demo-login/route.test.cjs`)

---

## 3. ตารางผลตรวจรายเมนูบน Chrome จริง (พอร์ตทดสอบ `3118` + ฐาน QA แยก)

| เมนู / เส้นทาง | ชุดงานว่าง (Owner อีเมล) | ชุดงานมีตารางจริง (Owner อีเมล) | Console / Page Error | API Error (4xx/5xx) |
| --- | --- | --- | --- | --- |
| ภาพรวม (`/`) | ผ่าน (0/0/0/0) | ผ่าน (แสดงจำนวนจริง) | 0 | 0 |
| ชุดงานจัดตาราง (`/workspaces`) | ผ่าน | ผ่าน | 0 | 0 |
| นำเข้าข้อมูล Excel (`/import`) | ผ่าน | ผ่าน | 0 | 0 |
| จัดตารางเรียน (`/schedules`) | ผ่าน | ผ่าน | 0 | 0 |
| ตรวจและย้ายคาบ (`/edit-schedule`) | ผ่าน | ผ่าน | 0 | 0 |
| เผยแพร่ตาราง (`/publications`) | ผ่าน | ผ่าน | 0 | 0 |
| ตารางฉบับเผยแพร่ (`/published-timetable`) | ผ่าน (สถานะยังไม่เผยแพร่) | ผ่าน (แสดง v1) | 0 | 0 |
| ภาพรวมรายชั้นปี (`/year-overview`) | ผ่าน (สถานะว่าง) | ผ่าน (แสดงตารางจริง) | 0 | 0 |
| ตารางสอนครู (`/teacher-schedule`) | ผ่าน (สถานะว่าง) | ผ่าน | 0 | 0 |
| การใช้ห้องเรียน (`/room-usage`) | ผ่าน (สถานะว่าง) | ผ่าน | 0 | 0 |
| พิมพ์ตารางร่าง (`/print`) | ผ่าน | ผ่าน | 0 | 0 |
| รายวิชา (`/subjects`) | ผ่าน | ผ่าน | 0 | 0 |
| ครูผู้สอน (`/teachers`) | ผ่าน | ผ่าน | 0 | 0 |
| ห้องนักเรียน (`/classgroups`) | ผ่าน | ผ่าน | 0 | 0 |
| ห้องเรียน (`/rooms`) | ผ่าน | ผ่าน | 0 | 0 |
| คาบเวลา (`/periods`) | ผ่าน | ผ่าน | 0 | 0 |
| ล็อกคาบ (`/locked-slots`) | ผ่าน | ผ่าน | 0 | 0 |

- **แยกสิทธิ์ Viewer / Teacher:** ทุก API ร่าง/ผู้ดูแล 7 เส้นทางคืน **`403`** ทั้งสองบทบาท (14/14 checks)
- **ทดสอบปุ่ม “เข้าโหมดทดลอง” ใน Chrome จริง:** `/login` → กด `เข้าโหมดทดลอง` → เข้า `/` (แสดง `ชุดงานทดลอง 1/2569 (Demo)`) → เปิด `/year-overview` → กด `ออกจากระบบ` → กลับ `/login` → กด `เข้าโหมดทดลอง` ซ้ำ → เข้า `/` สำเร็จ
- **`npm run check`:** ผ่าน **151 / 151**, **`npm run build`:** ผ่าน, **`git diff --check`:** ผ่าน
