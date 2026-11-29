import { NextRequest, NextResponse } from "next/server";
import { authorizeWorkspaceAccess } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";
import { createDraftVersion, PublicationError } from "@/lib/publication";
import { readJsonBody, RequestBodyError } from "@/lib/request-json";
import { isObject } from "@/app/api/schedules/data";

export const dynamic = "force-dynamic";

function reply(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  const authz = await authorizeWorkspaceAccess(req, "workspace:write");
  if (!authz.ok) return authz.error;

  try {
    let changeSummary: string | null = null;
    if (req.headers.get("content-type")) {
      const body = await readJsonBody(req, 4096);
      if (!isObject(body)) return reply({ error: "คำขอไม่ถูกต้อง" }, 400);
      if (body.changeSummary !== undefined && body.changeSummary !== null) {
        if (typeof body.changeSummary !== "string" || body.changeSummary.length > 200) {
          return reply({ error: "คำอธิบายการเปลี่ยนแปลงต้องไม่เกิน 200 ตัวอักษร" }, 400);
        }
        changeSummary = body.changeSummary;
      }
    }

    const result = await createDraftVersion(
      prisma,
      authz.workspaceId,
      { kind: authz.actorKind, id: authz.actorId },
      { changeSummary },
    );
    return reply(result, 201);
  } catch (error) {
    if (error instanceof RequestBodyError) return reply({ error: error.message }, error.status);
    if (error instanceof PublicationError) {
      return reply({ error: error.message, code: error.code, ...(error.details ?? {}) }, error.status);
    }
    return reply({ error: "ไม่สามารถบันทึกฉบับร่างได้ในขณะนี้" }, 500);
  }
}
