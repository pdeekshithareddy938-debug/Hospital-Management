# Production Deployment Guide — MICRO360

## 1. Visual Reference Boundary
`https://inter-i-ii.vercel.app/` was used strictly for visual inspiration. Never deploy MICRO360 over the reference repository, Vercel project, or database.

## 2. Backend & PostgreSQL Deployment (Render / Docker)
MICRO360 includes both [render.yaml](../../render.yaml) and [backend/Dockerfile](../../backend/Dockerfile).

1. Provision a managed PostgreSQL instance (`micro360_erp`).
2. Deploy the `backend` service from your `feat/phase3-auth` (or promoted production) branch with:
   - **Build Command:** `cd backend && npm ci && npx prisma generate --schema=../database/prisma/schema.prisma`
   - **Start Command:** `cd backend && npx prisma migrate deploy --schema=../database/prisma/schema.prisma && node src/server.js`
   - **Health Check:** `/api/v1/health`
3. Set required Production Environment Variables:
   - `NODE_ENV=production`
   - `PORT=5050`
   - `DATABASE_URL=<managed-postgres-ssl-url>`
   - `JWT_SECRET=<cryptographically-random-secret-at-least-32-chars>`
   - `CLIENT_URL=https://your-frontend.vercel.app`
   - `CORS_ORIGINS=https://your-frontend.vercel.app`
   - `BCRYPT_SALT_ROUNDS=12`

> **Database Safety:** Always use `prisma migrate deploy` in production. Never run `prisma migrate reset` or destructive schema drops.

## 3. Initial Production Administrator Setup
Do not expose local sample staff accounts in production. When bootstrapping an empty production database:
```bash
NODE_ENV=production DEV_SUPER_ADMIN_PASSWORD="<StrongUniquePassword>" node database/prisma/seed.js
```
Immediately sign in at `/super-admin/login`, review/deactivate any unneeded accounts under `/super-admin/users`, and rotate the Super Admin password.

## 4. Frontend Deployment (Vercel)
[frontend/vercel.json](../../frontend/vercel.json) configures Vite SPA rewrites automatically.

1. Create a new Vercel project with **Root Directory** set to `frontend`.
2. Set Environment Variables in Vercel Project Settings:
   - `VITE_API_BASE_URL=https://your-backend-api.onrender.com/api/v1`
   - `VITE_SOCKET_URL=https://your-backend-api.onrender.com`
   - `VITE_APP_NAME=MICRO360`
3. Deploy:
```powershell
cd frontend
npx vercel --prod
```

## 5. HTTPS, Cookies & Proxy Notes
- `backend/src/app.js` enables `app.set('trust proxy', 1)` for accurate rate-limiting behind reverse proxies.
- `authController.js` sets `HttpOnly`, `Secure`, and `SameSite=None` cookies automatically when `NODE_ENV=production` for cross-origin Vercel ↔ Render sessions alongside Bearer JWT tokens.
