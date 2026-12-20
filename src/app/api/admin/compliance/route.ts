import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminPermission } from "@/lib/auth";
import { logAudit, maskPhone, sanitizeText } from "@/lib/security";

const ALLOWED_LEGAL_SLUGS = [
  "privacy",
  "terms",
  "medical-disclaimer",
  "refund-policy",
  "grievance-redressal",
] as const;

const DEFAULT_LEGAL_TITLES: Record<string, string> = {
  privacy: "Privacy Policy (DPDP Act 2023 Draft)",
  terms: "Terms of Use",
  "medical-disclaimer": "Medical Disclaimer",
  "refund-policy": "Refund & Cancellation Policy",
  "grievance-redressal": "Grievance Redressal Policy",
};

export async function GET() {
  const authCheck = await requireAdminPermission("ALL");
  if (authCheck.error || !authCheck.session) {
    return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
  }

  const [config, deletionRequests, legalDocs, consentStats] = await Promise.all([
    prisma.platformConfig.findUnique({ where: { id: "global" } }),
    prisma.dataDeletionRequest.findMany({
      orderBy: { createdAt: "desc" },
    }),
    prisma.legalDocument.findMany({
      orderBy: { slug: "asc" },
    }),
    prisma.consentRecord.groupBy({
      by: ["purpose", "status"],
      _count: { _all: true },
    }),
  ]);

  const userIds = Array.from(
    new Set(deletionRequests.map((r) => r.userId).filter((id): id is string => Boolean(id)))
  );
  const users = userIds.length
    ? await prisma.user.findMany({
        where: { id: { in: userIds } },
        select: { id: true, name: true, email: true, phone: true, role: true, isActive: true },
      })
    : [];
  const userMap = new Map(users.map((u) => [u.id, u]));

  const docMap = new Map(legalDocs.map((doc) => [doc.slug, doc]));
  const mergedDocs = ALLOWED_LEGAL_SLUGS.map((slug) => {
    const existing = docMap.get(slug);
    if (existing) {
      return {
        ...existing,
        publishedAt: existing.updatedAt,
      };
    }
    return {
      id: `default-${slug}`,
      slug,
      title: DEFAULT_LEGAL_TITLES[slug] || slug,
      version: "1.0-draft",
      content: `[DRAFT - needs lawyer review]\n\nPlease edit and save the ${DEFAULT_LEGAL_TITLES[slug] || slug} content from this Admin Compliance panel.`,
      isDraft: true,
      publishedAt: new Date(),
      updatedById: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  });

  return NextResponse.json({
    settings: {
      grievanceOfficerName: config?.grievanceOfficerName || "BiharMed Grievance Officer",
      grievanceOfficerEmail: config?.grievanceOfficerEmail || "grievance@biharmed.com",
      grievanceResponseTime: config?.grievanceResponseTime || "Within 72 hours (max 30 days)",
      analyticsEnabled: config?.analyticsEnabled ?? false,
    },
    deletionRequests: deletionRequests.map((req) => {
      const user = req.userId ? userMap.get(req.userId) : undefined;
      return {
        id: req.id,
        userId: req.userId || "",
        reason: req.reason,
        status: req.status,
        expectedBy: req.expectedCompletionAt,
        completedAt: req.status === "DONE" ? req.updatedAt : null,
        adminNotes: req.resolutionNotes,
        processedBy: req.processedByName || req.processedById,
        createdAt: req.createdAt,
        updatedAt: req.updatedAt,
        user: user
          ? {
              id: user.id,
              name: user.name,
              email: user.email,
              phoneMasked: maskPhone(user.phone),
              role: user.role,
              isActive: user.isActive,
            }
          : {
              id: req.userId || "",
              name: req.userEmail,
              email: req.userEmail,
              phoneMasked: "N/A",
              role: "PATIENT",
              isActive: false,
            },
      };
    }),
    legalDocuments: mergedDocs,
    consentStats: consentStats.map((row) => ({
      purpose: row.purpose,
      status: row.status,
      count: row._count._all,
    })),
  });
}

export async function PATCH(request: NextRequest) {
  const authCheck = await requireAdminPermission("ALL");
  if (authCheck.error || !authCheck.session) {
    return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
  }

  try {
    const body = await request.json();
    const action = String(body.action || "");

    if (action === "update_settings") {
      const grievanceOfficerName = sanitizeText(String(body.grievanceOfficerName || "")).slice(0, 120);
      const grievanceOfficerEmail = sanitizeText(String(body.grievanceOfficerEmail || "")).slice(0, 160);
      const grievanceResponseTime = sanitizeText(String(body.grievanceResponseTime || "")).slice(0, 120);
      const analyticsEnabled = Boolean(body.analyticsEnabled);

      const updated = await prisma.platformConfig.upsert({
        where: { id: "global" },
        update: {
          grievanceOfficerName: grievanceOfficerName || "BiharMed Grievance Officer",
          grievanceOfficerEmail: grievanceOfficerEmail || "grievance@biharmed.com",
          grievanceResponseTime: grievanceResponseTime || "Within 72 hours (max 30 days)",
          analyticsEnabled,
        },
        create: {
          id: "global",
          grievanceOfficerName: grievanceOfficerName || "BiharMed Grievance Officer",
          grievanceOfficerEmail: grievanceOfficerEmail || "grievance@biharmed.com",
          grievanceResponseTime: grievanceResponseTime || "Within 72 hours (max 30 days)",
          analyticsEnabled,
        },
      });

      await logAudit({
        actorId: authCheck.session.user.id,
        action: "UPDATE_COMPLIANCE_SETTINGS",
        entityType: "PlatformConfig",
        entityId: "global",
        details: {
          analyticsEnabled: updated.analyticsEnabled,
          grievanceOfficerEmail: updated.grievanceOfficerEmail,
        },
      });

      return NextResponse.json({ ok: true, settings: updated });
    }

    if (action === "upsert_legal_doc") {
      const slug = String(body.slug || "").trim();
      if (!ALLOWED_LEGAL_SLUGS.includes(slug as (typeof ALLOWED_LEGAL_SLUGS)[number])) {
        return NextResponse.json({ error: "Invalid legal document slug" }, { status: 400 });
      }
      const title = sanitizeText(String(body.title || DEFAULT_LEGAL_TITLES[slug] || slug)).slice(0, 200);
      const version = sanitizeText(String(body.version || "1.0-draft")).slice(0, 40);
      const content = String(body.content || "").trim();
      const isDraft = body.isDraft !== false;

      if (!content) {
        return NextResponse.json({ error: "Document content is required" }, { status: 400 });
      }

      const doc = await prisma.legalDocument.upsert({
        where: { slug },
        update: {
          title,
          version,
          content,
          isDraft,
          updatedById: authCheck.session.user.id,
        },
        create: {
          slug,
          title,
          version,
          content,
          isDraft,
          updatedById: authCheck.session.user.id,
        },
      });

      await logAudit({
        actorId: authCheck.session.user.id,
        action: "UPDATE_LEGAL_DOCUMENT",
        entityType: "LegalDocument",
        entityId: doc.id,
        details: { slug: doc.slug, version: doc.version, isDraft: doc.isDraft },
      });

      return NextResponse.json({ ok: true, document: doc });
    }

    if (action === "update_deletion_request") {
      const requestId = String(body.requestId || "").trim();
      const status = String(body.status || "").trim();
      const resolutionNotes = body.adminNotes ? sanitizeText(String(body.adminNotes)).slice(0, 500) : null;

      if (!requestId || !["PENDING", "IN_PROGRESS", "DONE", "REJECTED"].includes(status)) {
        return NextResponse.json({ error: "Invalid requestId or status" }, { status: 400 });
      }

      const existing = await prisma.dataDeletionRequest.findUnique({
        where: { id: requestId },
      });

      if (!existing) {
        return NextResponse.json({ error: "Deletion request not found" }, { status: 404 });
      }

      const actorName = authCheck.session.user.name || authCheck.session.user.email || "Admin";

      if (status === "DONE" && existing.status !== "DONE") {
        const targetUserId = existing.userId;
        const anonymizedSuffix = (targetUserId || existing.id).slice(-6);
        const updatedReq = await prisma.$transaction(async (tx) => {
          if (targetUserId) {
            // Anonymize personal user data while keeping anonymized statistical/appointment counts
            await tx.user.update({
              where: { id: targetUserId },
              data: {
                name: "Deleted User",
                email: `deleted-${targetUserId}@anonymized.biharmed.local`,
                phone: `0000${anonymizedSuffix}`,
                passwordHash: "ANONYMIZED_ACCOUNT",
                isActive: false,
              },
            });

            await tx.enquiry.updateMany({
              where: { userId: targetUserId },
              data: {
                customerName: "Anonymized Patient",
                customerPhone: `0000${anonymizedSuffix}`,
                customerEmail: null,
                message: "[Anonymized per DPDP deletion request]",
              },
            });
          }

          return tx.dataDeletionRequest.update({
            where: { id: requestId },
            data: {
              status: "DONE",
              processedById: authCheck.session.user.id,
              processedByName: actorName,
              resolutionNotes:
                resolutionNotes ||
                existing.resolutionNotes ||
                "Personal data anonymized; anonymized appointment counts retained.",
            },
          });
        });

        await logAudit({
          actorId: authCheck.session.user.id,
          action: "PROCESS_DATA_DELETION",
          entityType: "DataDeletionRequest",
          entityId: requestId,
          details: { targetUserId: existing.userId, status: "DONE" },
        });

        return NextResponse.json({ ok: true, request: updatedReq });
      }

      const updatedReq = await prisma.dataDeletionRequest.update({
        where: { id: requestId },
        data: {
          status,
          processedById: authCheck.session.user.id,
          processedByName: actorName,
          ...(resolutionNotes !== null ? { resolutionNotes } : {}),
        },
      });

      await logAudit({
        actorId: authCheck.session.user.id,
        action: "UPDATE_DELETION_REQUEST_STATUS",
        entityType: "DataDeletionRequest",
        entityId: requestId,
        details: { status },
      });

      return NextResponse.json({ ok: true, request: updatedReq });
    }

    return NextResponse.json({ error: "Unsupported compliance action" }, { status: 400 });
  } catch (err) {
    console.error("Admin compliance PATCH error:", err);
    return NextResponse.json({ error: "Failed to process compliance update" }, { status: 500 });
  }
}
