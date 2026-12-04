import { getDb } from "@/server/db/client";
import { requireUserId } from "@/server/auth";
import { shopAccess, listProducts, getBasket, listOrders } from "@/server/services/shop";
import { placeOrderAction } from "@/app/actions";
import { ActionForm, SubmitButton } from "@/components/client/action-form";
import { QuantityControl } from "@/components/client/quantity";
import { Badge, Card, DemoTag, LinkButton, Notice, PageHeader, SectionTitle } from "@/components/ui";
import { formatDate, formatTimestamp, money, cx } from "@/lib/format";
import { Lock, Package, RefreshCw, Users, Check, Snowflake } from "lucide-react";

export const metadata = { title: "Arrival" };

const MODEL = {
  purchase: { label: "Buy", note: "Yours to keep", Icon: Package, tone: "pine" as const },
  semester_rental: { label: "Rent per semester", note: "Collected when you leave", Icon: RefreshCw, tone: "butter" as const },
  shared_flat: { label: "Shared flat item", note: "Ordered for the whole flat", Icon: Users, tone: "clay" as const },
};

export default async function ArrivalPage({ searchParams }: { searchParams: Promise<{ ordered?: string }> }) {
  const { ordered } = await searchParams;
  const uid = await requireUserId();
  const db = getDb();
  const access = shopAccess(db, uid);
  const products = listProducts(db);
  const basket = getBasket(db, uid);
  const orders = listOrders(db, uid);
  const qty = new Map(basket.items.map((i) => [i.productId, i.quantity]));

  if (!access.unlocked) {
    return (
      <div className="mx-auto max-w-4xl">
        <PageHeader eyebrow="Arrival add-ons" title="A ready room when you arrive">
          Packs and semester rentals unlock once your move-in is confirmed — after acceptance, landlord consent and both signatures.
        </PageHeader>
        <Card className="mb-8 flex flex-col items-start gap-4 sm:flex-row sm:items-center">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-paper-2">
            <Lock aria-hidden className="size-5 text-ink-2" />
          </span>
          <div className="flex-1">
            <p className="font-semibold">Locked until your move-in is confirmed</p>
            <p className="text-sm text-ink-2">Request a place, complete the demo paperwork, and this page opens with a basket.</p>
          </div>
          <LinkButton href="/requests" variant="secondary">
            Your requests
          </LinkButton>
        </Card>
        <SectionTitle>What you&apos;ll be able to order</SectionTitle>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Preview of add-ons (locked)">
          {products.map((p) => (
            <ProductCard key={p.id} p={p} householdSize={null} control={<Badge tone="neutral" icon={<Lock aria-hidden className="size-3" />}>Locked</Badge>} />
          ))}
        </ul>
      </div>
    );
  }

  const winter = ["11", "12", "01", "02", "03"].includes(access.moveIn.slice(5, 7));
  const kitchenUnequipped = access.space.kitchenEquipped === false;

  return (
    <div>
      <PageHeader eyebrow={`Arrival · ${access.space.name}`} title="Prepare your arrival" actions={<DemoTag>Demo orders</DemoTag>}>
        Move-in {formatDate(access.moveIn)}. Prices are illustrative estimates from the product brief. No payment details are collected and nothing is charged or delivered.
      </PageHeader>
      {ordered && (
        <Notice className="mb-6" title="Demo order placed">
          Your order is saved below. In this demo nothing is charged, reserved or delivered.
        </Notice>
      )}
      {(winter || kitchenUnequipped) && (
        <Notice tone="info" className="mb-6" title="Suggested for you">
          {winter && "You're moving in during the cold months — the winter kit may help. "}
          {kitchenUnequipped && "This flat's kitchen is marked as not equipped — consider the shared flat kit."}
        </Notice>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-10">
          {(["purchase", "semester_rental", "shared_flat"] as const).map((m) => {
            const list = products.filter((p) => p.costModel === m);
            const { label, note, Icon } = MODEL[m];
            return (
              <section key={m} aria-labelledby={`h-${m}`}>
                <SectionTitle id={`h-${m}`} aside={<span className="text-sm text-ink-3">{note}</span>}>
                  <span className="inline-flex items-center gap-2">
                    <Icon aria-hidden className="size-5 text-pine" /> {label}
                  </span>
                </SectionTitle>
                <ul className="grid gap-4 sm:grid-cols-2">
                  {list.map((p) => (
                    <ProductCard
                      key={p.id}
                      p={p}
                      householdSize={access.householdSize}
                      highlight={(p.slug === "winter-kit" && winter) || (p.slug === "flat-kit" && kitchenUnequipped)}
                      control={<QuantityControl productId={p.id} name={p.name} quantity={qty.get(p.id) ?? 0} max={p.costModel === "shared_flat" ? 1 : 5} />}
                    />
                  ))}
                </ul>
              </section>
            );
          })}
        </div>

        <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
          <Card>
            <SectionTitle>Basket</SectionTitle>
            {basket.items.length === 0 ? (
              <p className="text-sm text-ink-3">Your basket is empty.</p>
            ) : (
              <>
                <ul className="divide-y divide-line text-sm">
                  {basket.items.map((i) => (
                    <li key={i.productId} className="flex justify-between gap-3 py-2">
                      <span>
                        {i.quantity} × {i.product.name}
                        <span className="block text-xs text-ink-3">{MODEL[i.product.costModel].label}</span>
                      </span>
                      <span className="font-semibold tabular-nums">{money(i.quantity * i.unitPriceChf)}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-2 flex justify-between border-t border-line pt-3 font-semibold">
                  <span>Total (illustrative)</span>
                  <span className="tabular-nums">{money(basket.total)}</span>
                </div>
                <ActionForm action={placeOrderAction} className="mt-4 space-y-3">
                  <div>
                    <label htmlFor="deliveryNote" className="text-xs font-semibold text-ink-2">
                      Note for the room set-up (optional)
                    </label>
                    <input id="deliveryNote" name="deliveryNote" maxLength={200} className="field" placeholder="e.g. Leave on the desk" />
                  </div>
                  <SubmitButton className="w-full" size="lg">
                    Place demo order
                  </SubmitButton>
                  <p className="text-xs text-ink-3">Nothing is charged. No card or bank details are requested.</p>
                </ActionForm>
              </>
            )}
          </Card>
          {orders.length > 0 && (
            <Card>
              <SectionTitle>Your demo orders</SectionTitle>
              <ul className="space-y-4">
                {orders.map((o) => (
                  <li key={o.id} className="text-sm">
                    <p className="flex items-center justify-between font-semibold">
                      <span className="inline-flex items-center gap-1.5">
                        <Check aria-hidden className="size-4 text-pine" /> Placed {o.placedAt && formatTimestamp(o.placedAt)}
                      </span>
                      <span className="tabular-nums">{money(o.totalChf)}</span>
                    </p>
                    <ul className="mt-1 text-ink-2">
                      {o.items.map((i) => (
                        <li key={i.name}>
                          {i.quantity} × {i.name}
                        </li>
                      ))}
                    </ul>
                    {o.deliveryNote && <p className="mt-1 text-xs text-ink-3">{o.deliveryNote}</p>}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </aside>
      </div>
    </div>
  );
}

function ProductCard({
  p,
  control,
  householdSize,
  highlight,
}: {
  p: ReturnType<typeof listProducts>[number];
  control: React.ReactNode;
  householdSize: number | null;
  highlight?: boolean;
}) {
  const m = MODEL[p.costModel];
  return (
    <li className={cx("flex flex-col rounded-2xl bg-card p-5 shadow-[var(--shadow-card)] ring-1", highlight ? "ring-2 ring-pine" : "ring-line/70")}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold">{p.name}</p>
          <p className="text-sm text-ink-2">{p.description}</p>
        </div>
        <Badge tone={m.tone} className="shrink-0 whitespace-nowrap">{m.label}</Badge>
      </div>
      <ul className="mt-3 flex-1 space-y-0.5 text-sm text-ink-2">
        {p.contents.map((c) => (
          <li key={c} className="flex gap-1.5">
            <span aria-hidden className="text-ink-3">·</span> {c}
          </li>
        ))}
      </ul>
      <div className="mt-4 flex items-end justify-between gap-3 border-t border-line pt-3">
        <div>
          <p className="display text-xl font-medium tabular-nums">
            {money(p.priceChf)}
            <span className="text-sm font-normal text-ink-3">{p.costModel === "semester_rental" ? " / semester" : p.costModel === "shared_flat" ? " / flat" : ""}</span>
          </p>
          <p className="text-xs text-ink-3">{p.priceRangeText} · illustrative</p>
          {p.costModel === "shared_flat" && householdSize && householdSize > 1 && (
            <p className="mt-1 text-xs text-clay-600">
              ≈ {money(Math.round(p.priceChf / householdSize))} each if split by {householdSize} — an indication only. Your flatmates haven&apos;t agreed to pay anything.
            </p>
          )}
          {p.slug === "winter-kit" && <Snowflake aria-hidden className="mt-1 size-3.5 text-ink-3" />}
        </div>
        {control}
      </div>
    </li>
  );
}
