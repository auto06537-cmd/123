import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Sidebar from "@/components/Sidebar";
import { getAuthenticatedSession } from "@/lib/workspace-session";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getAuthenticatedSession({ cookies: cookies() });
  if (!session) redirect("/login");

  const activeId = session.active?.id ?? "";
  const activeName = session.active?.name ?? "ยังไม่ได้เลือกชุดงาน";

  const activeRole = session.kind === "admin" ? "LEGACY_ADMIN" : session.role;

  return (
    <div className="flex min-h-screen flex-col md:flex-row print:block print:min-h-0" data-timetable-workspace={activeId}>
      <Sidebar workspaceName={activeName} role={activeRole} />
      <main className="min-w-0 flex-1 overflow-auto p-4 sm:p-8 print:overflow-visible print:p-0">{children}</main>
    </div>
  );
}
