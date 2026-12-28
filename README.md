# MICRO360 – 360° Smart Hospital Management System

MICRO360 combines a real-time, scroll-driven **6-Chapter 3D Architectural Hospital Experience** as the public entry ecosystem with a centralized, role-locked **Hospital Management Application** powered by **React 18 + TypeScript + Vite + Three.js / React Three Fiber + GSAP ScrollTrigger + Lenis**, **Node.js + Express + Socket.IO**, and **PostgreSQL + Prisma ORM**.

---

## 1. Quick Start & Commands

1. Configure `backend/.env` and `frontend/.env` from their `.env.example` templates.
2. Push schema and seed the PostgreSQL database (`micro360_smart_hms`):
   ```bash
   npm run db:generate
   npm run db:push
   npm run db:seed
   ```
3. Start Backend (`http://localhost:5055`) and Frontend (`http://localhost:5180`):
   ```bash
   npm run dev:backend
   npm run dev:frontend
   ```
4. Build & Verify Production Bundle + Tests:
   ```bash
   cd frontend && npm run build
   cd ../backend && npm test && node tests/e2e_19_portals.mjs
   ```
5. Chapter Deep-Link Testing Parameter:
   - `http://localhost:5180/?chapter=1` .. `http://localhost:5180/?chapter=6`

---

## 2. 3D Architecture Overview

- **Master Stage (`frontend/src/components/three/HospitalStageCanvas.tsx`)**: Lazy-loaded persistent `<Canvas>` with procedural `<Environment>` lightformers, deep-blue atmospheric depth fog (`#061326`), directional shadow map, progressive architectural reveal lighting, and WebGL ErrorBoundary fallback.
- **Reference-Faithful Architectural Hospital Island (`frontend/src/components/three/Hospital3DBuilding.tsx`)**:
  - Central 5-storey off-white tower with tall vertical atrium curtain-glass slot, animated sliding glass entrance doors & cobalt portico, flush blue-and-white rooftop Medical Cross helipad deck, and flanked 4-storey warm terracotta wings with white belt trim, recessed blue glass windows (`InstancedMesh`), surrounding paved perimeter road loop, manicured green lawns, trees, and ambulances.
  - 7 raycast-interactive hospital zones revealing interior beds, Reception counters, Radiology CT/MRI scanner, OPD/Pharmacy desks, ICU/Operation Theatres, and Admin crown on hover/click with smooth focus transitions.
- **Shared GLSL Shader Library (`frontend/src/three/shaders.ts`)**:
  - `createFresnelGlassMaterial`, `createHolographicOutlineMaterial`, `createDataFlowMaterial`, `createScanRingMaterial`, `createLightBeamMaterial`, and `createMedicalParticleMaterial` (`1,600` desktop / `600` tablet / `220` mobile depth particles).
- **6-Chapter Unified GSAP + Lenis Choreography (`HospitalCameraRig.tsx` + `LandingPage.tsx`)**:
  - Single shared `gsap.ticker` driving Lenis + ScrollTrigger across a `CatmullRomCurve3` camera rig covering all 6 chapters (`01 Hospital Reveal`, `02 Hospital Exploration`, `03 Patient Journey` 13-stage data pathway, `04 Smart Hospital Operations` 8-node hub, `05 Portal Ecosystem` 11 main portals, `06 Enter MICRO360`).
  - Editorial typography powered by **Fraunces**, **Inter**, and **IBM Plex Mono**.
- **Web Audio API Engine (`frontend/src/utils/soundEngine.ts`)**:
  - Zero-asset procedural synthesizer for subtle hospital ambience, heartbeat pulse, UI chimes, and transitions — **strictly OFF by default** until toggled in the HUD.

---

## 3. Performance & Accessibility Optimizations

- **Single Shared WebGL Context**: One persistent lazy-loaded `<Canvas>` across all 6 chapters (`frontend` production chunk split into `HospitalStageCanvas` + `three` bundles).
- **GPU Instancing**: Foliage trees, trunks, and 40 structural perimeter columns rendered via `InstancedMesh` to keep draw calls low.
- **DPR & Half-Res Post-Processing (`PostProcessingEffects.tsx`)**: Device pixel ratio capped at `[1, 1.5]` (`[1, 1.2]` on mobile); `EffectComposer` + subtle `UnrealBloomPass` + optical vignette pass rendered at `0.7x` scale on desktop and automatically disabled on mobile/touch or `prefers-reduced-motion`.
- **Visibility & Disposal**: `frameloop` pauses when `document.hidden` is true; all custom `ShaderMaterial` and procedural `BufferGeometry`/`EffectComposer` targets dispose cleanly on unmount.

---

## 4. Hospital Application Architecture (11 Main / 19 Role Portals)

- **11 Consolidated Entry Portals** (`Super Admin`, `Hospital Admin`, `Patient`, `Reception`, `Doctor`, `Nurse`, `Emergency & IPD`, `Diagnostics`, `Pharmacy`, `Finance & Administration`, `Hospital Operations & Analytics`) connected to **19 RBAC roles** and **38 PostgreSQL Prisma models**.
- **Live PostgreSQL HUD Telemetry**: `/api/v2/public/overview` streams live counts for Departments, Registered Patients, Doctors, Available Beds, and Active Appointments.
- See [docs/DEMO_CREDENTIALS.md](docs/DEMO_CREDENTIALS.md), [docs/API_REFERENCE.md](docs/API_REFERENCE.md), and [docs/PRODUCTION_DEPLOYMENT_AND_API.md](docs/PRODUCTION_DEPLOYMENT_AND_API.md) for all login routes, REST endpoints, and production deployment steps.

---

## 5. Production Architecture & Integrations (Neon, Render, Vercel)

- **Database (Neon PostgreSQL):** Configured with `DATABASE_URL` (pooled) and `DIRECT_URL` (direct) in `database/prisma/schema.prisma` plus non-destructive incremental SQL migrations under `database/prisma/migrations/`.
- **Frontend (Vercel):** Configured in `frontend/vercel.json` (`npm run build` -> `dist`) with React Router fallback rewrites, Axios API client (`frontend/src/services/api.ts`), Firebase Google Sign-In (`frontend/src/services/firebaseClient.ts`), and Razorpay Checkout (`frontend/src/services/razorpayCheckout.ts`).
- **Backend (Render):** Configured in `render.yaml` (`cd backend && npx prisma migrate deploy --schema=../database/prisma/schema.prisma && npm start`), health telemetry at `/health`, Firebase Admin token verification (`firebaseService.js`), Brevo transactional email templates & delivery audit logs (`brevoService.js`), and Razorpay signature/webhook HMAC verification (`razorpayService.js`).
- **Environment Templates:** See root `.env.example`, `backend/.env.example`, and `frontend/.env.example`. Never commit real credentials or private keys.
