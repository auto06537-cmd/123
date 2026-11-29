import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Sidebar from "@/components/Sidebar";
import { getWorkspaceSession } from "@/lib/workspace-session";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getWorkspaceSession({ cookies: cookies() });
  if (!session) redirect("/login");

  return (
    <div className="flex min-h-screen" data-timetable-workspace={session.active.id}>
      <Sidebar workspaceName={session.active.name} />
      <main className="flex-1 p-8 overflow-auto">{children}</main>
    </div>
  );
}
