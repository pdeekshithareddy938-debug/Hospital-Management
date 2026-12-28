# MICRO360 – Production Architecture, API Reference & Deployment Guide

## 1. Protected 3D Experience Manifest
The following existing 3D files and modules remain **visually and functionally preserved**:
- `frontend/src/three/shaders.ts`
- `frontend/src/components/three/Hospital3DBuilding.tsx`
- `frontend/src/components/three/HospitalStageCanvas.tsx`
- `frontend/src/components/three/HospitalCameraRig.tsx`
- `frontend/src/components/three/HospitalHeroScene.tsx`
- `frontend/src/components/three/HospitalHud.tsx`
- `frontend/src/components/three/HospitalLoader.tsx`
- `frontend/src/components/three/EcosystemOverlays3D.tsx`
- `frontend/src/components/three/PostProcessingEffects.tsx`
- `frontend/src/utils/soundEngine.ts`
- `frontend/src/data/hospitalExperienceData.ts`
- `frontend/src/pages/LandingPage.tsx`

## 2. Neon PostgreSQL Setup
1. Create a Neon project and database (e.g., `micro360`).
2. Copy **two** connection strings from Neon Console:
   - `DATABASE_URL`: **Pooled** connection string (`...-pooler...sslmode=require&pgbouncer=true`) for runtime Express & Prisma Client queries.
   - `DIRECT_URL`: **Direct** non-pooled connection string (`...sslmode=require`) for `prisma migrate deploy`.
3. Run safe non-destructive migrations against Neon:
   ```bash
   cd backend
   npx prisma migrate deploy --schema=../database/prisma/schema.prisma
   npx prisma generate --schema=../database/prisma/schema.prisma
   ```
4. Seed initial hospital, floors, departments, sample clinical data, and role accounts (when provisioning a fresh database):
   ```bash
   node ../database/prisma/seed.js
   ```

## 3. Firebase Google Authentication Setup
1. Open Firebase Console -> **Authentication** -> **Sign-in method** -> Enable **Google**.
2. Under **Settings -> Authorized domains**, add `localhost` and your production Vercel domain (`your-app.vercel.app`) without protocols or ports.
3. Add the Web App keys to `frontend/.env` / Vercel (`VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`).
4. Generate a **Firebase Service Account** private key JSON -> set `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, and `FIREBASE_PRIVATE_KEY` (with escaped `\n`) in `backend/.env` / Render. Never expose admin credentials in `frontend/`.
5. Security model: The backend verifies ID tokens via `firebase-admin`, matches or links by `firebaseUid` / `email` without duplicate `Patient` rows, blocks unauthorized cross-portal roles, and prevents public self-signup on staff portals.

## 4. Brevo Transactional Email Setup
1. Verify your sender email/domain in Brevo (`BREVO_SENDER_EMAIL`).
2. Create a Brevo SMTP/REST v3 API key (`BREVO_API_KEY`) and set both variables in `backend/.env` / Render.
3. Triggered automatically on backend events:
   - `PATIENT_WELCOME` (self-registration & Google onboarding)
   - `APPOINTMENT_BOOKED`, `APPOINTMENT_UPDATED`, `APPOINTMENT_CANCELLED`
   - `PASSWORD_RESET`
   - `PAYMENT_RECEIPT`
   - `LAB_RESULT_RELEASED`
   - `PRESCRIPTION_ISSUED`
   - `ADMISSION_CREATED`, `DISCHARGE_SUMMARY`
4. Every send attempt is logged in `EmailNotificationLog` (`SENT`, `FAILED`, or `SKIPPED_NO_CONFIG`) without storing sensitive medical diagnoses in email content or logs.

## 5. Razorpay Checkout & Webhook Setup
1. Set Test Mode keys in Render / `backend/.env`:
   - `RAZORPAY_KEY_ID` (`rzp_test_...`)
   - `RAZORPAY_KEY_SECRET`
   - `RAZORPAY_WEBHOOK_SECRET`
2. In Razorpay Dashboard -> **Webhooks**, register:
   - Endpoint URL: `https://<your-render-service>.onrender.com/api/v2/billing/razorpay/webhook`
   - Event: `payment.captured`
3. Flow: Frontend calls `POST /api/v2/billing/razorpay/order` -> opens Razorpay Checkout -> sends `{ razorpayOrderId, razorpayPaymentId, razorpaySignature }` to `POST /api/v2/billing/razorpay/verify`. Both verify endpoint and webhook validate HMAC-SHA256 signatures via `crypto.timingSafeEqual` and enforce `razorpayPaymentId` database uniqueness for idempotency.

## 6. Render Backend Deployment
1. Connect GitHub repository to Render (`render.yaml` is pre-configured).
2. Set all `sync: false` secrets in Render Environment Variables.
3. Verify `/health` returns `{ success: true, databaseConnected: true, integrations: ... }`.

## 7. Vercel Frontend Deployment
1. Import the GitHub repository in Vercel and set **Root Directory** to `frontend`.
2. `frontend/vercel.json` sets:
   - Build Command: `npm run build` (`tsc && vite build`)
   - Output Directory: `dist`
   - SPA fallback rewrite so direct navigation to `/portal/patient/login`, `/portals`, and `/register-patient` succeeds on page refresh.
3. Set `VITE_API_BASE_URL` (`https://<your-render-app>.onrender.com/api/v2`), `VITE_SOCKET_URL`, and `VITE_FIREBASE_*` in Vercel Environment Variables.

## 8. REST API Reference (`/api/v2` and `/api` alias)
- **Health & Public:** `GET /health`, `GET /api/v2/health`, `GET /api/v2/public/overview`
- **Auth:** `POST /auth/login`, `POST /auth/google`, `POST /auth/register-patient`, `POST /auth/forgot-password`, `POST /auth/reset-password`, `POST /auth/refresh`, `GET /auth/me`, `PATCH /auth/profile`, `POST /auth/logout`
- **Portals & Alerts:** `GET /portals/:portalKey/dashboard`, `GET /notifications`, `PATCH /notifications/:id/read`, `POST /feedback`
- **Clinical & Care:** `GET|POST /patients`, `GET /patients/:id`, `GET /doctors`, `GET|POST /appointments`, `PATCH /appointments/:id`, `POST /clinical/consultations`, `POST /clinical/nursing`, `GET /wards-beds`, `PATCH /beds/:id/status`, `GET|POST /admissions`, `POST /admissions/:id/transfer`, `POST /admissions/:id/discharge`, `GET|POST /emergencies`, `PATCH /emergencies/:id`
- **Diagnostics & Pharmacy:** `GET /lab/catalog`, `GET|POST /lab/orders`, `PATCH /lab/orders/:id`, `GET|POST /radiology/orders`, `PATCH /radiology/orders/:id`, `GET /pharmacy`, `POST /pharmacy/medicines`, `POST /pharmacy/dispense`
- **Billing & Razorpay:** `GET|POST /billing/invoices`, `POST /billing/payments`, `POST /billing/razorpay/order`, `POST /billing/razorpay/verify`, `POST /billing/razorpay/webhook`, `POST /billing/refunds`
- **OT, Insurance, Supply Chain, Governance:** `GET|POST /insurance/claims`, `PATCH /insurance/claims/:id`, `GET /ot`, `POST|PATCH /ot/surgeries`, `GET /inventory`, `POST /inventory/items`, `POST /inventory/purchase-orders`, `GET /governance`, `POST /governance/departments`, `POST /governance/users`, `GET|POST /hr`, `GET /integrations/status`

## 9. Privacy, Security & Backup Notes
- Rate limiting (`1200 req / 15 min`), `helmet`, strict CORS origin checks, bcrypt password hashing, JWT role verification, and non-blocking `AuditLog` entries protect clinical endpoints.
- Passwords, JWT tokens, Razorpay secrets, and Firebase Admin private keys are excluded from logs and client bundles.
- For production Indian healthcare operations (DPDP Act / EHR readiness), enable Neon point-in-time recovery (PITR), enforce TLS everywhere, restrict database access, and schedule legal/compliance audit sign-off before handling live patient PHI.
