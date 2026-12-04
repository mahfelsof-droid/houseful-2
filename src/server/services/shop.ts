import { and, eq, asc, desc, inArray, sql } from "drizzle-orm";
import type { DB } from "../db/client";
import { newId, nowIso } from "../db/client";
import { products, orders, orderItems, memberships, spaces } from "../db/schema";
import { paymentProvider } from "../adapters";
import { confirmedApplicationFor } from "./applications";
import { forbidden, invalid, notFound } from "./errors";

export function shopAccess(db: DB, viewerId: string) {
  const app = confirmedApplicationFor(db, viewerId);
  if (!app) return { unlocked: false as const };
  const space = db.select().from(spaces).where(eq(spaces.id, app.spaceId)).get()!;
  const householdSize = new Set(
    db
      .select({ u: memberships.userId, s: memberships.startDate, e: memberships.endDate })
      .from(memberships)
      .where(and(eq(memberships.spaceId, app.spaceId), eq(memberships.status, "active")))
      .all()
      .filter((m) => m.s <= app.startDate && (m.e === null || m.e >= app.startDate))
      .map((m) => m.u),
  ).size;
  return { unlocked: true as const, applicationId: app.id, space, moveIn: app.startDate, householdSize: Math.max(1, householdSize) };
}

export function listProducts(db: DB) {
  return db.select().from(products).orderBy(asc(products.sortOrder)).all();
}

function getOrCreateBasket(db: DB, viewerId: string, applicationId: string) {
  const b = db.select().from(orders).where(and(eq(orders.userId, viewerId), eq(orders.status, "basket"))).get();
  if (b) return b;
  const row = { id: newId("ord"), userId: viewerId, applicationId, status: "basket" as const, deliveryNote: null, totalChf: 0, placedAt: null, createdAt: nowIso() };
  db.insert(orders).values(row).run();
  return row;
}

export function getBasket(db: DB, viewerId: string) {
  const b = db.select().from(orders).where(and(eq(orders.userId, viewerId), eq(orders.status, "basket"))).get();
  if (!b) return { order: null, items: [], total: 0 };
  const items = db
    .select({ productId: orderItems.productId, quantity: orderItems.quantity, unitPriceChf: orderItems.unitPriceChf, product: products })
    .from(orderItems)
    .innerJoin(products, eq(products.id, orderItems.productId))
    .where(eq(orderItems.orderId, b.id))
    .all();
  return { order: b, items, total: items.reduce((s, i) => s + i.quantity * i.unitPriceChf, 0) };
}

export function setBasketItem(db: DB, viewerId: string, productId: string, quantity: number) {
  const access = shopAccess(db, viewerId);
  if (!access.unlocked) throw forbidden("Arrival add-ons unlock after your move-in is confirmed.");
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > 5) throw invalid("Choose a quantity between 0 and 5.");
  const product = db.select().from(products).where(eq(products.id, productId)).get();
  if (!product) throw notFound("That product");
  if (product.costModel === "shared_flat" && quantity > 1) throw invalid("One flat kit per flat is enough.");
  db.transaction(() => {
    const basket = getOrCreateBasket(db, viewerId, access.applicationId);
    db.delete(orderItems).where(and(eq(orderItems.orderId, basket.id), eq(orderItems.productId, productId))).run();
    if (quantity > 0) db.insert(orderItems).values({ orderId: basket.id, productId, quantity, unitPriceChf: product.priceChf }).run();
  });
}

export function placeDemoOrder(db: DB, viewerId: string, deliveryNote: string | null) {
  const access = shopAccess(db, viewerId);
  if (!access.unlocked) throw forbidden("Arrival add-ons unlock after your move-in is confirmed.");
  return db.transaction(() => {
    const { order, items } = getBasket(db, viewerId);
    if (!order || items.length === 0) throw invalid("Your basket is empty.");
    // Re-price from the catalogue server-side.
    const priced = db.select().from(products).where(inArray(products.id, items.map((i) => i.productId))).all();
    let total = 0;
    for (const i of items) {
      const p = priced.find((x) => x.id === i.productId)!;
      db.update(orderItems).set({ unitPriceChf: p.priceChf }).where(and(eq(orderItems.orderId, order.id), eq(orderItems.productId, p.id))).run();
      total += p.priceChf * i.quantity;
    }
    const auth = paymentProvider.authorise(total);
    db.update(orders)
      .set({ status: "placed_demo", totalChf: total, placedAt: nowIso(), deliveryNote: [deliveryNote?.trim(), `Ref ${auth.reference} (nothing charged)`].filter(Boolean).join(" · ") })
      .where(eq(orders.id, order.id))
      .run();
    return order.id;
  });
}

export function listOrders(db: DB, viewerId: string) {
  const rows = db.select().from(orders).where(and(eq(orders.userId, viewerId), eq(orders.status, "placed_demo"))).orderBy(desc(orders.placedAt)).all();
  return rows.map((o) => ({
    ...o,
    items: db
      .select({ quantity: orderItems.quantity, unitPriceChf: orderItems.unitPriceChf, name: products.name, costModel: products.costModel })
      .from(orderItems)
      .innerJoin(products, eq(products.id, orderItems.productId))
      .where(eq(orderItems.orderId, o.id))
      .all(),
  }));
}

export function basketCount(db: DB, viewerId: string): number {
  const b = db.select({ id: orders.id }).from(orders).where(and(eq(orders.userId, viewerId), eq(orders.status, "basket"))).get();
  if (!b) return 0;
  return db.select({ n: sql<number>`coalesce(sum(${orderItems.quantity}),0)` }).from(orderItems).where(eq(orderItems.orderId, b.id)).get()!.n;
}
