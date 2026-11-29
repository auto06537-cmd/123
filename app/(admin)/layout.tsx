import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Sidebar from "@/components/Sidebar";
import { getAuthenticatedSession } from "@/lib/workspace-session";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getAuthenticatedSession({ cookies: cookies() });
  if (!session) redirect("/login");

  const activeId = session.active?.id ?? "";
  const activeName = session.active?.name ?? "ยังไม่ได้เลือกชุดงาน";

  return (
    <div className="flex min-h-screen" data-timetable-workspace={activeId}>
      <Sidebar workspaceName={activeName} />
      <main className="flex-1 p-8 overflow-auto">{children}</main>
    </div>
  );
}
