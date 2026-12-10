# BiharMed Admin Console — Implementation Phases

## Phase 1: Standalone App Extraction
- Extract the Admin Console into `admin-app/` with its own `package.json` (`meddial-admin`, dev port `3001`), `prisma/schema.prisma`, `next.config.ts`, and `tsconfig.json`.
- Configure `prisma generate && next build` and `postinstall` for independent Vercel deployment.

## Phase 2: Admin Authentication & Firebase Integration
- Implement `ADMIN`-only Auth.js v5 configuration (`src/lib/auth.ts`) with `trustHost: true`.
- Integrate Google Firebase Authentication (`firebase-client.ts` & `firebase-admin.ts`) so existing `ADMIN` users can sign in via **Continue with Google**.

## Phase 3: Listing, Doctor & Manual Location Management
- Add **Add Doctor / Business Listing** form with manual **State, City, Locality, PIN Code** creation (`manualLocation`), **Google Maps** link/coordinate parsing, and `autoApprove`.
- Add inline **+ Add Doctor**, **+ Add Service**, **+ Add Branch**, and **Edit Details** actions on every listing card.
- Add **Doctor Login Email** assignment on creation and **Assign Doctor Email** on existing listings so specific doctors can view their booked 5-minute appointments on `user-website`.

## Phase 4: Moderation, Taxonomy & Auditability
- Support approving/rejecting/suspending listings, verifying medical credentials, toggling Featured/Sponsored placements, creating categories & locations, moderating reviews, and viewing Razorpay payments & `AuditLog` entries.

## Phase 5: Brand Palette & Verification
- Apply `#14BEF0`, `#28328C`, `#FFFFFF`, `#F5F7FA`, and `#333333` BiharMed branding.
- Verify `next typegen`, `tsc --noEmit`, and `next build` in `admin-app/`.
