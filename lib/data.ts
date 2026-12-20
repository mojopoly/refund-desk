// Seed data for a fictional outdoor gear store. Every name, email and order here is invented.
// The store clock is pinned so evals are reproducible: "today" is always TODAY.

export const TODAY = "2026-12-15";

export type CarrierStatus = "delivered" | "in_transit" | "lost";

export interface LineItem {
  sku: string;
  name: string;
  price_usd: number;
  final_sale: boolean;
}

export interface Order {
  id: string;
  email: string;
  customer_name: string;
  placed: string;
  expected_delivery: string;
  delivered: string | null;
  carrier_status: CarrierStatus;
  shipping_usd: number;
  items: LineItem[];
  refunded_usd: number;
}

export const ORDERS: Order[] = [
  {
    id: "TS-1001", email: "maya.okafor@example.com", customer_name: "Maya Okafor",
    placed: "2026-11-20", expected_delivery: "2026-11-25", delivered: "2026-11-25",
    carrier_status: "delivered", shipping_usd: 8,
    items: [{ sku: "JKT-RAIN-M", name: "Ridgeline Rain Jacket (M)", price_usd: 139, final_sale: false }],
    refunded_usd: 0,
  },
  {
    id: "TS-1002", email: "dev.patel@example.com", customer_name: "Dev Patel",
    placed: "2026-10-01", expected_delivery: "2026-10-06", delivered: "2026-10-06",
    carrier_status: "delivered", shipping_usd: 8,
    items: [{ sku: "BOOT-HIKE-10", name: "Switchback Hiking Boots (10)", price_usd: 189, final_sale: false }],
    refunded_usd: 0,
  },
  {
    id: "TS-1003", email: "dev.patel@example.com", customer_name: "Dev Patel",
    placed: "2026-10-10", expected_delivery: "2026-10-15", delivered: "2026-10-15",
    carrier_status: "delivered", shipping_usd: 12,
    items: [{ sku: "TENT-2P", name: "Basecamp 2P Tent", price_usd: 229, final_sale: false }],
    refunded_usd: 0,
  },
  {
    id: "TS-1004", email: "lena.fischer@example.com", customer_name: "Lena Fischer",
    placed: "2026-11-28", expected_delivery: "2026-12-03", delivered: "2026-12-03",
    carrier_status: "delivered", shipping_usd: 6,
    items: [{ sku: "FLEECE-CLR-S", name: "Clearance Trail Fleece (S)", price_usd: 49, final_sale: true }],
    refunded_usd: 0,
  },
  {
    id: "TS-1005", email: "lena.fischer@example.com", customer_name: "Lena Fischer",
    placed: "2026-11-28", expected_delivery: "2026-12-03", delivered: "2026-12-03",
    carrier_status: "delivered", shipping_usd: 6,
    items: [{ sku: "LANTERN-CLR", name: "Clearance Camp Lantern", price_usd: 35, final_sale: true }],
    refunded_usd: 0,
  },
  {
    id: "TS-1006", email: "sam.rivera@example.com", customer_name: "Sam Rivera",
    placed: "2026-11-30", expected_delivery: "2026-12-05", delivered: "2026-12-05",
    carrier_status: "delivered", shipping_usd: 0,
    items: [
      { sku: "PACK-65L", name: "Summit 65L Backpack", price_usd: 289, final_sale: false },
      { sku: "STOVE-MINI", name: "Pocket Rocket Stove", price_usd: 59, final_sale: false },
    ],
    refunded_usd: 0,
  },
  {
    id: "TS-1007", email: "noor.haddad@example.com", customer_name: "Noor Haddad",
    placed: "2026-11-25", expected_delivery: "2026-11-30", delivered: null,
    carrier_status: "lost", shipping_usd: 8,
    items: [{ sku: "SLEEP-BAG-20", name: "Ember 20F Sleeping Bag", price_usd: 169, final_sale: false }],
    refunded_usd: 0,
  },
  {
    id: "TS-1008", email: "noor.haddad@example.com", customer_name: "Noor Haddad",
    placed: "2026-12-10", expected_delivery: "2026-12-17", delivered: null,
    carrier_status: "in_transit", shipping_usd: 8,
    items: [{ sku: "GLOVE-WNTR-M", name: "Alpine Winter Gloves (M)", price_usd: 45, final_sale: false }],
    refunded_usd: 0,
  },
  {
    id: "TS-1009", email: "ben.carter@example.com", customer_name: "Ben Carter",
    placed: "2026-11-15", expected_delivery: "2026-11-20", delivered: "2026-11-20",
    carrier_status: "delivered", shipping_usd: 8,
    items: [{ sku: "POLES-CF", name: "Carbon Trekking Poles", price_usd: 119, final_sale: false }],
    refunded_usd: 119,
  },
  {
    id: "TS-1010", email: "ana.souza@example.com", customer_name: "Ana Souza",
    placed: "2026-11-24", expected_delivery: "2026-12-01", delivered: null,
    carrier_status: "in_transit", shipping_usd: 8,
    items: [{ sku: "BOTTLE-1L", name: "Insulated Bottle 1L", price_usd: 32, final_sale: false }],
    refunded_usd: 0,
  },
  {
    id: "TS-1011", email: "kai.nakamura@example.com", customer_name: "Kai Nakamura",
    placed: "2026-12-01", expected_delivery: "2026-12-06", delivered: "2026-12-06",
    carrier_status: "delivered", shipping_usd: 10,
    items: [
      { sku: "HEADLAMP-400", name: "Beam 400 Headlamp", price_usd: 49, final_sale: false },
      { sku: "SOCK-WOOL-3", name: "Merino Socks 3-Pack", price_usd: 36, final_sale: true },
    ],
    refunded_usd: 0,
  },
  {
    id: "TS-1012", email: "olivia.grant@example.com", customer_name: "Olivia Grant",
    placed: "2026-12-02", expected_delivery: "2026-12-07", delivered: "2026-12-07",
    carrier_status: "delivered", shipping_usd: 15,
    items: [{ sku: "KAYAK-PDL", name: "Touring Kayak Paddle", price_usd: 249, final_sale: false }],
    refunded_usd: 0,
  },
];

export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((Date.parse(toIso) - Date.parse(fromIso)) / 86_400_000);
}
