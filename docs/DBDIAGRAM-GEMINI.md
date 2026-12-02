# ER Diagram สำหรับ dbdiagram.io และ Gemini

## วิธีใช้

1. เปิด [dbdiagram.io](https://dbdiagram.io) แล้วสร้างไดอะแกรมใหม่
2. คัดลอก DBML ในหัวข้อถัดไปไปวางใน editor ทางซ้าย
3. หากต้องการให้ Gemini จัดทำ/ปรับภาพไดอะแกรม ให้ส่ง prompt ท้ายไฟล์นี้พร้อม DBML และ `prisma/schema.prisma`

## DBML

```dbml
Project AutomatedTimetable {
  database_type: 'SQLite'
  Note: 'ERD derived from prisma/schema.prisma. workspaceId scopes tenant data; some composite workspace-scoped FKs are simplified to their entity ID in this visual model.'
}

Enum WorkspaceRole {
  OWNER
  EDITOR
  VIEWER
}

Enum InvitationStatus {
  PENDING
  ACCEPTED
  EXPIRED
  REVOKED
}

Enum SubjectType {
  REGULAR
  INTERNSHIP
}

Table Workspace {
  id int [pk, increment]
  name text [not null]
  legacyKey text [unique]
  adminOwnerId int
  createdBy int
  createdAt datetime [not null]
  archivedAt datetime
  Note: 'ขอบเขตข้อมูลหลักของแต่ละโรงเรียน/ชุดงาน'
}

Table UserAccount {
  id int [pk, increment]
  googleSubject text [unique]
  email text [not null, unique]
  passwordHash text
  emailVerifiedAt datetime
  displayName text
  createdAt datetime [not null]
  Note: 'บัญชีผู้ใช้ที่เข้าใช้งานด้วยอีเมล/Google'
}

Table Admin {
  id int [pk, increment]
  username text [not null, unique]
  password text [not null]
  createdAt datetime [not null]
  Note: 'บัญชีผู้ดูแลระบบเดิม'
}

Table WorkspaceMember {
  workspaceId int [pk]
  userId int [pk]
  role WorkspaceRole [not null]
  joinedAt datetime [not null]
  Note: 'ตารางเชื่อมผู้ใช้กับชุดงาน พร้อมบทบาท'
}

Table WorkspaceInvitation {
  id int [pk, increment]
  workspaceId int [not null]
  email text [not null]
  role WorkspaceRole [not null]
  tokenHash text [not null, unique]
  invitedBy int [not null]
  status InvitationStatus [not null]
  acceptedByUserId int
  acceptedAt datetime
  expiresAt datetime [not null]
  createdAt datetime [not null]
  Note: 'คำเชิญเข้าร่วมชุดงาน'
}

Table AdminSession {
  tokenHash text [pk]
  adminId int [not null]
  activeWorkspaceId int
  createdAt datetime [not null]
  expiresAt datetime [not null]
}

Table UserSession {
  tokenHash text [pk]
  userId int [not null]
  activeWorkspaceId int
  createdAt datetime [not null]
  expiresAt datetime [not null]
}

Table PendingRegistration {
  id int [pk, increment]
  email text [not null]
  tokenHash text [not null, unique]
  expiresAt datetime [not null]
  consumedAt datetime
  createdAt datetime [not null]
  Note: 'คำขอสมัครที่รอการยืนยันอีเมล'
}

Table TeacherAccount {
  workspaceId int [pk]
  teacherId int [pk]
  userId int [not null]
  createdAt datetime [not null]
  indexes {
    (workspaceId, userId) [unique]
  }
  Note: 'เชื่อมบัญชีผู้ใช้กับบัญชีครูภายในชุดงานเดียวกัน'
}

Table AcademicTerm {
  id int [pk, increment]
  workspaceId int [not null]
  academicYear int [not null]
  termNo int [not null]
  label text [not null]
  isActive boolean [not null]
  createdAt datetime [not null]
  indexes {
    (workspaceId, id) [unique]
    (workspaceId, academicYear, termNo) [unique]
  }
  Note: 'ภาคเรียนในแต่ละชุดงาน'
}

Table Subject {
  id int [pk, increment]
  workspaceId int [not null]
  code text [not null]
  name text [not null]
  periodsPerWeek int [not null]
  isCommon boolean [not null]
  pairedMode text
  subjectType SubjectType [not null]
  createdAt datetime [not null]
  indexes {
    (workspaceId, id) [unique]
    (workspaceId, code) [unique]
  }
  Note: 'ข้อมูลหลักรายวิชา; การเปิดสอนจริงแยกอยู่ใน SubjectOffering'
}

Table SubjectOffering {
  id int [pk, increment]
  workspaceId int [not null]
  termId int [not null]
  subjectId int [not null]
  year int [not null]
  subjectType SubjectType
  periodsPerWeek int
  indexes {
    (workspaceId, termId, subjectId, year) [unique]
  }
  Note: 'รายวิชาที่เปิดสอนในเทอมและชั้นปีที่ระบุ'
}

Table Room {
  id int [pk, increment]
  workspaceId int [not null]
  name text [not null]
  capacity int [not null]
  createdAt datetime [not null]
  indexes {
    (workspaceId, id) [unique]
    (workspaceId, name) [unique]
  }
}

Table ClassGroup {
  id int [pk, increment]
  workspaceId int [not null]
  name text [not null]
  year int [not null]
  pairKey text
  closedWeekdays int [not null]
  internshipMode text
  holidayDates text [not null]
  maxEndPeriod int
  createdAt datetime [not null]
  indexes {
    (workspaceId, id) [unique]
    (workspaceId, name) [unique]
  }
  Note: 'กลุ่ม/ห้องเรียนและเงื่อนไขการจัดตาราง'
}

Table Period {
  id int [pk, increment]
  workspaceId int [not null]
  periodNo int [not null]
  startTime text [not null]
  endTime text [not null]
  isLunch boolean [not null]
  indexes {
    (workspaceId, id) [unique]
    (workspaceId, periodNo) [unique]
  }
}

Table Teacher {
  id int [pk, increment]
  workspaceId int [not null]
  code text [not null]
  name text [not null]
  maxPeriodsPerDay int [not null]
  createdAt datetime [not null]
  indexes {
    (workspaceId, id) [unique]
    (workspaceId, code) [unique]
  }
}

Table TeacherSubject {
  id int [pk, increment]
  workspaceId int [not null]
  teacherId int [not null]
  subjectId int [not null]
  indexes {
    (teacherId, subjectId) [unique]
  }
  Note: 'ความสัมพันธ์ many-to-many ระหว่างครูกับวิชาที่สอนได้'
}

Table TeacherBusy {
  id int [pk, increment]
  workspaceId int [not null]
  teacherId int [not null]
  dayOfWeek int [not null]
  periodId int [not null]
  reason text
  indexes {
    (teacherId, dayOfWeek, periodId) [unique]
  }
  Note: 'ช่วงเวลาที่ครูไม่ว่าง'
}

Table ClassGroupSubject {
  workspaceId int [not null]
  classGroupId int [not null]
  subjectId int [not null]
  periodsPerWeek int [not null]
  indexes {
    (classGroupId, subjectId) [pk]
  }
  Note: 'ข้อกำหนดจำนวนคาบของแต่ละวิชาสำหรับกลุ่มเรียน'
}

Table SubjectYear {
  workspaceId int [not null]
  subjectId int [not null]
  year int [not null]
  indexes {
    (subjectId, year) [pk]
  }
  Note: 'ชั้นปีที่มีสิทธิ์เรียนรายวิชา'
}

Table Schedule {
  id int [pk, increment]
  workspaceId int [not null]
  termId int
  dayOfWeek int [not null]
  isLocked boolean [not null]
  classGroupId int [not null]
  subjectId int [not null]
  roomId int [not null]
  periodId int [not null]
  teacherId int
  createdAt datetime [not null]
  indexes {
    (workspaceId, id, dayOfWeek, periodId) [unique]
    (dayOfWeek, roomId, periodId, termId) [unique]
    (dayOfWeek, classGroupId, periodId, termId) [unique]
  }
  Note: 'รายการคาบเรียนจริง; ครูและภาคเรียนเป็น optional ได้ตาม schema'
}

Table ScheduleGroup {
  scheduleId int [not null]
  classGroupId int [not null]
  workspaceId int [not null]
  termId int
  dayOfWeek int [not null]
  periodId int [not null]
  indexes {
    (scheduleId, classGroupId) [pk]
    (dayOfWeek, classGroupId, periodId, termId) [unique]
  }
  Note: 'กลุ่มเรียนเพิ่มเติมที่เข้าร่วมคาบเดียวกัน เช่น วิชาเรียนรวม'
}

Table LockedSlot {
  id int [pk, increment]
  workspaceId int [not null]
  termId int
  dayOfWeek int [not null]
  label text [not null]
  classGroupId int [not null]
  subjectId int
  periodId int [not null]
  indexes {
    (dayOfWeek, classGroupId, periodId, termId) [unique]
  }
  Note: 'ช่วงเวลาที่กันไว้หรือห้ามจัดคาบของกลุ่มเรียน'
}

Table ScheduleVersion {
  id int [pk, increment]
  workspaceId int [not null]
  termId int
  versionNo int [not null]
  createdByUserId int
  createdByAdminId int
  createdAt datetime [not null]
  publishedByUserId int
  publishedByAdminId int
  publishedAt datetime
  basedOnVersionId int
  restoredFromVersionId int
  contentHash text [not null]
  validationSummary text [not null]
  changeSummary text
  indexes {
    (workspaceId, id) [unique]
    (workspaceId, versionNo) [unique]
  }
  Note: 'ฉบับตารางเรียนแบบร่าง/เผยแพร่/เก็บประวัติ'
}

Table ScheduleVersionEntry {
  id int [pk, increment]
  workspaceId int [not null]
  versionId int [not null]
  dayOfWeek int [not null]
  isLocked boolean [not null]
  periodId int
  periodNo int [not null]
  startTime text [not null]
  endTime text [not null]
  subjectId int
  subjectCode text [not null]
  subjectName text [not null]
  roomId int
  roomName text [not null]
  teacherId int
  teacherCode text
  teacherName text
  primaryClassGroupId int
  primaryClassGroupName text [not null]
  indexes {
    (workspaceId, id) [unique]
  }
  Note: 'snapshot รายละเอียดคาบ เพื่อคงชื่อและข้อมูล ณ วันที่สร้างฉบับ'
}

Table ScheduleVersionEntryGroup {
  workspaceId int [not null]
  entryId int [not null]
  groupOrder int [not null]
  classGroupId int
  classGroupName text [not null]
  classGroupYear int [not null]
  indexes {
    (entryId, groupOrder) [pk]
  }
  Note: 'snapshot รายชื่อกลุ่มทั้งหมดที่เข้าร่วมคาบในฉบับตาราง'
}

Table WorkspacePublication {
  workspaceId int [pk]
  versionId int [not null, unique]
  updatedAt datetime [not null]
  Note: 'ตัวชี้ฉบับเผยแพร่ปัจจุบันระดับชุดงาน'
}

Table TermPublication {
  workspaceId int [not null]
  termId int [not null]
  versionId int [not null]
  updatedAt datetime [not null]
  indexes {
    (workspaceId, termId) [pk]
    (workspaceId, versionId) [unique]
  }
  Note: 'ตัวชี้ฉบับเผยแพร่ปัจจุบันแยกตามภาคเรียน'
}

Table AuditEvent {
  id int [pk, increment]
  workspaceId int [not null]
  actorUserId int
  actorAdminId int
  action text [not null]
  sourceVersionId int
  targetVersionId int
  details text
  createdAt datetime [not null]
  Note: 'ประวัติการสร้างฉบับ เผยแพร่ และย้อนกลับ'
}

Ref: Workspace.createdBy > UserAccount.id
Ref: Workspace.adminOwnerId > Admin.id
Ref: WorkspaceMember.workspaceId > Workspace.id
Ref: WorkspaceMember.userId > UserAccount.id
Ref: WorkspaceInvitation.workspaceId > Workspace.id
Ref: WorkspaceInvitation.invitedBy > UserAccount.id
Ref: WorkspaceInvitation.acceptedByUserId > UserAccount.id
Ref: AdminSession.adminId > Admin.id
Ref: AdminSession.activeWorkspaceId > Workspace.id
Ref: UserSession.userId > UserAccount.id
Ref: UserSession.activeWorkspaceId > Workspace.id
Ref: TeacherAccount.workspaceId > Workspace.id
Ref: TeacherAccount.userId > UserAccount.id
Ref: TeacherAccount.(workspaceId, teacherId) > Teacher.(workspaceId, id)
Ref: AcademicTerm.workspaceId > Workspace.id
Ref: Subject.workspaceId > Workspace.id
Ref: SubjectOffering.(workspaceId, termId) > AcademicTerm.(workspaceId, id)
Ref: SubjectOffering.(workspaceId, subjectId) > Subject.(workspaceId, id)
Ref: Room.workspaceId > Workspace.id
Ref: ClassGroup.workspaceId > Workspace.id
Ref: Period.workspaceId > Workspace.id
Ref: Teacher.workspaceId > Workspace.id
Ref: TeacherSubject.workspaceId > Workspace.id
Ref: TeacherSubject.(workspaceId, teacherId) > Teacher.(workspaceId, id)
Ref: TeacherSubject.(workspaceId, subjectId) > Subject.(workspaceId, id)
Ref: TeacherBusy.workspaceId > Workspace.id
Ref: TeacherBusy.(workspaceId, teacherId) > Teacher.(workspaceId, id)
Ref: TeacherBusy.(workspaceId, periodId) > Period.(workspaceId, id)
Ref: ClassGroupSubject.workspaceId > Workspace.id
Ref: ClassGroupSubject.(workspaceId, classGroupId) > ClassGroup.(workspaceId, id)
Ref: ClassGroupSubject.(workspaceId, subjectId) > Subject.(workspaceId, id)
Ref: SubjectYear.workspaceId > Workspace.id
Ref: SubjectYear.(workspaceId, subjectId) > Subject.(workspaceId, id)
Ref: Schedule.workspaceId > Workspace.id
Ref: Schedule.(workspaceId, termId) > AcademicTerm.(workspaceId, id)
Ref: Schedule.(workspaceId, classGroupId) > ClassGroup.(workspaceId, id)
Ref: Schedule.(workspaceId, subjectId) > Subject.(workspaceId, id)
Ref: Schedule.(workspaceId, roomId) > Room.(workspaceId, id)
Ref: Schedule.(workspaceId, periodId) > Period.(workspaceId, id)
Ref: Schedule.(workspaceId, teacherId) > Teacher.(workspaceId, id)
Ref: ScheduleGroup.workspaceId > Workspace.id
Ref: ScheduleGroup.(workspaceId, scheduleId, dayOfWeek, periodId) > Schedule.(workspaceId, id, dayOfWeek, periodId)
Ref: ScheduleGroup.(workspaceId, classGroupId) > ClassGroup.(workspaceId, id)
Ref: ScheduleGroup.(workspaceId, termId) > AcademicTerm.(workspaceId, id)
Ref: LockedSlot.workspaceId > Workspace.id
Ref: LockedSlot.(workspaceId, termId) > AcademicTerm.(workspaceId, id)
Ref: LockedSlot.(workspaceId, classGroupId) > ClassGroup.(workspaceId, id)
Ref: LockedSlot.(workspaceId, subjectId) > Subject.(workspaceId, id)
Ref: LockedSlot.(workspaceId, periodId) > Period.(workspaceId, id)
Ref: ScheduleVersion.workspaceId > Workspace.id
Ref: ScheduleVersion.(workspaceId, termId) > AcademicTerm.(workspaceId, id)
Ref: ScheduleVersion.createdByUserId > UserAccount.id
Ref: ScheduleVersion.createdByAdminId > Admin.id
Ref: ScheduleVersion.publishedByUserId > UserAccount.id
Ref: ScheduleVersion.publishedByAdminId > Admin.id
Ref: ScheduleVersion.(workspaceId, basedOnVersionId) > ScheduleVersion.(workspaceId, id)
Ref: ScheduleVersion.(workspaceId, restoredFromVersionId) > ScheduleVersion.(workspaceId, id)
Ref: ScheduleVersionEntry.(workspaceId, versionId) > ScheduleVersion.(workspaceId, id)
Ref: ScheduleVersionEntryGroup.(workspaceId, entryId) > ScheduleVersionEntry.(workspaceId, id)
Ref: WorkspacePublication.workspaceId > Workspace.id
Ref: WorkspacePublication.(workspaceId, versionId) > ScheduleVersion.(workspaceId, id)
Ref: TermPublication.workspaceId > Workspace.id
Ref: TermPublication.(workspaceId, termId) > AcademicTerm.(workspaceId, id)
Ref: TermPublication.(workspaceId, versionId) > ScheduleVersion.(workspaceId, id)
Ref: AuditEvent.workspaceId > Workspace.id
Ref: AuditEvent.actorUserId > UserAccount.id
Ref: AuditEvent.actorAdminId > Admin.id
Ref: AuditEvent.(workspaceId, sourceVersionId) > ScheduleVersion.(workspaceId, id)
Ref: AuditEvent.(workspaceId, targetVersionId) > ScheduleVersion.(workspaceId, id)
```

## คำอธิบายภาพรวม

- **Workspace และบัญชีผู้ใช้**: `Workspace` เป็นขอบเขตข้อมูลของโรงเรียน/ชุดงาน ผู้ใช้เข้าถึงผ่าน `WorkspaceMember`; คำเชิญ เซสชัน และบัญชีครูแยกเก็บเป็นตารางประกอบ
- **ข้อมูลตั้งต้นการจัดตาราง**: `Subject`, `Teacher`, `Room`, `ClassGroup`, `Period` เป็นข้อมูลหลักใน workspace เดียวกัน
- **ความสามารถและข้อจำกัด**: `TeacherSubject` ระบุครูที่สอนได้, `TeacherBusy` ระบุเวลาครูไม่ว่าง, `ClassGroupSubject` ระบุวิชาและจำนวนคาบที่กลุ่มต้องเรียน, `SubjectYear` ระบุชั้นปีที่เรียนวิชาได้
- **ภาคเรียน**: `AcademicTerm` เป็นเจ้าของรายการ `SubjectOffering` ซึ่งระบุว่าวิชาใดเปิดให้ชั้นปีใดในเทอมนั้น
- **ตารางเรียน**: `Schedule` เก็บคาบหลักที่ผูกกลุ่ม วิชา ห้อง เวลา และครู (ครู/เทอมอาจว่างได้); `ScheduleGroup` เพิ่มกลุ่มที่เรียนร่วมคาบเดียวกัน; `LockedSlot` กันเวลาของกลุ่มไว้
- **ฉบับและ snapshot**: `ScheduleVersion` เก็บฉบับตารางพร้อมข้อมูลผู้สร้าง/ผู้เผยแพร่และสายที่มาของฉบับ ส่วน `ScheduleVersionEntry` กับ `ScheduleVersionEntryGroup` เก็บ snapshot เพื่อรักษารายละเอียดในอดีต
- **เผยแพร่และตรวจสอบย้อนหลัง**: `WorkspacePublication` ชี้ฉบับปัจจุบันระดับ workspace, `TermPublication` ชี้ฉบับแยกตามเทอม, `AuditEvent` เก็บเหตุการณ์สำคัญ
- **ขอบเขต workspace ใน FK**: schema จริงใช้ composite foreign key หลายจุดเพื่อบังคับว่าข้อมูลที่เชื่อมกันต้องอยู่ workspace เดียวกัน DBML ระบุ composite refs เหล่านี้ให้เห็นชัด; ความสัมพันธ์บางรายการที่ schema ใช้ FK ปกติยังแสดงเป็น FK ปกติ

## Prompt สำหรับส่งให้ Gemini

```text
คุณเป็นผู้ช่วยตรวจสอบเว็บแอปและจัดทำ ER diagram ช่วยตรวจโปรเจกต์ Automated Timetable Management System ใน workspace ที่เปิดให้คุณเข้าถึง โดยทำตามงานต่อไปนี้ให้ครบ

## งานที่ต้องทำ

### A. ตรวจเว็บและทดลองใช้งาน
1. สำรวจ README, package.json, Prisma schema และไฟล์ .env.example เพื่อหาวิธีรันเว็บและข้อกำหนดที่มีจริง ห้ามเดาเส้นทางหน้าเว็บหรือข้อมูลล็อกอิน
2. ถ้าเว็บยังไม่ทำงาน ให้เริ่มเว็บตามคำสั่งใน README (โดยทั่วไป npm run dev) แล้วเปิด http://localhost:3000 ด้วย browser ที่คุณมี
3. ทดลองหน้าเว็บและ flow ที่มีอยู่จริง: เปิดหน้าหลัก, เข้าสู่ระบบ/สมัครถ้า flow พร้อม, สำรวจหน้าจัดการครู วิชา ห้อง กลุ่มเรียน และการดู/สร้างตาราง ถ้ามี
4. ใช้เฉพาะฐานข้อมูลและบัญชีทดสอบในเครื่อง หากไม่มีข้อมูลทดสอบ ให้รายงานว่ายังทดสอบ flow ที่ต้องล็อกอินไม่ได้ ห้ามสร้าง/แก้/ลบข้อมูลใน production หรือฐานข้อมูลจริง และห้ามแสดง secret จาก .env
5. บันทึกผลเป็นตาราง: หน้า/flow, ขั้นตอนที่ลอง, ผลที่เห็น, ผ่าน/ไม่ผ่าน/ทดสอบไม่ได้, หลักฐานหรือข้อความ error และข้อเสนอแนะ
6. แยกสิ่งที่ยืนยันได้จากการลองเว็บออกจากข้อสังเกตหรือความเสี่ยง ห้ามอ้างว่าทดสอบผ่านถ้าไม่ได้เปิดและลองจริง

### B. สร้าง ER diagram ใน dbdiagram.io
1. ใช้ DBML ที่แนบด้านล่างเป็นต้นฉบับ แล้วนำเข้า/วางใน dbdiagram.io
2. จัด layout ให้อ่านง่าย แบ่งกลุ่ม Identity & Workspace, Timetable Setup, Scheduling, Academic Terms, Versioning & Publication
3. คงชื่อตาราง ฟิลด์ PK, FK, unique key และ cardinality ห้ามสร้าง entity/ความสัมพันธ์เพิ่มเอง
4. แสดง workspaceId และ composite foreign key ที่ใช้บังคับขอบเขตข้อมูลของแต่ละ workspace ให้เห็นชัด
5. แสดงความสัมพันธ์ optional ตาม nullable fields เช่น Schedule.teacherId, Schedule.termId และ LockedSlot.subjectId
6. ใส่คำอธิบายภาษาไทยสั้น ๆ ในกลุ่มตาราง และสรุปความสัมพันธ์หลัก
7. หาก dbdiagram.io ปฏิเสธ syntax หรือมี reference ที่คลุมเครือ ให้ระบุชื่อ reference/error และปรับเฉพาะ syntax โดยไม่เปลี่ยนความหมาย
8. ส่งคืน DBML ฉบับที่ตรวจแล้ว พร้อมลิงก์หรือภาพไดอะแกรมถ้าสร้าง/แชร์ได้จริง ห้ามอ้างว่าบันทึกบนเว็บแล้วถ้ายังไม่ได้ทำ

### C. รายงาน
สรุปวิธีเปิดเว็บ, หน้าที่ตรวจ, ผลทดสอบจริง, ปัญหาที่พบ, ข้อจำกัด และไฟล์/ลิงก์ DBML/ไดอะแกรม ให้แยกผลตรวจเว็บกับผล ERD คนละหัวข้อ

## ข้อควรระวัง
- ห้ามแก้ source code, schema, migration หรือข้อมูลฐานข้อมูลในงานนี้ ให้ตรวจและรายงานเท่านั้น
- ห้ามรันคำสั่งลบ/reset ฐานข้อมูล, migrate reset, หรือการกระทำที่ทำให้ข้อมูลสูญหาย
- ห้ามเผยแพร่ค่าใน .env, token, รหัสผ่าน หรือข้อมูลส่วนบุคคล
- ถ้าไม่มี browser, ไม่มี server, หรือไม่มีบัญชีทดสอบ ให้บอกข้อจำกัดตรง ๆ และทำส่วน ERD ต่อให้เสร็จ

## DBML

[แนบเนื้อหา DBML ทั้งหมดจากหัวข้อ DBML ในไฟล์นี้]

## คำอธิบาย schema

[แนบหัวข้อ “คำอธิบายภาพรวม” จากไฟล์นี้]

ใช้ prisma/schema.prisma เป็นแหล่งอ้างอิงสุดท้าย หากมีจุดไม่ตรงกับ DBML ให้ชี้จุดนั้นและเสนอการแก้ ห้ามแก้ความหมายโดยไม่แจ้ง
```

### วิธีส่งให้ Gemini

แนบไฟล์ `prisma/schema.prisma` และ `docs/DBDIAGRAM-GEMINI.md` ไปพร้อม prompt ข้างบน หรือคัดลอก DBML ทั้งบล็อกในหัวข้อ DBML มาวางแทนข้อความ `[แนบเนื้อหา DBML ทั้งหมดจากหัวข้อ DBML ในไฟล์นี้]` ก่อนส่ง เพื่อให้ Gemini มี schema ครบสำหรับทั้งตรวจเว็บและทำไดอะแกรม

## หมายเหตุความเที่ยงตรง

DBML นี้เป็นภาพสรุปเพื่อออกแบบ/สื่อสารจาก Prisma schema ไม่ใช่ไฟล์ migration. ความสัมพันธ์และคีย์หลักถูกแสดงไว้ แต่ Prisma defaults และ onDelete policies ไม่ได้แสดงครบทุกจุดใน DBML. ให้ใช้ `prisma/schema.prisma` เป็นแหล่งตัดสินเมื่อพบความต่าง.
