# สถานะโครงการ

> **บันทึกความคืบหน้าล่าสุด 28 พฤศจิกายน 2569:** checkout ที่ยืนยันคือ `C:\workspace\scheduler-p2-dev-20261126`, branch `codex/setup-development`, HEAD `05884eb`. รัน tests ทั้งหมดใน checkout นี้แล้ว 72/72 ผ่านด้วย Node 24.22.0; เป็น tests ที่ใช้ mocks/SQLite fixtures ไม่ใช่ HTTP/browser E2E. ข้อกำหนดผลิตภัณฑ์ล่าสุดให้ดูส่วนท้าย เอกสารนี้มี snapshot เก่าด้านล่างและบันทึกท้ายไฟล์เพื่อไม่ลบประวัติ

ตรวจวันที่ 27 พฤศจิกายน 2569 เวลาไทย ภารกิจรอบนี้แก้เฉพาะเอกสาร 4 ไฟล์

## Git และพื้นที่ทำงาน

- Workspace C:\workspace\scheduler-p2-dev-20261126
- Branch codex/setup-development
- HEAD 05884ebc1aeff0e9a3cf8662e5dd00ee215118d3
- ยืนยัน commits 94074c7 และ 8536148 ในประวัติจริง
- git status รอบนี้มีเอกสาร untracked 4 ไฟล์ และไฟล์เดิม cd, git, it, powershell, type ทั้ง 5 รายการ ต้องเก็บไว้โดยไม่อ่านเนื้อหาหรือแก้ไข
- หลักฐาน Remote Hash ตรง HEAD เมื่อประมาณ 08:28 น. วันที่ 27 พ.ย. 2569 เป็นผลตรวจครั้งก่อนที่ผู้ใช้ยืนยัน ดูลำดับเหตุการณ์ในส่วนสถานะส่งต่อ รอบนี้ไม่เรียก GitHub และยังไม่ยืนยัน Remote ล่าสุด
- ไม่มี staged/tracked changes ก่อนเริ่ม ภารกิจนี้ยังไม่ stage, commit หรือ push ต้องรออนุมัติ

## หลักฐาน

F = อ่านจากไฟล์จริงใน checkout ปัจจุบัน
T = ผลเครื่องมือทดสอบที่ได้รับจริงในบทสนทนารอบก่อน
R = ข้อความในรายงานเดิมและหลักฐานตรวจครั้งก่อนที่ผู้ใช้แจ้ง โดยระบุแหล่งและเวลาแยกชัดเจน
U = ยังไม่ยืนยันในรอบนี้

ใช้สถานะ VERIFIED, PARTIAL, UNVERIFIED, NOT IMPLEMENTED ตามนิยามใน PROJECT-PLAN.md

| ฟีเจอร์ | สถานะ | หลักฐานและขอบเขตที่ยืนยัน |
| --- | --- | --- |
| Admin session/login/logout | PARTIAL | F lib/auth.ts, app/api/auth, admin layout มี bcrypt/session/Origin/cookie; T tests ผ่าน แต่ application E2E ยังไม่ครบ |
| บัญชีครูและดูตารางเฉพาะตน | UNVERIFIED | F schema ที่อ่านและ teacher-schedule route ใช้ Admin guard ต้องตรวจบัญชี/เส้นทางอื่นเพิ่ม ห้ามสรุปว่าไม่มีระบบ |
| CRUD ครู/วิชา/ห้อง/กลุ่ม/คาบ | PARTIAL | F มีหน้าและ API ครบหมวด; T บาง resource route tests ผ่าน ยังไม่มีผล CRUD HTTP ครบทุกหมวด |
| ความสัมพันธ์ครู–วิชาและครูไม่ว่าง | PARTIAL | F TeacherSubject, TeacherBusy และ API ครู/นำเข้า มีโครงสร้าง ยังไม่ยืนยัน flow ครบ |
| การผูกรายวิชารายกลุ่ม/ระดับชั้นและนำเข้ารายกลุ่ม | UNVERIFIED | F generator โหลด Subject ทั้งหมดและ schema ที่อ่านยังไม่พอยืนยัน requirement นี้ ต้องสำรวจเพิ่มก่อนสร้างระบบซ้ำ |
| วันเรียน/คาบ/เงื่อนไข | PARTIAL | F Period, LockedSlot, maxEndPeriod, maxPeriodsPerDay, DAYS=[1..5] ยังไม่รับรองการกำหนดวันทุกเงื่อนไข |
| วันหยุด ปวช.3 และฝึกงานเต็มภาค | UNVERIFIED | ต้องตรวจ flow และนิยามเงื่อนไขเพิ่มเติมจากผู้ใช้/เอกสาร ห้ามแทนด้วยคาบล็อกโดยสมมติ |
| สร้างตาราง/ป้องกันชน | PARTIAL | F scheduler, generate routes, validate; T save/rollback/shared/conflict regression ผ่าน ยังไม่ครอบคลุมข้อมูลและข้อกำหนดทั้งหมด |
| หลายกลุ่มเรียนร่วม/คาบต่อเนื่อง | PARTIAL | F ScheduleGroup, SHARED_ROOM/SEPARATE_ROOMS, block ต่อเวลา; generator ที่อ่านรับคู่ละสองกลุ่ม ยังไม่ยืนยันมากกว่าสองกลุ่มและเงื่อนไขต่อเนื่องทุกแบบ |
| รายวิชาที่ยังจัดไม่ได้/ลดคาบว่าง | PARTIAL | F unplaced พร้อมเหตุผลและ validate มี gap warning ยังไม่มีเกณฑ์ยืนยันผล optimization และวิชาศูนย์คาบครบตาม requirement |
| การแก้ตรวจตารางแชร์และตารางครู | VERIFIED | F commits 94074c7/8536148; T tests ใหม่ 5 กรณีผ่าน ขอบเขตคือพฤติกรรม API ที่ mock ตามชุดทดสอบ |
| Admin ยืนยัน/เผยแพร่ | UNVERIFIED | การมี /api/validate ยังไม่ยืนยัน workflow เผยแพร่ ต้องตรวจเพิ่มเติมก่อนสรุป |
| PDF/พิมพ์ | PARTIAL | F app/(admin)/print ใช้ window.print มีปุ่มบันทึก PDF ยังไม่ทดสอบผลไฟล์/ภาษาไทย |
| Excel export ตาราง | UNVERIFIED | F พบ XLSX.writeFile ในหน้า import สำหรับ Template ยังไม่ยืนยันส่งออกตารางครบ |
| Template import/ข้อมูลซ้ำ | PARTIAL | F import page สร้าง template, API upsert ตาม code/name ยังไม่เท่ากับตรวจซ้ำและแจ้งผลอย่างครบถ้วน |
| สำรอง/กู้คืน | UNVERIFIED | ยังไม่มีหลักฐาน flow และการซ้อมกู้คืนที่ครบ ต้องตรวจเอกสารและเครื่องมือเดิมเพิ่ม |
| จัดตารางใหม่/ผลกระทบ | PARTIAL | F transaction และรักษาคาบนอกขอบเขต; T stale plan/rollback ผ่าน ยังไม่ยืนยัน preview/อนุมัติผลกระทบ |
| lint/test/typecheck npm scripts | NOT IMPLEMENTED | F package.json ไม่มี keys เหล่านี้ มีไฟล์ tests และใช้คำสั่งตรงได้ จึงไม่ใช่ข้อสรุปว่าไม่มี tests |
| Build แบบไม่ดาวน์โหลดฟอนต์ | VERIFIED | F 05884eb ใช้ font-sans; T production build สำเนาแยกผ่าน 23 static pages |

## ผลทดสอบที่มีหลักฐาน

รอบเอกสารนี้ไม่ได้รันทดสอบแอปใหม่ ข้อมูลต่อไปนี้เป็นผลเดิมที่ได้รับจริง T และรายงาน R ที่ตรวจเทียบกันแล้ว

| รายการ | ผลเดิม | ข้อจำกัด |
| --- | --- | --- |
| Node tests | PASS 72/72 หลัง API fixes | mock และ SQLite fixtures ไม่ใช่ full production integration |
| TypeScript | PASS --noEmit --incremental false รวมหลังแก้ฟอนต์ | ไม่ได้รันซ้ำในภารกิจนี้ |
| Prisma validate | PASS | schema validation ใช้ test URL ไม่ยืนยันฐานจริง |
| Production build | PASS หลังเปลี่ยนฟอนต์ ในสำเนาแยก | ไม่ได้ยืนยัน production login หรือ DB integration |
| Playwright smoke | PASS หน้า smoke, click, zero page/console errors | เป็นหน้า smoke เครื่องมือ ไม่ใช่แอป |
| Browser E2E แอป | BLOCKED/ไม่ทราบผล | รอบก่อน exec transport หลุด ไม่มีผลที่ยืนยันได้ |
| ESLint | BLOCKED ตาม R | รอบก่อน resolve packages ไม่พบและ cache search ว่าง probe npm ภายหลังยังไม่มีผลยืนยัน |

## ปัญหาและงานที่กำลังดำเนินการ

กำลังจัดทำเอกสารส่งต่อ 4 ไฟล์ ไม่มีงานพัฒนาแอปในภารกิจนี้

รายงาน OVERNIGHT-DEVELOPMENT-REPORT.md มีข้อความค้างว่า font pending และ remote cached aba7927 ซึ่งล้าสมัยเมื่อเทียบ Git ปัจจุบัน ใช้เอกสารนี้สำหรับสถานะตรวจล่าสุด เก็บรายงานเดิมไว้เป็นหลักฐานประวัติ

ข้อพบจากซอร์สที่ต้องติดตาม ได้แก่ import แปลงค่าผิดเป็น fallback และส่ง exception text, ส่วน validator เงื่อนไข count > 0 ยังไม่แจ้งวิชาที่ได้ศูนย์คาบ การประเมินผลกระทบต้องตรวจ requirement รายวิชาของกลุ่มก่อนแก้

งานถัดไปเพียงหนึ่งงาน คือทำ inventory แบบอ่านอย่างเดียวสำหรับการผูกรายวิชากับกลุ่มเรียนและระดับชั้น ไล่ UI → API → schema → generator → tests แล้วบันทึกว่าครอบคลุมตรงไหนและคำถามใดยังค้าง โดยไม่เริ่มสร้างระบบใหม่จนจบ inventory

## สถานะส่งต่อที่ทบทวนวันที่ 27 พฤศจิกายน 2569

Workspace C:\workspace\scheduler-p2-dev-20261126 กลับมาเข้าถึงและอ่านไฟล์ได้ในรอบนี้ Branch codex/setup-development และ HEAD 05884ebc1aeff0e9a3cf8662e5dd00ee215118d3 ตรงตามที่กำหนด

Working tree มีเอกสาร PROJECT-PLAN.md, PROJECT-STATUS.md, WORK-LOG.md, HANDOFF.md เป็น untracked ทั้ง 4 ไฟล์ ยังไม่ Stage/Commit และยังไม่ได้รับอนุมัติให้ Commit/Push ไม่มี tracked หรือ staged changes

ไฟล์ untracked อื่นทั้ง 5 รายการ cd, git, it, powershell, type ต้องเก็บรักษา ห้ามอ่านเนื้อหา แก้ไข ลบ หรือเปลี่ยนชื่อ ภารกิจนี้ตรวจเพียงสถานะและการมีอยู่จากชื่อไฟล์

หลักฐานการตรวจครั้งก่อนที่ผู้ใช้ยืนยัน เมื่อ 27 พ.ย. 2569 ประมาณ 08:28 น. (UTC+7) ใช้ git ls-remote แล้วพบ Remote Hash 05884ebc1aeff0e9a3cf8662e5dd00ee215118d3 ตรงกับ commit เป้าหมาย จึงบันทึกเหตุการณ์ Push สำเร็จ/commit ถึง GitHub ณ เวลานั้นตามหลักฐานผู้ใช้ ไม่ระบุว่าเครื่องมือ Codex เป็นผู้ Push สำเร็จ

เหตุการณ์ดังกล่าวเกิดหลังการ Push ล้มเหลวในเซสชันวันที่ 26 พ.ย. 2569 การตรวจเครื่องมือครั้งก่อนวันที่ 27 พ.ย. ยังพบ DNS ล้มเหลว (Could not resolve host: github.com) สถานะ Remote ล่าสุดจึงยังไม่ยืนยัน รอบเอกสารนี้ไม่ได้เรียก GitHub หรือ git ls-remote ซ้ำ

ผล tests/typecheck/schema/build ที่ระบุในเอกสารเป็นหลักฐานเดิม ไม่มีการทดสอบหรือรันแอปในรอบเอกสารนี้ งานถัดไปเพียงหนึ่งงานยังเป็น inventory แบบอ่านอย่างเดียวของการผูกรายวิชากับกลุ่มเรียนและระดับชั้นตาม HANDOFF.md

## การยืนยันความต้องการและหลักฐานล่าสุด — 28 พ.ย. 2569

- ผู้ใช้ยืนยัน Must Have / Should Have / Could Have / Out of Scope ตาม `PROJECT-PLAN.md`; ยังไม่ใช่การอนุมัติให้แก้ Source Code หรือ schema
- รุ่นแรกเป็นการจัดตารางเรียนแบบซับซ้อน; โหมดตารางงาน/ห้องประชุมเป็น later phase; ยังไม่ redesign UI
- ผู้ใช้สร้างชุดงานจัดตารางหลายชุดได้ และข้อมูล/สมาชิก/สิทธิ์/ร่าง/เผยแพร่/ประวัติแยกตามชุด
- Excel เป็นช่องทางกรอก/นำเข้าหลัก; มี preview, validation, confirm ก่อนบันทึก; ต้องดาวน์โหลดตารางผลลัพธ์ได้
- วิชาระบุชั้นปีได้ optional; การกำหนดรายวิชาที่กลุ่มต้องเรียนเป็นข้อมูลที่ผู้ดูแลกรอก/นำเข้าเอง; วิชาฝึกงานยังเป็นวิชาแต่ต้องกำหนด type/rules ชัด ไม่เดาจากชื่อ
- Google ใช้ยืนยันตัวตน; ระบบของเรากำหนดสมาชิกและสิทธิ์รายชุด (ดู/แก้ไข)
- ย้ายคาบต้องตรวจ/จัดใหม่เฉพาะส่วนกระทบ แสดง diff และให้ยืนยันก่อน transaction; ล้มเหลวต้องรักษาตารางเดิม
- เพิ่ม Should Have: backup/restore, completeness checks, impact warnings, stale-write protection, understandable status/errors, browser/HTTP E2E
- เพิ่ม Could Have: candidate scoring, in-app notifications, solver benchmark; Out of Scope คงตามแผน โดย simple mode เป็นระยะหลัง
- หลักฐาน checkout: `git status` tracked clean, `codex/setup-development`, HEAD `05884ebc1aeff0e9a3cf8662e5dd00ee215118d3`
- Test command: `node --experimental-sqlite --test $tests` โดย `$tests` มาจาก `rg --files -g '*.test.cjs'`; ผล 72 pass, 0 fail. มี console error ที่จงใจฉีดโดย test เพื่อทดสอบ error handling
- ยังไม่ได้รัน typecheck, Prisma validate, production build หรือ browser E2E ในการตรวจล่าสุดนี้

## อัปเดตการออกแบบเอกสาร — 29 พ.ย. 2569

- ปรับเฉพาะ `docs/erd/02-target-proposal.dbml` และเอกสารแผน: เพิ่ม `WorkspacePublication` ให้แต่ละ workspace มี pointer ไปยังฉบับเผยแพร่ปัจจุบันได้ไม่เกินหนึ่งฉบับ และเพิ่ม `ScheduleVersion.restoredFromVersionId` เพื่อบันทึกต้นทางของการ rollback
- แนวทาง rollback ที่เสนอคือคัดลอก snapshot เก่ามาเป็น `ScheduleVersion` ใหม่ ตรวจสอบและเผยแพร่ตามปกติ โดยไม่แก้ snapshot เก่า
- สถานะ implementation จริงของ publish/rollback ยังคง UNVERIFIED; ไม่ได้แก้ Prisma schema, migration, Source Code หรือข้อมูลฐานข้อมูล และยังไม่ได้ทดสอบ DBML บนเว็บไซต์
