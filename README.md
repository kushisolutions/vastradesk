# CleanPress SaaS (v2 — Full End-to-End Production MVP)

A complete, multi-tenant Dry Cleaning & Laundry SaaS platform tailored for the Indian market.
Built with **NestJS + Prisma + PostgreSQL + pg-boss** (Backend) and **React + TypeScript + Vite + Tailwind CSS + Dexie.js** (Frontend PWA).

## What's Included in v2
1. **Authentication & Strict RBAC**:
   - JWT Auth + `@Roles('SUPER_ADMIN' | 'OWNER' | 'STAFF')` Guards across all backend endpoints.
   - Role-aware Login screen & navigation (Super-Admin, Store Owner, Counter Staff).
   - Built-in **Live API Mode** (connects to NestJS) + **1-Click Demo Mode** on the login screen for instant UI/UX evaluation without Docker.
2. **Super-Admin Portal**:
   - Onboard stores (auto-clones 12-item Indian garment catalog + creates Owner account).
   - Suspend/Activate stores, upgrade plans (`STARTER` / `PRO`), adjust WhatsApp quotas.
   - Live MRR, total orders, WhatsApp utilization bars, and low-activity churn alerts.
3. **Store Owner Portal**:
   - Service & Pricing Catalog (add, edit prices inline, hide/show).
   - **Staff Management**: Create and activate/deactivate Counter Staff (`STAFF`) accounts.
   - **Daily Reports**: Cash vs. UPI reconciliation, orders received vs. delivered, pending dues, and unclaimed garments (>30 days).
   - **Store Settings**: Update Store Name, UPI VPA (`shop@okaxis`), GSTIN, and phone.
4. **Counter Staff (30-Second POS & Orders)**:
   - Visual tap-to-add POS with instant customer mobile lookup, advance/partial payment, and **1-tap stain/damage photo attachment** (Cloudflare R2 presigned URL support).
   - **Offline-First Sync (`Dexie.js`)**: Automatically queues orders in IndexedDB if Wi-Fi drops and syncs with `Idempotency-Key` when reconnected.
   - Lost-bill-proof search by phone/name/Order ID, Rack Location assignment, Partial/Full Cash & UPI collection, and Order Cancellation.
5. **Zero-App Customer B2C Tracker (`/track/:token`)**:
   - Public mobile-first URL with live 4-step progress bar, itemized receipt, stain/damage photos & notes, and dynamic `upi://pay` QR code + GPay/PhonePe/Paytm button.

---

## Quick Start (Full Local Stack)

### 1. Start PostgreSQL
```bash
docker compose up -d
```

### 2. Install Dependencies
```bash
pnpm install
```

### 3. Configure & Run Backend (`apps/api`)
```bash
cp apps/api/.env.example apps/api/.env
pnpm --filter api prisma:migrate
pnpm --filter api prisma:seed
pnpm dev:api
```

### 4. Configure & Run Frontend (`apps/web`)
```bash
cp apps/web/.env.example apps/web/.env
pnpm dev:web
```
Open **http://localhost:5173**.

### Default Seeded Credentials (Password: `admin123`)
- **Super-Admin**: `9999999999`
- **Store Owner (ST01)**: `9876500001`
- **Counter Staff (ST01)**: `9876500002`

#### CloudFare
zoneid:
851d2a697957076cbfcf3c2e510fe794

accountid:
4aad71e1a497713c115342ad55d438ac


## DataBase settings.
## UAT 
- URL - postgresql://postgres.qkutlncrpcvrymvanjbz:[YOUR-DATABASE-PASSWORD]@aws-1-ap-northeast-1.pooler.supabase.com:5432/postgres

host=aws-1-ap-northeast-1.pooler.supabase.com
port=5432
database=postgres
user=postgres.qkutlncrpcvrymvanjbz

export UAT_DB_URL="postgresql://postgres.qkutlncrpcvrymvanjbz:Goodyear@2026!@aws-1-ap-northeast-1.pooler.supabase.com:5432/postgres"

$env:DATABASE_URL="postgresql://postgres.qkutlncrpcvrymvanjbz:Goodyear8885469599@aws-1-ap-northeast-1.pooler.supabase.com:5432/postgres"
pnpm --filter api exec prisma db push
pnpm --filter api prisma:seed

## Meta Access Token: 
EAAgVkUBREGoBTMgYlPQYR3Mo5MwjuZABjsWM1LbHOB0otKQuQms3scwYNpplIgmWZAiR4muQoDRE7TQbmfT3FNA31UEenbmoOZB4iUpsmZAe7jr47qEZCUdb5UFvSslpO8FhMjGyEsMkd8wqSOSlFFRMQ3V88R2lXkZBxfwXnK6Ds05XYNARYmRKI64zyDfAZDZD

curl.exe -X GET "https://graph.facebook.com/v22.0/1559459147249537?metadata=1&access_token=EAAgVkUBREGoBTMgYlPQYR3Mo5MwjuZABjsWM1LbHOB0otKQuQms3scwYNpplIgmWZAiR4muQoDRE7TQbmfT3FNA31UEenbmoOZB4iUpsmZAe7jr47qEZCUdb5UFvSslpO8FhMjGyEsMkd8wqSOSlFFRMQ3V88R2lXkZBxfwXnK6Ds05XYNARYmRKI64zyDfAZDZD"


## PROD: 
postgresql://postgres.tijfczxkqknwhhmcikgs:[YOUR-DATABASE-PASSWORD]@aws-1-ap-south-1.pooler.supabase.com:5432/postgres
host=aws-1-ap-south-1.pooler.supabase.com
port=5432
database=postgres
user=postgres.tijfczxkqknwhhmcikgs
