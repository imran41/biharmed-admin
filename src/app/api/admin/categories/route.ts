import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { logAudit, sanitizeText } from "@/lib/security";
import { slugify } from "@/lib/utils";

export async function POST(req: Request) {
  const authCheck = await requireRole(["ADMIN"]);
  if (authCheck.error || !authCheck.session) {
    return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
  }

  const body = await req.json();
  if (!body.name) {
    return NextResponse.json({ error: "Category name is required" }, { status: 400 });
  }

  const name = sanitizeText(body.name);
  const slug = slugify(name);

  const category = await prisma.businessCategory.create({
    data: {
      name,
      slug,
      icon: body.icon || "Stethoscope",
      description: body.description ? sanitizeText(body.description) : null,
      isPopular: Boolean(body.isPopular),
    },
  });

  await logAudit({
    actorId: authCheck.session.user.id,
    action: "ADMIN_CREATE_CATEGORY",
    entityType: "CATEGORY",
    entityId: category.id,
    details: { name },
  });

  return NextResponse.json({ category }, { status: 201 });
}
