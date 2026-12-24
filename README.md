# MICRO360 – 360 Degree Hospital Management System

**Tagline:** ONE HOSPITAL. EVERY DEPARTMENT. ONE SMART PLATFORM.

Enterprise Hospital ERP & Public Healthcare Platform built with React, Vite, Tailwind CSS, Framer Motion, Recharts, Node.js, Express.js, Socket.IO, PostgreSQL, and Prisma ORM.

## Architecture & Directory Structure

```text
micro360-hospital-management/
├── backend/
│   ├── Dockerfile
│   ├── package.json
│   ├── .env.example
│   ├── tests/                  # Node.js test suite (RBAC, Auth, Finance, Nursing, Pharmacy, Diagnostics, Inventory)
│   └── src/
│       ├── config/             # env.js, database.js, roles.js, socket.js
│       ├── controllers/        # Auth, Admin, Clinical, Nurse, Reception, Billing, Patient, Pharmacy, Lab, Radiology, Inventory, Emergency/OT
│       ├── middleware/         # authMiddleware, roleMiddleware, validateMiddleware, errorMiddleware
│       ├── routes/             # /api/v1 routes modularized by portal & domain
│       ├── services/           # authService, auditService
│       ├── utils/              # ApiError, asyncHandler, jwt, password, logger
│       └── validators/         # Zod validation schemas
├── database/
│   └── prisma/
│       ├── schema.prisma       # Unified multi-branch hospital PostgreSQL schema
│       ├── migrations/         # Incremental Prisma migrations (non-destructive)
│       └── seed.js             # Idempotent local development seed script
├── frontend/
│   ├── vercel.json
│   ├── vite.config.js          # Manual vendor chunk splitting & API proxy
│   ├── .env.example
│   └── src/
│       ├── components/         # Shared UI primitives, PortalLoginView, PortalSwitcher, ProtectedRoute
│       ├── context/            # AuthContext, SocketContext, ThemeContext, ToastContext
│       ├── layouts/            # PublicLayout, ErpLayout
│       ├── modules/            # Portal modules (superadmin/, reception/, nurse/, billing/, patient/, pharmacy/, diagnostics/, inventory/)
│       ├── pages/              # Public hospital pages, 6 portal login pages, UnauthorizedPage
│       ├── services/           # apiClient.js, erpService.js
│       └── utilities/          # portalRegistry, rolePortals, roles, formatters
├── docs/
│   └── deployment/
│       └── DEPLOYMENT_GUIDE.md
└── render.yaml                 # Render backend + managed PostgreSQL deployment blueprint
```

## Six Dedicated Hospital Portals

| Portal | Login Route | Dashboard Route |
| :--- | :--- | :--- |
| **Super Admin Portal** | `/super-admin/login` | `/super-admin/dashboard` |
| **Doctor Portal** | `/doctor/login` | `/doctor/dashboard` |
| **Nurse Portal** | `/nurse/login` | `/nurse/dashboard` |
| **Reception / Front Desk** | `/reception/login` | `/reception/dashboard` |
| **Billing & Finance** | `/billing/login` | `/billing/dashboard` |
| **Patient Portal** | `/patient/login` | `/patient/dashboard` |

Staff specialists (Lab Technician, Radiologist, Pharmacist, Inventory Manager, OT Manager, Ambulance Manager) authenticate securely via `/login` or role-authorized ERP routes under `/erp/portal/...`.

## Installation & Local Development Setup

### Prerequisites
- Node.js >= 20
- PostgreSQL >= 15 running locally on port `5432`

### 1. Configure Environment Variables
```powershell
copy backend\.env.example backend\.env
copy frontend\.env.example frontend\.env
```
Update `backend/.env` with your PostgreSQL `DATABASE_URL` and a unique `JWT_SECRET`.

### 2. Install Dependencies, Apply Migrations & Seed
```powershell
cd backend
npm install
npx prisma generate --schema=../database/prisma/schema.prisma
npx prisma migrate deploy --schema=../database/prisma/schema.prisma
node ../database/prisma/seed.js
```

### 3. Run Development Servers
```powershell
# Terminal 1 — Backend API + Socket.IO (port 5050)
cd backend
npm run dev

# Terminal 2 — Frontend Vite App (port 5175)
cd frontend
npm install
npm run dev -- --host localhost --port 5175
```

### 4. Run Tests & Production Build
```powershell
cd backend && npm test
cd frontend && npm run build
```

## Core API Modules (`/api/v1`)
- `GET /api/v1/health` — Database and service health check
- `POST /api/v1/auth/login`, `/refresh`, `/logout`, `GET /me`, `/forgot-password`, `/reset-password`, `/change-password`
- `/api/v1/admin/*` — Staff, Departments, Wards/Beds, User & Role Matrix, Audit Logs, Hospital Settings
- `/api/v1/patients`, `/appointments`, `/opd`, `/beds`, `/admissions`, `/emergency`
- `/api/v1/operation-theatre/*`, `/api/v1/ambulance/*`, `/api/v1/blood-bank/*`
- `/api/v1/reception/*`, `/api/v1/nurse/*`, `/api/v1/billing/*`, `/api/v1/patient-portal/*`
- `/api/v1/pharmacy/*` — Categories, Medicines, FEFO Batches, Dispensing, Returns, Alerts
- `/api/v1/diagnostics/*` — Lab & Radiology Catalogues, Sample Custody, Validation/Release, Critical Alerts, Reports
- `/api/v1/inventory/*` — Categories, Store Items, Batches, Dept Transfers, PR Approvals, PO, GRN, Supplier Invoices, Assets, 15 Reports

## Production Security Checklist
- Set `NODE_ENV=production` and a unique `JWT_SECRET` (>= 32 characters).
- Do **not** run `database/prisma/seed.js` with default development passwords in production; provision initial Super Admin with `DEV_SUPER_ADMIN_PASSWORD` or admin user provisioning and rotate immediately.
- Configure `CLIENT_URL` and `CORS_ORIGINS` to match your HTTPS frontend domain.
- Never commit `.env` files or database credentials.

See [docs/deployment/DEPLOYMENT_GUIDE.md](docs/deployment/DEPLOYMENT_GUIDE.md) for Vercel + Render + PostgreSQL instructions.
