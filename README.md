# University ERP

An enterprise-grade **ERP platform for Higher Education Institutions** (universities, colleges, institutes) — replacing manual academic and administrative operations with one centralized, modular system.

This repository holds the **foundation, core modules and the Academic Management module** (see [docs/ACADEMIC_MODULE_PLAN.md](docs/ACADEMIC_MODULE_PLAN.md)) of a larger platform. It provides a working, tested (auth + RBAC verified end-to-end against PostgreSQL) foundation that subsequent modules build upon.

## Stack

| Layer        | Technology |
|--------------|------------|
| Frontend     | Next.js 15, React 19, TypeScript, TailwindCSS, shadcn/ui, React Hook Form + Zod, TanStack Query, Framer Motion, next-themes (dark/light) |
| Backend      | NestJS 11 (Node.js), Swagger/OpenAPI, @nestjs/throttler rate limiting |
| Database     | PostgreSQL via Prisma ORM |
| Cache/Sessions | Redis (reserved for sessions, notifications, timetable cache) |
| Auth         | JWT (access + refresh), Role-Based Access Control (RBAC) permission matrix, TOTP 2FA, email verification & password-reset via signed tokens |

## Repository layout

```
.
├── packages/
│   └── shared/                 # Shared contracts: roles, permission matrix, DTO types
├── apps/
│   ├── api/                    # NestJS REST API (Prisma, auth, users, roles, campuses, audit)
│   └── web/                    # Next.js 15 frontend (dashboard shell, auth, admin)
├── docker/
│   ├── api.Dockerfile
│   └── web.Dockerfile
├── docker-compose.yml          # Full stack (postgres + redis + api + web)
├── docker-compose.infra.yml    # Infra only (postgres + redis)
└── .github/workflows/ci.yml    # CI: lint, typecheck, build, test
```

## Quick start

### 1. Install

```bash
npm install
```

### 2. Start infrastructure (PostgreSQL + Redis)

```bash
docker compose -f docker-compose.infra.yml up -d
```

> No Docker? A local PostgreSQL works too — see `apps/api/.env.example` for `DATABASE_URL`.

### 3. Database setup

```bash
npm run db:generate   # build shared types + generate Prisma client
npm run db:migrate    # apply migrations
npm run db:seed       # seed roles, permissions, campuses, users
```

### 4. Configure environment

```bash
cp apps/api/.env.example apps/api/.env   # then fill in JWT secrets
cp apps/web/.env.example apps/web/.env.local
```

### 5. Run

```bash
npm run dev:api   # NestJS on http://localhost:4000 (Swagger: /api/docs)
npm run dev:web   # Next.js on http://localhost:3000
```

## Demo accounts (from the seed)

| Role            | Email                 | Password      |
|-----------------|-----------------------|---------------|
| Super Admin     | admin@university.edu  | `ChangeMe123!`|
| Institution Admin | institution@university.edu | `ChangeMe123!` |
| Registrar       | registrar@university.edu | `ChangeMe123!` |
| Finance Officer | finance@university.edu  | `ChangeMe123!` |
| HR Officer      | hr@university.edu       | `ChangeMe123!` |
| Lecturer        | lecturer@university.edu | `ChangeMe123!` |
| Student         | student@university.edu  | `ChangeMe123!` |

The seed has no Faculty Dean or Head of Department account. Create one in Admin > Users, then set them as the dean of a faculty or head of a department; they see only that area.

## Tests, lint and e-mail

```bash
npm run test        # jest (API)
npm run typecheck
npm run lint
```

E-mail: set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` and `MAIL_FROM` in `apps/api/.env`. With no `SMTP_HOST`, messages are only written to the API log.

## API surface

All routes live under `/api/v1` except health checks (`/health`). Interactive docs: `http://localhost:4000/api/docs`.

- **Auth** — `register`, `login`, `refresh`, `me`, `logout`, `2fa/{generate,enable,disable}`, `email/verify`, `email/resend`, `password/{forgot,reset}`
- **Users** — list / get / create / update / assign roles *(requires `system.users.manage`)*
- **Roles** — list, `permission-matrix`, create, update, assign permissions
- **Campuses** — CRUD *(requires `system.campuses.manage`)*
- **Audit** — paginated log listing *(requires `system.audit.view`)*
- **Health** — `GET /health`, `GET /health/ready` (DB readiness)

See [docs/API.md](docs/API.md) for a full list.

## Security model

- **RBAC** — roles map to a central permission matrix (`packages/shared/src/permissions.ts`). The global `JwtAuthGuard` verifies the access token, resolves effective permissions from the DB on every protected request (so grants/revokes apply immediately), and enforces `@Roles()` / `@Permissions()` decorators.
- **Passwords** — bcrypt (12 rounds).
- **2FA** — TOTP via `otplib`, QR provisioning, gated login flow.
- **Rate limiting** — global throttler (default 100 req/60 s).
- **Headers** — Helmet + strict CORS + cookie-parser for httpOnly refresh tokens.
- **Audit logging** — immutable `audit_logs` trail on key actions.
- Tokens are never logged; JWT secrets are loaded from environment only.

## DevOps

- `docker-compose.yml` — full stack, runs `migrate deploy` + `seed` on API boot.
- `docker/api.Dockerfile` / `docker/web.Dockerfile` — multi-stage production images.
- `.github/workflows/ci.yml` — CI with a Postgres service container (lint, typecheck, build, test).
- Kubernetes manifests & production hardening belong to [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Roadmap (next modules)

Academic Management → Admission → Student SIS → Attendance → Timetable → Examination → Assignment → Certificate → Finance → HR → Library → Hostel → Transport → Inventory → Communication → Reporting. Each reuses this foundation's RBAC, audit, and module layout.

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — design principles, folders, auth flow, ERD
- [docs/API.md](docs/API.md) — endpoint reference
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) — Docker, Kubernetes, production guidance