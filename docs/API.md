# API Reference

Base URL (local): `http://localhost:4000/api/v1`
Interactive documentation: `http://localhost:4000/api/docs` (Swagger UI).

All protected routes require an `Authorization: Bearer <accessToken>` header. 401 on missing/expired token, 403 when the caller lacks the required role/permission.

## Auth

| Method | Path                         | Auth  | Description |
|--------|------------------------------|-------|-------------|
| POST   | `/auth/register`             | Public | Register a student account (email verification required) |
| POST   | `/auth/login`                | Public | Log in; returns tokens, or `requiresTwoFactor: true` + `mfaToken` |
| POST   | `/auth/two-factor/verify`    | Public | Complete a 2FA-challenged login (`{ token, code }`) |
| POST   | `/auth/refresh`              | Public | Exchange a refresh token for a new pair |
| GET    | `/auth/me`                   | 🔐 | Current user incl. roles + permissions |
| POST   | `/auth/logout`               | 🔐 | Stateless logout |
| POST   | `/auth/2fa/generate`         | 🔐 | Generate TOTP secret + QR data URL |
| POST   | `/auth/2fa/enable`           | 🔐 | Enable 2FA after verifying a code |
| POST   | `/auth/2fa/disable`          | 🔐 | Disable 2FA after verifying a code |
| POST   | `/auth/email/verify`         | Public | Verify email from signed `{ token }` |
| POST   | `/auth/email/resend`         | 🔐 | Re-send verification email |
| POST   | `/auth/password/forgot`      | Public | Request a reset link (never reveals existence) |
| POST   | `/auth/password/reset`       | Public | Set new password from signed `{ token, newPassword }` |

## Users  — `system.users.manage`

| Method | Path                    | Description |
| ------ | ----------------------- | ----------- |
| GET    | `/users`                | Paginated list — `?page&limit&search&role` |
| GET    | `/users/:id`            | Single user |
| POST   | `/users`                | Create user (admin) — auto-verified ACTIVE |
| PATCH  | `/users/:id`            | Update profile/status/campus |
| POST   | `/users/:id/roles`      | Assign role keys `{ roleKeys: [] }` (also needs `system.roles.manage`) |

## Roles — `system.roles.manage`

| Method | Path                        | Description |
| ------ | --------------------------- | ----------- |
| GET    | `/roles`                    | All roles with permissions |
| GET    | `/roles/permission-matrix`  | Canonical role → permission matrix |
| GET    | `/roles/:id`               | Role with permissions + members |
| POST   | `/roles`                    | Create a custom role |
| PATCH  | `/roles/:id`                | Update role name/description |
| POST   | `/roles/:id/permissions`    | Set permission set (also needs `system.permissions.manage`) |

## Campuses — `system.campuses.manage`

| Method | Path               | Description |
| ------ | ------------------ | ----------- |
| GET    | `/campuses`        | List campuses (with user counts) |
| GET    | `/campuses/:id`    | Single campus |
| POST   | `/campuses`        | Create campus |
| PATCH  | `/campuses/:id`    | Update campus |

## Audit — `system.audit.view`

| Method | Path        | Description |
| ------ | ----------- | ----------- |
| GET    | `/audit`     | Paginated log list (`page`, `limit`, `userId`, `action`) |

## Health — public

| Method | Path             | Description |
| ------ | ---------------- | ----------- |
| GET    | `/health`        | Liveness |
| GET    | `/health/ready`  | Readiness (DB connectivity) |

> The auth endpoints for the auth challenge (2FA) require the admin to create the user. The permission keys enforced by guards are the exact strings in `packages/shared/src/permissions.ts`.