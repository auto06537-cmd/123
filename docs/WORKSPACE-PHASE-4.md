# Phase 4 — หลายชุดงานและสมาชิก

## จุดตรวจฐานข้อมูล

`0003_workspace_foundation` เพิ่ม Workspace, UserAccount, WorkspaceMember และ WorkspaceInvitation พร้อมแถวชุดงานเดิมที่ใช้คีย์ legacy โดยยังไม่สร้างเจ้าของจากบัญชี Admin เดิม บัญชี Admin เดิมไม่มีตัวตน Google ที่ยืนยันแล้ว จึงต้องกำหนดผู้รับมอบชุดเดิมหลัง Google sign-in พร้อมใช้งาน

Migration นี้เพิ่มตารางใหม่ คงข้อมูลครู ตารางเรียน กลุ่มที่เรียนร่วม และ AdminSession เดิม ตารางธุรกิจยังใช้ทางเข้าเดิม การมีแถว Workspace คือการเตรียมฐานสำหรับขั้นย้ายข้อมูล การเปิดใช้งานหลายชุดต้องผ่านการแยกขอบเขตด้านล่างก่อน

ทดสอบด้วย SQLite จำลองและ prisma 5.22 บน Windows เมื่อปลายทางยังไม่มีไฟล์ คำสั่ง migrate deploy คืน Schema engine error การสร้าง SQLite ว่างที่ตั้งใจใช้สำหรับ QA ก่อนทำให้รัน migration 0000–0003 ผ่าน เก็บวิธีนี้สำหรับงานทดสอบเท่านั้น ขั้นย้ายข้อมูลใช้งานจริงต้องทดสอบกับสำเนาที่มาจาก backup อีกครั้ง

## ลำดับนำไปใช้

1. เติมขอบเขตชุดงานให้ข้อมูลธุรกิจเดิม โดยรักษา ID และความเชื่อมโยงกับ ScheduleGroup ใช้คีย์สำหรับชื่อและรหัสแบบไม่ซ้ำภายในชุด และใช้ foreign key ประกอบหรือข้อบังคับในฐานเพื่อไม่ให้คาบพาดไปยังครู ห้อง กลุ่ม หรือคาบของชุดอื่น
2. เพิ่มตัวรับบริบทชุดงานที่ตรวจสมาชิกจากเซสชันฝั่งเซิร์ฟเวอร์ก่อนเรียกฐานข้อมูล วางเกณฑ์ Owner จัดการชื่อและสมาชิก Editor แก้ข้อมูลและสร้างร่าง Viewer อ่านตารางเผยแพร่ ส่วนบัญชีครูที่มีสิทธิ์ดูตนเองต้องใช้ TeacherAccount ภายในชุดเดียวกัน เก็บสิทธิ์ Admin เดิมไว้ในทางเข้าระบบเดิมระหว่างย้าย
3. เปลี่ยนเส้นทางข้อมูลทั้งหมดให้ใช้บริบทเดียวกัน รวมคำสั่งในธุรกรรมและข้อมูลเชื่อมโยง ตรวจ CRUD ของครู เวลาครูไม่ว่าง คาบล็อก กลุ่ม วิชา ห้อง และคาบ ตรวจนโยบายกับ Generate, Validate, Print, Import, Schedule, Year overview, Room usage และ Teacher schedule
4. เพิ่ม Google sign-in โดยใช้ OIDC และไลบรารีตรวจ token ที่รองรับ ตรวจ issuer, audience, อายุ token, nonce และ state ตามขั้นตอนที่เลือก ใช้ sub สำหรับตัวตน เก็บอีเมลที่ยืนยันแล้วเป็นตัวจับคู่คำเชิญ และค้นสมาชิกชุดงานทุกครั้งที่ต้องตัดสินสิทธิ์ ต้องมี Google OAuth ของผู้ดูแลและ redirect URI สำหรับการตรวจบัญชีจริง ดู https://developers.google.com/identity/openid-connect/openid-connect
5. เปิดหน้าตัวเลือกชุดงานและคำสั่งสร้าง ตั้งชื่อ คัดลอก เก็บเข้าคลัง และลบตามสิทธิ์ ตรวจผลกระทบก่อนลบ การคัดลอกใช้ธุรกรรมเดียวและ remap ID ทั้งหมด ทดสอบว่าต้นฉบับไม่เปลี่ยน และไม่คัดลอกบัญชีสมาชิกหรือคำเชิญไปอีกชุดโดยอัตโนมัติ
6. ลองคำเชิญแบบมีวันหมดอายุและเพิกถอนได้ ผูกบัญชีครูหลังผู้ดูแลยืนยัน และออกทดสอบสายงานตั้งแต่ล็อกอินจนถึงเปิดตาราง ครูดูฉบับที่อนุญาตตามวงจรเผยแพร่

## กรณีตรวจรับที่เหลือ

- ย้ายฐานจากสำเนาที่มีข้อมูลเดิมจำนวนใกล้เคียงการใช้งานจริง ตรวจจำนวนแถวและผล foreign_key_check พร้อมทดลองกู้คืน
- ทดสอบ HTTP ด้วยชุด A/B ที่มีรหัสวิชาและครูเหมือนกัน ใช้ ID จากชุดอื่นในเส้นทางอ่าน เขียน ลบ อ้างอิงระหว่างตาราง สร้างตาราง พิมพ์ และ Excel ทั้ง preview และ confirm แล้วตรวจผลโดยตรงจากฐาน
- ทดสอบ Owner, Editor, Viewer และบัญชีครู รวมหมดอายุ/ถอนคำเชิญ ถอนสมาชิก และการแก้ชุดที่เก็บเข้าคลัง
- ทดสอบ Google ด้วยบัญชีทดสอบที่ได้รับอนุญาตและ redirect URI ที่ลงทะเบียนไว้ ใช้ข้อมูลจำลองใน staging

## ขอบเขตข้อมูลที่ทดสอบแล้ว

- Migration 0005 ย้ายข้อมูลธุรกิจเดิมไปชุด legacy โดยรักษา ID และกลุ่มเรียนร่วม สร้างคีย์วิชา ชื่อห้อง ชื่อกลุ่ม หมายเลขคาบ และรหัสครูแบบไม่ซ้ำภายในชุด ความสัมพันธ์กับครู วิชา ห้อง กลุ่ม คาบ และสมาชิกคาบใช้ foreign key ที่รวม workspaceId
- API ธุรกิจเดิมทั้งหมดและ Scheduler ใช้ workspace-prisma โดยผูก Admin เดิมกับชุด legacy ในช่วงเปลี่ยนผ่าน Prisma ปฏิเสธ raw query จาก client นี้และกำหนด scope ให้ทั้งการอ่าน เขียน และธุรกรรม ฐานข้อมูลตรวจความสอดคล้องของข้อมูลที่ถูกอ้างถึงอีกชั้น
- การแก้ครูและวิชาที่ครูสอนทำในธุรกรรมเดียว เมื่ออ้างวิชาที่ไม่พบในชุดของครู ระบบปฏิเสธก่อนลบรายการเดิม
- งานที่ยังต้องทำคือผูก workspacePrisma กับเซสชันสมาชิกที่ตรวจสิทธิ์แล้ว เพิ่มทางเข้าสร้างและสลับชุดงาน Google sign-in คำเชิญ และบัญชีครู ห้ามเปิดให้ผู้ใช้ระบุ workspaceId เพื่อเลือกสิทธิ์เอง

## การจัดการชุดงานผ่านบัญชี Admin เดิม

- เมนูชุดงานเปิดให้ผู้ดูแลสร้าง สลับ เปลี่ยนชื่อ คัดลอก เก็บเข้าคลัง และกู้คืน ชุด legacy เป็นค่าเริ่มต้นของ Admin เดิม ชุดใหม่อยู่กับผู้สร้าง ผู้ดูแลอีกบัญชีไม่เห็นและเปิดชุดนั้นผ่าน API ไม่ได้
- การเลือกชุดอยู่ใน AdminSession API ธุรกิจอ่านสิทธิ์จากเซสชันและใช้ Prisma ตามชุดที่เลือก หัวคำขอจากหน้าเว็บตรวจว่าหน้ายังอยู่ในชุดเดิมก่อนอ่านหรือเขียน หากแท็บอื่นสลับชุดแล้วหน้าเก่าจะได้รับ 409 และโหลดใหม่
- คัดลอกข้อมูลธุรกิจในธุรกรรมเดียว รวมวิชาตามชั้นปี วิชาต่อกลุ่ม ครูไม่ว่าง คาบล็อก ตารางและกลุ่มเรียนร่วม อ้างอิง ID ของสำเนา ส่วนสมาชิกและคำเชิญไม่คัดลอก
- ลบได้เฉพาะชุดว่างที่เก็บเข้าคลังและพิมพ์ชื่อให้ตรง ชุดมีข้อมูลใช้การเก็บเข้าคลังและกู้คืน อยู่ระหว่างกำหนดวิธีลบชุดที่มีข้อมูลและเก็บประวัติ
- Google sign-in, การจัดการคำเชิญและบัญชีครูยังต้องนำมาเชื่อมกับเซสชันของสมาชิกและตรวจสิทธิ์ตามบทบาท การทดสอบบัญชี Google จริงต้องตั้งค่า OAuth และ redirect URI ในสภาพแวดล้อมทดสอบ

## ฐานเซสชัน Google สมาชิก และตัวตรวจสิทธิ์ฝั่งเซิร์ฟเวอร์ (รอบ `codex/phase4-google-members`)

### ไฟล์ที่เพิ่มและแก้ไข
- `prisma/schema.prisma` และ `prisma/migrations/0008_user_session_teacher_account/migration.sql`: เพิ่มโมเดล `UserSession` (เก็บเฉพาะ SHA-256 hex `tokenHash` ความยาว 64 ตัวอักษร พร้อม `expiresAt` และ `activeWorkspaceId`) และ `TeacherAccount` (ผูก `userId` กับ `[workspaceId, teacherId]` ด้วย FK ประกอบกับ `Teacher` เพื่อป้องกันการผูกครูข้ามชุดงาน) โดยคงข้อมูลเดิมและ `AdminSession` ไว้ครบถ้วน และไม่ผูก Owner ของชุด `legacy` กับบัญชี Google ใดอัตโนมัติ
- `prisma/workspace-migration.test.cjs`: เพิ่มเทสต์ยืนยันการ migrate ต่อจาก `0000`–`0007` บน SQLite จำลองว่าข้อมูลครู วิชา คาบเรียนร่วม และ `AdminSession` เดิมไม่เปลี่ยน และ `TeacherAccount` ปฏิเสธการผูก `teacherId` ข้ามชุดงาน
- `lib/auth.ts`: เพิ่มตัวจัดการคุกกี้ `user_session` (`requestUserTokenHash`, `createUserSession`, `readUserSession`, `revokeUserSession`, `setUserSessionCookie`) โดยคง `admin_session` และ `denyUnlessAdmin` เดิมไว้ทั้งหมด
- `lib/workspace-session.ts`: เพิ่ม `getAuthenticatedSession` เพื่ออ่านได้ทั้ง `admin_session` และ `user_session` พร้อมตรวจ `WorkspaceMember` และ `TeacherAccount` โดยไม่ fallback ไปชุด `legacy` สำหรับผู้ใช้ Google และปรับ `resolveBusinessWorkspace` ให้ delegate ไปยัง `authorizeWorkspaceAccess` (ทางตรวจหลักเดียว) ตาม HTTP method (`GET`/`HEAD` ใช้ `workspace:read`, method เขียนใช้ `workspace:write`) พร้อมคง `getWorkspaceSession` สำหรับเส้นทาง Admin เดิม
- `lib/authorization.ts`: เป็นทางตรวจสิทธิ์หลักเดียว (`authorizeWorkspaceAccess` และ `resolveBusinessWorkspace`) รองรับ `workspace:manage`, `workspace:write`, `workspace:read`, และแยก `teacher:read_own` ออกจากสิทธิ์ผู้ดูแลอย่างชัดเจน โดย `teacher:read_own` ใช้ `TeacherAccount` ในชุดเดียวกันเท่านั้น คืน `teacherId` จากฝั่งเซิร์ฟเวอร์ และปฏิเสธบัญชีที่ไม่ผูกหรือขอรหัสครูคนอื่น (403) พร้อมคงการตรวจหัว `x-timetable-workspace` (409 เมื่อหัวหายหรือผิดสำหรับผู้ใช้ Google และ Admin ที่เปิดชุดนอก `legacy`) รวมถึง CSRF Origin และไม่ขยายสิทธิ์ Admin เดิมไปยัง Workspace ของบัญชี Google
- `lib/authorization.test.cjs` และ `lib/workspace-session.test.cjs`: เพิ่มเทสต์ถดถอยสำหรับคำขอเขียนจาก Viewer (403 โดยไม่แก้ข้อมูล), `teacher:read_own` กับ `TeacherAccount` และสิทธิ์ผู้ดูแลที่แยกกัน, และการป้องกันแท็บเก่า (409) ทั้งผู้ใช้ Google และ Admin นอก `legacy`

### การทดสอบและผลลัพธ์จริง
- `npx prisma validate` และ `npx prisma migrate diff --from-migrations prisma/migrations --to-schema-datamodel prisma/schema.prisma`: ผ่าน ไม่มีส่วนต่างของ schema
- `npx prisma migrate deploy` บน SQLite จำลอง (สร้างไฟล์ว่างก่อนรันตามแนวทาง QA บน Windows): รันครบ 9 migrations (`0000` ถึง `0008`) สำเร็จ และ `PRAGMA foreign_key_check` คืนค่าว่าง (`[]`)
- `npm run check` (`tsc --noEmit --incremental false && node --test "app/**/*.test.cjs" "lib/**/*.test.cjs" "prisma/**/*.test.cjs"`): ผ่านทั้งหมด 104/104 เทสต์ (0 fail) หลังรวมทางตรวจสิทธิ์หลักเดียวและเพิ่มเทสต์ถดถอยครบทั้ง 3 กรณี

### งานที่ยังค้างสำหรับขั้นถัดไป
- เส้นทาง Google OIDC (`/api/auth/google/start`, `/api/auth/google/callback`) และการตั้งค่า Google Cloud OAuth ใน staging
- API จัดการสมาชิกและคำเชิญ (`/api/workspaces/[id]/members`, `/api/workspaces/[id]/invitations`, `/api/invitations/accept`) และการสร้างแถว `OWNER` ใน `WorkspaceMember` เมื่อผู้ใช้ Google สร้าง/คัดลอกชุดงาน
- การสลับใช้ `authorizeWorkspaceAccess` แทน `denyUnlessAdmin` ใน API ธุรกิจแต่ละกลุ่ม และหน้า UI จัดการสมาชิก/คำเชิญ/ผูกบัญชีครู
- การจำกัดให้ครูเห็นเฉพาะ "ฉบับเผยแพร่" (Phase 6) และการมอบสิทธิ์ Owner ของชุด `legacy` ตามการตัดสินใจของเจ้าของโปรเจกต์

## จุดตรวจ A — Google Sign-In และเซสชัน

### สิ่งที่เสร็จและไฟล์ที่เปลี่ยน
- `.env.example`: เพิ่มชื่อตัวแปรและค่าตัวอย่าง `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (ไม่เพิ่ม dependency ภายนอกใหม่ ใช้ `node:crypto` + `fetch` ใน Node.js 20+ ตามเอกสารทางการ Google OpenID Connect: https://developers.google.com/identity/openid-connect/openid-connect)
- `lib/google-oidc.ts`: รองรับ Authorization Code + PKCE (`S256`), ตรวจ `state` และ `nonce` ด้วย `timingSafeEqual`, ตรวจลายเซ็น `RS256` ผ่าน Google JWKS, ตรวจ `iss`, `aud`, `exp`, `iat`, `email_verified === true`, ใช้ `sub` เป็นตัวตนหลักใน `UserAccount` (เปลี่ยนอีเมลแต่ `sub` เดิมจะอัปเดตแถวเดิมไม่สร้างบัญชีใหม่) และกรอง redirect ภายในเว็บเท่านั้น (`sanitizeInternalRedirect`)
- `app/api/auth/google/start/route.ts` และ `app/api/auth/google/callback/route.ts`: เปิดทางเข้า OIDC, เก็บ flow state ในคุกกี้ `google_oidc_flow` แบบ `HttpOnly`/`SameSite=Lax` อายุ 10 นาที และล้างทิ้งเมื่อ callback, สร้าง `UserSession` เฉพาะหลังยืนยันตัวตนผ่าน, เพิกถอน `admin_session` เดิมเมื่อล็อกอิน Google และไม่มอบ Owner ชุด `legacy` อัตโนมัติ
- `app/api/auth/login/route.ts`, `app/api/auth/logout/route.ts`, `lib/workspace-session.ts`: เมื่อ Admin ล็อกอินสำเร็จจะเพิกถอน `user_session` เดิม, `logout` เพิกถอนทั้ง `admin_session` และ `user_session`, และหากมีทั้งสองคุกกี้พร้อมกัน `getAuthenticatedSession` จะเลือกเซสชันที่สร้างล่าสุด
- `app/login/page.tsx`, `components/LoginPageClient.tsx`, `app/(admin)/layout.tsx`: เพิ่มปุ่ม "เข้าสู่ระบบด้วย Google" บนหน้า Login โดยคงฟอร์ม Admin เดิม และให้ `AdminLayout` รองรับ `getAuthenticatedSession`
- `app/api/auth/google/route.test.cjs`: ทดสอบ start/callback/logout ด้วย RSA key pair จำลองและ SQLite จำลอง

### การทดสอบและสถานะ
- คำสั่งทดสอบ: `node --test app/api/auth/google/route.test.cjs` (ผ่าน 4/4) และ `npm run check` (ผ่านทั้งหมด **108/108** เทสต์, 0 fail)
- **สถานะ Google Sign-In:**
  - **ผ่าน Google จำลองแล้ว** (PKCE, state/nonce, ลายเซ็น JWKS, `iss`/`aud`/`exp`/`email_verified`, เปลี่ยนอีเมลด้วย `sub` เดิม, ปฏิเสธ external redirect, logout และ dual-session)
  - **รอทดสอบบัญชีจริงใน staging** (ต้องตั้งค่า `APP_ORIGIN`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` ในสภาพแวดล้อมทดสอบ และลงทะเบียน Authorized Redirect URI เป็น `${APP_ORIGIN}/api/auth/google/callback` เช่น `http://localhost:3000/api/auth/google/callback` สำหรับเครื่องทดสอบ หรือ `https://<staging-host>/api/auth/google/callback` สำหรับ staging)

### งานที่ยังค้างหลังจุดตรวจ A
- จุดตรวจ B: หน้าจัดการสมาชิก/คำเชิญ และ API สมาชิก/คำเชิญ/การเลือกชุดงานสำหรับบัญชี Google
- จุดตรวจ C: หน้าและ API ผูกบัญชีครู (`TeacherAccount`)
- ทดสอบบัญชี Google จริงใน staging เมื่อตั้งค่า OAuth Client แล้ว

## จุดตรวจ B — สมาชิก คำเชิญ และการเลือกชุดงาน

### สิ่งที่เสร็จและไฟล์ที่เปลี่ยน
- `lib/authorization.ts` และ `lib/authorization.test.cjs`: แยกสิทธิ์ `workspace:read_draft` ออกจาก `workspace:read` และให้ `resolveBusinessWorkspace` ใช้ `workspace:read_draft` (GET/HEAD) / `workspace:write` (method เขียน) เพื่อให้ Viewer เขียนไม่ได้และยังไม่สามารถเข้าถึงตารางร่างหรือ API จัดการข้อมูลได้จนกว่าจะมีฉบับเผยแพร่ใน Phase 6
- `app/api/workspaces/route.ts`: รองรับทั้ง `admin_session` และ `user_session` โดยสมาชิกเห็นและเลือกได้เฉพาะชุดที่มีสิทธิ์, บัญชี Google ที่สร้างหรือคัดลอกชุดจะได้ `OWNER` ใน `WorkspaceMember` ในธุรกรรมเดียวกัน, สำเนาเริ่มโดยไม่มีสมาชิกหรือคำเชิญจากต้นฉบับ, และคงนโยบายลบถาวรเฉพาะชุดว่างที่เก็บเข้าคลังและยืนยันชื่อ
- `app/api/workspaces/[id]/members/route.ts`: API ดูรายชื่อสมาชิก/คำเชิญ เปลี่ยนบทบาท และถอนสมาชิก (ใช้ `authorizeWorkspaceAccess(..., "workspace:manage")`, รักษา Owner คนสุดท้ายไว้ไม่ให้ลดสิทธิ์หรือถอนได้, และล้าง `UserSession.activeWorkspaceId` ทันทีเมื่อถอนสมาชิก)
- `app/api/workspaces/[id]/invitations/route.ts`: API สร้างคำเชิญแบบสุ่ม token (เก็บเฉพาะ SHA-256 `tokenHash`, กำหนดอายุ, คืนลิงก์ให้ Owner คัดลอกไปส่งเอง) และถอนคำเชิญ (`REVOKED`)
- `app/api/invitations/accept/route.ts`: API รับคำเชิญในธุรกรรมเดียว ตรวจอีเมลที่ Google ยืนยันแล้ว, ตรวจวันหมดอายุ/สถานะ, ใช้ conditional atomic update กันการรับคำเชิญซ้ำพร้อมกัน, และเพิ่มสมาชิกพร้อมตั้งชุดงานที่เปิดอยู่
- `app/(admin)/workspaces/page.tsx`, `app/invitations/accept/page.tsx`, `components/AcceptInvitationClient.tsx`: UI จัดการสมาชิก/สร้างและคัดลอกลิงก์คำเชิญ/ถอนสมาชิก และหน้ารับคำเชิญ
- `app/api/workspaces/members-invitations.test.cjs` และ `app/api/auth/login/route.test.cjs`: ทดสอบครบทุกเกณฑ์ผ่านของจุดตรวจ B และขยายตัวตรวจ auth guard ให้ครอบคลุมเส้นทางใหม่ทั้งหมด

### การทดสอบและผลลัพธ์จริง
- `node --test app/api/workspaces/members-invitations.test.cjs`: ผ่าน 2/2 (สร้าง/คัดลอกได้ Owner ในธุรกรรมเดียว, สำเนาไม่พาสมาชิก/คำเชิญ, A/B แยกข้อมูลกัน, อีเมลไม่ตรง/หมดอายุ/ถูกถอน/ใช้ซ้ำถูกปฏิเสธ, รับพร้อมกันสำเร็จครั้งเดียว, Editor/Viewer จัดการสมาชิกไม่ได้, ถอนสมาชิกแล้วหมดสิทธิ์ทันที, รักษา Owner คนสุดท้าย)
- `npm run check`: ผ่านทั้งหมด **110/110** เทสต์ (0 fail)

### งานที่ยังค้างหลังจุดตรวจ B
- จุดตรวจ C: หน้าและ API ผูกบัญชีครู (`TeacherAccount`)
- ทดสอบบัญชี Google จริงใน staging และการมอบ Owner ชุด `legacy` ตามการตัดสินใจของเจ้าของโปรเจกต์

## จุดตรวจ C — ผูกบัญชีครู (`TeacherAccount`)

### สิ่งที่เสร็จและไฟล์ที่เปลี่ยน
- `app/api/workspaces/[id]/teacher-accounts/route.ts`: API `GET`/`POST`/`DELETE` สำหรับผู้มีสิทธิ์ (`authorizeWorkspaceAccess(..., "workspace:manage")`) ผูกหรือยกเลิกการผูก `UserAccount` ที่ยืนยันแล้ว (ด้วย `userId` หรือ `email` เท่านั้น ห้ามจับคู่จากชื่ออย่างเดียว) กับ `Teacher` เดิมใน Workspace เดียวกัน ปฏิเสธการผูกข้ามชุด (404) และการผูกซ้ำ (409) และล้าง `UserSession.activeWorkspaceId` หากผู้ถูกยกเลิกไม่ได้เป็นสมาชิกอื่นของชุดนั้น
- `app/(admin)/workspaces/page.tsx`: เพิ่มส่วน "ผูกบัญชีครู (TeacherAccount)" ในแผงจัดการชุดงาน ให้เลือกครูเดิมในชุดและระบุอีเมลบัญชี Google ที่ยืนยันแล้ว พร้อมปุ่มยกเลิกการผูก
- `app/api/workspaces/teacher-accounts.test.cjs`: ทดสอบการผูก/ยกเลิกการผูกบัญชีครู, การปฏิเสธผูกข้ามชุด/ผูกซ้ำ/จับคู่จากชื่อ, สิทธิ์ `teacher:read_own` ที่หายไปทันทีหลังยกเลิกการผูก, การบล็อกบัญชีครูและ Viewer จาก `resolveBusinessWorkspace` (403), และการที่ Admin เดิมยังเปิด `/api/teacher-schedule` ผ่าน guard เดิมได้

### การทดสอบและผลลัพธ์จริง
- `node --test app/api/workspaces/teacher-accounts.test.cjs`: ผ่าน 2/2
- `npm run check`: ผ่านทั้งหมด **112/112** เทสต์ (0 fail)

### จุดเชื่อมสิทธิ์ในไฟล์ที่เว้นให้ Codex (ไม่ได้แก้ไขใน branch นี้)
- `app/api/generate/route.ts` และ `app/api/generate-all/route.ts`: ปัจจุบันเรียก `denyUnlessAdmin(req)` ก่อน `resolveBusinessWorkspace(req)` เมื่อพร้อมเปิดให้บัญชี Google บทบาท `OWNER`/`EDITOR` สั่งจัดตารางได้ ให้สลับมาใช้ `authorizeWorkspaceAccess(req, "workspace:write")` แทน `denyUnlessAdmin` + `resolveBusinessWorkspace` และเพิ่มเทสต์ยืนยันว่า `EDITOR`/`OWNER`/`LEGACY_ADMIN` สั่งจัดตารางได้ ส่วน `VIEWER`/`TEACHER` ได้ 403
- `lib/scheduler.ts` และ `app/(admin)/schedules/page.tsx`: ไม่ต้องแก้สิทธิ์ใน `lib/scheduler.ts` เพราะรับ `WorkspaceQueries` ที่จำกัดขอบเขตแล้ว ส่วน `app/(admin)/schedules/page.tsx` ใช้ `workspaceFetch` ส่งหัว `x-timetable-workspace` อยู่แล้ว คงไว้รอรวมกับวงจร Draft/Publish ใน Phase 6

### งานที่ยังค้างเพื่อตรวจรับและขั้นถัดไป
- ทดสอบ Google Sign-In ด้วยบัญชีจริงใน staging หลังตั้งค่า `APP_ORIGIN`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` และลงทะเบียน Authorized Redirect URI `${APP_ORIGIN}/api/auth/google/callback`
- การมอบสิทธิ์ Owner ของชุด `legacy` ตามการตัดสินใจของเจ้าของโปรเจกต์
- การสลับใช้ `authorizeWorkspaceAccess` แทน `denyUnlessAdmin` ใน API ธุรกิจที่เหลือ (รวม `generate` และ `generate-all` ที่เว้นไว้ให้ Codex) และการเปิดให้ครูดูตารางเฉพาะฉบับเผยแพร่ใน Phase 6

## ตรวจรับก่อนรวม Phase 4 — 29 พฤศจิกายน 2569

- ทดลองรวม commit Phase 4 `a589793` กับจุดตรวจ Phase 6 `c2140cd` ในสำเนาแยก เก็บการตรวจสิทธิ์ Viewer และ migration ปฏิทินโรงเรียนไว้ในเทสต์รวม
- เอาฟิลด์ปฏิทินสามตัวที่ประกาศเกินออกจากโมเดล `Workspace` ใน Prisma ฟิลด์ยังอยู่ที่ `ClassGroup` ตรงกับ migration เดิม Prisma ตรวจแล้วไม่มีส่วนต่าง
- `npm run check` ผ่าน 125/125 และ production build ผ่าน บน Microsoft Edge ใช้ Google จำลองสลับ A → B แล้วหน้าแสดงเฉพาะชุดงานของ B API ของ B คืน 200 และเซสชันเก่าของ A คืน 401
- การตรวจ Google บัญชีจริงบน staging และการเชื่อมตารางเผยแพร่ให้ครูยังเป็นงานถัดไป

## การสมัครบัญชีด้วย Google และอีเมล/รหัสผ่าน (branch `codex/account-registration`)

### การออกแบบ Schema และ Migration (`20261130_email_password_registration`)
- ปรับโมเดล `UserAccount` ใน `prisma/schema.prisma` และเพิ่ม migration `prisma/migrations/20261130_email_password_registration/migration.sql`:
  - เปลี่ยน `googleSubject` เป็น nullable (`String? @unique`) และเพิ่ม `passwordHash String?`, `emailVerifiedAt DateTime?`
  - ข้อบังคับระดับฐาน (`CHECK`): `("googleSubject" IS NOT NULL AND "passwordHash" IS NULL) OR ("googleSubject" IS NULL AND "passwordHash" IS NOT NULL)` เพื่อรับประกันว่าทุกบัญชีมีวิธีพิสูจน์ตัวตน 1 วิธี และป้องกันการผูกบัญชี Google กับรหัสผ่านอัตโนมัติในระดับฐานข้อมูล
  - **การรักษาบัญชีเดิม:** ตาราง `Admin` และ `AdminSession` ไม่ถูกแก้ไข; แถว `UserAccount` เดิมทั้งหมด (มาจาก Google OIDC) คง `id`, `googleSubject`, `email`, `displayName`, `createdAt` และความสัมพันธ์เดิมครบ พร้อมตั้ง `emailVerifiedAt = createdAt` ให้บัญชี Google เดิมทั้งหมด (ทดสอบบน SQLite จำลองเท่านั้น ยังไม่รันกับฐานจริง รออนุมัติแยก)
  - **ข้อเสนอขั้นตอนเชื่อมบัญชี Google + รหัสผ่านในอนาคต (ยังไม่เปิดใช้งาน):** หากต้องการเชื่อมบัญชีต้องให้ผู้ใช้เข้าสู่ระบบด้วยวิธีแรกก่อน แล้วพิสูจน์ตัวตนด้วยวิธีที่สองอย่างชัดแจ้ง (เช่น ยืนยันรหัสผ่านเดิมพร้อมผ่าน OIDC ที่ยืนยัน `email_verified=true` และอีเมลตรงกัน) จึงค่อยอนุมัติ schema/flow เชื่อมบัญชี

### ไฟล์ที่เพิ่มและแก้ไข
- `prisma/schema.prisma`, `prisma/migrations/20261130_email_password_registration/migration.sql`, `prisma/workspace-migration.test.cjs`
- `lib/rate-limit.ts`: ตัวจำกัดความถี่คำขอสำหรับสมัครสมาชิกและลองรหัสผ่าน (คืน HTTP 429 พร้อม `Retry-After`)
- `lib/google-oidc.ts` และ `app/api/auth/google/callback/route.ts`: ตั้ง `emailVerifiedAt` ให้บัญชี Google และโยน `GoogleAccountEmailConflictError` (HTTP 409) หากอีเมลชนกับบัญชีรหัสผ่านเดิมเพื่อไม่ผูกบัญชีอัตโนมัติ
- `app/api/auth/register/route.ts` และ `app/api/auth/email-login/route.ts`: สมัครและเข้าสู่ระบบด้วยอีเมลและรหัสผ่าน (`bcryptjs`, ตรวจขนาด payload 4KB และ `Origin`, จับ `P2002` กันสมัครซ้ำพร้อมกัน, ใช้ constant-cost fallback hash, ออก `UserSession` และล้าง `admin_session` เดิม)
- `app/api/invitations/accept/route.ts` และ `app/api/workspaces/[id]/teacher-accounts/route.ts`: ปฏิเสธบัญชีที่ `emailVerifiedAt === null` (HTTP 403) ไม่ให้รับคำเชิญหรือผูกบัญชีครูจากการจับคู่อีเมล
- `app/register/page.tsx`, `components/RegisterPageClient.tsx`, `components/LoginPageClient.tsx`: หน้า `/register` ภาษาไทย (ปุ่มสมัครด้วย Google ที่แสดงสถานะชัดเมื่อยังไม่ได้ตั้งค่า OAuth + ฟอร์มอีเมล/รหัสผ่าน/ยืนยันรหัสผ่าน), เพิ่มแท็บเข้าสู่ระบบด้วยอีเมล/Google ควบคู่แท็บผู้ดูแลระบบเดิมใน `/login` และลิงก์เชื่อมทั้งสองหน้า
- `app/api/auth/register/route.test.cjs` และอัปเดตรายการ migration ในเทสต์เดิมที่อ้าง `PrismaClient`

### ผลการทดสอบจริง
- `npx prisma validate` และ `npx prisma migrate diff`: ผ่าน ไม่มีส่วนต่างของ schema
- `npx prisma migrate deploy` บน SQLite จำลอง: รันครบ 11 migrations สำเร็จ และ `PRAGMA foreign_key_check` คืนค่าว่าง (`[]`)
- `npm run check`: ผ่านทั้งหมด **129/129** เทสต์ (0 fail)
- `npm run build`: ผ่านสมบูรณ์ (สร้างหน้า `/register`, `/login`, `/workspaces` และ API `/api/auth/register`, `/api/auth/email-login` ครบ)
- Live HTTP E2E กับ `next start -p 3100` บนฐาน SQLite จำลอง: ผ่านครบ 10 ขั้น (GET `/register` ภาษาไทยพร้อมข้อความสถานะ OAuth, สมัครด้วยอีเมล, สร้างชุดงานของตัวเอง, ปฏิเสธชุดของคนอื่นและ legacy ด้วย 404, logout, สมัครซ้ำ 409, รหัสผ่านผิด 401, เข้าสู่ระบบกลับด้วยอีเมล+รหัสผ่าน, และ Admin เดิมเข้าสู่ระบบได้ตามเดิม)

### รายการที่ยังค้าง
- **การทดสอบเบราว์เซอร์ Chrome ผ่านเครื่องมือ Browser ของ Antigravity:** ยังค้าง — เรียกทดสอบผ่าน `browser` subagent แล้วพบว่าเครื่องมือ `webview_browser` คืน `OP_TIMEOUT` ในทุกคำสั่ง (แม้กระทั่ง `page.url()` และ `page.context().newPage()`) จึงยังไม่สามารถยืนยันการคลิกบนหน้า Chrome จริงได้ในรอบนี้
- **Google Sign-In กับบัญชีจริงบน staging:** ยังไม่ได้ทดสอบ (ผ่านเฉพาะ Google จำลองในชุดทดสอบอัตโนมัติ)
- **Migration กับฐานข้อมูลจริง:** ยังไม่ได้รัน ต้องขออนุมัติแยกและสำรองฐานก่อนนำไปใช้จริง

### ปรับปรุงรอบความปลอดภัย: สถานะรอการยืนยันอีเมล ลิงก์ใช้ครั้งเดียว พร็อกซีที่เชื่อถือได้ และจำกัดคำขอพร้อมกันก่อน bcrypt
- **ตาราง `PendingRegistration` (`prisma/schema.prisma`, `prisma/migrations/20261130_email_password_registration/migration.sql`):**
  - คำขอสมัครด้วยอีเมลที่ยังไม่ยืนยันเก็บแยกใน `PendingRegistration` (เก็บเฉพาะ SHA-256 `tokenHash`, `passwordHash`, `expiresAt` 30 นาที, `consumedAt`) ไม่จองอีเมลใน `UserAccount` และไม่ออกเซสชันก่อนยืนยัน จึง **ไม่ขวางเจ้าของอีเมลที่ยืนยันผ่าน Google**
  - เมื่อยืนยันอีเมลผ่าน `POST /api/auth/verify-email` และหน้า `/verify-email` (`app/verify-email/page.tsx`, `components/VerifyEmailClient.tsx`) ด้วยลิงก์ใช้ครั้งเดียว ระบบจะ claim แบบ atomic ในธุรกรรมเดียว ตรวจไม่ให้ชนกับบัญชี Google/รหัสผ่านที่มีอยู่แล้ว (409 ห้ามผูกอัตโนมัติ), สร้าง `UserAccount` พร้อม `emailVerifiedAt`, และออก `UserSession`
  - ในโหมด `production` (`NODE_ENV=production`) `/api/auth/register` ไม่ส่ง `verificationUrl` กลับใน HTTP response
  - หลังยืนยันอีเมลแล้ว บัญชีรหัสผ่านรับคำเชิญชุดงาน (`POST /api/invitations/accept`) ได้ตามสิทธิ์
- **Trusted Proxy Rate Limiting และ Concurrency Limit ก่อนตรวจ bcrypt (`lib/rate-limit.ts`, `.env.example`):**
  - `getClientRateLimitKey` เพิกเฉยต่อหัว `X-Forwarded-For` / `X-Real-IP` / `CF-Connecting-IP` ที่ไคลเอนต์ปลอมขึ้นมาเมื่อไม่ได้ตั้งค่า `TRUSTED_PROXY_IPS` หรือ direct peer ไม่ใช่พร็อกซีที่เชื่อถือได้; เมื่ออยู่หลังพร็อกซีที่เชื่อถือได้จะเดิน `X-Forwarded-For` จากขวาไปซ้ายข้าม trusted hops
  - `withBcryptConcurrencyLimit` จำกัดจำนวนคำขอพร้อมกันก่อนเรียก `bcrypt.hash` และ `bcrypt.compare` (`AUTH_MAX_CONCURRENT_BCRYPT`, default 4) หากเต็มโควตาปฏิเสธทันทีด้วย HTTP `429` (`Retry-After: 1`) โดยไม่เรียก `bcrypt`
- **ผลทดสอบล่าสุด:** `prisma migrate deploy` บนฐาน SQLite สำเนาผ่าน (`PRAGMA foreign_key_check` คืน `[]`), `npm run check` ผ่าน **129/129** เทสต์ (0 fail), และ `npm run build` ผ่านสมบูรณ์ (เพิ่ม `/verify-email` และ `/api/auth/verify-email`)

### ปรับปรุงรอบยืนยันอีเมลก่อนตั้งรหัสผ่าน (Email-First Verification) + กล่องเมลจำลอง + ทดสอบ Chrome จริง
- **ผู้เริ่มคำขอสมัครตั้งรหัสผ่านแทนเจ้าของอีเมลไม่ได้:**
  - เอาคอลัมน์ `passwordHash` ออกจาก `PendingRegistration` (`prisma/schema.prisma`, `prisma/migrations/20261130_email_password_registration/migration.sql`)
  - หน้า `/register` (`components/RegisterPageClient.tsx`) และ `POST /api/auth/register` รับเฉพาะอีเมลและปฏิเสธหากส่ง `password`/`confirmPassword` เข้ามา (HTTP 400)
  - เจ้าของอีเมลเปิดลิงก์ใช้ครั้งเดียวที่หน้า `/verify-email?token=...` (`components/VerifyEmailClient.tsx`, `POST /api/auth/verify-email`) เพื่อตั้งรหัสผ่านและยืนยันรหัสผ่านด้วยตนเอง พร้อมจำกัดคำขอพร้อมกันก่อนเรียก `bcrypt.hash` (`429`)
- **กล่องเมลจำลองและข้อจำกัดลิงก์ทดสอบเฉพาะ `localhost`:**
  - เพิ่ม `lib/mail.ts` (`sendRegistrationVerificationEmail`, `getMockMailbox`, `clearMockMailbox`, `setMailTransport`) สำหรับทดสอบการส่งลิงก์ผ่านกล่องเมลจำลองโดยไม่พิมพ์โทเคนลง log
  - `POST /api/auth/register` จำกัดการส่งคืนลิงก์ทดสอบ (`verificationUrl`) ไว้เฉพาะ origin ที่เป็น loopback (`localhost` / `127.0.0.1` / `[::1]`) เท่านั้น โดเมนอื่นไม่คืนลิงก์ใน HTTP response
- **ยืนยันต้นทางพร็อกซีแบบ Fail-Closed (`lib/rate-limit.ts`):**
  - `getClientRateLimitKey` เชื่อหัว `X-Forwarded-For` / `X-Real-IP` / `CF-Connecting-IP` เฉพาะเมื่อยืนยัน direct peer IP (`req.ip`) ได้ว่าอยู่ใน `TRUSTED_PROXY_IPS` เท่านั้น หากไม่มี `req.ip` หรือไม่อยู่ในรายการจะเพิกเฉยต่อหัวพร็อกซีทั้งหมด
- **ผลทดสอบจริงรอบนี้:**
  - `prisma migrate deploy` บน SQLite จำลอง: ผ่าน (`PendingRegistration` ไม่มี `passwordHash`, `PRAGMA foreign_key_check` คืน `[]`)
  - `npm run check`: ผ่าน **129/129** เทสต์ (0 fail)
  - `npm run build`: ผ่านสมบูรณ์
  - **ทดสอบผ่าน Google Chrome จริง (`chrome.exe` headless via CDP) กับ `next start -p 3102` (ฐานจำลอง):** ผ่านครบ 7 ขั้น (`/register` มีเฉพาะช่องอีเมลไม่มีช่องรหัสผ่าน + แจ้งสถานะ OAuth -> ขอรับลิงก์บน localhost -> เปิด `/verify-email` ทดสอบรหัสไม่ตรงแล้วตั้งรหัสผ่านจริง -> พาเข้า `/workspaces` สร้างชุดของตนเองโดยไม่เห็นชุดคนอื่น -> ลองใช้ลิงก์เดิมซ้ำถูกปฏิเสธ -> ออกจากระบบและเข้ากลับด้วยอีเมล/รหัสผ่านหลังทดสอบรหัสผิด -> Admin เดิมเข้าสู่ระบบได้ตามปกติ; หมายเหตุ: เครื่องมือ `webview_browser` ของ Antigravity ยังคงคืน `OP_TIMEOUT` จึงใช้ Chrome จริงบนเครื่องทดสอบแทน)

### ปรับปรุงรอบสถานะผู้ให้บริการส่งเมล การขอลิงก์ซ้ำ และการยกเลิกลิงก์ที่เหลือ
- **สถานะพร้อมใช้งานในระบบออนไลน์ (`lib/mail.ts`, `app/register/page.tsx`, `components/RegisterPageClient.tsx`, `.env.example`):**
  - จำกัดกล่องเมลจำลอง (`mockMailbox`) ไว้เฉพาะ `NODE_ENV=test` หรือโหมดทดสอบบน `localhost` เท่านั้น; ในระบบออนไลน์ที่ยังไม่ได้ตั้งค่าผู้ให้บริการส่งเมล (`MAIL_WEBHOOK_URL` + `MAIL_FROM` หรือ `setMailTransport`) หน้า `/register` จะแจ้งว่า "การสมัครด้วยอีเมลยังไม่พร้อมใช้งานในระบบนี้" และ `POST /api/auth/register` จะคืน HTTP `503`
  - `POST /api/auth/register` แจ้งว่าส่งแล้ว (`202`) เฉพาะเมื่อผู้ให้บริการส่งเมลรับคำขอส่งสำเร็จ หากส่งล้มเหลวจะลบแถว `PendingRegistration` ที่เพิ่งสร้างและคืน `503`
- **ขอลิงก์ซ้ำโดยไม่ตัดลิงก์เดิมที่ยังไม่หมดอายุ (`app/api/auth/register/route.ts`, `app/api/auth/verify-email/route.ts`):**
  - การขอลิงก์ใหม่จะไม่ยกเลิกลิงก์เดิมที่ยังไม่หมดอายุของอีเมลนั้น ทำให้ผู้ใช้ยังใช้ลิงก์เดิมได้หากอีเมลแรกมาช้ากว่า
  - เมื่อยืนยันด้วยลิงก์ใดลิงก์หนึ่งสำเร็จใน `prisma.$transaction` ระบบจะยกเลิกลิงก์ที่เหลือทั้งหมดของอีเมลนั้นทันที (`consumedAt = now`) และรองรับการยืนยันพร้อมกันทั้งลิงก์เดียวกันและคนละลิงก์ของอีเมลเดียวกันโดยสร้างได้เพียง 1 บัญชี (`[200, 409]`)
- **ผลทดสอบล่าสุด:** `node --test app/api/auth/register/route.test.cjs` ผ่าน **4/4**, `npm run check` ผ่าน **130/130** เทสต์ (0 fail), และ `npm run build` ผ่านสมบูรณ์
- **การป้องกัน Redirect และ Timeout ของ Mail Webhook (`lib/mail.ts`, `.env.example`, `app/api/auth/register/route.test.cjs`):**
  - เรียก webhook ด้วย `redirect: "manual"` และ `AbortController` ตาม `MAIL_WEBHOOK_TIMEOUT_MS` (default 10,000 ms, ช่วง 50–30,000 ms) ปฏิเสธสถานะ 3xx (`opaqueredirect` หรือ 300–399) และ timeout ด้วย `MailDeliveryError` เพื่อให้ `/api/auth/register` ใช้เส้นทางจัดการส่งเมลล้มเหลวเดิม (ลบ `PendingRegistration` ที่เพิ่งสร้างและคืน `503` โดยไม่แจ้งว่าส่งแล้ว)
  - เพิ่มเทสต์เรียก webhook ผ่าน HTTP จริงบนเครื่อง (`127.0.0.1`) ครอบคลุม 202, 503, 302 → HTML 200 (ยืนยันว่าไม่ตาม redirect ไปปลายทาง HTML 200) และ timeout; `node --test app/api/auth/register/route.test.cjs` ผ่าน **5/5**, `npm run check` ผ่าน **131/131** เทสต์ (0 fail), และ `npm run build` ผ่านสมบูรณ์





