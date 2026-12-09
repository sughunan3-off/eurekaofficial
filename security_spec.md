# Security Specification — Kalakkam Science & Arts Fest 2026

## 1. Data Invariants
1. **Default Deny**: Any unmatched path under `/databases/{database}/documents` is denied for all reads and writes.
2. **RBAC Authority**: Only verified admins (`mtshiblurahman@gmail.com` with `email_verified == true` or UID in `/admins/{uid}`) may mutate `settings`, `teams`, `candidates`, `programs`, `results`, `updates`, `downloads`, or moderate `gallery` status.
3. **No Self-Assigned Roles**: Non-admin users cannot set `role: "admin"` or `role: "team_leader"` on `/users/{uid}`, nor alter their own `role` or `teamId`.
4. **PII Isolation**: `/users/{userId}` and `/admins/{adminId}` are strictly restricted to owner (`get`) and admins; public queries are forbidden.
5. **Relational Consistency**: Creating a `/candidates/{candidateId}` requires the referenced `/teams/{teamId}` to exist. Creating a `/registrations/{registrationId}` requires both `/programs/{programId}` and `/teams/{teamId}` to exist, and for Team Leaders requires the program to have `registrationOpen == true` and `incoming().teamId == user.teamId`.
6. **Moderation Integrity**: Team Leaders uploading to `/gallery/{photoId}` must create with `status == "pending"` and `uploaderUid == request.auth.uid`; only admins may transition `status` to `"approved"` or `"rejected"`.
7. **Temporal Integrity**: All `createdAt` on create and `updatedAt` on update must equal `request.time`; `createdAt` and ownership UIDs are immutable after creation.
8. **Payload & Array Bounds**: Every string has strict `.size()` caps matching `firebase-blueprint.json`; every ID matches `^[a-zA-Z0-9_\-]+$`; every array (`candidateIds`, `candidateNames`, `chestNumbers`, `entries`) has explicit size bounds and index-0 type validation.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Privilege Escalation (Self-Admin)**: Authenticated non-admin writes `/users/{uid}` with `{ role: "admin" }`. -> `PERMISSION_DENIED`.
2. **Email Spoofing**: Unverified token (`email_verified: false`) matching admin email attempts write to `/teams/t1`. -> `PERMISSION_DENIED`.
3. **Shadow Field Injection**: Admin or leader includes extra ghost key `isSuperAdmin: true` in `/teams/t1` create. -> `PERMISSION_DENIED`.
4. **Cross-Team Registration Hijack**: Team Leader of `team-photon` attempts to create `/registrations/r1` with `teamId: "team-quasar"`. -> `PERMISSION_DENIED`.
5. **Closed Program Registration Bypass**: Team Leader creates `/registrations/r2` for a program where `registrationOpen == false`. -> `PERMISSION_DENIED`.
6. **Orphaned Candidate Creation**: Admin attempts to create `/candidates/c99` referencing nonexistent `teamId: "ghost-team"`. -> `PERMISSION_DENIED`.
7. **Gallery Auto-Approve Spoof**: Team Leader creates `/gallery/g1` with `status: "approved"`. -> `PERMISSION_DENIED`.
8. **PII Blanket Read**: Authenticated non-admin attempts `get` on `/users/other-uid` or `list` on `/users`. -> `PERMISSION_DENIED`.
9. **ID Poisoning**: Attempt to write `/teams/` with 200-char ID or special characters `../admin`. -> `PERMISSION_DENIED`.
10. **Value Poisoning on Update**: Attempt to update `/gallery/g1` setting `title` to a 5000-char string or boolean. -> `PERMISSION_DENIED`.
11. **Timestamp Forgery**: Attempt to create `/updates/u1` with client-supplied `createdAt` instead of `request.time`. -> `PERMISSION_DENIED`.
12. **Unbounded Array / DoW Payload**: Attempt to create `/registrations/r3` with 50 items in `candidateIds`. -> `PERMISSION_DENIED`.
