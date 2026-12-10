# Graph Report - .  (2026-12-10)

## Corpus Check
- Corpus is ~35,445 words - fits in a single context window. You may not need a graph.

## Summary
- 222 nodes · 414 edges · 12 communities (8 shown, 4 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 1 edges (avg confidence: 0.5)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Community 0
- Community 1
- Community 2
- Community 3
- Community 4
- Community 5
- Community 6
- Community 7
- Community 8
- Community 9
- Community 10
- Community 11

## God Nodes (most connected - your core abstractions)
1. `requireRole()` - 32 edges
2. `logAudit()` - 17 edges
3. `compilerOptions` - 16 edges
4. `sanitizeText()` - 13 edges
5. `cn()` - 10 edges
6. `GET()` - 8 edges
7. `formatDateIST()` - 8 edges
8. `resolveDateRange()` - 8 edges
9. `formatTimestampIST()` - 7 edges
10. `slugify()` - 7 edges

## Surprising Connections (you probably didn't know these)
- `GET()` --calls--> `requireRole()`  [EXTRACTED]
  src/app/api/admin/enquiries/[id]/route.ts → src/lib/auth.ts
- `GET()` --calls--> `requireRole()`  [EXTRACTED]
  src/app/api/owner/businesses/route.ts → src/lib/auth.ts
- `PATCH()` --calls--> `requireRole()`  [EXTRACTED]
  src/app/api/admin/businesses/[id]/route.ts → src/lib/auth.ts
- `POST()` --calls--> `requireRole()`  [EXTRACTED]
  src/app/api/admin/categories/route.ts → src/lib/auth.ts
- `PATCH()` --calls--> `requireRole()`  [EXTRACTED]
  src/app/api/admin/enquiries/[id]/route.ts → src/lib/auth.ts

## Import Cycles
- None detected.

## Communities (12 total, 4 thin omitted)

### Community 0 - "Community 0"
Cohesion: 0.07
Nodes (39): AdminAuditLog, AdminBusiness, AdminDashboardClient(), AdminEnquiry, AdminPayment, AdminReview, AdminVerification, FeatureFlagItem (+31 more)

### Community 1 - "Community 1"
Cohesion: 0.12
Nodes (24): PATCH(), POST(), GET(), PATCH(), POST(), PATCH(), GET(), PATCH() (+16 more)

### Community 2 - "Community 2"
Cohesion: 0.07
Nodes (29): bcryptjs, class-variance-authority, clsx, firebase, firebase-admin, lucide-react, next, next-auth (+21 more)

### Community 3 - "Community 3"
Cohesion: 0.07
Nodes (28): dom, dom.iterable, esnext, **/*.mts, .next/dev/types/**/*.ts, next-env.d.ts, .next/types/**/*.ts, node_modules (+20 more)

### Community 4 - "Community 4"
Cohesion: 0.08
Nodes (24): devDependencies, tailwindcss, @tailwindcss/turbopack, @types/bcryptjs, @types/node, @types/react, @types/react-dom, typescript (+16 more)

### Community 5 - "Community 5"
Cohesion: 0.24
Nodes (16): GET(), GET(), GET(), GET(), GET(), GET(), EnquiriesAppointmentsManager(), buildEnquiryWhere() (+8 more)

### Community 6 - "Community 6"
Cohesion: 0.28
Nodes (5): geistMono, geistSans, metadata, AdminNavbar(), Providers()

### Community 7 - "Community 7"
Cohesion: 0.50
Nodes (3): next-auth, Session, User

## Knowledge Gaps
- **85 isolated node(s):** `nextConfig`, `name`, `version`, `private`, `dev` (+80 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **4 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `requireRole()` connect `Community 5` to `Community 1`?**
  _High betweenness centrality (0.048) - this node is a cross-community bridge._
- **Why does `dependencies` connect `Community 2` to `Community 4`?**
  _High betweenness centrality (0.044) - this node is a cross-community bridge._
- **What connects `nextConfig`, `name`, `version` to the rest of the system?**
  _85 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.0707070707070707 - nodes in this community are weakly interconnected._
- **Should `Community 1` be split into smaller, more focused modules?**
  _Cohesion score 0.12051282051282051 - nodes in this community are weakly interconnected._
- **Should `Community 2` be split into smaller, more focused modules?**
  _Cohesion score 0.06896551724137931 - nodes in this community are weakly interconnected._
- **Should `Community 3` be split into smaller, more focused modules?**
  _Cohesion score 0.06896551724137931 - nodes in this community are weakly interconnected._