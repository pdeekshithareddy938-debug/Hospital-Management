# MICRO360 Smart HMS API v2 Reference

Base URL: `http://localhost:5055/api/v2`

- `GET /health` — PostgreSQL & service health
- `GET /public/overview` — Live departments, specialists & landing counts
- `POST /auth/login` — Role-locked portal login (`identifier`, `password`, optional `portalKey`)
- `POST /auth/register-patient` — Self-registration generating unique MRN
- `GET /auth/me`, `PATCH /auth/profile`, `POST /auth/logout`, `POST /auth/refresh`
- `GET /portals/:portalKey/dashboard` — Live KPI cards, Recharts series & activity for all 19 portals
- `GET/POST /patients`, `GET /patients/:id` (with Patient privacy shield on unreleased labs/imaging)
- `GET /doctors`, `GET/POST /appointments`, `PATCH /appointments/:id`
- `POST /clinical/consultations`, `POST /clinical/nursing`
- `GET /wards-beds`, `PATCH /beds/:id/status`, `GET/POST /admissions`, `POST /admissions/:id/transfer`, `POST /admissions/:id/discharge`
- `GET/POST /emergencies`, `PATCH /emergencies/:id`
- `GET /lab/catalog`, `GET/POST /lab/orders`, `PATCH /lab/orders/:id`
- `GET/POST /radiology/orders`, `PATCH /radiology/orders/:id`
- `GET /pharmacy`, `POST /pharmacy/medicines`, `POST /pharmacy/dispense` (expiry + stock guard + auto-invoice)
- `GET/POST /billing/invoices`, `POST /billing/payments` (sandbox), `POST /billing/refunds`
- `GET /insurance`, `POST /insurance/claims`, `PATCH /insurance/claims/:id`
- `GET /ot`, `POST /ot/surgeries`, `PATCH /ot/surgeries/:id` (conflict guard + WHO checklist gate)
- `GET /inventory`, `POST /inventory/items`, `POST /inventory/purchase-orders`
- `GET /governance`, `POST /governance/departments`, `POST /governance/users`
- `GET /hr`, `POST /hr/entries`, `POST /feedback`
