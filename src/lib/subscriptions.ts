import { prisma } from "./prisma";
import { BillingCycle, ListingTier } from "@prisma/client";

export const DEFAULT_FEATURE_FLAGS = [
  {
    key: "FEATURED_LISTINGS",
    name: "Featured Listings",
    description: "Highlight premium healthcare businesses in featured slots.",
  },
  {
    key: "PREMIUM_BADGE",
    name: "Premium Badge",
    description: "Display a Premium badge on eligible doctor/clinic profiles.",
  },
  {
    key: "PRIORITY_SEARCH",
    name: "Priority Search Ranking",
    description: "Boost subscribed listings higher in local search results.",
  },
  {
    key: "BUSINESS_GALLERY",
    name: "Business Gallery",
    description: "Allow extended photo galleries on healthcare profiles.",
  },
  {
    key: "ADVANCED_ANALYTICS",
    name: "Advanced Analytics",
    description: "Unlock detailed profile visit, call click, and lead conversion metrics.",
  },
  {
    key: "LEAD_MANAGEMENT",
    name: "Lead Management",
    description: "Unlock advanced enquiry filtering, notes, and CRM export.",
  },
  {
    key: "PROMOTIONAL_OFFERS",
    name: "Promotional Offers",
    description: "Publish promotional health packages and announcements.",
  },
  {
    key: "ENHANCED_PROFILE",
    name: "Enhanced Business Profile",
    description: "Unlock rich FAQs, multiple branches, and extended descriptions.",
  },
] as const;

export type FeatureKey = (typeof DEFAULT_FEATURE_FLAGS)[number]["key"];

export async function ensureSubscriptionDefaults() {
  const config = await prisma.platformConfig.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      freePlanEnabled: true,
      premiumPlanEnabled: false,
      premiumRegistrationEnabled: false,
      paymentGatewayEnabled: false,
      premiumFeaturesEnabled: false,
      premiumPriceInr: 400,
      currency: "INR",
    },
  });

  for (const flag of DEFAULT_FEATURE_FLAGS) {
    await prisma.featureFlag.upsert({
      where: { key: flag.key },
      update: {},
      create: {
        key: flag.key,
        name: flag.name,
        description: flag.description,
        isEnabled: false,
        requiresPremium: true,
      },
    });
  }

  await prisma.subscriptionPlan.upsert({
    where: { slug: "free-basic" },
    update: {},
    create: {
      name: "Free Plan",
      slug: "free-basic",
      tier: ListingTier.FREE,
      billingCycle: BillingCycle.MONTHLY,
      priceInr: 0,
      leadCreditsIncluded: 0,
      maxImages: 5,
      features: [
        "Register & create healthcare listing",
        "Basic business profile (name, address, phone, services)",
        "Standard search visibility",
        "Basic dashboard & 5-min appointments",
      ],
      isActive: true,
    },
  });

  const premiumPlan = await prisma.subscriptionPlan.upsert({
    where: { slug: "premium-monthly" },
    update: { priceInr: config.premiumPriceInr },
    create: {
      name: "Premium Plan",
      slug: "premium-monthly",
      tier: ListingTier.PREMIUM,
      billingCycle: BillingCycle.MONTHLY,
      priceInr: config.premiumPriceInr,
      leadCreditsIncluded: 50,
      maxImages: 20,
      features: [
        "Featured listing in search results",
        "Higher search ranking",
        "Premium business badge",
        "Enhanced business profile & gallery",
        "Lead & enquiry analytics",
        "Promotional offers & announcements",
      ],
      isActive: true,
    },
  });

  for (const flag of DEFAULT_FEATURE_FLAGS) {
    await prisma.featureEntitlement.upsert({
      where: {
        planId_featureKey: {
          planId: premiumPlan.id,
          featureKey: flag.key,
        },
      },
      update: {},
      create: {
        planId: premiumPlan.id,
        featureKey: flag.key,
        isIncluded: true,
      },
    });
  }

  return config;
}

export async function getPlatformSubscriptionState() {
  const config = await ensureSubscriptionDefaults();
  const [flags, plans] = await Promise.all([
    prisma.featureFlag.findMany({ orderBy: { name: "asc" } }),
    prisma.subscriptionPlan.findMany({
      where: { isActive: true, slug: { in: ["free-basic", "premium-monthly"] } },
      include: { entitlements: true },
      orderBy: { priceInr: "asc" },
    }),
  ]);

  const flagsMap: Record<string, boolean> = {};
  for (const f of flags) {
    flagsMap[f.key] = config.premiumPlanEnabled && config.premiumFeaturesEnabled && f.isEnabled;
  }

  return { config, flags, flagsMap, plans };
}

/**
 * Backend entitlement check.
 * When premiumPlanEnabled or premiumFeaturesEnabled is OFF, BiharMed runs as a
 * completely free platform and does not block existing free features.
 */
export async function checkBusinessEntitlement(
  businessId: string,
  featureKey: FeatureKey
): Promise<boolean> {
  const { config, flags } = await getPlatformSubscriptionState();

  if (!config.premiumPlanEnabled || !config.premiumFeaturesEnabled) {
    return true;
  }

  const flag = flags.find((f) => f.key === featureKey);
  if (!flag || !flag.isEnabled) {
    return false;
  }

  const activeSub = await prisma.subscription.findFirst({
    where: {
      businessId,
      status: "ACTIVE",
      endDate: { gt: new Date() },
    },
    include: {
      plan: {
        include: { entitlements: true },
      },
    },
  });

  if (!activeSub) {
    return false;
  }

  return activeSub.plan.entitlements.some(
    (e) => e.featureKey === featureKey && e.isIncluded
  );
}
