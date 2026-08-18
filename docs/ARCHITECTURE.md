# Architecture

## Design principles

- **Monorepo, npm workspaces** — shared contracts live in `packages/shared` and are consumed by both the API and the web app (single source of truth for roles, permissions, and DTO types).
- **Clean separation of concerns** — NestJS modules (`auth`, `users`, `roles`, `campuses`, `audit`, `health`) map 1:1 to bounded contexts ready to be split into microservices later.
- **RBAC-first security** — a data-driven permission matrix; the global guard resolves the effective permission set against the database on every protected request.

## Request lifecycle (protected endpoint)

```
Client ──Bearer access token──▶ JwtAuthGuard (global)
  ├─ @Public? ──────────────▶ pass
  ├─ verifyAccess(token)    ─▶ UnauthorizedException on failure
  ├─ attach { id, email } to request.user
  ├─ @Roles(S)  → resolve roles   → Forbidden if none match
  ├─ @Permissions(S) → resolve effective permissions → Forbidden if not superset
  └─ pass to handler ─▶ response
```

Tokens never carry permissions; they carry only `sub`/`email`/`roles`. Permissions are fetched per request via `AccessControlService` so a permission grant/revoke is effective immediately without re-issuing tokens.

## Auth flow

- **Login** → if 2FA is disabled: issue `access` (15m) + `refresh` (7d). If enabled → return a short-lived `mfa` token; client calls `POST /auth/two-factor/verify` with the 6-digit TOTP to complete login.
- **Refresh** → `POST /auth/refresh` with the signed `refresh` token returns a new pair. Issuer/audience are pinned to `university-erp`.
- **Email verification & password reset** use short-lived `verify`/`reset` tokens (10m) via the same signing service.

## Folder map (API)

```
apps/api/src
├── main.ts                # bootstrap, global prefix /api, versioning, swagger, pipes
├── app.module.ts          # root module (global guard, throttler, feature modules)
├── auth/                  # register, login, refresh, me, 2FA, email/password tokens
│   ├── token.service.ts   # JWT signing/verification (access/refresh/verify)
│   ├── otp.service.ts     # TOTP generation + QR provisioning
│   └── dto/               # class-validator + Swagger DTOs
├── users/                 # user CRUD + role assignment (admin)
├── roles/                 # roles + permission-matrix + custom roles
├── campuses/              # campus CRUD
├── audit/                 # audit service + controller
├── authorization/         # effective-permission resolution
├── mail/                  # pluggable e-mail transport (logger adapter now)
├── prisma/                # PrismaClient lifecycle
└── common/
    ├── decorators/        # @Public, @Roles, @Permissions, @CurrentUser
    ├── guards/            # JwtAuthGuard (global auth + RBAC)
    └── types/             # RequestUser
```

## Frontend

- App Router, route groups `(auth)` and `(dashboard)`.
- `middleware.ts` gates `/dashboard/*` on an `erp_authed` cookie and redirects signed-in users away from `/login`.
- Provider tree: `QueryClientProvider` → `ThemeProvider` → `AuthProvider` (`src/lib/providers.tsx`).
- Role-aware sidebar (`src/config/nav.ts`) builds navigation from the logged-in user's roles.
- Typed fetch client `src/lib/api.ts` attaches the Bearer token and silently refreshes once on 401.

## ERD (Phase 1 schema)

```
campuses 1 ─── * users  (campusId, onDelete SetNull)
roles * ─── * users      (m2m _RoleToUser)
roles * ─── * permissions(_PermissionToRole)
users  1 ─── 0..* audit_logs (userId)
```

```
users(id, email UNIQUE, passwordHash, firstName, lastName, avatarUrl,
      status: PENDING|ACTIVE|SUSPENDED|INACTIVE, emailVerified,
      twoFactorSecret?, twoFactorEnabled, lastLoginAt?, campusId?)
```

## Conventions

- Strict TypeScript throughout; shared contracts are typed and versioned in `packages/shared`.
- DTOs use `class-validator` + `class-transformer` with a global `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`).
- Audit writes never break the primary request; all mutations under protected routes record an action.
- Every module is self-contained (`Module` + `Controller` + `Service`) so it can be extracted to a microservice with minimal friction.