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
  if (!body.city || !body.locality || !body.pinCode) {
    return NextResponse.json({ error: "District, locality, and PIN code are required" }, { status: 400 });
  }

  const state = "Bihar";
  const slug = slugify(`${body.city}-${body.locality}-${body.pinCode}`);
  const location = await prisma.location.create({
    data: {
      country: sanitizeText(body.country || "India"),
      state,
      city: sanitizeText(body.city),
      area: sanitizeText(body.area || body.city),
      locality: sanitizeText(body.locality),
      pinCode: sanitizeText(body.pinCode),
      slug,
      isPopular: Boolean(body.isPopular),
    },
  });

  await logAudit({
    actorId: authCheck.session.user.id,
    action: "ADMIN_CREATE_LOCATION",
    entityType: "LOCATION",
    entityId: location.id,
    details: { city: location.city, locality: location.locality },
  });

  return NextResponse.json({ location }, { status: 201 });
}
