-- Google account sessions keep only the SHA-256 hex digest of the cookie token.
CREATE TABLE "UserSession" (
    "tokenHash" TEXT NOT NULL PRIMARY KEY CHECK (length("tokenHash") = 64 AND "tokenHash" NOT GLOB '*[^0-9a-f]*'),
    "userId" INTEGER NOT NULL,
    "activeWorkspaceId" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" DATETIME NOT NULL,
    CONSTRAINT "UserSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "UserAccount" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "UserSession_activeWorkspaceId_fkey" FOREIGN KEY ("activeWorkspaceId") REFERENCES "Workspace" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "UserSession_userId_idx" ON "UserSession"("userId");
CREATE INDEX "UserSession_expiresAt_idx" ON "UserSession"("expiresAt");

-- A teacher login is linked to one teacher row inside the same workspace.
CREATE TABLE "TeacherAccount" (
    "workspaceId" INTEGER NOT NULL,
    "teacherId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("workspaceId", "teacherId"),
    CONSTRAINT "TeacherAccount_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "TeacherAccount_workspaceId_teacherId_fkey" FOREIGN KEY ("workspaceId", "teacherId") REFERENCES "Teacher" ("workspaceId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "TeacherAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "UserAccount" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "TeacherAccount_workspaceId_userId_key" ON "TeacherAccount"("workspaceId", "userId");
CREATE INDEX "TeacherAccount_userId_idx" ON "TeacherAccount"("userId");
