PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;

CREATE TABLE "new_UserAccount" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "googleSubject" TEXT,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT,
    "emailVerifiedAt" DATETIME,
    "displayName" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "UserAccount_auth_method_check" CHECK (
        ("googleSubject" IS NOT NULL AND "passwordHash" IS NULL)
        OR ("googleSubject" IS NULL AND "passwordHash" IS NOT NULL)
    )
);

-- Preserve existing Google accounts and mark them verified (Google OIDC requires email_verified=true).
INSERT INTO "new_UserAccount" ("id", "googleSubject", "email", "passwordHash", "emailVerifiedAt", "displayName", "createdAt")
SELECT "id", "googleSubject", "email", NULL, "createdAt", "displayName", "createdAt" FROM "UserAccount";

DROP TABLE "UserAccount";
ALTER TABLE "new_UserAccount" RENAME TO "UserAccount";

CREATE UNIQUE INDEX "UserAccount_googleSubject_key" ON "UserAccount"("googleSubject");
CREATE UNIQUE INDEX "UserAccount_email_key" ON "UserAccount"("email");

PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
