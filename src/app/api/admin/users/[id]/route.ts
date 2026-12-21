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

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const authCheck = await requireAdminPermission("ALL");
  if (authCheck.error || !authCheck.session) {
    return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
  }

  const { id } = await params;
  const actorId = authCheck.session.user.id;

  if (id === actorId) {
    return NextResponse.json(
      { error: "You cannot permanently delete your own admin account." },
      { status: 400 }
    );
  }

  const target = await prisma.user.findUnique({
    where: { id },
    select: { id: true, name: true, email: true, role: true },
  });

  if (!target) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  if (target.role === "ADMIN") {
    const adminCount = await prisma.user.count({ where: { role: "ADMIN" } });
    if (adminCount <= 1) {
      return NextResponse.json(
        { error: "Cannot delete the last remaining Admin account." },
        { status: 400 }
      );
    }
  }

  let confirmText = "";
  try {
    const body = await req.json();
    confirmText = String(body?.confirmText || "").trim();
  } catch {
    confirmText = "";
  }

  const expectedPhrase = `delete ${target.name}`.trim();
  if (confirmText !== expectedPhrase) {
    return NextResponse.json(
      { error: `Confirmation mismatch. Please type "${expectedPhrase}" to permanently delete.` },
      { status: 400 }
    );
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.consentRecord.deleteMany({ where: { userId: id } });
      await tx.dataDeletionRequest.deleteMany({ where: { userId: id } });
      await tx.user.delete({ where: { id } });
    });

    await logAudit({
      actorId,
      action: "ADMIN_PERMANENT_DELETE_USER",
      entityType: "USER",
      entityId: id,
      details: {
        deletedName: target.name,
        deletedEmail: target.email,
        deletedRole: target.role,
      },
    });

    return NextResponse.json({ ok: true, message: `Permanently deleted ${target.name}` });
  } catch (err) {
    console.error("Permanent delete user error:", err);
    return NextResponse.json(
      { error: "Failed to permanently delete user" },
      { status: 500 }
    );
  }
}
