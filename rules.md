# BiharMed Admin Console — Engineering & Security Rules

## 1. Strict Access Control
- **Admin-Only Gate**: `admin-app` must NEVER auto-create `ADMIN` accounts on Google Sign-In. Both `authorize()` in `src/lib/auth.ts` and `AdminHomePage` in `src/app/page.tsx` must verify `user.role === "ADMIN"` in PostgreSQL.
- **API Authorization**: Every route under `src/app/api/admin/**` and `src/app/api/owner/**` must call `requireRole(["ADMIN"])` (or `["BUSINESS_OWNER", "ADMIN"]`).

## 2. Auditability & Data Integrity
- **Audit Logging**: Record all listing approvals, suspensions, verification reviews, category/location creations, and review moderations in `AuditLog` via `logAudit()`.
- **Schema Parity**: Keep `admin-app/prisma/schema.prisma` identical to `user-website/prisma/schema.prisma` since both apps share the same PostgreSQL database.
- **Input Sanitization**: Sanitize all admin-entered text fields with `sanitizeText()` before persisting to PostgreSQL.

## 3. Next.js 16 & Vercel Rules
- **Lazy Firebase Admin Import**: Dynamically import `./firebase-admin` inside `authorize()` and include `"firebase-admin"` in `serverExternalPackages` in `next.config.ts`.
- **Separate Deployment**: Deploy `admin-app/` with Vercel **Root Directory** set to `admin-app` and `DATABASE_URL`, `AUTH_SECRET`, `NEXTAUTH_URL`, and `FIREBASE_*` configured.
