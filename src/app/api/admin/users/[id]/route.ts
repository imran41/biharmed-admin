import { NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAdminPermission, requireRole } from "@/lib/auth";
import { logAudit } from "@/lib/security";

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const authCheck = await requireRole(["ADMIN"]);
  if (authCheck.error || !authCheck.session) {
    return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
  }

  const { id } = await params;
  const body = await req.json();
  const actorId = authCheck.session.user.id;

  if (id === actorId && (body.isActive === false || (body.role && body.role !== "ADMIN"))) {
    return NextResponse.json(
      { error: "You cannot suspend or demote your own admin account." },
      { status: 400 }
    );
  }

  if (body.role) {
    const superCheck = await requireAdminPermission("ALL");
    if (superCheck.error) {
      return NextResponse.json(
        { error: "Only Super Admins can change user roles." },
        { status: superCheck.status }
      );
    }
    if (!["CUSTOMER", "BUSINESS_OWNER", "ADMIN"].includes(body.role)) {
      return NextResponse.json({ error: "Invalid role" }, { status: 400 });
    }
  }

  const updated = await prisma.user.update({
    where: { id },
    data: {
      ...(body.isActive !== undefined ? { isActive: Boolean(body.isActive) } : {}),
      ...(body.role ? { role: body.role as UserRole } : {}),
    },
    select: { id: true, name: true, email: true, role: true, isActive: true },
  });

  if (body.role === "BUSINESS_OWNER") {
    await prisma.businessOwner.upsert({
      where: { userId: id },
      update: {},
      create: { userId: id },
    });
  } else if (body.role === "ADMIN") {
    await prisma.adminUser.upsert({
      where: { userId: id },
      update: {},
      create: { userId: id, department: "Operations", permissions: ["ALL"] },
    });
  }

  await logAudit({
    actorId,
    action: "ADMIN_UPDATE_USER",
    entityType: "USER",
    entityId: id,
    details: body,
  });

  return NextResponse.json({ user: updated });
}
