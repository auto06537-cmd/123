# Development Roadmap

แผนเสนอจาก code/document audit ณ 27 พฤศจิกายน 2569; ยังไม่อนุมัติการเปลี่ยน schema หรือ implementation.

> Baseline scope ได้รับการยืนยันจากผู้ใช้วันที่ 28 พฤศจิกายน 2569 ดูรายการครบใน `PROJECT-PLAN.md` หัวข้อ “ขอบเขตผลิตภัณฑ์ที่ผู้ใช้ยืนยันล่าสุด”

| Phase | วัตถุประสงค์และงาน | Modules | ก่อนเริ่ม/ความเสี่ยง | การทดสอบและเกณฑ์ผ่าน |
|---|---|---|---|---|
| 0 Audit ปิดช่องว่าง (เริ่มก่อน) | inventory วิชา→กลุ่ม/ชั้นปี, teacher identity, publish flow; ตรวจ requirements กับ tests/fixtures; ยืนยันกฎ holiday/internship | `app/(admin)/subjects`, `classgroups`, `import`; `app/api`; `prisma/schema.prisma`; `lib/scheduler.ts`; tests | ต้องใช้ฐาน QA แยก; อย่าสรุป NOT IMPLEMENTED จากการค้นจุดเดียว | ตาราง traceability มีหลักฐานทุกเส้นทางและสถานะ; ข้อกำหนดที่ไม่ชัดถูกบันทึก; ไม่มี code/schema change |
| 1 Reliability baseline | เพิ่ม/จัดกลุ่ม test commands, typecheck/lint strategy, sanitized API errors, audit auth/import validation | `package.json`, `app/api/**`, `lib/auth.ts`, tests | ตรวจ Node/dependencies/license; import overwrite และ auth เป็นความเสี่ยง | Node tests, typecheck, Prisma validate, build และ HTTP tests ผ่านใน isolated QA; บันทึก baseline |
| 2 Curriculum assignment & import | สร้าง/เติมความสัมพันธ์รายวิชากับกลุ่ม/ปีเฉพาะช่องว่างที่ audit ยืนยัน; import preview, duplicate report, confirm | subjects/classgroups/import UI/API, schema/migration เมื่ออนุมัติ | schema migration อาจกระทบข้อมูลเดิม; ต้องมี mapping/backfill/backup/rollback | fixtures ยืนยัน mapping; import dry-run/confirm/idempotency; rollback และ data integrity ผ่าน |
| 3 Scheduler correctness | formalize hard/soft rules; holiday/internship/multi-group/paired/blocks; draft plan, explain unplaced, impact preview | `lib/scheduler.ts`, generate APIs, validate, schema เฉพาะจำเป็น | กฎวันหยุด/ฝึกงานและ objective ต้องผู้ใช้ยืนยัน; solver migration เสี่ยง | constraint tests ครบ; no resource collisions; reproducible; infeasible diagnostics และ stale-plan/rollback ผ่าน |
| 4 Approval & teacher access | ทำ lifecycle Draft/Publish/Archive โดยอนุมานสถานะจาก `publishedAt` และ active pointer; มี active publication ได้ไม่เกินหนึ่งฉบับต่อ workspace; rollback โดยคัดลอก snapshot เก่าเป็น version ใหม่และเก็บประวัติ; teacher account/auth และเห็นเฉพาะตนเมื่อ audit ยืนยันว่าจำเป็น | auth, teacher schedule API/UI, `ScheduleVersion`, `WorkspacePublication`, schedule schema/migration เมื่ออนุมัติ | ต้องตกลง invite/password reset/admin workflow; transaction ต้องอัปเดต `publishedAt`/pointer/audit พร้อมกันและห้ามแก้ snapshot เก่า | HTTP E2E ครอบคลุม roles, publish, rollback, stale version, single active publication และ forbidden cross-teacher access |
| 5 UX, export, operations | responsive/accessibility/error states; print/PDF/Excel; backup/restore runbook | pages, print/import, operational docs | PDF ภาษาไทยและ hosting ยังต้องตรวจต้นทุน/ข้อจำกัด; hosting เป็นนอกระยะตามเอกสารเดิม | browser flows desktop/tablet/mobile, PDF/Excel fixture checks, restore drill ผ่าน |
| 6 Release readiness | performance/security review, regression, deployment plan เมื่อได้รับ scope | whole app/CI/docs | deployment/hosting ถูกบันทึกนอก scope ปัจจุบัน | acceptance suite, restore/security review, known issues และ user signoff |

## เกณฑ์ตัดสินใจเรื่อง Open Source/Scheduler

ผลค้นคว้ารายละเอียดอยู่ใน `OPEN-SOURCE-RESEARCH.md`. แผนคือใช้ FET/UniTime/OptaPlanner เป็นแหล่งตรวจ coverage ของ constraints และ workflow ไม่ยก product มาทับระบบ. ทำ benchmark OR-Tools CP-SAT เทียบ scheduler ปัจจุบันเฉพาะหลัง Phase 0 นิยามกฎครบ และใช้ข้อมูลจำลอง. OR-Tools เป็น Apache-2.0 ตาม repo ทางการ; FET เป็น AGPL-3 ซึ่งมีภาระการเผยแพร่ source ที่ต้องประเมินก่อนผนวก. ไม่เพิ่ม dependency/solver หรือคัดลอกโค้ดจนมีผล benchmark, license/dependency review และอนุมัติแนวทาง.

**Phase แรกที่แนะนำ:** Phase 0 แบบอ่านอย่างเดียว เนื่องจากงานถัดไปที่ระบุไว้ใน HANDOFF คือ inventory การผูกรายวิชากับกลุ่ม/ชั้นปี และยังมีข้อกำหนดที่ไม่ยืนยันเกี่ยวกับ teacher identity/publish/holiday/internship. ป้องกันการเพิ่ม schema หรือ feature ซ้ำก่อนรู้สถานะจริง.

## Roadmap ปรับตามขอบเขตที่ผู้ใช้ยืนยัน 28 พ.ย. 2569

1. **Product/data audit:** ทำ feature inventory และ data flow โดยตั้งต้นว่าข้อมูลนำเข้าจาก Excel; วิชากำหนดชั้นปีได้แบบ optional; แยกชุดงานตารางหลายชุด; ยืนยันกฎฝึกงาน/วันหยุด/role
2. **Excel foundation:** versioned template, preview/diff, validation รายแถว, confirm, all-or-nothing transaction และผลนำเข้า; export timetable Excel/print PDF
3. **Workspace isolation:** ออกแบบการแยกข้อมูลตารางแต่ละชุด, owner/member permissions, clone/archive/delete และตรวจการรั่วข้ามชุด
4. **Scheduler correctness:** hard/soft constraints, unplaced diagnostics, draft generation, stale-plan guard, regression fixtures; ไม่เพิ่ม solver จน benchmark
5. **Review/publish/history:** validate, Admin approve/publish, immutable snapshot/revision, audit trail และ rollback
6. **Google sign-in/access:** OIDC identity, เชิญอีเมลเข้าชุด, view/edit role, revoke; E2E ตรวจผู้ใช้ไม่มีสิทธิ์และ cross-workspace access
7. **Move/replan:** drag-drop interaction, pinned lesson, คำนวณเฉพาะส่วนที่เกี่ยวข้อง, before/after diff, confirm และ transaction/rollback
8. **Reliability/operations:** backup/restore drill, concurrent-edit handling, HTTP/browser E2E และ accessibility ที่จำเป็น โดยยังไม่ redesign UI
9. **Later:** โหมดจัดตารางง่ายสำหรับงาน/ห้องประชุมเป็นงานระยะถัดไป

ลำดับนี้ยึด dependency: import และ data isolation มาก่อน scheduler/publish; drag-replan หลังมี model/version/history; Google account access ต้องทดสอบควบคู่ permission model.

## MoSCoW และความสัมพันธ์กับข้อกำหนดเดิม

- **Must Have:** รักษาครูและ CRUD; mapping วิชา/กลุ่ม/ชั้นปี; ตารางไม่ชน, paired/shared, locks/continuous lessons, holiday/internship rules; unplaced explanation + validation; Admin approval/publish; teacher self-service; import/template; print/export ที่ตกลง; backup/restore ก่อน production. มาจาก plan เดิม; สถานะ implementation หลายรายการยัง partial/unverified.
- **Should Have:** import preview/idempotency, impact preview/stale-plan guard, audit log, structured errors, accessibility/responsive, automated HTTP E2E, metrics วัดช่องว่าง. เพิ่มความปลอดภัยและดูแลรักษา.
- **Could Have:** solver optimization หลัง benchmark, richer analytics, query caching/performance work ตามข้อมูลใช้งาน. ยังไม่จำเป็นก่อน correctness.
- **Out of Scope:** หลายแผนก, student registry, native mobile app, LINE notifications, curriculum system, term-separated system, auto promotion, deployment/hosting ในระยะนี้. ยึดขอบเขตที่ผู้ใช้ยืนยันเดิม; เปลี่ยนได้เมื่ออนุมัติ.
