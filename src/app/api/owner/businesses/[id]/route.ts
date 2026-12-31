import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { sanitizeText } from "@/lib/security";
import { parseGoogleMapsCoords, slugify } from "@/lib/utils";

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const authCheck = await requireRole(["BUSINESS_OWNER", "ADMIN"]);
  if (authCheck.error || !authCheck.session) {
    return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
  }

  const { id } = await params;
  const business = await prisma.business.findUnique({
    where: { id },
    include: { owner: true },
  });

  if (!business) {
    return NextResponse.json({ error: "Business not found" }, { status: 404 });
  }

  if (
    authCheck.session.user.role !== "ADMIN" &&
    business.owner.userId !== authCheck.session.user.id
  ) {
    return NextResponse.json({ error: "Forbidden: You do not own this listing" }, { status: 403 });
  }

  const body = await req.json();

  if (body.action === "ADD_SERVICE") {
    const service = await prisma.businessService.create({
      data: {
        businessId: id,
        name: sanitizeText(body.name),
        description: body.description ? sanitizeText(body.description) : null,
        priceMin: body.priceMin ? Number(body.priceMin) : null,
        priceMax: body.priceMax ? Number(body.priceMax) : null,
      },
    });
    return NextResponse.json({ service }, { status: 201 });
  }

  if (body.action === "ADD_DOCTOR") {
    const doctor = await prisma.doctor.create({
      data: {
        businessId: id,
        name: sanitizeText(body.name),
        specialization: sanitizeText(body.specialization),
        qualification: sanitizeText(body.qualification),
        experienceYears: Number(body.experienceYears || 0),
        registrationNumber: body.registrationNumber ? sanitizeText(body.registrationNumber) : null,
        consultationFee: body.consultationFee ? Number(body.consultationFee) : null,
      },
    });
    return NextResponse.json({ doctor }, { status: 201 });
  }

  if (body.action === "UPDATE_DOCTOR") {
    const doctorId = String(body.doctorId || "");
    if (!doctorId) {
      return NextResponse.json({ error: "doctorId is required" }, { status: 400 });
    }
    const existingDoctor = await prisma.doctor.findFirst({
      where: { id: doctorId, businessId: id },
    });
    if (!existingDoctor) {
      return NextResponse.json({ error: "Doctor not found" }, { status: 404 });
    }
    const parsedExp =
      body.experienceYears !== undefined && body.experienceYears !== ""
        ? Math.max(0, Math.min(80, Math.floor(Number(body.experienceYears) || 0)))
        : existingDoctor.experienceYears;
    const parsedFee =
      body.consultationFee !== undefined
        ? body.consultationFee === "" || body.consultationFee === null
          ? null
          : Math.max(0, Math.floor(Number(body.consultationFee) || 0))
        : existingDoctor.consultationFee;

    const doctor = await prisma.doctor.update({
      where: { id: existingDoctor.id },
      data: {
        name: body.name ? sanitizeText(body.name) : existingDoctor.name,
        specialization: body.specialization
          ? sanitizeText(body.specialization)
          : existingDoctor.specialization,
        qualification: body.qualification
          ? sanitizeText(body.qualification)
          : existingDoctor.qualification,
        experienceYears: parsedExp,
        registrationNumber:
          body.registrationNumber !== undefined
            ? body.registrationNumber
              ? sanitizeText(body.registrationNumber)
              : null
            : existingDoctor.registrationNumber,
        consultationFee: parsedFee,
      },
    });
    return NextResponse.json({ doctor });
  }

  if (body.action === "ADD_BRANCH") {
    const branch = await prisma.businessBranch.create({
      data: {
        businessId: id,
        locationId: body.locationId,
        branchName: sanitizeText(body.branchName),
        phone: sanitizeText(body.phone),
        address: sanitizeText(body.address),
      },
    });
    return NextResponse.json({ branch }, { status: 201 });
  }

  if (body.action === "ADD_IMAGE") {
    const image = await prisma.businessImage.create({
      data: {
        businessId: id,
        url: String(body.url),
        caption: body.caption ? sanitizeText(body.caption) : null,
      },
    });
    return NextResponse.json({ image }, { status: 201 });
  }

  if (body.action === "SUBMIT_VERIFICATION") {
    const vr = await prisma.verificationRequest.create({
      data: {
        businessId: id,
        submittedById: authCheck.session.user.id,
        documentType: sanitizeText(body.documentType),
        documentNumber: sanitizeText(body.documentNumber),
        documentUrl: body.documentUrl || null,
        notes: body.notes ? sanitizeText(body.notes) : null,
      },
    });
    return NextResponse.json({ verificationRequest: vr }, { status: 201 });
  }

  if (body.action === "UPDATE_HOURS" && Array.isArray(body.hours)) {
    for (const h of body.hours) {
      await prisma.businessHour.upsert({
        where: { businessId_dayOfWeek: { businessId: id, dayOfWeek: Number(h.dayOfWeek) } },
        update: {
          openTime: String(h.openTime),
          closeTime: String(h.closeTime),
          shift2OpenTime: h.shift2OpenTime ? String(h.shift2OpenTime) : null,
          shift2CloseTime: h.shift2CloseTime ? String(h.shift2CloseTime) : null,
          isClosed: Boolean(h.isClosed),
        },
        create: {
          businessId: id,
          dayOfWeek: Number(h.dayOfWeek),
          openTime: String(h.openTime),
          closeTime: String(h.closeTime),
          shift2OpenTime: h.shift2OpenTime ? String(h.shift2OpenTime) : null,
          shift2CloseTime: h.shift2CloseTime ? String(h.shift2CloseTime) : null,
          isClosed: Boolean(h.isClosed),
        },
      });
    }
    return NextResponse.json({ updated: true });
  }

  if (body.action === "UPDATE_BLOCKED_DATES" && Array.isArray(body.blockedDates)) {
    const cleanDates = body.blockedDates
      .map(String)
      .filter((d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d));
    const updated = await prisma.business.update({
      where: { id },
      data: { blockedDates: cleanDates },
    });
    return NextResponse.json({ blockedDates: updated.blockedDates });
  }

  if (body.action === "UPDATE_SLOT_DURATION") {
    const mins = Math.round(Number(body.slotDurationMinutes));
    if (!Number.isFinite(mins) || mins < 5 || mins > 120) {
      return NextResponse.json(
        { error: "Slot duration must be between 5 and 120 minutes." },
        { status: 400 }
      );
    }
    const existingSocial =
      business.socialLinks &&
      typeof business.socialLinks === "object" &&
      !Array.isArray(business.socialLinks)
        ? (business.socialLinks as Record<string, unknown>)
        : {};
    await prisma.business.update({
      where: { id },
      data: {
        socialLinks: {
          ...existingSocial,
          slotDurationMinutes: mins,
        },
      },
    });
    return NextResponse.json({ slotDurationMinutes: mins });
  }

  const parsedCoords = parseGoogleMapsCoords(body.googleMapsUrl);
  const nextLat = body.latitude !== undefined ? Number(body.latitude) : parsedCoords?.latitude;
  const nextLng = body.longitude !== undefined ? Number(body.longitude) : parsedCoords?.longitude;

  let resolvedLocationId: string | undefined;
  if (
    body.manualLocation &&
    body.manualLocation.city &&
    body.manualLocation.locality &&
    body.manualLocation.pinCode
  ) {
    const mState = sanitizeText(String(body.manualLocation.state || "Bihar"));
    const mCity = sanitizeText(String(body.manualLocation.city));
    const mDistrict = sanitizeText(String(body.manualLocation.district || mCity));
    const mLocality = sanitizeText(String(body.manualLocation.locality));
    const mPin = sanitizeText(String(body.manualLocation.pinCode));

    const existingLoc = await prisma.location.findFirst({
      where: {
        state: { equals: mState, mode: "insensitive" },
        city: { equals: mCity, mode: "insensitive" },
        locality: { equals: mLocality, mode: "insensitive" },
        pinCode: mPin,
      },
    });

    if (existingLoc) {
      resolvedLocationId = existingLoc.id;
    } else {
      const locSlug = `${slugify(`${mCity}-${mLocality}-${mPin}`)}-${Math.random().toString(36).slice(2, 5)}`;
      const createdLoc = await prisma.location.create({
        data: {
          country: "India",
          state: mState,
          city: mCity,
          area: mDistrict,
          locality: mLocality,
          pinCode: mPin,
          slug: locSlug,
          ...(nextLat !== undefined ? { latitude: nextLat } : {}),
          ...(nextLng !== undefined ? { longitude: nextLng } : {}),
        },
      });
      resolvedLocationId = createdLoc.id;
    }
  }

  // Standard profile fields update
  const updated = await prisma.business.update({
    where: { id },
    data: {
      ...(body.name ? { name: sanitizeText(body.name) } : {}),
      ...(body.logoUrl !== undefined
        ? { logoUrl: body.logoUrl ? sanitizeText(String(body.logoUrl)) : null }
        : {}),
      ...(resolvedLocationId ? { locationId: resolvedLocationId } : {}),
      ...(body.description ? { description: sanitizeText(body.description) } : {}),
      ...(body.addressLine1 ? { addressLine1: sanitizeText(body.addressLine1) } : {}),
      ...(nextLat !== undefined ? { latitude: nextLat } : {}),
      ...(nextLng !== undefined ? { longitude: nextLng } : {}),
      ...(body.phone ? { phone: sanitizeText(body.phone) } : {}),
      ...(body.whatsappNumber !== undefined
        ? { whatsappNumber: body.whatsappNumber ? sanitizeText(body.whatsappNumber) : null }
        : {}),
      ...(body.consultationFeeMin !== undefined
        ? { consultationFeeMin: Number(body.consultationFeeMin) }
        : {}),
      ...(body.consultationFeeMax !== undefined
        ? { consultationFeeMax: Number(body.consultationFeeMax) }
        : {}),
    },
  });

  if (Array.isArray(body.doctors)) {
    for (const doc of body.doctors) {
      const parsedExp = Math.max(0, Math.min(80, Math.floor(Number(doc.experienceYears) || 0)));
      const parsedFee =
        doc.consultationFee !== undefined && doc.consultationFee !== "" && doc.consultationFee !== null
          ? Math.max(0, Math.floor(Number(doc.consultationFee) || 0))
          : null;
      if (doc.id) {
        const existingDoc = await prisma.doctor.findFirst({
          where: { id: String(doc.id), businessId: id },
        });
        if (existingDoc) {
          await prisma.doctor.update({
            where: { id: existingDoc.id },
            data: {
              name: doc.name ? sanitizeText(String(doc.name)) : existingDoc.name,
              specialization: doc.specialization
                ? sanitizeText(String(doc.specialization))
                : existingDoc.specialization,
              qualification: doc.qualification
                ? sanitizeText(String(doc.qualification))
                : existingDoc.qualification,
              experienceYears: parsedExp,
              registrationNumber: doc.registrationNumber
                ? sanitizeText(String(doc.registrationNumber))
                : null,
              photoUrl: doc.photoUrl !== undefined
                ? doc.photoUrl
                  ? sanitizeText(String(doc.photoUrl))
                  : null
                : existingDoc.photoUrl,
              consultationFee: parsedFee,
            },
          });
        }
      } else if (doc.name && doc.specialization && doc.qualification) {
        await prisma.doctor.create({
          data: {
            businessId: id,
            name: sanitizeText(String(doc.name)),
            specialization: sanitizeText(String(doc.specialization)),
            qualification: sanitizeText(String(doc.qualification)),
            experienceYears: parsedExp,
            registrationNumber: doc.registrationNumber
              ? sanitizeText(String(doc.registrationNumber))
              : null,
            photoUrl: doc.photoUrl ? sanitizeText(String(doc.photoUrl)) : null,
            consultationFee: parsedFee,
          },
        });
      }
    }
  }

  return NextResponse.json({ business: updated });
}
