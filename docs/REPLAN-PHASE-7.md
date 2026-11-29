# Phase 7 — สัญญา API ย้ายคาบแบบดูผลก่อนยืนยัน (Replan Preview & Confirm)

เอกสารนี้สรุปช่องว่างของโค้ดเดิม การออกแบบ backend Phase 7 และสัญญา API สำหรับเชื่อมหน้า `app/(admin)/edit-schedule/page.tsx`

## 1. สิ่งที่มีเดิมและสิ่งที่เพิ่มเติม

- **โค้ดเดิม (`PUT /api/schedules/[id]`):** บันทึกการย้ายทันทีเมื่อวางคาบ ยังไม่มีโหมดดูผลก่อนย้าย (dry-run), ไม่มีรายการคาบที่ได้รับผลกระทบ before/after, ไม่มีข้อเสนอเวลา/ห้องทางเลือกหรือการสลับคาบ, ไม่ตรวจความล้าสมัย (`stateHash`), ไม่ป้องกันการยืนยันซ้ำ (`idempotencyKey`), และไม่บันทึกฉบับร่าง `ScheduleVersion` กับ `AuditEvent`
- **Backend Phase 7 (`lib/replan.ts` + 2 API ใหม่):**
  - ใช้กฎตรวจเดิมร่วมกับกฎที่ขยายครบ: คาบล็อก, วิชาฝึกงาน, คาบพักกลางวัน, วันหยุดประจำสัปดาห์/ฝึกงานเต็มภาค (`school-calendar.ts`), คาบเลิกเรียนสูงสุด (`maxEndPeriod`), `LockedSlot`, การชนห้อง/ครู/กลุ่มเรียนครบทุกกลุ่มของคาบร่วม, `TeacherBusy`, เพดานสอนรายวัน (`maxPeriodsPerDay`), และคำเตือนคาบว่างติดกัน > 2 คาบ, วิชาสามัญคู่แยกห้องไม่ตรงคาบ, วิชาปกติเกิน 2 คาบ/วัน และการแยกคาบต่อเนื่อง
  - บันทึกทุกคาบที่ขยับแบบ two-phase update ใน transaction เดียวเพื่อให้สลับคาบ (`SWAP`) และขยับหลายคาบ (`SHIFT`) ผ่าน unique constraint ของ SQLite และอัปเดต `ScheduleGroup` ผ่าน composite FK `ON UPDATE CASCADE` พร้อมสร้างฉบับร่าง `ScheduleVersion` และ `AuditEvent` (`action: "VERSION_DRAFT_CREATED"`, `details.kind: "SCHEDULE_REPLAN"`) โดยไม่เปลี่ยน `WorkspacePublication` (ครูและ Viewer ยังเห็นฉบับเผยแพร่เดิมจนกว่า Owner/Admin จะเผยแพร่ฉบับใหม่)

## 2. สัญญา API

### 2.1 ดูผลก่อนย้ายคาบ — `POST /api/schedules/replan/preview`

- **สิทธิ์:** `workspace:write` (`OWNER`, `EDITOR`, `LEGACY_ADMIN`) — `VIEWER`, `TEACHER`, คนนอกชุดงานได้ `403`, ไม่ได้ล็อกอินได้ `401`, เปลี่ยนชุดงานในแท็บอื่น (`x-timetable-workspace` ไม่ตรง) ได้ `409`
- **พฤติกรรม:** อ่านอย่างเดียว ไม่แก้ `Schedule`, ไม่สร้าง `ScheduleVersion`, ไม่เขียน `AuditEvent`
- **Headers:** `Content-Type: application/json`, `x-timetable-workspace: <activeWorkspaceId>`
- **Request Body:**
```json
{
  "scheduleId": 101,
  "targetDayOfWeek": 2,
  "targetPeriodId": 102,
  "targetRoomId": 102
}
```
- **HTTP Status:**
  - `200 OK`: คำนวณผลสำเร็จ (`status` เป็น `"READY"` | `"CONFLICT"` | `"BLOCKED"`)
  - `400 Bad Request`: พารามิเตอร์ไม่ครบ/ผิดช่วง (`INVALID_TARGET`) หรือตำแหน่งปลายทางเหมือนเดิม (`NO_CHANGE`)
  - `401 / 403 / 409`: ตรวจสิทธิ์ / CSRF / ชุดงานไม่ตรงแท็บ
  - `404 Not Found`: ไม่พบ `scheduleId` ในชุดงานนี้ (`SCHEDULE_NOT_FOUND`)

#### ตัวอย่าง Response กรณีย้ายได้ทันที (`status: "READY"`)
```json
{
  "workspaceId": 2,
  "status": "READY",
  "canApplyDirect": true,
  "stateHash": "7a3f...64hex",
  "activePublishedVersionId": 1,
  "source": {
    "scheduleId": 101,
    "subjectId": 101,
    "subjectCode": "MATH101",
    "subjectName": "คณิตศาสตร์",
    "teacherId": 101,
    "teacherName": "ครูสมชาย",
    "isLocked": false,
    "groups": [
      { "id": 101, "name": "ปวช.1/1", "year": 1 },
      { "id": 102, "name": "ปวช.1/2", "year": 1 }
    ],
    "current": {
      "dayOfWeek": 1,
      "dayName": "วันจันทร์",
      "periodId": 101,
      "periodNo": 1,
      "startTime": "08:00",
      "endTime": "09:00",
      "roomId": 101,
      "roomName": "ห้อง 101"
    }
  },
  "requestedTarget": {
    "dayOfWeek": 2,
    "dayName": "วันอังคาร",
    "periodId": 102,
    "periodNo": 2,
    "startTime": "09:00",
    "endTime": "10:00",
    "roomId": 102,
    "roomName": "ห้อง 102"
  },
  "conflicts": [],
  "directPlan": {
    "planId": "direct-1",
    "strategy": "DIRECT",
    "summary": "ย้ายวิชา \"คณิตศาสตร์\" ไปวันอังคาร คาบ 2 ห้อง ห้อง 102",
    "moves": [{ "scheduleId": 101, "dayOfWeek": 2, "periodId": 102, "roomId": 102 }],
    "affectedSchedules": [
      {
        "scheduleId": 101,
        "role": "PRIMARY",
        "subjectId": 101,
        "subjectCode": "MATH101",
        "subjectName": "คณิตศาสตร์",
        "teacherId": 101,
        "teacherName": "ครูสมชาย",
        "isLocked": false,
        "groups": [
          { "id": 101, "name": "ปวช.1/1", "year": 1 },
          { "id": 102, "name": "ปวช.1/2", "year": 1 }
        ],
        "before": { "dayOfWeek": 1, "dayName": "วันจันทร์", "periodId": 101, "periodNo": 1, "startTime": "08:00", "endTime": "09:00", "roomId": 101, "roomName": "ห้อง 101" },
        "after": { "dayOfWeek": 2, "dayName": "วันอังคาร", "periodId": 102, "periodNo": 2, "startTime": "09:00", "endTime": "10:00", "roomId": 102, "roomName": "ห้อง 102" }
      }
    ],
    "warnings": []
  },
  "alternatives": []
}
```

#### ตัวอย่าง Response กรณีชนและมีข้อเสนอ (`status: "CONFLICT"`)
ข้อเสนอจะเรียงลำดับความสำคัญเสมอ: `ALTERNATE_ROOM` → `ALTERNATE_SLOT` (ไม่ขยับคาบอื่น) ก่อน `SWAP` → `SHIFT` (ขยับคาบที่ชนโดยแสดงทุกคาบใน `affectedSchedules`)
```json
{
  "workspaceId": 2,
  "status": "CONFLICT",
  "canApplyDirect": false,
  "stateHash": "7a3f...64hex",
  "activePublishedVersionId": 1,
  "conflicts": [
    {
      "code": "ROOM_CONFLICT",
      "scheduleId": 101,
      "conflictingScheduleId": 102,
      "message": "ห้องเรียน \"ห้อง 102\" ถูกใช้งานแล้วโดยวิชา \"ภาษาอังกฤษ\"",
      "detail": "วันจันทร์ คาบ 2"
    },
    {
      "code": "GROUP_CONFLICT",
      "scheduleId": 101,
      "conflictingScheduleId": 102,
      "message": "กลุ่มเรียน \"ปวช.1/1\" มีคาบเรียนวิชา \"ภาษาอังกฤษ\" อยู่แล้ว",
      "detail": "วันจันทร์ คาบ 2"
    }
  ],
  "directPlan": null,
  "alternatives": [
    {
      "planId": "alternate_slot-1",
      "strategy": "ALTERNATE_SLOT",
      "summary": "ย้ายไปวันจันทร์ คาบ 3 ห้อง ห้อง 102 (ไม่ต้องขยับคาบอื่น)",
      "moves": [{ "scheduleId": 101, "dayOfWeek": 1, "periodId": 103, "roomId": 102 }],
      "affectedSchedules": [ "...1 รายการ..." ],
      "warnings": []
    },
    {
      "planId": "swap-2",
      "strategy": "SWAP",
      "summary": "สลับคาบกับวิชา \"ภาษาอังกฤษ\" (ขยับ 2 คาบ)",
      "moves": [
        { "scheduleId": 101, "dayOfWeek": 1, "periodId": 102, "roomId": 102 },
        { "scheduleId": 102, "dayOfWeek": 1, "periodId": 101, "roomId": 101 }
      ],
      "affectedSchedules": [ "...ครบทั้ง 2 คาบ (PRIMARY + DISPLACED)..." ],
      "warnings": []
    }
  ]
}
```
> หากย้ายไม่ได้และไม่มีทางเลือกที่ผ่านกฎเลย (เช่น คาบต้นทางถูกล็อก หรือทุกช่วงเวลาติดวันหยุด/คาบล็อก) จะคืน `status: "BLOCKED"`, `canApplyDirect: false`, `directPlan: null`, `alternatives: []`

---

### 2.2 ยืนยันและบันทึกการย้ายคาบ — `POST /api/schedules/replan/confirm`

- **สิทธิ์:** `workspace:write` (`OWNER`, `EDITOR`, `LEGACY_ADMIN`)
- **Headers:** `Content-Type: application/json`, `x-timetable-workspace: <activeWorkspaceId>`
- **Request Body:** ส่ง `stateHash` จากผล preview และ `moves` จากแผนที่ผู้ใช้เลือก (`directPlan.moves` หรือ `alternatives[i].moves`) พร้อม `idempotencyKey` (แนะนำให้สร้าง UUID ต่อการกดยืนยัน 1 ครั้ง)
```json
{
  "expectedStateHash": "7a3f...64hex",
  "moves": [
    { "scheduleId": 101, "dayOfWeek": 1, "periodId": 102, "roomId": 102 },
    { "scheduleId": 102, "dayOfWeek": 1, "periodId": 101, "roomId": 101 }
  ],
  "idempotencyKey": "replan-9c8b4e10-20261129",
  "changeSummary": "สลับคาบคณิตศาสตร์กับภาษาอังกฤษวันจันทร์"
}
```
- **HTTP Status:**
  - `200 OK`: บันทึกสำเร็จใน transaction เดียว (หรือคืนผลเดิมเมื่อส่ง `idempotencyKey` ซ้ำพร้อม `idempotentReplay: true` โดยไม่สร้างร่างหรือ `AuditEvent` ซ้ำ)
  - `400 Bad Request`: รูปแบบคำขอไม่ถูกต้อง / `moves` ว่างหรือซ้ำ / `NO_CHANGE`
  - `401 / 403`: ไม่ได้ล็อกอิน / ไม่มีสิทธิ์แก้ชุดงาน / CSRF ผิดต้นทาง
  - `404 Not Found`: ไม่พบคาบในชุดงานนี้
  - `409 Conflict`:
    - `STALE_STATE`: ตารางหรือกฎเปลี่ยนหลัง preview (แนบ `currentStateHash`) ให้หน้าเว็บโหลดตารางและขอดูผลใหม่
    - `IDEMPOTENCY_CONFLICT`: ใช้ `idempotencyKey` ซ้ำกับรายการ `moves` ที่ต่างกัน
    - `x-timetable-workspace-mismatch: 1`: ชุดงานถูกสลับในแท็บอื่น
  - `422 Unprocessable Entity` (`REPLAN_INVALID`): รายการย้ายขัดต่อกฎปัจจุบันที่ตรวจซ้ำจากฐาน (แนบ `conflicts`)

#### ตัวอย่าง Response กรณีข้อมูลล้าสมัย (`409 Conflict`)
```json
{
  "error": "ตารางหรือกฎการเรียนมีการเปลี่ยนแปลงหลังการดูผล กรุณากดดูผลก่อนย้ายใหม่อีกครั้ง",
  "code": "STALE_STATE",
  "currentStateHash": "9e1b...64hex"
}
```

#### ตัวอย่าง Response กรณียืนยันสำเร็จ (`200 OK`)
```json
{
  "ok": true,
  "idempotentReplay": false,
  "workspaceId": 2,
  "stateHash": "9e1b...64hex",
  "activePublishedVersionId": 1,
  "auditEventId": 12,
  "version": {
    "id": 4,
    "versionNo": 4,
    "status": "DRAFT",
    "entryCount": 5,
    "changeSummary": "สลับคาบคณิตศาสตร์กับภาษาอังกฤษวันจันทร์",
    "validationSummary": {
      "valid": true,
      "complete": true,
      "errors": 0,
      "warnings": 0,
      "missingPeriods": 0,
      "ready": true,
      "blockers": [],
      "missingReferenceCount": 0
    }
  },
  "affectedSchedules": [ "...before/after ครบทุกคาบที่ขยับ..." ],
  "warnings": []
}
```
