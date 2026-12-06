import { getDb } from "@/server/db/client";
import { requirePageUserId } from "@/server/auth";
import { discoverSpaces } from "@/server/services/spaces";
import { SpaceCard } from "@/components/space-card";
import { EmptyState, LinkButton, PageHeader } from "@/components/ui";
import { Heart } from "lucide-react";

export const metadata = { title: "Saved" };

export default async function SavedPage() {
  const uid = await requirePageUserId();
  const { cards } = discoverSpaces(getDb(), uid, { savedOnly: true, paginate: false });
  return (
    <div>
      <PageHeader eyebrow="Shortlist" title="Saved Spaces">
        Households you want to come back to. Saving is private — nobody is notified.
      </PageHeader>
      {cards.length === 0 ? (
        <EmptyState icon={<Heart className="size-8" />} title="Nothing saved yet" action={<LinkButton href="/">Discover Spaces</LinkButton>}>
          Tap the heart on any Space to keep it here.
        </EmptyState>
      ) : (
        <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {cards.map((c) => (
            <li key={c.id}>
              <SpaceCard card={c} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
