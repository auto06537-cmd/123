export async function workspaceFetch(url: string, init?: RequestInit) {
  const id = document.querySelector<HTMLElement>("[data-timetable-workspace]")?.dataset.timetableWorkspace;
  const headers = new Headers(init?.headers);
  if (id) headers.set("x-timetable-workspace", id);
  const response = await fetch(url, { ...init, headers, cache: "no-store" });
  if (response.headers.get("x-timetable-workspace-mismatch") === "1") {
    window.location.reload();
    throw new Error("Workspace changed");
  }
  return response;
}
