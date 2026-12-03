# API Review

## API surface ที่ต้องเพิ่ม/ปรับตาม requirement 28 พ.ย. 2569

ยังเป็นข้อเสนอออกแบบ ไม่มี implementation ใน checkout ณ HEAD 05884eb.

- Workspace CRUD/clone/archive/delete และ membership invite/revoke ต้องระบุ `workspaceId` และตรวจ role ทุก route; ห้ามอาศัยการซ่อน UI
- Import: upload/parse หรือ rows payload → validation preview พร้อม row/column issues + change summary → explicit confirm ด้วย import token/version; commit แบบ atomic
- Schedule versions: create draft, validate, publish snapshot, list revisions, restore; publish/restore ต้อง audit actor/time
- Move/replan: ส่ง source lesson, destination slot และ expected version; ส่ง conflict/unplaced + diff กลับ; แยก preview กับ confirm commit เพื่อไม่เขียนก่อนอนุมัติ
- Google OIDC callback สร้าง/ผูก identity; app permission check อยู่ที่ server ทุก request
- Export endpoints ต้องจำกัดข้อมูลตาม workspace และสิทธิ์; export Excel/PDF ไม่เปิดข้อมูลของ workspace อื่น

ฐานตรวจ: HEAD `05884eb`; inventory จาก `app/api`. ระบุเฉพาะ route ที่พบในซอร์ส; ไม่ได้ยิง HTTP จริง.

| Route | หน้าที่/สิทธิ์จากโค้ด | ประเด็นตรวจ/ข้อเสนอ |
|---|---|---|
| `/api/auth/login`, `/logout` | Admin session | ทดสอบ rate limit, expiry, rotation, cookie และ origin ด้วย E2E |
| `/api/teachers`, `/api/teachers/[id]`, `/busy` | CRUD ครู/วิชาที่สอนได้/เวลาว่าง; Admin | ตรวจ validation, transactions และการรักษาข้อมูลครู |
| `/api/subjects`, `/api/subjects/[id]` | CRUD วิชาและ paired mode; Admin | ยังไม่เห็นการผูกวิชากับกลุ่ม/ชั้นปีใน schema ที่ตรวจ |
| `/api/classgroups`, `/api/classgroups/[id]` | CRUD กลุ่ม/ปี/pairKey; Admin | ตรวจ pairKey ซ้ำ/จำนวนสมาชิก/เงื่อนไขหลายกลุ่ม |
| `/api/rooms`, `/api/rooms/[id]` | CRUD ห้อง; Admin | ตรวจ capacity กับวิชาหรือจำนวนผู้เรียน หากเป็น requirement |
| `/api/periods`, `/api/periods/[id]` | CRUD คาบ; Admin | ตรวจ overlap เวลาและ lunch semantics |
| `/api/locked-slots` | อ่าน/สร้าง/ลบคาบล็อก; Admin | ตรวจการชนกันกับ busy/คู่เรียนและความหมาย lock |
| `/api/schedules`, `/api/schedules/[id]` | อ่าน/ลบ/แก้ตาราง; Admin | unique constraints; ตรวจ shared membership และ stale writes |
| `/api/generate`, `/api/generate-all` | สร้างตาราง; Admin | มี unplaced/errors และบันทึก; ต้องยืนยัน atomicity/replanning และ draft/published state |
| `/api/validate` | ตรวจ issues/errors/warnings; Admin | ไม่เท่ากับ workflow อนุมัติ/เผยแพร่ |
| `/api/teacher-schedule` | query ด้วย `teacherId`; ปัจจุบัน Admin guard | ยังไม่ใช่หลักฐาน teacher self-service/authorization เฉพาะตัว |
| `/api/year-overview`, `/api/room-usage` | ภาพรวมการใช้งาน | ตรวจ query cost และ empty/error states |
| `/api/print-data` | ข้อมูลพิมพ์ตามกลุ่ม; Admin | ตรวจ PDF/export output จริงและการ escape ข้อมูล |
| `/api/import` | import subjects/classgroups/rooms/teachers; Admin | validate row/type/limits ก่อนเขียน, error response ใช้ `String(e)`, upsert อาจ overwrite; ต้องออกแบบ preview/confirmation/atomicity |

## รูปแบบ response ที่แนะนำ

ค่อย ๆ มาตรฐาน `{ data, error }`, error code คงที่, HTTP status สอดคล้อง (400 input, 401 unauthenticated, 403 forbidden, 404 missing, 409 conflict, 422 infeasible, 500 generic). ไม่เปิดเผย exception/stack. เพิ่ม pagination เมื่อปริมาณข้อมูลต้องการ และ request ID ใน log. ทำ backward-compatible ก่อนปรับ client.

## Data flow Import

หน้า `/import` อ่าน workbook ด้วย XLSX แล้วส่ง rows/type ไป `/api/import`; API วน upsert ทีละแถวและส่ง success/skip/error. จากโค้ดที่อ่านพบการสร้าง/แก้ข้อมูลแบบแถวต่อแถว ไม่พบหลักฐาน preview-and-confirm แบบ transactional ทั้งไฟล์. ต้องตรวจ tests/UI เต็มก่อนจัดระดับความพร้อม.
