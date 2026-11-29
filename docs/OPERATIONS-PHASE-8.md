# Phase 8 — ส่งออกตารางฉบับเผยแพร่เป็น Excel และคู่มือสำรอง/กู้คืน SQLite

## 1. สัญญา API ส่งออก Excel จากฉบับเผยแพร่

ใช้โมดูลเดิม `lib/excel-schedule-export.ts` ต่อยอดด้วย `publishedScheduleWorkbook(...)` และ `workbookToXlsxBuffer(...)` โดยอ่านชื่อครู รายวิชา ห้อง กลุ่มเรียน และเวลาคาบ (`startTime`/`endTime`) จาก snapshot `ScheduleVersionEntry` / `ScheduleVersionEntryGroup` ของฉบับที่เผยแพร่อยู่เท่านั้น (ไม่ผูกกับชื่อในตารางหลักที่อาจถูกแก้ภายหลัง)

- **ความปลอดภัยเซลล์ข้อความ:** เขียนค่าข้อความผู้ใช้ทั้งหมดเป็น cell type `"s"` (text) และลบ metadata สูตร (`f`, `F`) เพื่อป้องกัน Excel ตีความข้อความที่ขึ้นต้นด้วย `=`, `+`, `-`, `@` เป็นสูตรคำนวณ
- **คาบเรียนร่วม:** แสดง 1 แถวต่อคาบ โดยรวมชื่อกลุ่มเรียนทั้งหมดที่เข้าร่วมในคอลัมน์ `กลุ่มเรียน` (เช่น `ปวช.1/1, ปวช.1/2`)
- **ชีตในไฟล์ `.xlsx`:**
  1. `ตารางเรียน`: `กลุ่มเรียน`, `วัน`, `คาบ`, `เริ่ม`, `สิ้นสุด`, `รหัสวิชา`, `รายวิชา`, `ห้อง`, `ครูผู้สอน`
  2. `ข้อมูลฉบับเผยแพร่`: ชื่อชุดงาน, เลขฉบับเผยแพร่, เวลาที่เผยแพร่, ขอบเขตข้อมูล, จำนวนคาบ, หมายเหตุฉบับ

### 1.1 ส่งออกตารางฉบับเผยแพร่ของชุดงาน — `GET /api/published-timetable/export`
- **สิทธิ์:** `workspace:read` (`OWNER`, `EDITOR`, `VIEWER`, `LEGACY_ADMIN`) — ปฏิเสธ `TEACHER` และคนนอกชุดงานด้วย `403`, ไม่ได้ล็อกอิน `401`
- **Query Params (optional):** `?classGroupId=<id>&teacherId=<id>`
- **Response:**
  - `200 OK`: ไฟล์ `.xlsx` (`Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`, `Content-Disposition: attachment; filename="published-timetable-v<N>.xlsx"`, `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`)
  - `400 Bad Request`: รหัส `classGroupId` หรือ `teacherId` ไม่ถูกต้อง
  - `404 Not Found`: ยังไม่มีตารางฉบับเผยแพร่ในชุดงานนี้

### 1.2 ส่งออกตารางสอนฉบับเผยแพร่เฉพาะครู — `GET /api/teacher/published-schedule/export`
- **สิทธิ์:** `teacher:read_own` — บัญชีผู้ใช้ที่ผูก `TeacherAccount` ในชุดงานปัจจุบันเท่านั้น; ส่ง `?teacherId=<ผู้อื่น>` คืน **`403`**; `VIEWER`, `LEGACY_ADMIN` และคนนอกคืน **`403`**
- **Response:**
  - `200 OK`: ไฟล์ `.xlsx` (`filename="teacher-schedule-v<N>.xlsx"`) เฉพาะคาบของครูเจ้าของบัญชีจากฉบับที่เผยแพร่อยู่
  - `404 Not Found`: ยังไม่มีตารางสอนฉบับเผยแพร่ในชุดงานนี้

---

## 2. วิธีสำรอง กู้คืน และตรวจสอบฐานข้อมูล SQLite

โค้ดอยู่ที่ `lib/sqlite-backup.ts` และสคริปต์ซ้อมฐานจำลองอยู่ที่ `scripts/sqlite-backup-drill.cjs`

### ขั้นตอนการสำรอง (Online Consistent Backup)
1. ใช้คำสั่ง SQLite `VACUUM INTO '<backup-file-path>'` ผ่าน `backupSqliteDatabase(sourcePath, backupPath)`
2. ข้อดี: ได้ไฟล์สำรองที่สมบูรณ์ใน transaction เดียวแม้ฐานกำลังทำงานในโหมด `WAL` โดยไม่ต้องหยุดเซิร์ฟเวอร์และไม่เสี่ยงไฟล์ `-wal`/`-shm` ไม่สอดคล้องกัน และปฏิเสธการเขียนทับไฟล์สำรองเดิมที่มีชื่อซ้ำ

### ขั้นตอนการกู้คืนและตรวจสอบ (Restore to Clean File)
1. คัดลอกไฟล์สำรองลง **ไฟล์ปลายทางใหม่** ผ่าน `restoreSqliteDatabase(backupPath, newRestorePath)` (ห้ามเขียนทับฐานที่ใช้งานอยู่โดยตรงก่อนตรวจผ่าน)
2. ตรวจสอบอัตโนมัติทันทีหลังคัดลอก:
   - `PRAGMA integrity_check` ต้องได้ `"ok"`
   - `PRAGMA foreign_key_check` ต้องได้ `0` รายการ
   - เทียบจำนวนแถว: `Workspace`, `Schedule`, `ScheduleGroup`, คาบร่วม (`sharedLessonGroups`), `ScheduleVersion`, `ScheduleVersionEntry`, `ScheduleVersionEntryGroup`, `WorkspacePublication`, `AuditEvent`, `TeacherAccount`
   - เปิดไฟล์ที่กู้คืนด้วย `PrismaClient` และเรียก `getPublishedTimetable` / `getTeacherPublishedTimetable` เพื่อยืนยันว่าเปิดอ่านฉบับเผยแพร่และคาบร่วมได้จริง
3. เมื่อตรวจผ่านครบแล้วจึงค่อยสลับไฟล์และรีสตาร์ตบริการในหน้าต่างซ่อมบำรุง

### คำสั่งซ้อมกู้คืนบนฐานจำลอง
```bash
node scripts/sqlite-backup-drill.cjs
```

### ผลซ้อมและเวลาที่วัดได้จริง (29 พฤศจิกายน 2569 — ฐานจำลอง SQLite WAL)
- **ขนาดข้อมูลจำลอง:** 100 คาบเรียน (`Schedule`), 120 `ScheduleGroup` (20 คาบเรียนร่วม), 1 ฉบับเผยแพร่ (`ScheduleVersion` + 100 `ScheduleVersionEntry` + 120 `ScheduleVersionEntryGroup`), 1 `WorkspacePublication`, 1 `AuditEvent`, 1 `TeacherAccount`
- **ขนาดไฟล์สำรอง:** `421,888 bytes` (~412 KiB)
- **เวลาสำรอง (`VACUUM INTO`):** `55.19 ms`
- **เวลากู้ลงไฟล์ใหม่:** `6.71 ms`
- **เวลาตรวจ `integrity_check` + `foreign_key_check` + นับแถว:** `27.86 ms`
- **เวลาเปิดอ่านฉบับเผยแพร่และตารางครูผ่าน Prisma:** `45.69 ms`
- **ผลตรวจ:** `PRAGMA integrity_check = ok`, `PRAGMA foreign_key_check = 0`, จำนวนคาบ คาบร่วม และตัวชี้ `WorkspacePublication` ตรงกับต้นทาง 100%

---

## 3. ข้อเสนอเพื่อตัดสินใจก่อนขึ้น Production (โฮสต์ / รอบสำรอง / RPO / RTO)

เนื่องจากยังไม่ได้ยืนยันผู้ให้บริการโฮสต์และสภาพแวดล้อม staging จริง จึงเสนอแนวทางไว้สำหรับตัดสินใจร่วมกับเจ้าของระบบ:

| หัวข้อ | ข้อเสนอเริ่มต้น | เหตุผล / ข้อควรระวัง |
| --- | --- | --- |
| **ลักษณะโฮสต์สำหรับ SQLite** | VPS / Container ที่มี Persistent Local Volume (SSD) แบบ single-instance (งบ ~300–500 บาท/เดือน) | ห้ามใช้ Serverless ที่ไม่มี persistent disk หรือ NFS/network volume กับ SQLite เพราะเสี่ยง lock/corruption |
| **รอบการสำรอง (Backup Cadence)** | สำรองอัตโนมัติทุกวันเวลา 02:00 น. + สำรองก่อนทุกครั้งที่มี migration หรือก่อนเผยแพร่ตารางใหญ่ เก็บย้อนหลัง 14–30 วัน และส่งสำเนาเข้ารหัสออกนอกเครื่อง (เช่น S3/R2/Backblaze B2) | ขนาดฐานเล็กมาก (< 5 MB) ใช้พื้นที่และค่าโอนถ่ายน้อยมาก |
| **RPO (ข้อมูลสูญหายที่ยอมรับได้)** | ≤ 24 ชั่วโมง (หรือ ≤ 1 ชั่วโมงหากตั้ง cron รายชั่วโมงช่วงจัดตารางต้นเทอม) | หากตั้ง `VACUUM INTO` ทุกชั่วโมงช่วงจัดตาราง ใช้เวลา < 100 ms ต่อรอบโดยไม่กระทบผู้ใช้ |
| **RTO (เวลากู้คืนบริการเป้าหมาย)** | ≤ 15 นาที (ตัวไฟล์กู้และตรวจเสร็จใน < 1 วินาที ที่เหลือคือการสลับไฟล์และรีสตาร์ตบริการ) | แนะนำซ้อม restore drill บน staging อย่างน้อยภาคเรียนละ 1 ครั้ง |

## ตรวจรับร่วมกับ UI Phase 7

ชุดรวม backend `cc5b728` กับ UI `191f2d2` รันเทสต์ 146/146 และ production build ผ่าน เพิ่มปุ่มดาวน์โหลด Excel บนหน้า `/published-timetable` ตามสิทธิ์ของหน้าครูและหน้าผู้อ่าน หากหมายเลขฉบับจากไฟล์ต่างจากฉบับบนหน้าจอ ระบบขอให้โหลดตารางใหม่ก่อน

Microsoft Edge บนฐานจำลองผ่านการดูทางเลือกก่อนย้าย กรณีข้อมูลล้าสมัยและตรวจผลใหม่ คาบเรียนร่วม และบันทึกร่างพร้อมคงฉบับเผยแพร่เดิม ดาวน์โหลดและเปิด Excel จริงแล้ว Viewer เห็นคาบร่วมครบ ส่วนครูเห็นเฉพาะคาบตนเอง เมื่อฉบับเผยแพร่เปลี่ยนระหว่างดูหน้าและกดดาวน์โหลด เว็บขอให้โหลดตารางใหม่

ซ้อมสำรองและกู้ฐาน WAL จำลองใหม่โดยมี 100 คาบ คาบร่วม 20 คาบ และ 1 ฉบับเผยแพร่ ตรวจความสมบูรณ์และเปิดอ่านฉบับที่กู้กับตารางครูได้ เพิ่มการป้องกันการเขียนทับไฟล์ปลายทางที่มีอยู่ระหว่างเริ่มกู้ และตรวจขอบเขตโฟลเดอร์ชั่วคราวก่อนลบหลังซ้อม
