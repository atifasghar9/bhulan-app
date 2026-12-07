# Bhulan ERP app

Multi-company ERP for businesses in Pakistan. Web app (works on phones), built with React + Vite, data in Supabase, hosted free on Cloudflare at app.bhulanerp.com.

## Build phases

| Phase | What | Status |
|---|---|---|
| 1 | Company sign-up, users and roles, employees and HR records, CNIC expiry alerts | Built |
| 2 | School management: classes, students, attendance, fees, expenses, exams, report cards | Built |
| 3 | Staff attendance (manual, QR, phone GPS) and leave | Next |
| 4 | Pakistan payroll: PKR, FBR income tax slabs, EOBI, PESSI/SESSI, payslips | |
| 5 | Poultry: broilers (placement to sale, feed, mortality, weights, FCR, batch cost) | |
| 6 | Poultry: layers (flocks, daily eggs, grading, egg sales) | |

## Demo mode

If the Supabase settings below are empty, the app runs in **demo mode**: any email and password signs in, sample data lives only in that browser.

## Run locally

```bash
npm install
cp .env.example .env.local   # optional: fill in Supabase URL + anon key
npm run dev
```

## Database

SQL files in `supabase/migrations/` are run in order in Supabase > SQL Editor (0001, 0002, 0003, ...). Each file is safe to run once.
Every table has `company_id` and Row Level Security, so each company only sees its own data.

Roles: owner, admin, hr, manager, employee (see the top of `0001_foundation.sql`).

## Deploy (Cloudflare Workers Builds)

- Cloudflare Worker `bhulan-app`, production branch `main`: every merge into main publishes app.bhulanerp.com.

- Build command: `npm run build`, deploy command: `npx wrangler deploy` (config in `wrangler.jsonc`, serves `./dist`).
- Build variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (both public values; never put the service_role key here).
- In Supabase > Authentication > URL Configuration, set Site URL to `https://app.bhulanerp.com`.
