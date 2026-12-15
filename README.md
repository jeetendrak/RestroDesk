# RestroDesk — Multi-Restaurant QR Ordering & Management Platform

RestroDesk is a multi-tenant hospitality SaaS built with React, TypeScript, Vite, Tailwind CSS, and Firebase (Authentication + Cloud Firestore) designed to run on the **Firebase Spark free plan** and deploy on **Vercel** from GitHub (`main`).

## Core Capabilities

- **Public Marketing Website**: `/`, `/features`, `/how-it-works`, `/pricing`, `/login`, `/register`
- **Multi-Tenant Onboarding**: Guided 3-step restaurant setup (branding, GST, service charge, UPI payee details, currency, timezone)
- **Customer QR Menu (`/r/:slug/t/:tableCode?token=...`)**:
  - Cryptographic per-table QR token verification
  - Firebase Anonymous Authentication for guest sessions
  - Dietary filters, variants, add-ons, special instructions, persistent cart
  - One-tap **Call a Waiter** requests (`Call waiter`, `Water`, `Bill`, `Cutlery`, `Cleaning`, `Other`)
  - Live order progress tracking (`Placed` → `Accepted` → `Preparing` → `Ready` → `Served`)
  - Dynamic UPI QR + `upi://pay` intent link + UTR reference submission
- **Owner & Staff Consoles**:
  - **Overview**: Real-time KPIs and Recharts analytics
  - **Menu & Categories**: Full CRUD, ordering, variants/add-ons, stock toggle, optional sample menu seeding
  - **Tables & QR Codes**: Add/edit/delete tables, PNG export, printable table tent cards, token regeneration
  - **Kitchen Display (`/kitchen`)**: Real-time ticket queue, prep age timers, category filter, sound chime toggle, full-screen view
  - **Waiter Console (`/waiter`)**: Real-time table call queue and kitchen pass pickup alerts
  - **Billing & UPI Verification**: Split bills, PDF/print invoices, staff UTR verification before counting revenue
  - **Finance & Reports**: Verified revenue totals, tax/service charge breakdown, 7 CSV-exportable reports
  - **Staff & Settings**: Role-based staff invites (`admin`, `manager`, `kitchen`, `waiter`, `cashier`), `Asia/Kolkata` timezone default

---

## Firebase Setup (`hotel-booking-cc0ff`)

1. Open [Firebase Console — hotel-booking-cc0ff](https://console.firebase.google.com/project/hotel-booking-cc0ff/overview).
2. Under **Authentication → Sign-in method**, enable:
   - **Email/Password** (required for restaurant owners and staff)
   - **Anonymous** (required for seamless diner QR ordering without sign-up)
   - **Google** (optional social sign-in)
3. Deploy Firestore Security Rules (`firestore.rules`) and Composite Indexes (`firestore.indexes.json`) via Firebase CLI or AI Studio deploy.

---

## Environment Variables

Copy `.env.example` to `.env.local` for local VS Code development or configure in **Vercel → Project Settings → Environment Variables**:

```env
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=hotel-booking-cc0ff.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=hotel-booking-cc0ff
VITE_FIREBASE_STORAGE_BUCKET=hotel-booking-cc0ff.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
VITE_FIREBASE_DATABASE_ID=
```

---

## Local Development (VS Code)

```bash
npm install
npm run dev       # http://localhost:3000
npm run lint      # TypeScript check
npm run build     # Production dist/ build
npm run preview   # Preview production build
```

---

## GitHub & Vercel Workflow

1. Keep `main` as the single source of truth across Google AI Studio and VS Code.
2. Pull latest `main` before starting edits in either environment, then commit and push back to `main`.
3. Connect the GitHub repository to **Vercel**:
   - Framework Preset: `Vite`
   - Build Command: `npm run build`
   - Output Directory: `dist`
   - `vercel.json` is preconfigured with SPA fallback rewrites (`/(.*) -> /index.html`).
