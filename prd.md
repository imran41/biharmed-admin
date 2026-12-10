# BiharMed Admin Console — Product Requirements Document (PRD)

## 1. Product Vision
`admin-app/` is the dedicated **BiharMed Administration Portal** for platform operators. It is separated from `user-website/` for stronger security isolation and independent Vercel deployment.

## 2. Target Persona
- **Platform Administrator (`ADMIN`)**: Manages all healthcare listings, doctors, categories, locations, credential verifications, review moderation, payments, and security audit logs.

## 3. Core Functional Requirements
- **Strict Admin Authentication**: Only users with `role === "ADMIN"` in PostgreSQL can access `/` or any `/api/admin/*` endpoint; supports Email/Password and **Continue with Google** (Firebase).
- **Direct Doctor & Business Creation**:
  - Create Individual Doctors, Clinics, Hospitals, Diagnostic Centres, Pathology Labs, Pharmacies, Physiotherapy Centres, and Veterinary Clinics.
  - Enter **State, City, Locality, PIN Code** manually (auto-creates `Location` if new) and paste a **Google Maps link or coordinates**.
  - Link the listing to a specific **Doctor Login Email** so that doctor can log in on `user-website` and view their 5-minute appointment bookings.
- **Listing & Credential Governance**: Approve, Reject, Suspend, Verify medical credentials, and toggle Featured/Sponsored placements.
- **Dynamic Taxonomy**: Create new healthcare categories and hierarchical locations on demand.
- **Moderation & Observability**: Review verification documents, publish/remove flagged reviews, monitor Razorpay payments, and inspect `AuditLog` records.
