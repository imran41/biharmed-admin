import { NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { logAudit, sanitizeText } from "@/lib/security";
import { slugify, parseGoogleMapsCoords } from "@/lib/utils";
import { BusinessType } from "@prisma/client";

const createBusinessSchema = z.object({
  name: z.string().min(3).max(150),
  doctorName: z.string().max(150).optional(),
  categoryId: z.string().min(1),
  locationId: z.string().optional(),
  manualLocation: z
    .object({
      state: z.string().min(2).max(100),
      city: z.string().min(2).max(100),
      locality: z.string().min(2).max(100),
      pinCode: z.string().min(4).max(12),
    })
    .optional(),
  businessType: z.enum([
    "DOCTOR",
    "CLINIC",
    "HOSPITAL",
    "DIAGNOSTIC_CENTRE",
    "PATHOLOGY_LAB",
    "PHARMACY",
    "PHYSIOTHERAPY",
    "VETERINARY",
  ]),
  description: z.string().min(20).max(2000),
  phone: z.string().min(10).max(15),
  whatsappNumber: z.string().max(15).optional(),
  email: z.string().email().optional().or(z.literal("")),
  website: z.string().url().optional().or(z.literal("")),
  addressLine1: z.string().min(5).max(200),
  landmark: z.string().max(150).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  googleMapsUrl: z.string().max(500).optional(),
  consultationFeeMin: z.number().int().min(0).optional(),
  consultationFeeMax: z.number().int().min(0).optional(),
  autoApprove: z.boolean().optional(),
  doctorAccountEmail: z.string().email().optional().or(z.literal("")),
  doctorAccountPassword: z.string().min(6).optional().or(z.literal("")),
});

export async function GET() {
  const authCheck = await requireRole(["BUSINESS_OWNER", "ADMIN"]);
  if (authCheck.error || !authCheck.session) {
    return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
  }

  const owner = await prisma.businessOwner.findUnique({
    where: { userId: authCheck.session.user.id },
  });

  if (!owner && authCheck.session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Business owner profile not found" }, { status: 404 });
  }

  const businesses = await prisma.business.findMany({
    where: owner ? { ownerId: owner.id } : {},
    include: {
      category: true,
      location: true,
      hours: { orderBy: { dayOfWeek: "asc" } },
      services: true,
      doctors: true,
      branches: { include: { location: true } },
      images: true,
      leadCredit: true,
      subscriptions: {
        where: { status: "ACTIVE" },
        include: { plan: true },
        take: 1,
      },
      verificationRequests: { orderBy: { createdAt: "desc" }, take: 1 },
    },
    orderBy: { createdAt: "desc" },
  });

  const businessIds = businesses.map((b) => b.id);

  const [enquiries, reviews, plans] = await Promise.all([
    prisma.enquiry.findMany({
      where: { businessId: { in: businessIds } },
      include: { business: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.review.findMany({
      where: { businessId: { in: businessIds } },
      include: {
        business: { select: { name: true } },
        user: { select: { name: true } },
        response: true,
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.subscriptionPlan.findMany({
      where: { isActive: true },
      orderBy: { priceInr: "asc" },
    }),
  ]);

  return NextResponse.json({ businesses, enquiries, reviews, plans });
}

export async function POST(req: Request) {
  const authCheck = await requireRole(["BUSINESS_OWNER", "ADMIN"]);
  if (authCheck.error || !authCheck.session) {
    return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
  }

  try {
    const body = await req.json();
    const parsed = createBusinessSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid listing data" },
        { status: 400 }
      );
    }

    let owner = null;
    if (
      authCheck.session.user.role === "ADMIN" &&
      parsed.data.doctorAccountEmail
    ) {
      const targetEmail = parsed.data.doctorAccountEmail.toLowerCase().trim();
      let targetUser = await prisma.user.findUnique({
        where: { email: targetEmail },
        include: { businessOwner: true },
      });

      if (!targetUser) {
        const rawPassword =
          parsed.data.doctorAccountPassword ||
          crypto.randomBytes(16).toString("hex");
        const passwordHash = await bcrypt.hash(rawPassword, 10);
        targetUser = await prisma.user.create({
          data: {
            name: sanitizeText(parsed.data.name),
            email: targetEmail,
            phone: sanitizeText(parsed.data.phone),
            passwordHash,
            role: "BUSINESS_OWNER",
            emailVerified: new Date(),
            consentAcceptedAt: new Date(),
            businessOwner: {
              create: {
                companyName: sanitizeText(parsed.data.name),
              },
            },
          },
          include: { businessOwner: true },
        });
      } else if (!targetUser.businessOwner) {
        const createdOwner = await prisma.businessOwner.create({
          data: { userId: targetUser.id },
        });
        targetUser.businessOwner = createdOwner;
      }
      owner = targetUser.businessOwner;
    } else {
      owner = await prisma.businessOwner.findUnique({
        where: { userId: authCheck.session.user.id },
      });
      if (!owner) {
        owner = await prisma.businessOwner.create({
          data: { userId: authCheck.session.user.id },
        });
      }
    }

    if (!owner) {
      return NextResponse.json(
        { error: "Could not resolve business owner account" },
        { status: 400 }
      );
    }

    const baseSlug = slugify(parsed.data.name);
    const uniqueSlug = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;
    const parsedCoords = parseGoogleMapsCoords(parsed.data.googleMapsUrl);
    const latitude = parsed.data.latitude ?? parsedCoords?.latitude ?? null;
    const longitude = parsed.data.longitude ?? parsedCoords?.longitude ?? null;

    let resolvedLocationId = parsed.data.locationId;
    if (parsed.data.manualLocation) {
      const mCity = sanitizeText(parsed.data.manualLocation.city);
      const mState = sanitizeText(parsed.data.manualLocation.state);
      const mLocality = sanitizeText(parsed.data.manualLocation.locality);
      const mPin = sanitizeText(parsed.data.manualLocation.pinCode);

      const existingLoc = await prisma.location.findFirst({
        where: {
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
            area: mCity,
            locality: mLocality,
            pinCode: mPin,
            slug: locSlug,
            latitude,
            longitude,
          },
        });
        resolvedLocationId = createdLoc.id;
      }
    }

    if (!resolvedLocationId) {
      return NextResponse.json(
        { error: "Please select a location or enter State, City, Locality, and PIN code." },
        { status: 400 }
      );
    }

    const cat = await prisma.businessCategory.findUnique({
      where: { id: parsed.data.categoryId },
      select: { name: true },
    });

    const now = new Date();
    const isAutoApproved =
      authCheck.session.user.role === "ADMIN" && Boolean(parsed.data.autoApprove);
    const actorName =
      authCheck.session.user.name || authCheck.session.user.email || "Admin";

    const business = await prisma.business.create({
      data: {
        ownerId: owner.id,
        categoryId: parsed.data.categoryId,
        locationId: resolvedLocationId,
        name: sanitizeText(parsed.data.name),
        slug: uniqueSlug,
        businessType: parsed.data.businessType as BusinessType,
        description: sanitizeText(parsed.data.description),
        phone: sanitizeText(parsed.data.phone),
        whatsappNumber: parsed.data.whatsappNumber
          ? sanitizeText(parsed.data.whatsappNumber)
          : null,
        email: parsed.data.email || null,
        website: parsed.data.website || null,
        addressLine1: sanitizeText(parsed.data.addressLine1),
        landmark: parsed.data.landmark ? sanitizeText(parsed.data.landmark) : null,
        latitude,
        longitude,
        consultationFeeMin: parsed.data.consultationFeeMin ?? null,
        consultationFeeMax: parsed.data.consultationFeeMax ?? null,
        registeredAt: now,
        submittedAt: now,
        approvedAt: isAutoApproved ? now : null,
        approvedById: isAutoApproved ? authCheck.session.user.id : null,
        approvedByName: isAutoApproved ? actorName : null,
        status: isAutoApproved ? "APPROVED" : "PENDING",
        isVerified: isAutoApproved,
        ...(parsed.data.doctorName?.trim() || parsed.data.businessType === "DOCTOR"
          ? {
              doctors: {
                create: {
                  name: sanitizeText(parsed.data.doctorName?.trim() || parsed.data.name),
                  specialization: cat?.name || "Specialist",
                  qualification: "MBBS",
                  consultationFee: parsed.data.consultationFeeMin ?? null,
                  isVerified: isAutoApproved,
                },
              },
            }
          : {}),
        hours: {
          create: [0, 1, 2, 3, 4, 5, 6].map((day) => ({
            dayOfWeek: day,
            openTime: "09:00",
            closeTime: "21:00",
            isClosed: day === 0,
          })),
        },
        leadCredit: {
          create: { balance: 5, totalPurchased: 5 },
        },
        activities: {
          create: [
            {
              actionType: "BUSINESS_REGISTERED",
              newStatus: isAutoApproved ? "APPROVED" : "PENDING",
              description: "Business listing registered.",
              actorId: authCheck.session.user.id,
              actorName,
              createdAt: now,
            },
            {
              actionType: "LISTING_SUBMITTED",
              newStatus: isAutoApproved ? "APPROVED" : "PENDING",
              description: "Listing submitted for admin review.",
              actorId: authCheck.session.user.id,
              actorName,
              createdAt: now,
            },
            ...(isAutoApproved
              ? [
                  {
                    actionType: "LISTING_APPROVED",
                    previousStatus: "PENDING",
                    newStatus: "APPROVED",
                    description: `Auto-approved upon creation by ${actorName}.`,
                    actorId: authCheck.session.user.id,
                    actorName,
                    createdAt: now,
                  },
                ]
              : []),
          ],
        },
      },
    });

    await logAudit({
      actorId: authCheck.session.user.id,
      action: "BUSINESS_CREATED",
      entityType: "BUSINESS",
      entityId: business.id,
      details: { name: business.name },
    });

    return NextResponse.json({ business }, { status: 201 });
  } catch (err) {
    console.error("Create business error:", err);
    return NextResponse.json({ error: "Failed to create listing" }, { status: 500 });
  }
}
