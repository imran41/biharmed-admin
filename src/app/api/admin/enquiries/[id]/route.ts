import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { logAudit, sanitizeText } from "@/lib/security";
import { APPOINTMENT_STATUS_LABELS, formatDateIST, formatTimeIST } from "@/lib/admin-enquiries";
import { sendAppointmentStatusEmail } from "@/lib/notifications";
import { generateAlphanumericCode } from "@/lib/utils";
import type { AppointmentStatus, EnquiryStatus } from "@prisma/client";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const authCheck = await requireRole(["ADMIN"]);
  if (authCheck.error) {
    return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
  }

  const { id } = await params;
  const record = await prisma.enquiry.findUnique({
    where: { id },
    include: {
      business: {
        include: {
          category: true,
          location: true,
          doctors: true,
        },
      },
      doctor: true,
      assignedAdmin: { select: { id: true, name: true, email: true } },
      activities: {
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!record) {
    return NextResponse.json({ error: "Record not found" }, { status: 404 });
  }

  if (authCheck.session?.user?.id) {
    await logAudit({
      actorId: authCheck.session.user.id,
      action: "ADMIN_VIEW_PATIENT_CONTACT",
      entityType: "ENQUIRY",
      entityId: id,
      details: { businessId: record.businessId },
    });
  }

  return NextResponse.json({ record });
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const authCheck = await requireRole(["ADMIN"]);
  if (authCheck.error || !authCheck.session) {
    return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
  }

  const { id } = await params;
  const existing = await prisma.enquiry.findUnique({
    where: { id },
    include: {
      business: { select: { name: true } },
      user: { select: { email: true } },
    },
  });
  if (!existing) {
    return NextResponse.json({ error: "Record not found" }, { status: 404 });
  }

  const body = await req.json();
  const actorId = authCheck.session.user.id;
  const actorName = authCheck.session.user.name || authCheck.session.user.email;

  // Guard: do not allow marking appointment COMPLETED before its scheduled date/time unless explicit override
  if (
    body.appointmentStatus === "COMPLETED" &&
    existing.preferredDate &&
    existing.preferredDate > new Date() &&
    !body.forceCompleteOverride
  ) {
    return NextResponse.json(
      {
        error:
          "Cannot mark an appointment Completed before its scheduled date and time without an explicit Admin override.",
        requiresOverride: true,
      },
      { status: 400 }
    );
  }

  // Convert an enquiry into a linked Appointment record
  if (body.convertToAppointment && body.preferredDate) {
    const newAppt = await prisma.$transaction(async (tx) => {
      let shortId = generateAlphanumericCode(5);
      for (let attempt = 0; attempt < 10; attempt++) {
        const clash = await tx.enquiry.findUnique({ where: { id: shortId }, select: { id: true } });
        if (!clash) break;
        shortId = generateAlphanumericCode(5);
      }

      const created = await tx.enquiry.create({
        data: {
          id: shortId,
          businessId: existing.businessId,
          doctorId: existing.doctorId,
          userId: existing.userId,
          assignedAdminId: existing.assignedAdminId || actorId,
          customerName: existing.customerName,
          customerPhone: existing.customerPhone,
          customerEmail: existing.customerEmail,
          enquiryType: "APPOINTMENT",
          interactionType: "FORM",
          source: "ADMIN_CONVERSION",
          message: body.message
            ? sanitizeText(body.message)
            : `Converted from Enquiry ${existing.id}: ${existing.message}`,
          preferredDate: new Date(body.preferredDate),
          status: "NEW",
          appointmentStatus: "CONFIRMED",
          convertedFromEnquiryId: existing.id,
          statusChangedAt: new Date(),
        },
      });

      await tx.enquiry.update({
        where: { id: existing.id },
        data: {
          status: "CONVERTED",
          statusChangedAt: new Date(),
        },
      });

      await tx.recordActivity.create({
        data: {
          enquiryId: existing.id,
          activityType: "ENQUIRY_CONVERTED",
          description: `Converted to Appointment (${created.id}) by ${actorName}`,
          performedById: actorId,
          performedByName: actorName,
        },
      });

      await tx.recordActivity.create({
        data: {
          enquiryId: created.id,
          activityType: "APPOINTMENT_CREATED",
          description: `Appointment created from Enquiry (${existing.id}) by ${actorName}`,
          performedById: actorId,
          performedByName: actorName,
        },
      });

      return created;
    });

    await logAudit({
      actorId,
      action: "ADMIN_CONVERT_ENQUIRY_TO_APPOINTMENT",
      entityType: "ENQUIRY",
      entityId: id,
      details: { appointmentId: newAppt.id },
    });

    return NextResponse.json({ appointment: newAppt });
  }

  const activitiesToCreate: {
    enquiryId: string;
    activityType: string;
    description: string;
    performedById: string;
    performedByName: string;
  }[] = [];

  if (body.status && body.status !== existing.status) {
    activitiesToCreate.push({
      enquiryId: id,
      activityType: body.status === "CLOSED" ? "RECORD_CLOSED" : "ENQUIRY_STATUS_UPDATED",
      description: `Enquiry status changed from ${existing.status} to ${body.status}`,
      performedById: actorId,
      performedByName: actorName,
    });
  }

  if (body.appointmentStatus && body.appointmentStatus !== existing.appointmentStatus) {
    const typeMap: Record<string, string> = {
      CONFIRMED: "APPOINTMENT_CONFIRMED",
      RESCHEDULED: "APPOINTMENT_RESCHEDULED",
      CANCELLED_BY_PATIENT: "APPOINTMENT_CANCELLED",
      CANCELLED_BY_DOCTOR: "APPOINTMENT_CANCELLED",
      COMPLETED: "APPOINTMENT_COMPLETED",
      REJECTED: "APPOINTMENT_REJECTED",
    };
    activitiesToCreate.push({
      enquiryId: id,
      activityType: typeMap[body.appointmentStatus] || "APPOINTMENT_STATUS_UPDATED",
      description: `Appointment status changed to ${body.appointmentStatus}${
        body.forceCompleteOverride ? " (Admin early-completion override)" : ""
      }`,
      performedById: actorId,
      performedByName: actorName,
    });
  }

  if (body.preferredDate) {
    activitiesToCreate.push({
      enquiryId: id,
      activityType: "APPOINTMENT_RESCHEDULED",
      description: `Appointment rescheduled to ${body.preferredDate}`,
      performedById: actorId,
      performedByName: actorName,
    });
  }

  if (body.adminNotes !== undefined && body.adminNotes !== existing.adminNotes) {
    activitiesToCreate.push({
      enquiryId: id,
      activityType: "ADMIN_NOTES_ADDED",
      description: "Internal admin notes updated",
      performedById: actorId,
      performedByName: actorName,
    });
  }

  if (body.assignedAdminId !== undefined && body.assignedAdminId !== existing.assignedAdminId) {
    activitiesToCreate.push({
      enquiryId: id,
      activityType: "ADMIN_ASSIGNED",
      description: body.assignedAdminId
        ? `Assigned to staff ID ${body.assignedAdminId}`
        : "Unassigned staff",
      performedById: actorId,
      performedByName: actorName,
    });
  }

  const updated = await prisma.$transaction(async (tx) => {
    const res = await tx.enquiry.update({
      where: { id },
      data: {
        ...(body.status ? { status: body.status as EnquiryStatus, statusChangedAt: new Date() } : {}),
        ...(body.appointmentStatus
          ? { appointmentStatus: body.appointmentStatus as AppointmentStatus, statusChangedAt: new Date() }
          : {}),
        ...(body.preferredDate ? { preferredDate: new Date(body.preferredDate) } : {}),
        ...(body.adminNotes !== undefined
          ? { adminNotes: body.adminNotes ? sanitizeText(body.adminNotes) : null }
          : {}),
        ...(body.assignedAdminId !== undefined
          ? { assignedAdminId: body.assignedAdminId || null }
          : {}),
      },
    });

    if (activitiesToCreate.length > 0) {
      await tx.recordActivity.createMany({ data: activitiesToCreate });
    }
    return res;
  });

  await logAudit({
    actorId,
    action: "ADMIN_UPDATE_ENQUIRY",
    entityType: "ENQUIRY",
    entityId: id,
    details: {
      status: updated.status,
      appointmentStatus: updated.appointmentStatus,
      override: Boolean(body.forceCompleteOverride),
    },
  });

  // Notify customer by email when appointment status changes (e.g. CONFIRMED, RESCHEDULED, CANCELLED)
  const recipientEmail = existing.customerEmail || existing.user?.email;
  if (
    updated.enquiryType === "APPOINTMENT" &&
    body.appointmentStatus &&
    body.appointmentStatus !== existing.appointmentStatus &&
    recipientEmail
  ) {
    const statusLabel =
      APPOINTMENT_STATUS_LABELS[updated.appointmentStatus || "CONFIRMED"] ||
      String(updated.appointmentStatus);
    const slotFormatted = updated.preferredDate
      ? `${formatDateIST(updated.preferredDate)} at ${formatTimeIST(updated.preferredDate)}`
      : null;

    const emailed = await sendAppointmentStatusEmail({
      toEmail: recipientEmail,
      customerName: existing.customerName,
      businessName: existing.business.name,
      statusLabel,
      slotFormatted,
      bookingId: updated.id,
    });

    if (emailed) {
      await prisma.recordActivity.create({
        data: {
          enquiryId: id,
          activityType: "CUSTOMER_EMAIL_SENT",
          description: `Sent "${statusLabel}" email to ${recipientEmail}`,
          performedById: actorId,
          performedByName: actorName,
        },
      });
    }
  }

  return NextResponse.json({ enquiry: updated });
}
