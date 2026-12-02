# Automated Timetable Management System — ER Diagram

Generated from `prisma/schema.prisma` (including academic terms, offerings, versioned schedules, and publication history).

```mermaid
erDiagram
    WORKSPACE ||--o{ WORKSPACE_MEMBER : has
    USER_ACCOUNT ||--o{ WORKSPACE_MEMBER : joins
    WORKSPACE ||--o{ WORKSPACE_INVITATION : receives
    USER_ACCOUNT ||--o{ WORKSPACE_INVITATION : sends
    USER_ACCOUNT o|--o{ WORKSPACE_INVITATION : accepts
    USER_ACCOUNT o|--o{ WORKSPACE : creates
    ADMIN o|--o{ WORKSPACE : owns
    ADMIN ||--o{ ADMIN_SESSION : has
    WORKSPACE o|--o{ ADMIN_SESSION : selected_in
    USER_ACCOUNT ||--o{ USER_SESSION : has
    WORKSPACE o|--o{ USER_SESSION : selected_in
    USER_ACCOUNT ||--o{ TEACHER_ACCOUNT : linked_to
    TEACHER ||--o| TEACHER_ACCOUNT : linked_account
    WORKSPACE ||--o{ ACADEMIC_TERM : contains
    ACADEMIC_TERM ||--o{ SUBJECT_OFFERING : offers
    SUBJECT ||--o{ SUBJECT_OFFERING : offered_as

    WORKSPACE ||--o{ SUBJECT : scopes
    WORKSPACE ||--o{ ROOM : scopes
    WORKSPACE ||--o{ CLASS_GROUP : scopes
    WORKSPACE ||--o{ PERIOD : scopes
    WORKSPACE ||--o{ TEACHER : scopes
    WORKSPACE ||--o{ TEACHER_SUBJECT : scopes
    WORKSPACE ||--o{ TEACHER_BUSY : scopes
    WORKSPACE ||--o{ SCHEDULE : scopes
    WORKSPACE ||--o{ SCHEDULE_GROUP : scopes
    WORKSPACE ||--o{ LOCKED_SLOT : scopes
    WORKSPACE ||--o{ CLASS_GROUP_SUBJECT : scopes
    WORKSPACE ||--o{ SUBJECT_YEAR : scopes

    TEACHER ||--o{ TEACHER_SUBJECT : can_teach
    SUBJECT ||--o{ TEACHER_SUBJECT : taught_by
    TEACHER ||--o{ TEACHER_BUSY : unavailable
    PERIOD ||--o{ TEACHER_BUSY : during
    CLASS_GROUP ||--o{ CLASS_GROUP_SUBJECT : requires
    SUBJECT ||--o{ CLASS_GROUP_SUBJECT : required_by
    SUBJECT ||--o{ SUBJECT_YEAR : eligible_for

    ACADEMIC_TERM o|--o{ SCHEDULE : contains
    CLASS_GROUP ||--o{ SCHEDULE : attends
    SUBJECT ||--o{ SCHEDULE : scheduled
    ROOM ||--o{ SCHEDULE : hosts
    PERIOD ||--o{ SCHEDULE : occupies
    TEACHER o|--o{ SCHEDULE : teaches
    SCHEDULE ||--o{ SCHEDULE_GROUP : has_attending_groups
    CLASS_GROUP ||--o{ SCHEDULE_GROUP : attends_together
    ACADEMIC_TERM o|--o{ SCHEDULE_GROUP : scopes
    CLASS_GROUP ||--o{ LOCKED_SLOT : has
    SUBJECT o|--o{ LOCKED_SLOT : may_reference
    PERIOD ||--o{ LOCKED_SLOT : blocks
    ACADEMIC_TERM o|--o{ LOCKED_SLOT : scopes

    WORKSPACE ||--o{ SCHEDULE_VERSION : stores
    ACADEMIC_TERM o|--o{ SCHEDULE_VERSION : versions
    USER_ACCOUNT o|--o{ SCHEDULE_VERSION : creates
    ADMIN o|--o{ SCHEDULE_VERSION : creates
    USER_ACCOUNT o|--o{ SCHEDULE_VERSION : publishes
    ADMIN o|--o{ SCHEDULE_VERSION : publishes
    SCHEDULE_VERSION o|--o{ SCHEDULE_VERSION : based_on
    SCHEDULE_VERSION o|--o{ SCHEDULE_VERSION : restored_from
    SCHEDULE_VERSION ||--o{ SCHEDULE_VERSION_ENTRY : snapshots
    SCHEDULE_VERSION_ENTRY ||--o{ SCHEDULE_VERSION_ENTRY_GROUP : includes
    WORKSPACE ||--o| WORKSPACE_PUBLICATION : publication_pointer
    SCHEDULE_VERSION ||--o| WORKSPACE_PUBLICATION : active_workspace_version
    WORKSPACE ||--o{ TERM_PUBLICATION : term_publications
    ACADEMIC_TERM ||--o| TERM_PUBLICATION : active_term
    SCHEDULE_VERSION ||--o| TERM_PUBLICATION : active_version
    WORKSPACE ||--o{ AUDIT_EVENT : records
    USER_ACCOUNT o|--o{ AUDIT_EVENT : acts
    ADMIN o|--o{ AUDIT_EVENT : acts
    SCHEDULE_VERSION o|--o{ AUDIT_EVENT : source_version
    SCHEDULE_VERSION o|--o{ AUDIT_EVENT : target_version

    WORKSPACE {
        int id PK
        string name
        string legacyKey UK
        int adminOwnerId FK
        int createdBy FK
        datetime archivedAt
    }
    USER_ACCOUNT {
        int id PK
        string googleSubject UK
        string email UK
        string passwordHash
        datetime emailVerifiedAt
        string displayName
    }
    WORKSPACE_MEMBER {
        int workspaceId PK,FK
        int userId PK,FK
        string role
    }
    WORKSPACE_INVITATION {
        int id PK
        int workspaceId FK
        string email
        string role
        string tokenHash UK
        string status
        int invitedBy FK
        int acceptedByUserId FK
        datetime expiresAt
    }
    ADMIN {
        int id PK
        string username UK
        string password
    }
    ADMIN_SESSION {
        string tokenHash PK
        int adminId FK
        int activeWorkspaceId FK
        datetime expiresAt
    }
    USER_SESSION {
        string tokenHash PK
        int userId FK
        int activeWorkspaceId FK
        datetime expiresAt
    }
    PENDING_REGISTRATION {
        int id PK
        string email
        string tokenHash UK
        datetime expiresAt
        datetime consumedAt
    }
    ACADEMIC_TERM {
        int id PK
        int workspaceId FK
        int academicYear
        int termNo
        string label
        boolean isActive
    }
    SUBJECT_OFFERING {
        int id PK
        int workspaceId FK
        int termId FK
        int subjectId FK
        int year
        string subjectType
        int periodsPerWeek
    }
    SUBJECT {
        int id PK
        int workspaceId FK
        string code
        string name
        int periodsPerWeek
        boolean isCommon
        string pairedMode
        string subjectType
    }
    ROOM {
        int id PK
        int workspaceId FK
        string name
        int capacity
    }
    CLASS_GROUP {
        int id PK
        int workspaceId FK
        string name
        int year
        string pairKey
        int closedWeekdays
        string internshipMode
        string holidayDates
        int maxEndPeriod
    }
    PERIOD {
        int id PK
        int workspaceId FK
        int periodNo
        string startTime
        string endTime
        boolean isLunch
    }
    TEACHER {
        int id PK
        int workspaceId FK
        string code
        string name
        int maxPeriodsPerDay
    }
    TEACHER_SUBJECT {
        int id PK
        int workspaceId FK
        int teacherId FK
        int subjectId FK
    }
    TEACHER_BUSY {
        int id PK
        int workspaceId FK
        int teacherId FK
        int dayOfWeek
        int periodId FK
        string reason
    }
    CLASS_GROUP_SUBJECT {
        int workspaceId PK,FK
        int classGroupId PK,FK
        int subjectId PK,FK
        int periodsPerWeek
    }
    SUBJECT_YEAR {
        int workspaceId PK,FK
        int subjectId PK,FK
        int year PK
    }
    SCHEDULE {
        int id PK
        int workspaceId FK
        int termId FK
        int dayOfWeek
        boolean isLocked
        int classGroupId FK
        int subjectId FK
        int roomId FK
        int periodId FK
        int teacherId FK
    }
    SCHEDULE_GROUP {
        int scheduleId PK,FK
        int classGroupId PK,FK
        int workspaceId FK
        int termId FK
        int dayOfWeek
        int periodId FK
    }
    LOCKED_SLOT {
        int id PK
        int workspaceId FK
        int termId FK
        int dayOfWeek
        string label
        int classGroupId FK
        int subjectId FK
        int periodId FK
    }
    SCHEDULE_VERSION {
        int id PK
        int workspaceId FK
        int termId FK
        int versionNo
        int createdByUserId FK
        int createdByAdminId FK
        datetime createdAt
        int publishedByUserId FK
        int publishedByAdminId FK
        datetime publishedAt
        int basedOnVersionId FK
        int restoredFromVersionId FK
        string contentHash
        string validationSummary
        string changeSummary
    }
    SCHEDULE_VERSION_ENTRY {
        int id PK
        int workspaceId FK
        int versionId FK
        int dayOfWeek
        boolean isLocked
        int periodId FK
        int periodNo
        string startTime
        string endTime
        int subjectId
        string subjectCode
        string subjectName
        int roomId
        string roomName
        int teacherId
        string teacherCode
        string teacherName
        int primaryClassGroupId
        string primaryClassGroupName
    }
    SCHEDULE_VERSION_ENTRY_GROUP {
        int workspaceId PK,FK
        int entryId PK,FK
        int groupOrder PK
        int classGroupId
        string classGroupName
        int classGroupYear
    }
    WORKSPACE_PUBLICATION {
        int workspaceId PK,FK
        int versionId FK
        datetime updatedAt
    }
    TERM_PUBLICATION {
        int workspaceId PK,FK
        int termId PK,FK
        int versionId FK
        datetime updatedAt
    }
    AUDIT_EVENT {
        int id PK
        int workspaceId FK
        int actorUserId FK
        int actorAdminId FK
        string action
        int sourceVersionId FK
        int targetVersionId FK
        string details
        datetime createdAt
    }
```

## Prompt for Gemini

> Create a clean, readable ER diagram from `docs/ERD.md`. Treat the Mermaid diagram and `prisma/schema.prisma` as the source of truth. Preserve every entity and relationship, including composite workspace-scoped foreign keys, optional relationships, academic terms and offerings, version snapshots, publications, and audit events. You may improve the visual layout and group entities into Identity & Workspaces, Timetable Setup, Scheduling, and Versioning & Publication. Do not invent entities or change cardinalities. Return an editable Mermaid or diagrams.net diagram and call out any ambiguity you find instead of silently guessing.

