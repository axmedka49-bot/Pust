# Deployment

## Local (Docker)

```bash
# Full stack: postgres + redis + api + web
docker compose up --build
```

The API container runs `prisma migrate deploy && prisma db seed && node dist/main.js` on boot, so the schema and demo data are ready automatically. `docker-compose.infra.yml` starts only PostgreSQL + Redis for development.

## Environment variables (API)

| Variable | Required | Default | Notes |
| -------- | -------- | ------- | ----- |
| `DATABASE_URL` | ✅ | — | Postgres DSN (Prisma) |
| `JWT_ACCESS_SECRET` | ✅ | — | ≥ 32 random bytes |
| `JWT_REFRESH_SECRET` | ✅ | — | ≥ 32 random bytes (different from access) |
| `JWT_VERIFY_SECRET` | ✅ | — | for email/reset/2FA tokens |
| `PORT` | | `4000` | HTTP port |
| `CORS_ORIGINS` | | `*` | comma-separated allowed origins |
| `WEB_APP_URL` | | `http://localhost:3000` | base for sign-up/verify/reset links |
| `REDIS_URL` | | `redis://localhost:6379` | reserved workload |
| `THROTTLE_TTL` / `THROTTLE_LIMIT` | | `60` / `100` | rate limiting |

Generate secrets:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

## Kubernetes

Kubernetes manifests are intentionally kept out of the monorepo root and should be committed to an `infra/` or GitOps repo. Recommended resource layout:

- `postgres` (StatefulSet + PVC) and `redis` (StatefulSet), or a managed DB like RDS.
- `api` Deployment (HPA by CPU), `web` Deployment, both behind an ingress.
- `Job` that runs `prisma migrate deploy` + `seed` ahead of scale-out (or as an initContainer with an idempotent flag).
- Secrets from the provider (no secrets committed).

Excerpt (API):

```yaml
apiVersion: apps/v1
kind: Deployment
metadata: { name: erp-api }
spec:
  replicas: 3
  selector: { matchLabels: { app: erp-api } }
  template:
    metadata: { labels: { app: erp-api } }
    spec:
      containers:
        - name: api
          image: registry.example.com/university-erp-api:latest
          ports: [{ containerPort: 4000 }]
          envFrom:
            - secretRef: { name: erp-secrets }
          resources:
            requests: { cpu: 250m, memory: 512Mi }
            limits: { cpu: 1, memory: 1Gi }
          readinessProbe:
            httpGet: { path: /health/ready, port: 4000 }
          livenessProbe:
            httpGet: { path: /health, port: 4000 }
---
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata: { name: erp-api }
spec:
  scaleTargetRef: { apiVersion: apps/v1, kind: Deployment, name: erp-api }
  minReplicas: 2
  maxReplicas: 10
  metrics:
    - type: Resource
      resource: { name: cpu, target: { type: Utilization, averageUtilization: 70 } }
```

## CI/CD

`.github/workflows/ci.yml`:
- `npm ci`
- build shared → generate Prisma client
- lint → typecheck → build workspaces → tests
- runs a Postgres 16 service container for integration coverage.

## Production hardening checklist

- Rotate all JWT secrets; never reuse dev secrets.
- Terminate TLS at the ingress; set secure `SameSite`/`HttpOnly` cookies for refresh tokens.
- Pin the demo seed `SEED_PASSWORD` (or disable seeding in prod images).
- Point `MAIL_TRANSPORT` to a real SMTP/SendGrid adapter in `MailService`.
- Add per-service CI, CPU/memory limits, and shipped to a private registry.
- Enable Postgres backups and point `DATABASE_URL` to the managed instance.