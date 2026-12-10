import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole, requireAdminPermission } from "@/lib/auth";
import { logAudit } from "@/lib/security";
import { getPlatformSubscriptionState } from "@/lib/subscriptions";

export async function GET() {
  const authCheck = await requireRole(["ADMIN"]);
  if (authCheck.error) {
    return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
  }

  const [state, totalFreeUsers, activeSubscriptions, subscriptions, transactions] =
    await Promise.all([
      getPlatformSubscriptionState(),
      prisma.business.count({ where: { listingTier: "FREE" } }),
      prisma.subscription.findMany({
        where: { status: "ACTIVE", endDate: { gt: new Date() } },
        include: { plan: true },
      }),
      prisma.subscription.findMany({
        include: {
          business: { select: { name: true } },
          plan: { select: { name: true, priceInr: true, tier: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
      prisma.subscriptionTransaction.findMany({
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
    ]);

  const totalPremiumUsers = activeSubscriptions.filter(
    (s) => s.plan.tier !== "FREE"
  ).length;
  const mrrInr = activeSubscriptions.reduce(
    (sum, s) => sum + (s.plan.priceInr || 0),
    0
  );

  return NextResponse.json({
    config: state.config,
    flags: state.flags,
    plans: state.plans,
    metrics: {
      totalFreeUsers,
      totalPremiumUsers,
      mrrInr,
      razorpayConfigured: Boolean(
        process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET
      ),
    },
    subscriptions,
    transactions,
  });
}

export async function PATCH(req: Request) {
  const authCheck = await requireAdminPermission("MANAGE_SUBSCRIPTIONS");
  if (authCheck.error || !authCheck.session) {
    return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
  }

  const body = await req.json();

  if (body.type === "TOGGLE_FLAG" && body.flagId) {
    const updated = await prisma.featureFlag.update({
      where: { id: String(body.flagId) },
      data: { isEnabled: Boolean(body.isEnabled) },
    });

    await logAudit({
      actorId: authCheck.session.user.id,
      action: "ADMIN_TOGGLE_FEATURE_FLAG",
      entityType: "FEATURE_FLAG",
      entityId: updated.key,
      details: { isEnabled: updated.isEnabled },
    });

    return NextResponse.json({ flag: updated });
  }

  if (body.type === "UPDATE_CONFIG") {
    const updated = await prisma.platformConfig.upsert({
      where: { id: "default" },
      update: {
        ...(body.freePlanEnabled !== undefined
          ? { freePlanEnabled: Boolean(body.freePlanEnabled) }
          : {}),
        ...(body.premiumPlanEnabled !== undefined
          ? { premiumPlanEnabled: Boolean(body.premiumPlanEnabled) }
          : {}),
        ...(body.premiumRegistrationEnabled !== undefined
          ? { premiumRegistrationEnabled: Boolean(body.premiumRegistrationEnabled) }
          : {}),
        ...(body.paymentGatewayEnabled !== undefined
          ? { paymentGatewayEnabled: Boolean(body.paymentGatewayEnabled) }
          : {}),
        ...(body.premiumFeaturesEnabled !== undefined
          ? { premiumFeaturesEnabled: Boolean(body.premiumFeaturesEnabled) }
          : {}),
        ...(body.premiumPriceInr !== undefined
          ? { premiumPriceInr: Math.max(0, Number(body.premiumPriceInr)) }
          : {}),
        ...(body.currency ? { currency: String(body.currency).toUpperCase() } : {}),
      },
      create: {
        id: "default",
      },
    });

    if (body.premiumPriceInr !== undefined) {
      await prisma.subscriptionPlan.updateMany({
        where: { slug: "premium-monthly" },
        data: { priceInr: updated.premiumPriceInr },
      });
    }

    await logAudit({
      actorId: authCheck.session.user.id,
      action: "ADMIN_UPDATE_SUBSCRIPTION_CONFIG",
      entityType: "PLATFORM_CONFIG",
      entityId: "default",
      details: body,
    });

    return NextResponse.json({ config: updated });
  }

  return NextResponse.json({ error: "Invalid update type" }, { status: 400 });
}
