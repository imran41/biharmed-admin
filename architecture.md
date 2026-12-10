# BiharMed Admin Console — System Architecture

## 1. Overview
`admin-app/` is the standalone **BiharMed Administration Portal** built with **Next.js 16 (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS**, **Prisma ORM**, and **PostgreSQL**. It is deployed as a separate Vercel project (`Root Directory: admin-app`) sharing the same PostgreSQL `DATABASE_URL` as `user-website/`.

## 2. High-Level Layers

| Layer | Technology | Responsibility |
| :--- | :--- | :--- |
| **Admin UI** | Next.js App Router, Tailwind CSS, Lucide Icons | Protected `/` Admin Console (`AdminDashboardClient`) and `/login` |
| **Admin APIs** | `src/app/api/admin/**` & `src/app/api/owner/businesses/**` | Overview KPIs, listing approvals/suspensions, credential verification, doctor/service/branch creation, manual location creation, review moderation |
| **Authentication & RBAC** | Auth.js v5 (`next-auth`), Firebase Auth (`firebase` + `firebase-admin`), `bcryptjs` | Strictly restricted to `role === "ADMIN"` via **Continue with Google** or Email/Password |
| **Security & Audit** | `src/lib/security.ts` | Input sanitization, `AuditLog` tracking on all admin actions |
| **Database** | Prisma Client (`src/lib/prisma.ts`), `prisma/schema.prisma` | Shared 23-model PostgreSQL schema |

## 3. Directory Structure (`admin-app/`)
```text
prisma/
  schema.prisma                 # Shared 23-model Prisma schema
src/
  app/
    page.tsx                    # Protected Admin Console root (enforces ADMIN role)
    login/page.tsx              # Admin Login (Email/Password + Continue with Google)
    api/
      auth/[...nextauth]/       # Auth.js route handler
      admin/overview/           # Stats, listings, verifications, reviews, payments, audit logs
      admin/businesses/[id]/    # Approve, Reject, Suspend, Verify, Feature, Sponsor, Assign Doctor Email
      admin/categories/         # Create categories dynamically
      admin/locations/          # Create hierarchical locations
      admin/moderate/[id]/      # Moderate reviews & verification requests
      owner/businesses/         # Create Doctor/Business listings (with manual State/City/Locality/PIN & Doctor Email)
      owner/businesses/[id]/    # Add Doctor, Service, Branch, Google Maps location, Edit details
  components/
    ui/, admin-navbar.tsx, admin-dashboard-client.tsx, providers.tsx
  lib/
    prisma.ts, auth.ts, firebase-client.ts, firebase-admin.ts, security.ts, utils.ts
```

## 4. Key Admin-to-Doctor Flow
1. Admin creates a Doctor/Business listing in `admin-app` with **Manual State, City, Locality, PIN Code**, **Google Maps Link**, and optional **Doctor Login Email**.
2. Backend creates or links the `BUSINESS_OWNER` user for that email and assigns `business.ownerId` to that doctor (or Admin can reassign later via **Assign Doctor Email**).
3. That specific Doctor signs in on `user-website` (`http://localhost:3000/login`) and sees all 5-minute appointment bookings for their Admin-listed profile.
