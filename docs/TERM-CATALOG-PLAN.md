# แผนโครงสร้างรายวิชาร่วมระดับชุดงานและภาคเรียน (One Workspace, Multi-Term)

## 1. การแบ่งข้อมูลในชุดงาน (`Workspace`)

| กลุ่มข้อมูล | ขอบเขต | ตาราง / โมเดล | หมายเหตุ |
| --- | --- | --- | --- |
| **ข้อมูลหลักใช้ร่วมกันทั้งชุดงาน** | ต่อ `Workspace` | `Subject`, `Room`, `Teacher`, `TeacherSubject`, `TeacherBusy`, `ClassGroup`, `Period`, `WorkspaceMember`, `TeacherAccount` | นำเข้ารายวิชา (`Subject`) เพียงครั้งเดียว (รหัส, ชื่อ, คาบมาตรฐาน, สามัญ/แผนก) แล้วนำมาเปิดสอนซ้ำได้หลายภาคเรียน |
| **โครงสร้างภาคเรียน** | ต่อ `Workspace` | `AcademicTerm` (`workspaceId`, `academicYear`, `termNo`, `label`, `isActive`) | 1 ชุดงานมีหลายภาคเรียนได้ เช่น `1/2569`, `2/2569` และเลือกภาคเรียนที่กำลังเปิดทำงานได้ |
| **การเปิดสอนรายวิชาตามชั้นปีและภาคเรียน** | ต่อ `Workspace` + `AcademicTerm` | `SubjectOffering` (`workspaceId`, `termId`, `subjectId`, `year`, `subjectType`, `periodsPerWeek`) | ระบุว่าวิชาใดเปิดสอน ปวช.1/2/3 ในภาคเรียนใด พร้อมข้อยกเว้นรายวิชา เช่น ฝึกงานเฉพาะ ปวช.3 เทอม 2 |
| **ตารางร่างและคาบล็อกรายภาคเรียน** | ต่อ `Workspace` + `AcademicTerm` | `Schedule.termId`, `ScheduleGroup.termId`, `LockedSlot.termId` (nullable เพื่อคงข้อมูลเดิม) | แยกตารางร่าง ล็อกคาบ จัดตาราง ย้ายคาบ และตรวจความถูกต้องตามภาคเรียนขาดจากกันอย่างสมบูรณ์ พร้อม partial unique index สำหรับข้อมูลเก่าที่ `termId IS NULL` |
| **ฉบับร่างและฉบับเผยแพร่รายภาคเรียน** | ต่อ `Workspace` + `AcademicTerm` | `ScheduleVersion.termId` (nullable เพื่อคงประวัติเดิม), `TermPublication` (`workspaceId`, `termId`, `versionId`) | การเผยแพร่ในเทอม 2 จะบันทึกและชี้เฉพาะ `TermPublication` ของเทอม 2 โดยไม่แก้หรือทับฉบับเผยแพร่ของเทอม 1 |

## 2. การรักษาข้อมูลเดิมโดยไม่เดาภาคเรียน (Non-Destructive Migration)

- ตารางเดิมที่อยู่ในฐานเก่า (`Schedule`, `ScheduleGroup`, `LockedSlot`, `ScheduleVersion`, `WorkspacePublication`) จะถูก **รักษาไว้ครบถ้วน 100%** โดย `termId` เป็น `NULL` สำหรับข้อมูลเก่าที่สร้างก่อนมีระบบภาคเรียน เพื่อไม่เดาปีการศึกษา/เทอมของข้อมูลเดิม
- Migration `20261202_academic_terms_and_offerings` rebuild ตาราง `Schedule`, `ScheduleGroup`, `LockedSlot` ด้วยการคัดลอกข้อมูลเดิมทั้งหมดก่อนสลับชื่อตาราง พร้อมสร้าง unique index แยกตาม `termId`, partial unique index (`WHERE "termId" IS NULL`) สำหรับข้อมูลเก่า และ trigger `Schedule_insert_primary_group` / `Schedule_update_primary_group` ที่ส่งต่อ `NEW."termId"` อัตโนมัติ
- ทดสอบแล้วทั้งบนฐานว่างและสำเนาฐานข้อมูลเดิม (`prisma/terms-migration.test.cjs`) รวมถึงทดสอบแยก 2 เทอมด้วยข้อมูลจริงที่ต่างกัน (จัดตาราง ล็อกคาบ ย้ายคาบ และเผยแพร่ในเทอม 2 แล้วตรวจว่าร่าง ล็อกคาบ และฉบับเผยแพร่ของเทอม 1 ยังคงเหมือนเดิม 100% ใน `lib/term-draft-isolation.test.cjs`)
