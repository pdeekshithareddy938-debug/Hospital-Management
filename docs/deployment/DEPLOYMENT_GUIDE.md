# Independent Deployment Guide — MICRO360

## 1. Reference Website Protection
`https://inter-i-ii.vercel.app/` is strictly a visual reference and must remain untouched. Never link MICRO360's Git repository, Vercel project, or database to the reference site.

## 2. Independent Frontend Deployment (Vercel)
```powershell
cd micro360-hospital-management/frontend
npx vercel --prod
```
Set `VITE_API_BASE_URL` and `VITE_SOCKET_URL` in Vercel Project Settings to your independent backend URL.

## 3. Independent Backend & PostgreSQL Deployment
- Deploy `backend/Dockerfile` to Render / Railway / Fly.io with managed PostgreSQL.
- Configure `DATABASE_URL`, `JWT_SECRET`, `CLIENT_URL`, and `NODE_ENV=production`.
- Run `npx prisma migrate deploy --schema=../database/prisma/schema.prisma`.
