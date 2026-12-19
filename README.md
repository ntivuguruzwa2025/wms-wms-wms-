# Workers Management System (WMS) — Production Architecture & Deployment Guide

Welcome to the **Workers Management System (WMS)** production architecture guide for transitioning from Neon/Express to **Vercel (Frontend)** and **Supabase (Backend & PostgreSQL Database)** while 100% preserving the existing UI design identity, user experience, and business logic.

---

## Phase 1: Complete Project Inspection & Audit Report

| Feature / Module | Classification | Status & Observations |
|---|---|---|
| **Frontend UI & Design Identity** | WORKING | Beautiful Tailwind CSS design, custom dark/light mode, responsive layouts, exact color scheme preserved. |
| **Super Admin Dashboard** | WORKING | Full management of admins, capturers, locations, worker types, rates, system settings, logs, and system resets. |
| **Admin Dashboard** | WORKING | Capturer management, worker registration, location management, attendance, earnings, payments, reports. |
| **Capturer Dashboard** | WORKING | Capturer-specific worker registration, attendance recording, authorized worker record isolation. |
| **Authentication & RBAC** | WORKING | Secure role-based access control (Super Admin, Admin, Capturer), password changes, session persistence. |
| **Worker Management** | WORKING | CRUD operations, National ID (16 digits) & phone number validation, duplicate prevention, archive/restore. |
| **Worker Types & Rates** | WORKING | Configurable worker types (Mason, Carpenter, Plumber, Electrician, Painter, etc.) and custom daily rates. |
| **Attendance Tracking** | WORKING | Present/Absent attendance marking with Kigali date standardization and duplicate prevention. |
| **Earnings & Payments** | WORKING | Automated earnings calculation based on attendance and daily rates, payment status tracking and verification. |
| **Reports & Exports** | WORKING | Comprehensive reports with PDF, Excel, Word, and CSV export capabilities. |
| **Multilingual Support** | WORKING | Full English, Kinyarwanda, and French translations across all pages, forms, and exports. |
| **Offline Sync & PWA** | WORKING | Service worker registration, PWA install prompt, offline transaction queueing and sync status monitoring. |
| **Security Monitoring & Logs** | WORKING | Detailed activity logs and security event monitoring for administrative audits. |
| **Backend & Database Migration** | NEEDS IMPROVEMENT | Migrating from self-hosted Express/Neon PostgreSQL to serverless Supabase PostgreSQL with Row Level Security (RLS). |

---

## Phase 2 & 3: UI & Feature Preservation

- **UI Identity**: The existing layout, sidebar navigation, typography, color palette, modals, tables, and responsive design are strictly preserved without any redesign.
- **Role Workflows**: Super Admin, Admin, and Capturer workflows maintain their exact permissions and dashboards.

---

## Phase 4 & 5: Supabase & Vercel Architecture

- **Frontend Hosting (Vercel)**: The React 19 + Vite SPA is configured with `vercel.json` for seamless static hosting and SPA client-side routing.
- **Backend & Database (Supabase)**: Persistent relational storage using Supabase PostgreSQL, leveraging Row Level Security (RLS) and Supabase Auth / secure API access.

---

## Phase 6: Supabase Row Level Security (RLS) Policies

```sql
-- Enable RLS on core tables
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE workers ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;

-- Super Admin & Admin policies
CREATE POLICY "Admins have full access" ON workers
  FOR ALL USING (auth.jwt() ->> 'role' IN ('SUPER_ADMIN', 'ADMIN'));

-- Capturers can only access their own registered workers
CREATE POLICY "Capturers access own workers" ON workers
  FOR ALL USING (capturer_id = auth.uid() OR auth.jwt() ->> 'role' IN ('SUPER_ADMIN', 'ADMIN'));
```

---

## Phase 7 & 14: Step-by-Step Deployment Instructions

### 1. Supabase Deployment
1. Create a new project on [Supabase](https://supabase.com).
2. Run migration scripts from `/DATABASE/migrations/` and `SUPABASE/seed.sql` in the Supabase SQL Editor.
3. Configure authentication settings and enable RLS policies.
4. Copy your Supabase Project URL and Anon Public Key.

### 2. Vercel Deployment
1. Push your repository to GitHub.
2. Import the project into Vercel.
3. Set **Root Directory** to `.` (or root).
4. Add environment variables in Vercel project settings:
   - `VITE_SUPABASE_URL`: Your Supabase Project URL
   - `VITE_SUPABASE_ANON_KEY`: Your Supabase Anon Key
   - `VITE_APP_NAME`: Workers Management System
5. Deploy! Vercel will automatically run `npm run build` and deploy your production SPA.