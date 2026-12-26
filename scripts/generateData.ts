import fs from "node:fs";
import path from "node:path";
import type {
  Customer,
  CustomerChannel,
  DailyContext,
  HistoricalCampaign,
  Merchant,
  Offer,
  Transaction,
  WeatherCondition,
} from "../shared/types.ts";

// Deterministic Mulberry32 PRNG so synthetic datasets are 100% reproducible
function createRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rng: () => number, items: T[]): T {
  return items[Math.floor(rng() * items.length)];
}

function roundTo(val: number, step = 10): number {
  return Math.round(val / step) * step;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function formatDate(d: Date): string {
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

const rng = createRng(20261226);

const merchants: Merchant[] = [
  {
    id: "m-rest",
    name: "Khyber Hearth Restaurant",
    category: "Restaurant",
    neighborhood: "University Town",
    cogsRatio: 0.42,
    overheadRatio: 0.18,
    minProfitMargin: 0.2,
    maxAllowedDiscount: 0.25,
    avgPrepCostPkr: 95,
    baselineMonthlyRevenuePkr: 540000,
    maxCapacityOrdersPerMonth: 320,
  },
  {
    id: "m-salon",
    name: "Zara Studio Salon",
    category: "Salon",
    neighborhood: "Hayatabad Phase 3",
    cogsRatio: 0.28,
    overheadRatio: 0.24,
    minProfitMargin: 0.28,
    maxAllowedDiscount: 0.25,
    avgPrepCostPkr: 140,
    baselineMonthlyRevenuePkr: 460000,
    maxCapacityOrdersPerMonth: 210,
  },
  {
    id: "m-cloth",
    name: "Frontier Threads Apparel",
    category: "Clothing Store",
    neighborhood: "Saddar Commercial",
    cogsRatio: 0.46,
    overheadRatio: 0.14,
    minProfitMargin: 0.18,
    maxAllowedDiscount: 0.3,
    avgPrepCostPkr: 110,
    baselineMonthlyRevenuePkr: 610000,
    maxCapacityOrdersPerMonth: 240,
  },
];

const firstNames = [
  "Ayesha", "Bilal", "Sana", "Hamza", "Zainab", "Usman", "Hira", "Omar",
  "Fatima", "Saad", "Maryam", "Taimur", "Nadia", "Faisal", "Amna", "Kamran",
  "Rabia", "Arslan", "Maham", "Salman", "Kiran", "Tariq", "Mehwish", "Imran",
  "Sadia", "Daniyal", "Nimra", "Zeeshan", "Areeba", "Adnan", "Lubna", "Farhan",
  "Sumbul", "Waqas", "Amina", "Hassan", "Erum", "Haris", "Palwasha", "Rizwan",
];

const lastNames = [
  "Khan", "Afridi", "Yousafzai", "Khattak", "Shinwari", "Durrani", "Bangash",
  "Orakzai", "Malik", "Qureshi", "Swati", "Niazi", "Wazir", "Mohmand", "Raza",
];

const neighborhoods = [
  "Hayatabad Phase 2",
  "Hayatabad Phase 4",
  "University Town",
  "DHA Peshawar",
  "Saddar",
  "Gulbahar",
  "Warsak Road",
];

const channels: CustomerChannel[] = ["App", "Walk-in", "Referral", "Social"];

// Assign synthetic behavioral archetypes so all 4 segments emerge organically from transactions
type Archetype = "loyal" | "high_value" | "at_risk" | "price_sensitive" | "developing";

const customers: Customer[] = [];
const customerArchetypes = new Map<string, Archetype>();

for (let i = 1; i <= 120; i++) {
  const id = `c-${String(i).padStart(3, "0")}`;
  const first = firstNames[(i - 1) % firstNames.length];
  const last = lastNames[(i * 7 + Math.floor((i - 1) / firstNames.length) * 3) % lastNames.length];
  const signupMonth = 1 + Math.floor(rng() * 8);
  const signupDay = 1 + Math.floor(rng() * 27);
  const prefMerchant =
    i % 3 === 0 ? "m-rest" : i % 3 === 1 ? "m-salon" : "m-cloth";

  let archetype: Archetype;
  if (i <= 26) archetype = "loyal";
  else if (i <= 46) archetype = "high_value";
  else if (i <= 74) archetype = "at_risk";
  else if (i <= 98) archetype = "price_sensitive";
  else archetype = "developing";

  customerArchetypes.set(id, archetype);
  customers.push({
    id,
    name: `${first} ${last}`,
    neighborhood: pick(rng, neighborhoods),
    signupDate: `2026-${pad2(signupMonth)}-${pad2(signupDay)}`,
    preferredMerchantId: prefMerchant,
    channel: pick(rng, channels),
    consentForOffers: rng() > 0.12,
  });
}

const offers: Offer[] = [
  {
    id: "off-rest-wknd-oct",
    merchantId: "m-rest",
    code: "HEARTHWKND20",
    title: "October Family Weekend Bundle",
    discountPercent: 18,
    validDays: "weekend",
    minSpendPkr: 2400,
    startDate: "2026-10-01",
    endDate: "2026-10-31",
    status: "Expired",
    redemptionCap: 150,
  },
  {
    id: "off-rest-wkdy",
    merchantId: "m-rest",
    code: "LUNCH10",
    title: "Weekday Express Lunch",
    discountPercent: 10,
    validDays: "weekday",
    minSpendPkr: 1200,
    startDate: "2026-10-01",
    endDate: "2026-12-31",
    status: "Active",
    redemptionCap: 300,
  },
  {
    id: "off-rest-loyalty",
    merchantId: "m-rest",
    code: "REPEAT12",
    title: "Repeat Guest Thank-You",
    discountPercent: 12,
    validDays: "all",
    minSpendPkr: 1800,
    startDate: "2026-11-01",
    endDate: "2026-12-31",
    status: "Active",
    redemptionCap: 200,
  },
  {
    id: "off-salon-wknd-oct",
    merchantId: "m-salon",
    code: "GLOWWKND18",
    title: "October Weekend Styling Pass",
    discountPercent: 18,
    validDays: "weekend",
    minSpendPkr: 3000,
    startDate: "2026-10-01",
    endDate: "2026-10-31",
    status: "Expired",
    redemptionCap: 120,
  },
  {
    id: "off-salon-midweek",
    merchantId: "m-salon",
    code: "SALONMID12",
    title: "Midweek Care Treatment",
    discountPercent: 12,
    validDays: "weekday",
    minSpendPkr: 2500,
    startDate: "2026-10-01",
    endDate: "2026-12-31",
    status: "Active",
    redemptionCap: 180,
  },
  {
    id: "off-salon-vip",
    merchantId: "m-salon",
    code: "STUDIO10",
    title: "Loyalty Blowout Credit",
    discountPercent: 10,
    validDays: "all",
    minSpendPkr: 2800,
    startDate: "2026-10-15",
    endDate: "2026-12-31",
    status: "Active",
    redemptionCap: 140,
  },
  {
    id: "off-cloth-season",
    merchantId: "m-cloth",
    code: "AUTUMN15",
    title: "Autumn Pret Launch",
    discountPercent: 15,
    validDays: "all",
    minSpendPkr: 4000,
    startDate: "2026-10-01",
    endDate: "2026-11-20",
    status: "Expired",
    redemptionCap: 200,
  },
  {
    id: "off-cloth-member",
    merchantId: "m-cloth",
    code: "THREADS12",
    title: "Winter Capsule Member Offer",
    discountPercent: 12,
    validDays: "weekday",
    minSpendPkr: 3500,
    startDate: "2026-11-15",
    endDate: "2026-12-31",
    status: "Active",
    redemptionCap: 220,
  },
  {
    id: "off-cloth-clear",
    merchantId: "m-cloth",
    code: "FLASH20",
    title: "Weekend Clearance Tier",
    discountPercent: 20,
    validDays: "weekend",
    minSpendPkr: 5000,
    startDate: "2026-12-01",
    endDate: "2026-12-31",
    status: "Active",
    redemptionCap: 100,
  },
];

// Generate Daily Context from 2026-10-01 to 2026-12-25 (86 days)
// Seed a MISLEADING correlation: November has more Light Rain / Haze on weekends,
// BUT even on Clear November weekends, sales drop ~20% due to expired Oct 31 weekend offers!
const dailyContext: DailyContext[] = [];
const weatherByDate = new Map<string, WeatherCondition>();
const startDate = new Date("2026-10-01T00:00:00Z");
const endDate = new Date("2026-12-25T00:00:00Z");

const novWeekendRainDates = new Set(["2026-11-01", "2026-11-14", "2026-11-15", "2026-11-28"]);
const novWeekendClearDates = new Set(["2026-11-07", "2026-11-08", "2026-11-21", "2026-11-22", "2026-11-29"]);

for (let d = new Date(startDate); d <= endDate; d.setUTCDate(d.getUTCDate() + 1)) {
  const iso = formatDate(d);
  const monthKey = iso.slice(0, 7);
  const dow = d.getUTCDay();
  const isWeekend = dow === 0 || dow === 6;

  let weather: WeatherCondition = "Clear";
  let notes = "Normal operating day";

  if (monthKey === "2026-10") {
    weather = isWeekend ? (iso === "2026-10-18" ? "Light Rain" : "Clear") : pick(rng, ["Clear", "Clear", "Cool"]);
    if (isWeekend) notes = "Weekend bundle offers active (HEARTHWKND20, GLOWWKND18)";
  } else if (monthKey === "2026-11") {
    if (novWeekendRainDates.has(iso)) {
      weather = iso === "2026-11-14" ? "Haze" : "Light Rain";
      notes = "Weekend bundle offers expired on Oct 31; wet/hazy weather also recorded";
    } else if (novWeekendClearDates.has(iso)) {
      weather = "Clear";
      notes = "Clear weather weekend, but weekend bundle offers expired on Oct 31";
    } else {
      weather = pick(rng, ["Clear", "Cool", "Cool", "Haze"]);
    }
  } else {
    weather = pick(rng, ["Cool", "Clear", "Cool", "Haze"]);
    if (isWeekend) notes = "Partial December recovery via Clothing winter clearance";
  }

  weatherByDate.set(iso, weather);
  dailyContext.push({
    date: iso,
    monthKey,
    isWeekend,
    weatherCondition: weather,
    notes,
  });
}

const historicalCampaigns: HistoricalCampaign[] = [
  {
    id: "hcamp-oct-wknd",
    name: "October Weekend Family & Glow Bundles",
    merchantIds: ["m-rest", "m-salon"],
    targetSegment: "Loyal",
    offerId: "off-rest-wknd-oct",
    discountPercent: 18,
    budgetPkr: 38000,
    spendPkr: 36400,
    startDate: "2026-10-01",
    endDate: "2026-10-31",
    redemptions: 92,
    attributedRevenuePkr: 248000,
    incrementalRevenuePkr: 146000,
    actualProfitMargin: 0.274,
    status: "Completed",
    summary: "Strong repeat weekend lift at Khyber Hearth and Zara Studio; ended Oct 31 without replacement.",
  },
  {
    id: "hcamp-oct-pret",
    name: "Autumn Pret Launch",
    merchantIds: ["m-cloth"],
    targetSegment: "High-Value",
    offerId: "off-cloth-season",
    discountPercent: 15,
    budgetPkr: 24000,
    spendPkr: 22900,
    startDate: "2026-10-01",
    endDate: "2026-11-20",
    redemptions: 48,
    attributedRevenuePkr: 264000,
    incrementalRevenuePkr: 118000,
    actualProfitMargin: 0.258,
    status: "Completed",
    summary: "High AOV basket uplift in Hayatabad and DHA Peshawar segments.",
  },
  {
    id: "hcamp-dec-flash",
    name: "December Winter Capsule Clearance",
    merchantIds: ["m-cloth"],
    targetSegment: "Price-Sensitive",
    offerId: "off-cloth-clear",
    discountPercent: 20,
    budgetPkr: 20000,
    spendPkr: 18500,
    startDate: "2026-12-01",
    endDate: "2026-12-25",
    redemptions: 34,
    attributedRevenuePkr: 174000,
    incrementalRevenuePkr: 79000,
    actualProfitMargin: 0.214,
    status: "Completed",
    summary: "Effective volume driver on weekends, though tighter margin than 12-15% offers.",
  },
];

// Helpers for building realistic transactions
const merchantMap = new Map(merchants.map((m) => [m.id, m]));
const transactions: Transaction[] = [];
let txCounter = 1;

function baseGrossForMerchant(m: Merchant, archetype: Archetype): number {
  const highMult = archetype === "high_value" ? 1.55 : archetype === "loyal" ? 1.12 : 1.0;
  if (m.id === "m-rest") return roundTo((1900 + rng() * 1700) * highMult, 50);
  if (m.id === "m-salon") return roundTo((2700 + rng() * 2100) * highMult, 50);
  return roundTo((3400 + rng() * 2800) * highMult, 50);
}

function addTx(params: {
  customer: Customer;
  merchantId: string;
  date: string;
  grossAmountPkr: number;
  offer: Offer | null;
  campaignId: string | null;
  discountOverride?: number;
}) {
  const m = merchantMap.get(params.merchantId)!;
  const d = new Date(`${params.date}T00:00:00Z`);
  const dow = d.getUTCDay();
  const isWeekend = dow === 0 || dow === 6;
  const discountPercent = params.discountOverride ?? params.offer?.discountPercent ?? 0;
  const discountAmountPkr = Math.round((params.grossAmountPkr * discountPercent) / 100);
  const netAmountPkr = params.grossAmountPkr - discountAmountPkr;
  const cogsPkr = Math.round(params.grossAmountPkr * m.cogsRatio);
  const overheadPkr = Math.round(params.grossAmountPkr * m.overheadRatio);
  const profitPkr = netAmountPkr - cogsPkr - overheadPkr;

  transactions.push({
    id: `tx-${String(txCounter++).padStart(4, "0")}`,
    customerId: params.customer.id,
    merchantId: m.id,
    date: params.date,
    monthKey: params.date.slice(0, 7),
    dayOfWeek: dow,
    isWeekend,
    grossAmountPkr: params.grossAmountPkr,
    discountPercent,
    discountAmountPkr,
    netAmountPkr,
    cogsPkr,
    overheadPkr,
    profitPkr,
    offerId: params.offer?.id ?? null,
    campaignId: params.campaignId,
    channel: params.customer.channel,
    weatherCondition: weatherByDate.get(params.date) ?? "Clear",
  });
}

// Separate dates by month and weekend/weekday
const octWeekends = dailyContext.filter((d) => d.monthKey === "2026-10" && d.isWeekend).map((d) => d.date);
const octWeekdays = dailyContext.filter((d) => d.monthKey === "2026-10" && !d.isWeekend).map((d) => d.date);
const novWeekends = dailyContext.filter((d) => d.monthKey === "2026-11" && d.isWeekend).map((d) => d.date);
const novWeekdays = dailyContext.filter((d) => d.monthKey === "2026-11" && !d.isWeekend).map((d) => d.date);
const decWeekends = dailyContext.filter((d) => d.monthKey === "2026-12" && d.isWeekend).map((d) => d.date);
const decWeekdays = dailyContext.filter((d) => d.monthKey === "2026-12" && !d.isWeekend).map((d) => d.date);

const offerById = new Map(offers.map((o) => [o.id, o]));

// 1. Seed consistent WEEKDAY baseline across Oct, Nov, Dec (~108 in Oct, ~110 in Nov, ~96 in Dec)
function seedWeekdayBatch(dates: string[], count: number) {
  for (let i = 0; i < count; i++) {
    const cust = pick(rng, customers);
    const arch = customerArchetypes.get(cust.id)!;
    // At-risk customers stop buying after 2026-11-18 so recency >= 37 days by 2026-12-25
    let date = pick(rng, dates);
    if (arch === "at_risk" && date > "2026-11-18") {
      continue;
    }
    const merchantId = rng() < 0.72 ? cust.preferredMerchantId : pick(rng, merchants).id;
    let offer: Offer | null = null;
    let campaignId: string | null = null;

    if (arch === "price_sensitive" && rng() < 0.85) {
      offer =
        merchantId === "m-rest"
          ? offerById.get("off-rest-wkdy")!
          : merchantId === "m-salon"
          ? offerById.get("off-salon-midweek")!
          : date >= "2026-11-15"
          ? offerById.get("off-cloth-member")!
          : offerById.get("off-cloth-season")!;
      if (offer.id === "off-cloth-season") campaignId = "hcamp-oct-pret";
    } else if (arch === "loyal" && rng() < 0.25) {
      offer =
        merchantId === "m-rest"
          ? offerById.get("off-rest-wkdy")!
          : merchantId === "m-salon"
          ? offerById.get("off-salon-midweek")!
          : null;
    }

    addTx({
      customer: cust,
      merchantId,
      date,
      grossAmountPkr: baseGrossForMerchant(merchantMap.get(merchantId)!, arch),
      offer,
      campaignId,
    });
  }
}

// Keep weekday totals intentionally flat/slightly growing from Oct to Nov
seedWeekdayBatch(octWeekdays, 128);
seedWeekdayBatch(novWeekdays, 134);
seedWeekdayBatch(decWeekdays, 118);

// 2. Seed WEEKEND transactions with EXACT controlled diagnosis signal:
// October (9 weekend days): Strong repeat & bundle activity (~118 tx total, ~13.1 tx/weekend-day)
// November (9 weekend days): ~20% LOWER total sales (~92 tx total, ~10.2 tx/weekend-day)
//   - Drops happen evenly across BOTH Clear AND Rain/Haze weekends (proving weather is misleading!)
//   - Drops concentrated in Khyber Hearth Restaurant & Zara Studio Salon after Oct 31 bundle expiry!
//   - Clothing Store holds steady!

function seedControlledWeekendTx(
  date: string,
  count: number,
  month: "oct" | "nov" | "dec"
) {
  for (let i = 0; i < count; i++) {
    let pool = customers;
    if (month === "dec") {
      // Keep at-risk inactive through Dec
      pool = customers.filter((c) => customerArchetypes.get(c.id) !== "at_risk");
    }
    const cust = pick(rng, pool);
    const arch = customerArchetypes.get(cust.id)!;

    // Pick merchant according to real causal pattern
    let merchantId: string;
    const roll = rng();
    if (month === "oct") {
      merchantId = roll < 0.39 ? "m-rest" : roll < 0.72 ? "m-salon" : "m-cloth";
    } else if (month === "nov") {
      // Rest and Salon dropped after Oct 31 weekend offers expired; Clothing steady
      merchantId = roll < 0.31 ? "m-rest" : roll < 0.56 ? "m-salon" : "m-cloth";
    } else {
      merchantId = roll < 0.33 ? "m-rest" : roll < 0.62 ? "m-salon" : "m-cloth";
    }

    let offer: Offer | null = null;
    let campaignId: string | null = null;

    if (month === "oct") {
      if (merchantId === "m-rest" && rng() < 0.74) {
        offer = offerById.get("off-rest-wknd-oct")!;
        campaignId = "hcamp-oct-wknd";
      } else if (merchantId === "m-salon" && rng() < 0.70) {
        offer = offerById.get("off-salon-wknd-oct")!;
        campaignId = "hcamp-oct-wknd";
      } else if (merchantId === "m-cloth" && rng() < 0.45) {
        offer = offerById.get("off-cloth-season")!;
        campaignId = "hcamp-oct-pret";
      }
    } else if (month === "nov") {
      // Weekend bundle offers expired on Oct 31 — almost zero weekend discounts at Rest/Salon
      if (merchantId === "m-cloth" && date <= "2026-11-20" && rng() < 0.42) {
        offer = offerById.get("off-cloth-season")!;
        campaignId = "hcamp-oct-pret";
      } else if (arch === "price_sensitive" && merchantId === "m-rest" && rng() < 0.25) {
        offer = offerById.get("off-rest-loyalty")!;
      }
    } else {
      if (merchantId === "m-cloth" && rng() < 0.55) {
        offer = offerById.get("off-cloth-clear")!;
        campaignId = "hcamp-dec-flash";
      } else if (merchantId === "m-rest" && arch === "loyal" && rng() < 0.30) {
        offer = offerById.get("off-rest-loyalty")!;
      }
    }

    // Use consistent merchant AOV so drop is driven by order frequency/expired offers, not AOV collapse
    const gross =
      month === "oct"
        ? baseGrossForMerchant(merchantMap.get(merchantId)!, arch)
        : baseGrossForMerchant(merchantMap.get(merchantId)!, arch);

    addTx({
      customer: cust,
      merchantId,
      date,
      grossAmountPkr: gross,
      offer,
      campaignId,
    });
  }
}

// October weekends: ~13-14 transactions per weekend day (total ~120)
for (const d of octWeekends) {
  seedControlledWeekendTx(d, d === "2026-10-18" ? 13 : 14, "oct");
}

// November weekends: 11 transactions per weekend day regardless of Clear vs Light Rain/Haze!
// This produces ~20% lower weekend revenue in Nov vs Oct AND ensures Clear Nov weekends ALSO drop ~20%!
for (const d of novWeekends) {
  seedControlledWeekendTx(d, 11, "nov");
}

// December weekends (7 weekend days up to Dec 25): partial recovery (~12/day)
for (const d of decWeekends) {
  seedControlledWeekendTx(d, 12, "dec");
}

// 3. Ensure every customer archetype behaves crisply for clean deterministic segmentation
for (const cust of customers) {
  const arch = customerArchetypes.get(cust.id)!;
  const custTxs = transactions.filter((t) => t.customerId === cust.id);

  if (arch === "loyal") {
    // Ensure >= 5 orders and recent order within last 14 days
    if (!custTxs.some((t) => t.date >= "2026-12-12")) {
      addTx({
        customer: cust,
        merchantId: cust.preferredMerchantId,
        date: pick(rng, decWeekdays.slice(-7)),
        grossAmountPkr: baseGrossForMerchant(merchantMap.get(cust.preferredMerchantId)!, arch),
        offer: null,
        campaignId: null,
      });
    }
    while (transactions.filter((t) => t.customerId === cust.id).length < 5) {
      addTx({
        customer: cust,
        merchantId: cust.preferredMerchantId,
        date: pick(rng, [...octWeekdays, ...novWeekdays.slice(0, 12)]),
        grossAmountPkr: baseGrossForMerchant(merchantMap.get(cust.preferredMerchantId)!, arch),
        offer: null,
        campaignId: null,
      });
    }
  } else if (arch === "high_value") {
    // Ensure strong spend (>= 24,000 PKR total) and recent purchase
    const latest = custTxs.reduce((max, t) => (t.date > max ? t.date : max), "");
    if (latest < "2026-12-01") {
      addTx({
        customer: cust,
        merchantId: cust.preferredMerchantId,
        date: pick(rng, decWeekdays.slice(-10)),
        grossAmountPkr: roundTo(6500 + rng() * 3500, 100),
        offer: null,
        campaignId: null,
      });
    }
    let currentSpend = transactions
      .filter((t) => t.customerId === cust.id)
      .reduce((s, t) => s + t.netAmountPkr, 0);
    while (currentSpend < 26000) {
      const gross = roundTo(6200 + rng() * 2800, 100);
      addTx({
        customer: cust,
        merchantId: cust.preferredMerchantId,
        date: pick(rng, [...octWeekdays, ...novWeekdays]),
        grossAmountPkr: gross,
        offer: null,
        campaignId: null,
      });
      currentSpend += gross;
    }
  } else if (arch === "at_risk") {
    // Ensure at least 2 historical orders before Nov 19, and ZERO orders after Nov 18
    for (let i = transactions.length - 1; i >= 0; i--) {
      if (transactions[i].customerId === cust.id && transactions[i].date > "2026-11-18") {
        transactions.splice(i, 1);
      }
    }
    while (transactions.filter((t) => t.customerId === cust.id).length < 2) {
      addTx({
        customer: cust,
        merchantId: cust.preferredMerchantId,
        date: pick(rng, octWeekends),
        grossAmountPkr: baseGrossForMerchant(merchantMap.get(cust.preferredMerchantId)!, arch),
        offer:
          cust.preferredMerchantId === "m-rest"
            ? offerById.get("off-rest-wknd-oct")!
            : cust.preferredMerchantId === "m-salon"
            ? offerById.get("off-salon-wknd-oct")!
            : offerById.get("off-cloth-season")!,
        campaignId:
          cust.preferredMerchantId === "m-cloth" ? "hcamp-oct-pret" : "hcamp-oct-wknd",
      });
    }
  } else if (arch === "price_sensitive") {
    // Ensure >= 2 discounted orders and discount ratio >= 60%
    const psTxs = transactions.filter((t) => t.customerId === cust.id);
    if (psTxs.length < 2) {
      const offer =
        cust.preferredMerchantId === "m-rest"
          ? offerById.get("off-rest-wkdy")!
          : cust.preferredMerchantId === "m-salon"
          ? offerById.get("off-salon-midweek")!
          : offerById.get("off-cloth-member")!;
      addTx({
        customer: cust,
        merchantId: cust.preferredMerchantId,
        date: pick(rng, decWeekdays.slice(-12)),
        grossAmountPkr: baseGrossForMerchant(merchantMap.get(cust.preferredMerchantId)!, arch),
        offer,
        campaignId: null,
      });
    }
    for (const tx of transactions) {
      if (tx.customerId === cust.id && tx.discountPercent === 0 && rng() < 0.85) {
        const offer =
          tx.merchantId === "m-rest"
            ? offerById.get("off-rest-wkdy")!
            : tx.merchantId === "m-salon"
            ? offerById.get("off-salon-midweek")!
            : offerById.get("off-cloth-member")!;
        tx.offerId = offer.id;
        tx.discountPercent = offer.discountPercent;
        tx.discountAmountPkr = Math.round((tx.grossAmountPkr * tx.discountPercent) / 100);
        tx.netAmountPkr = tx.grossAmountPkr - tx.discountAmountPkr;
        tx.profitPkr = tx.netAmountPkr - tx.cogsPkr - tx.overheadPkr;
      }
    }
  }
}

// Sort transactions chronologically and reassign clean sequential IDs
transactions.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
transactions.forEach((tx, idx) => {
  tx.id = `tx-${String(idx + 1).padStart(4, "0")}`;
});

const outDir = path.resolve(process.cwd(), "data");
fs.mkdirSync(outDir, { recursive: true });

fs.writeFileSync(path.join(outDir, "merchants.json"), JSON.stringify(merchants, null, 2));
fs.writeFileSync(path.join(outDir, "customers.json"), JSON.stringify(customers, null, 2));
fs.writeFileSync(path.join(outDir, "offers.json"), JSON.stringify(offers, null, 2));
fs.writeFileSync(path.join(outDir, "transactions.json"), JSON.stringify(transactions, null, 2));
fs.writeFileSync(path.join(outDir, "campaigns.json"), JSON.stringify(historicalCampaigns, null, 2));
fs.writeFileSync(path.join(outDir, "daily_context.json"), JSON.stringify(dailyContext, null, 2));

const octWkndRev = transactions
  .filter((t) => t.monthKey === "2026-10" && t.isWeekend)
  .reduce((s, t) => s + t.netAmountPkr, 0);
const novWkndRev = transactions
  .filter((t) => t.monthKey === "2026-11" && t.isWeekend)
  .reduce((s, t) => s + t.netAmountPkr, 0);
const octWkdyRev = transactions
  .filter((t) => t.monthKey === "2026-10" && !t.isWeekend)
  .reduce((s, t) => s + t.netAmountPkr, 0);
const novWkdyRev = transactions
  .filter((t) => t.monthKey === "2026-11" && !t.isWeekend)
  .reduce((s, t) => s + t.netAmountPkr, 0);

console.log(`Generated ${merchants.length} merchants, ${customers.length} customers, ${offers.length} offers, ${transactions.length} transactions.`);
console.log(`Oct weekend rev: PKR ${octWkndRev.toLocaleString()} | Nov weekend rev: PKR ${novWkndRev.toLocaleString()} (${(((novWkndRev - octWkndRev) / octWkndRev) * 100).toFixed(1)}%)`);
console.log(`Oct weekday rev: PKR ${octWkdyRev.toLocaleString()} | Nov weekday rev: PKR ${novWkdyRev.toLocaleString()} (${(((novWkdyRev - octWkdyRev) / octWkdyRev) * 100).toFixed(1)}%)`);
