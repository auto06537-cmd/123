"use client";

import { useEffect, useState } from "react";

type Workspace = { id: number; name: string; archivedAt: string | null; legacyKey: string | null };
type WorkspaceList = { workspaces: Workspace[]; activeId: number };

export default function WorkspacesPage() {
  const [data, setData] = useState<WorkspaceList | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function load(signal?: AbortSignal) {
    const response = await fetch("/api/workspaces", { cache: "no-store", signal });
    if (!response.ok) throw new Error("อ่านชุดงานไม่ได้");
    setData(await response.json());
  }
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal).catch(() => {
      if (!controller.signal.aborted) setError("อ่านชุดงานไม่ได้ กรุณาโหลดหน้าใหม่");
    });
    return () => controller.abort();
  }, []);

  async function submit(action: string, id?: number, title?: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/workspaces", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, id, name: title }),
      });
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error);
      }
      if (action === "select" || id === data?.activeId && ["archive", "rename"].includes(action)) {
        window.location.reload();
        return;
      }
      if (action === "create") setName("");
      await load();
    } catch (failure) {
      setError(failure instanceof Error && failure.message ? failure.message : "ดำเนินการไม่ได้");
    } finally {
      setBusy(false);
    }
  }

  const nameAction = (action: "clone" | "rename" | "deleteEmpty", workspace: Workspace) => {
    const label = action === "clone" ? "ชื่อชุดงานใหม่"
      : action === "rename" ? "เปลี่ยนชื่อชุดงาน" : "พิมพ์ชื่อชุดงานว่างที่เก็บเข้าคลังเพื่อยืนยันการลบ";
    const value = window.prompt(label, action === "clone" ? `${workspace.name} (สำเนา)` : action === "rename" ? workspace.name : "");
    if (value?.trim()) void submit(action, workspace.id, value);
  };

  return (
    <div className="max-w-4xl space-y-6">
      <h1 className="text-2xl font-semibold">ชุดงานจัดตาราง</h1>
      <form className="flex flex-wrap items-end gap-3" onSubmit={event => { event.preventDefault(); void submit("create", undefined, name); }}>
        <label className="flex flex-col gap-1 text-sm">ชื่อชุดงานใหม่
          <input className="rounded border px-3 py-2" value={name} onChange={event => setName(event.target.value)} maxLength={100} disabled={busy} />
        </label>
        <button type="submit" disabled={busy || !name.trim()} className="rounded bg-indigo-600 px-4 py-2 text-sm text-white disabled:opacity-40">
          สร้างชุดงาน
        </button>
      </form>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {!data && !error && <p role="status">กำลังโหลดชุดงาน…</p>}
      <ul className="space-y-3">
        {data?.workspaces.map(workspace => (
          <li key={workspace.id} className="flex flex-wrap items-center justify-between gap-3 rounded border bg-white p-4">
            <div className="min-w-0">
              <p className="break-words font-medium">{workspace.name}</p>
              <p className="text-xs text-gray-600">
                {workspace.archivedAt ? "เก็บเข้าคลังแล้ว" : workspace.id === data.activeId ? "กำลังใช้งาน" : "พร้อมเปิด"}
              </p>
            </div>
            <div className="flex flex-wrap gap-3 text-sm text-indigo-700">
              {!workspace.archivedAt && workspace.id !== data.activeId && (
                <button disabled={busy} onClick={() => void submit("select", workspace.id)}>เปิดชุดงาน</button>
              )}
              <button disabled={busy} onClick={() => nameAction("clone", workspace)}>คัดลอก</button>
              {!workspace.legacyKey && (workspace.archivedAt ? (
                <>
                  <button disabled={busy} onClick={() => void submit("restore", workspace.id)}>กู้คืน</button>
                  <button disabled={busy} className="text-red-700" onClick={() => nameAction("deleteEmpty", workspace)}>ลบชุดว่าง</button>
                </>
              ) : (
                <>
                  <button disabled={busy} onClick={() => nameAction("rename", workspace)}>เปลี่ยนชื่อ</button>
                  <button disabled={busy} onClick={() => {
                    if (window.confirm(`เก็บชุดงาน ${workspace.name} เข้าคลังหรือไม่?`)) void submit("archive", workspace.id);
                  }}>เก็บเข้าคลัง</button>
                </>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
