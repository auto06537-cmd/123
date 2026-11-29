"use client";

import { useEffect, useState } from "react";

type Workspace = {
  id: number;
  name: string;
  archivedAt: string | null;
  legacyKey: string | null;
  role: "OWNER" | "EDITOR" | "VIEWER" | "LEGACY_ADMIN";
};
type WorkspaceList = {
  actorKind: "admin" | "user";
  workspaces: Workspace[];
  activeId: number | null;
};
type MemberRow = {
  userId: number;
  role: "OWNER" | "EDITOR" | "VIEWER";
  joinedAt: string;
  user: { id: number; email: string; displayName: string | null };
};
type InvitationRow = {
  id: number;
  email: string;
  role: "EDITOR" | "VIEWER";
  status: string;
  expiresAt: string;
  createdAt: string;
};

export default function WorkspacesPage() {
  const [data, setData] = useState<WorkspaceList | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const [managingId, setManagingId] = useState<number | null>(null);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [invitations, setInvitations] = useState<InvitationRow[]>([]);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"EDITOR" | "VIEWER">("EDITOR");
  const [inviteUrl, setInviteUrl] = useState("");
  const [copied, setCopied] = useState(false);
  const [memberMsg, setMemberMsg] = useState("");

  async function load(signal?: AbortSignal) {
    const response = await fetch("/api/workspaces", { cache: "no-store", signal });
    if (!response.ok) throw new Error("อ่านชุดงานไม่ได้");
    setData(await response.json());
  }

  async function loadMembers(workspaceId: number) {
    setMemberMsg("");
    const response = await fetch(`/api/workspaces/${workspaceId}/members`, { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) {
      setMemberMsg(result.error || "อ่านรายชื่อสมาชิกไม่ได้");
      return;
    }
    setMembers(result.members);
    setInvitations(result.invitations);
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
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, id, name: title }),
      });
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error);
      }
      if (action === "select" || (id === data?.activeId && ["archive", "rename"].includes(action))) {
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

  async function sendInvite(workspaceId: number) {
    if (busy || !inviteEmail.trim()) return;
    setBusy(true);
    setMemberMsg("");
    setInviteUrl("");
    setCopied(false);
    try {
      const response = await fetch(`/api/workspaces/${workspaceId}/invitations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: inviteEmail.trim(), role: inviteRole }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "สร้างคำเชิญไม่ได้");
      setInviteUrl(result.inviteUrl);
      setInviteEmail("");
      await loadMembers(workspaceId);
    } catch (err) {
      setMemberMsg(err instanceof Error ? err.message : "สร้างคำเชิญไม่ได้");
    } finally {
      setBusy(false);
    }
  }

  async function revokeInvite(workspaceId: number, invitationId: number) {
    if (busy) return;
    setBusy(true);
    setMemberMsg("");
    try {
      const response = await fetch(`/api/workspaces/${workspaceId}/invitations`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invitationId }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "ถอนคำเชิญไม่ได้");
      await loadMembers(workspaceId);
    } catch (err) {
      setMemberMsg(err instanceof Error ? err.message : "ถอนคำเชิญไม่ได้");
    } finally {
      setBusy(false);
    }
  }

  async function updateMemberRole(workspaceId: number, userId: number, role: "OWNER" | "EDITOR" | "VIEWER") {
    if (busy) return;
    setBusy(true);
    setMemberMsg("");
    try {
      const response = await fetch(`/api/workspaces/${workspaceId}/members`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, role }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "เปลี่ยนบทบาทไม่ได้");
      await loadMembers(workspaceId);
    } catch (err) {
      setMemberMsg(err instanceof Error ? err.message : "เปลี่ยนบทบาทไม่ได้");
    } finally {
      setBusy(false);
    }
  }

  async function removeMember(workspaceId: number, userId: number, email: string) {
    if (busy || !window.confirm(`ถอนสมาชิก ${email} ออกจากชุดงานนี้หรือไม่?`)) return;
    setBusy(true);
    setMemberMsg("");
    try {
      const response = await fetch(`/api/workspaces/${workspaceId}/members`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "ถอนสมาชิกไม่ได้");
      await loadMembers(workspaceId);
    } catch (err) {
      setMemberMsg(err instanceof Error ? err.message : "ถอนสมาชิกไม่ได้");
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
        {data?.workspaces.map(workspace => {
          const canManage = workspace.role === "OWNER" || workspace.role === "LEGACY_ADMIN";
          return (
            <li key={workspace.id} className="rounded border bg-white p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="break-words font-medium">{workspace.name}</p>
                  <p className="text-xs text-gray-600">
                    บทบาท: {workspace.role} • {workspace.archivedAt ? "เก็บเข้าคลังแล้ว" : workspace.id === data.activeId ? "กำลังใช้งาน" : "พร้อมเปิด"}
                  </p>
                </div>
                <div className="flex flex-wrap gap-3 text-sm text-indigo-700">
                  {!workspace.archivedAt && workspace.id !== data.activeId && (
                    <button disabled={busy} onClick={() => void submit("select", workspace.id)}>เปิดชุดงาน</button>
                  )}
                  {canManage && (
                    <button disabled={busy} onClick={() => {
                      if (managingId === workspace.id) {
                        setManagingId(null);
                      } else {
                        setManagingId(workspace.id);
                        setInviteUrl("");
                        void loadMembers(workspace.id);
                      }
                    }}>
                      {managingId === workspace.id ? "ซ่อนสมาชิก" : "จัดการสมาชิก"}
                    </button>
                  )}
                  {canManage && (
                    <button disabled={busy} onClick={() => nameAction("clone", workspace)}>คัดลอก</button>
                  )}
                  {canManage && !workspace.legacyKey && (workspace.archivedAt ? (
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
              </div>

              {managingId === workspace.id && (
                <div className="border-t pt-4 space-y-4">
                  <h2 className="text-sm font-semibold text-gray-800">สมาชิกและคำเชิญ</h2>
                  {workspace.role === "OWNER" && !workspace.archivedAt && (
                    <form
                      className="flex flex-wrap items-end gap-2"
                      onSubmit={event => {
                        event.preventDefault();
                        void sendInvite(workspace.id);
                      }}
                    >
                      <label className="flex flex-col gap-1 text-xs">อีเมล Google ที่ต้องการเชิญ
                        <input
                          type="email"
                          required
                          className="rounded border px-2.5 py-1.5 text-sm"
                          value={inviteEmail}
                          onChange={event => setInviteEmail(event.target.value)}
                          placeholder="teacher@school.ac.th"
                          disabled={busy}
                        />
                      </label>
                      <label className="flex flex-col gap-1 text-xs">บทบาท
                        <select
                          className="rounded border px-2.5 py-1.5 text-sm"
                          value={inviteRole}
                          onChange={event => setInviteRole(event.target.value as "EDITOR" | "VIEWER")}
                          disabled={busy}
                        >
                          <option value="EDITOR">EDITOR (แก้ไขข้อมูล/ร่าง)</option>
                          <option value="VIEWER">VIEWER (ดูอย่างเดียว)</option>
                        </select>
                      </label>
                      <button type="submit" disabled={busy || !inviteEmail.trim()} className="rounded bg-indigo-600 px-3 py-1.5 text-sm text-white disabled:opacity-40">
                        สร้างลิงก์คำเชิญ
                      </button>
                    </form>
                  )}

                  {inviteUrl && (
                    <div className="rounded bg-indigo-50 p-3 text-xs space-y-2">
                      <p className="font-medium text-indigo-900">คัดลอกลิงก์นี้ส่งให้ผู้รับเชิญ (แสดงครั้งเดียว):</p>
                      <div className="flex items-center gap-2">
                        <input readOnly value={inviteUrl} className="w-full rounded border bg-white px-2 py-1 text-xs" />
                        <button
                          type="button"
                          className="shrink-0 rounded bg-indigo-600 px-2.5 py-1 text-white"
                          onClick={() => {
                            void navigator.clipboard?.writeText(inviteUrl);
                            setCopied(true);
                          }}
                        >
                          {copied ? "คัดลอกแล้ว" : "คัดลอกลิงก์"}
                        </button>
                      </div>
                    </div>
                  )}

                  {memberMsg && <p role="alert" className="text-xs text-red-700">{memberMsg}</p>}

                  <div className="space-y-2">
                    <p className="text-xs font-medium text-gray-600">สมาชิกปัจจุบัน ({members.length})</p>
                    {members.length === 0 ? (
                      <p className="text-xs text-gray-500">ยังไม่มีสมาชิกบัญชี Google ในชุดงานนี้</p>
                    ) : (
                      <ul className="divide-y rounded border text-sm">
                        {members.map(member => (
                          <li key={member.userId} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                            <div>
                              <p className="font-medium">{member.user.displayName || member.user.email}</p>
                              <p className="text-xs text-gray-500">{member.user.email}</p>
                            </div>
                            <div className="flex items-center gap-2">
                              <select
                                className="rounded border px-2 py-1 text-xs"
                                value={member.role}
                                disabled={busy}
                                onChange={event => void updateMemberRole(workspace.id, member.userId, event.target.value as "OWNER" | "EDITOR" | "VIEWER")}
                              >
                                <option value="OWNER">OWNER</option>
                                <option value="EDITOR">EDITOR</option>
                                <option value="VIEWER">VIEWER</option>
                              </select>
                              <button
                                type="button"
                                disabled={busy}
                                className="text-xs text-red-700 hover:underline"
                                onClick={() => void removeMember(workspace.id, member.userId, member.user.email)}
                              >
                                ถอนสมาชิก
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-medium text-gray-600">คำเชิญ ({invitations.length})</p>
                    {invitations.length === 0 ? (
                      <p className="text-xs text-gray-500">ยังไม่มีคำเชิญ</p>
                    ) : (
                      <ul className="divide-y rounded border text-xs">
                        {invitations.map(inv => (
                          <li key={inv.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                            <span>
                              {inv.email} ({inv.role}) — สถานะ: <strong>{inv.status}</strong>
                            </span>
                            {inv.status === "PENDING" && (
                              <button
                                type="button"
                                disabled={busy}
                                className="text-red-700 hover:underline"
                                onClick={() => void revokeInvite(workspace.id, inv.id)}
                              >
                                ถอนคำเชิญ
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
