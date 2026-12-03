# สถาปัตยกรรมและ Data Flow

## เป้าหมายระบบตาม requirement ที่ยืนยัน 28 พ.ย. 2569

ขอบเขตเป้าหมายเพิ่ม multi-workspace timetable: owner มีหลายชุดงานที่แยกข้อมูล/สมาชิก/versions กัน. Import Excel เข้าสู่ workspace ผ่าน validate → preview/diff → confirm → transaction. Scheduler สร้าง draft; validator ตรวจ hard constraints และรายงาน soft-goal score/unplaced; Admin publish snapshot. การลากย้ายคาบส่ง move intent ให้ server pin lesson, replan affected scope, ตรวจ stale version, ส่ง before/after diff กลับมา; เมื่อผู้ใช้ยืนยันจึง commit transaction. Google OIDC ยืนยัน identity เท่านั้น จากนั้น app membership/role ราย workspace ควบคุม read/edit/publish. เหล่านี้เป็น target architecture ที่ผู้ใช้ยืนยัน ไม่ใช่ implementation ปัจจุบัน.

วันที่จัดทำ: 27 พฤศจิกายน 2569 | ฐานตรวจ: branch `codex/setup-development`, HEAD `05884eb`

## ขอบเขตและหลักฐาน

ข้อเท็จจริงจากซอร์ส: Next.js App Router/React/TypeScript, API Route Handlers ใน `app/api`, Prisma ORM และ SQLite; หน้า Admin เป็น client pages และ layout ตรวจ Admin session ก่อนแสดงผล; API mutation ใช้ `denyUnlessAdmin`. เอกสารเดิมระบุเป้าหมายให้รักษาครูและเพิ่มการดูตารางส่วนตัวของครู แต่ implementation ที่อ่านพบยังไม่มีหลักฐานบัญชีครู

## Data Flow ปัจจุบัน

1. Admin เปิดหน้า เช่น `app/(admin)/schedules/page.tsx`; หน้าเรียก API ด้วย `fetch` และจัดการสถานะ UI ใน component
2. Route Handler ตรวจ session/Origin สำหรับ mutation, ตรวจ body และเรียก Prisma
3. เส้นทางสร้างตารางเรียก `lib/scheduler.ts`: อ่านกลุ่ม/วิชา/ครู/ห้อง/คาบ/ข้อจำกัด, สร้าง assignments และ unplaced พร้อมเหตุผล
4. API บันทึกผ่าน Prisma transaction; unique constraints/relations เป็นแนวป้องกันข้อมูลซ้ำระดับ DB
5. API ส่ง JSON; หน้าแสดงตารางหรือข้อผิดพลาด

การไหลนี้เป็นการอ่านโค้ด ไม่ใช่การยืนยัน E2E runtime.

## โครงสร้างแนะนำ (ค่อย ๆ ปรับโดยไม่ย้าย framework)

- `app/`: routes, layouts, UI; เก็บ orchestration บาง ๆ
- `features/<domain>/`: form/schema/view model สำหรับ teachers, subjects, groups, schedules
- `server/<domain>/`: use cases, repositories, validation และ authorization
- `lib/`: Prisma client, auth, shared error/response utilities
- `prisma/`: schema และ migrations
- `tests/`: unit, API/integration และ E2E แยกชัดเจน

ย้ายเฉพาะเมื่อมีงานที่จำเป็น หลีกเลี่ยง big-bang rewrite.

## API, State และ Error Handling ที่เสนอ

คง JSON Route Handlers เดิม เพิ่ม schema validation กลาง, รูปแบบ error `{ error: { code, message, details? } }`, request correlation ID และไม่ส่ง stack/exception ภายในกลับ client. UI แยก loading/success/empty/error และ invalidate/reload หลัง mutation; ยังไม่จำเป็นต้องเพิ่ม state library จนมีหลักฐานความซับซ้อน

ทุกการเขียนหลาย entity ใช้ `$transaction`; ตรวจ conflict ซ้ำภายใน transaction และใช้ unique constraints เป็นด่านสุดท้าย. การสร้างตารางควรคำนวณเป็น draft แยกจากตารางที่เผยแพร่, ตรวจ plan version/stale inputs ก่อน commit และเก็บ audit metadata เมื่อ workflow ได้รับการยืนยัน.

## วงจรเผยแพร่และย้อนกลับ (ข้อเสนอใน Target ERD)

- `WorkspacePublication` เก็บตัวชี้ฉบับตารางที่เผยแพร่อยู่ของแต่ละ workspace โดย `workspaceId` เป็น primary key จึงมีได้ไม่เกินหนึ่งฉบับ; ก่อนเผยแพร่ครั้งแรกอาจยังไม่มีแถว
- ไม่เก็บ `status` ซ้ำใน `ScheduleVersion`: ถ้า `publishedAt` ว่างให้แสดง `DRAFT`; ถ้า `WorkspacePublication` ชี้ถึง version ให้แสดง `PUBLISHED`; ถ้าเคยมี `publishedAt` แต่ไม่มี active pointer ให้แสดง `ARCHIVED`. `WorkspacePublication` จึงเป็นแหล่งจริงเพียงจุดเดียวสำหรับฉบับปัจจุบัน
- ก่อน publish ต้องยืนยันว่า target เป็น draft ของ workspace เดียวกัน, ตรวจ hard constraints ใหม่, ตรวจ expected active version ป้องกัน stale write และตรวจสิทธิ์ผู้เผยแพร่; ใน transaction เดียวกันให้บันทึก `publishedAt`/`publishedBy`, เปลี่ยน pointer และเพิ่ม audit event
- การ rollback ไม่แก้ `Schedule` ของฉบับเก่า: คัดลอก `Schedule` และ `ScheduleGroup` จากฉบับที่เลือกมาเป็น `ScheduleVersion` ใหม่สถานะ `DRAFT`, เพิ่ม `versionNo`, กำหนด `basedOnVersionId` ให้ต่อสายการเปลี่ยนจากฉบับปัจจุบัน และ `restoredFromVersionId` ให้ระบุ snapshot ต้นทาง จากนั้นตรวจและ publish ผ่าน workflow ปกติ; ตัวชี้ฉบับเผยแพร่เดิมคงอยู่จนกว่าจะยืนยัน publish ฉบับใหม่
- Publish และ rollback ต้องบันทึก `AuditEvent` พร้อม actor, เวลา, version ต้นทาง/ปลายทาง และเหตุผลหรือสรุปการเปลี่ยน
- สถานะหน้าจอให้ derive จาก `publishedAt` และ pointer เพื่อลดข้อมูลซ้ำ; ตรวจเงื่อนไข pointer ชี้ version ใน workspace เดียวกันและการเขียนแบบ atomic ด้วย integration tests. ERD นี้เป็นข้อเสนอ ยังไม่ใช่การอนุมัติแก้ Prisma schema/migration

## Scheduling Engine

ระยะต้นรักษา generator ปัจจุบันและทำ objective/constraint ให้ชัด: hard constraints (ชนครู/ห้อง/กลุ่ม, busy/locks, availability, paired lessons, internship/holiday) ต้องผ่านทั้งหมด; soft constraints (ช่องว่าง, กระจายวิชา, ความสมดุลรายวัน) ใช้คะแนนที่ตกลงกับผู้ใช้. เพิ่ม deterministic seed, diagnostics ที่อธิบาย infeasibility และ fixtures สำหรับกรณีจริงจำลอง. ยังไม่เปลี่ยน solver ก่อน benchmark กับข้อมูลจำลองและพิสูจน์ว่า constraints รองรับกฎโรงเรียนครบ.

## Security, Performance, Logging

หลักฐานปัจจุบัน: Admin session token hash ใน DB, cookie HttpOnly/SameSite, Origin check สำหรับ mutation. ประเด็นประเมิน: จำกัดอัตรา login, expiry cleanup, CSRF/origin deployment config, authorization แบบครูต่อ identity, import validation/ขนาดไฟล์ และไม่คืน exception ดิบ (พบ `String(e)` ใน import handler). เพิ่ม structured logs ที่ไม่มีรหัสผ่าน/token/ข้อมูลส่วนบุคคลเกินจำเป็น; วัด query count/latency ก่อน optimize. SQLite เหมาะกับขอบเขต/ปริมาณที่ยืนยันในตอนนี้; ห้ามย้าย DB โดยไม่มี requirement, benchmark, backup/restore plan และอนุมัติ.

## ทางเลือกเทคโนโลยี

| ทางเลือก | เขียนเอง/ใช้ของเดิม | เข้ากันได้/ภาระ | ข้อเสนอ |
|---|---|---|---|
| Next Route Handlers | มีอยู่แล้ว เทียบกับเพิ่ม backend framework | เข้ากับ App Router โดยตรง; ไม่เพิ่ม deployment | คงไว้; เอกสารทางการรองรับ Web Request/Response และ HTTP methods [Next.js](https://nextjs.org/docs/app/getting-started/route-handlers) |
| Prisma transactions | มีอยู่แล้ว เทียบกับเขียน SQL transaction เอง | typed access และเหมาะกับ SQLite ปัจจุบัน | คงไว้; ใช้ transaction สำหรับหลาย writes และ rollback ทั้งชุด [Prisma](https://www.prisma.io/docs/orm/v6/prisma-client/queries/transactions) |
| Scheduler heuristic | generator เอง เทียบ CP-SAT/constraint solver | heuristic ไม่เพิ่ม dependency แต่ต้องพิสูจน์คุณภาพ; OR-Tools ต้องมี runtime/bridge, ทดสอบ license และ deployment | ยังไม่เปลี่ยน; ทำ benchmark/constraint inventory ก่อน โดยดูตัวอย่าง scheduling ทางการเป็นแนวทาง [Google OR-Tools](https://developers.google.com/optimization/scheduling/employee_scheduling) |
| Validation library | ตรวจ input เฉพาะ route เทียบ schema validator | เพิ่ม dependency และ migration งาน API | สำรวจ Zod/ทางเลือกในรอบ implementation; ยังไม่ติดตั้งจนอนุมัติและตรวจ license/compatibility/version |
| UI state library | React state ปัจจุบัน เทียบ external store/query cache | เพิ่ม bundle และแนวทางดูแล | คง React state จนมี use case ที่ชัด |

ลิงก์อ้างอิงเป็นเอกสารทางการที่ค้นเมื่อ 27 พ.ย. 2569; ต้องตรวจเวอร์ชันให้ตรง lockfile ก่อนนำไปใช้จริง.
