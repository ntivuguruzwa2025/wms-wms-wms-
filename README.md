# Workers Management System (WMS)

## Overview
A complete Workers Management System for tracking workers, attendance, payments, and reports with role-based access control (SUPER_ADMIN, ADMIN, CAPTURER).

## Project Structure
```
WMS-PROJECT/
├── DATABASE/           # Database schema and migrations
│   ├── migrations/     # SQL migration files (001_initial.sql through 008_email_verification_tokens.sql)
│   ├── schema.sql      # Complete PostgreSQL schema
│   ├── tables.sql      # Individual table definitions
│   ├── relationships.sql # Foreign key relationships
│   ├── seed.sql        # Seed data
│   └── backups/        # Database backups
├── BACKEND/            # Node.js + Express API
│   ├── config/         # Configuration files
│   ├── controllers/    # Route controllers
│   ├── middleware/     # Express middleware (auth, authorization, rate limiting)
│   ├── routes/         # API routes
│   ├── services/       # Business logic services
│   ├── utils/          # Utility functions
│   ├── tests/          # Test directory
│   ├── tests/*.test.js # Backend test files
│   ├── package.json    # Backend dependencies and scripts
│   ├── package-lock.json
│   ├── server.js       # Main entry point (server/index.js)
│   ├── .env            # Environment variables (never commit)
│   └── .env.example    # Environment variables examples
├── FRONTEND/           # React + Vite frontend
│   ├── public/         # Public assets (manifest, icons, sw.js)
│   │   ├── manifest.json
│   │   ├── manifest-fr.json
│   │   └── manifest-rw.json
│   │   └── icons/      # App icons (192px, 512px, SVG)
│   ├── src/            # Source code
│   │   ├── assets/     # Images, fonts, etc.
│   │   ├── components/ # Reusable UI components
│   │   ├── pages/      # Page components
│   │   ├── layouts/    # Page layouts (DashboardLayout)
│   │   ├── contexts/   # React contexts (AuthContext, WMSContext)
│   │   ├── hooks/      # Custom React hooks (useTranslation)
│   │   ├── services/   # API services
│   │   ├── translations/ # Language files (en.ts, fr.ts, rw.ts)
│   │   ├── utils/      # Utility functions (format, kigaliDate, workerTypes)
│   │   └── main.tsx    # Application entry point
│   ├── package.json    # Frontend dependencies and scripts
│   ├── package-lock.json
│   ├── vite.config.js  # Vite build configuration
│   ├── index.html      # HTML entry point
│   └── .env            # Frontend environment variables (never commit)
├── .gitignore          # Files excluded from GitHub
└── README.md           # This file
```

## Available Scripts

### Backend (BACKEND directory)
- `npm start` - Start production server
- `npm dev` - Start development server
- `npm test` - Run backend test suite (39 tests)
- `npm lint` - Lint code

### Frontend (FRONTEND directory)
- `npm run dev` - Start development server (Vite, port 5173)
- `npm run build` - Build for production (Vite)
- `npm preview` - Preview production build
- `npm clean` - Clean dist directory

## Deployment

### GitHub
- One repository containing the entire WMS-PROJECT
- All source code, configurations, and documentation
- .gitignore excludes .env files, node_modules, and build outputs

### Vercel (Frontend)
- Root Directory: FRONTEND
- Framework: Vite
- Build Command: `npm run build`
- Output Directory: `dist`
- Environment variable: `VITE_API_URL=https://YOUR-RENDER-BACKEND.onrender.com`

### Render (Backend)
- Root Directory: BACKEND
- Build Command: `npm install`
- Start Command: `npm start`
- Environment: Node.js
- Required environment variables:
  - `DATABASE_URL` (Neon PostgreSQL connection string - set privately in Render dashboard)
  - `JWT_SECRET` (secure random string)
  - `FRONTEND_ORIGIN` (your Vercel domain)
  - `PORT` (default: 4000)

### Neon PostgreSQL
- Existing database - do not create or replace
- Connection string configured privately in Render
- Never expose DATABASE_URL in frontend code or public environment variables

## API Endpoints

### Authentication
- `POST /api/auth/login` - Login
- `GET /api/auth/me` - Get current user
- `POST /api/auth/logout` - Logout
- `POST /api/auth/forgot-password` - Password reset request
- `POST /api/auth/reset-password` - Reset password

### Users
- `GET /api/users` - List all users (ADMIN/SUPER_ADMIN)
- `POST /api/users` - Create user (ADMIN/SUPER_ADMIN)
- `PATCH /api/users/:id` - Update user (ADMIN/SUPER_ADMIN or self)

### Workers
- `GET /api/workers` - List workers (CAPTURER sees only own)
- `GET /api/workers/:id` - Get worker detail
- `POST /api/workers` - Register worker
- `PATCH /api/users/:id/location` - Assign location (ADMIN only)

### Attendance
- `POST /api/attendance` - Record attendance (CAPTURER own workers only)
- `GET /api/worker-type-rates` - Get worker type rates

### Payments
- `POST /api/payments` - Generate earnings and payments
- `POST /api/confirm-payment` - Confirm payment (SUPER_ADMIN/ADMIN only)

### Reports
- `GET /api/reports/paid-workers` - Paid workers report
- `GET /api/reports/unpaid-workers` - Unpaid workers report

### Roles & Permissions
- **SUPER_ADMIN**: Full system access, manage users, settings, branding
- **ADMIN**: Manage workers, capturers, attendance, payments, reports (own workers)
- **CAPTURER**: Manage own workers, own attendance, own capturer attendance

## Security
- All passwords hashed with bcrypt
- JWT authentication with session revocation
- Rate limiting on all write endpoints
- CORS configured for production Vercel domain only
- Secure headers (X-Content-Type-Options, X-Frame-Options, CSP, HSTS)
- Input validation on all endpoints
- Role-based access control enforced on backend

## Database
- Neon PostgreSQL
- Full schema with users, locations, workers, attendance, payments, activity_logs, security_events
- Migration system (001_initial through 008)
- UUID extension for unique identifiers

## Roles
- **SUPER_ADMIN**: System-wide functions, manage administrators, settings, application branding
- **ADMIN**: Manage workers, capturers, attendance-related administration and payments; cannot access SUPER_ADMIN functions
- **CAPTURER**: Authorized functions only, own assigned workers only, cannot access another Capturer's private records

## Translations
- English (en)
- Kinyarwanda (rw)
- French (fr)
- All text displayed in user's preferred language

## PWA
- Progressive Web App with manifest and service worker
- Installable on desktop and mobile devices
- Offline functionality with automatic synchronization
- Cache versioning for branding assets

## Support
- Issues and pull requests on GitHub
- Documentation in repository