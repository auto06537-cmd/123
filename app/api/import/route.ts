import { createHmac, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { denyUnlessAdmin } from "@/lib/auth";
import { resolveBusinessWorkspace } from "@/lib/workspace-session";
import { isImportType, maxImportBytes, parseImportRows, type ImportChange } from "@/lib/excel-import-contract";
import { applyImport, inspectImport } from "@/lib/excel-import-data";
import { readJsonBody, RequestBodyError } from "@/lib/request-json";

function json(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

class StaleImport extends Error {}

export async function POST(req: NextRequest) {
  const denied = await denyUnlessAdmin(req);
  if (denied) return denied;
  const scope = await resolveBusinessWorkspace(req);
  if ("error" in scope) return scope.error;
  const { prisma } = scope;
  try {
    const body = await readJsonBody(req, maxImportBytes);
    if (typeof body !== "object" || body === null || !("type" in body) ||
        !isImportType(body.type) || !("mode" in body) || !("headers" in body) || !("rows" in body) ||
        (body.mode !== "preview" && body.mode !== "confirm")) {
      return json({ error: "กรุณาตรวจข้อมูลก่อนยืนยันการนำเข้า" }, 400);
    }
    const { type, mode, headers, rows } = body;
    const sheet = "sheet" in body && typeof body.sheet === "string" ? body.sheet.trim() : "";
    if (!sheet || sheet.length > 31) return json({ error: "ชื่อชีตไม่ถูกต้อง" }, 400);
    const parsed = parseImportRows(type, headers, rows);
    if (!parsed) return json({ error: "รูปแบบข้อมูลหรือจำนวนแถวไม่ถูกต้อง" }, 400);
    if (parsed.issues.length) return json({ issues: parsed.issues, changes: [] }, mode === "confirm" ? 422 : 200);

    const session = req.cookies.get("admin_session")?.value;
    if (!session) return json({ error: "กรุณาเข้าสู่ระบบอีกครั้ง" }, 401);
    const tokenFor = (changes: ImportChange[], subjectIds: Map<string, number>) => {
      const referenced = [...new Set(changes.flatMap(change => (change.after.subjectCodes ?? "").split(",").filter(Boolean)))].sort();
      return createHmac("sha256", session).update(JSON.stringify({
        workspaceId: scope.workspaceId, type, sheet, changes, references: referenced.map(code => [code, subjectIds.get(code)]),
      })).digest("hex");
    };

    if (mode === "preview") {
      const { changes, issues, subjectIds } = await inspectImport(prisma, type, parsed.rows);
      return json({ changes, issues, token: issues.length ? undefined : tokenFor(changes, subjectIds) });
    }

    const supplied = "token" in body ? body.token : undefined;
    if (typeof supplied !== "string" || !/^[a-f0-9]{64}$/.test(supplied)) {
      return json({ error: "ไม่พบผลตรวจ กรุณาตรวจข้อมูลใหม่" }, 400);
    }
    const result = await prisma.$transaction(async tx => {
      const { changes, issues, subjectIds } = await inspectImport(tx, type, parsed.rows);
      const expected = tokenFor(changes, subjectIds);
      if (issues.length || !timingSafeEqual(Buffer.from(supplied, "hex"), Buffer.from(expected, "hex"))) throw new StaleImport();
      await applyImport(tx, type, changes, subjectIds, scope.workspaceId);
      return {
        added: changes.filter(change => change.action === "add").length,
        updated: changes.filter(change => change.action === "update").length,
        unchanged: changes.filter(change => change.action === "unchanged").length,
      };
    }, { timeout: 30000 });
    return json(result);
  } catch (error) {
    if (error instanceof RequestBodyError) return json({ error: error.message }, error.status);
    if (error instanceof StaleImport) return json({ error: "ข้อมูลเปลี่ยนแล้ว กรุณาตรวจไฟล์อีกครั้ง" }, 409);
    return json({ error: "ดำเนินการนำเข้าไม่ได้ในขณะนี้" }, 500);
  }
}
