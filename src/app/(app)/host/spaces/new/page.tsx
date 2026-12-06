import Link from "next/link";
import { requirePageUserId } from "@/server/auth";
import { SpaceForm, EMPTY_SPACE } from "@/components/client/space-form";
import { Card, PageHeader } from "@/components/ui";
import { ArrowLeft } from "lucide-react";

export const metadata = { title: "New Space" };

export default async function NewSpacePage() {
  await requirePageUserId();
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/host" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-2 hover:text-ink">
        <ArrowLeft aria-hidden className="size-4" /> Host
      </Link>
      <PageHeader eyebrow="List your flat — free" title="Create a Space">
        Start with the household. You&apos;ll add rooms, rent and available dates on the next screen. Your own room is added automatically.
      </PageHeader>
      <Card>
        <SpaceForm spaceId={null} initial={EMPTY_SPACE} />
      </Card>
    </div>
  );
}
