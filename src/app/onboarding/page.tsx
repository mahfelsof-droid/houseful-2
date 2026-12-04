import { redirect } from "next/navigation";
import Link from "next/link";
import { getDb } from "@/server/db/client";
import { getSessionUserId } from "@/server/auth";
import { getOwnProfile } from "@/server/services/profiles";
import { ProfileForm } from "@/components/client/profile-form";
import { Logo } from "@/components/logo";
import { DemoTag } from "@/components/ui";

export const metadata = { title: "Create your profile" };
export const dynamic = "force-dynamic";

export default async function Onboarding() {
  const uid = await getSessionUserId();
  if (!uid) redirect("/welcome");
  const p = getOwnProfile(getDb(), uid);
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-2xl items-center justify-between px-4 py-5 sm:px-6">
        <Link href="/welcome" aria-label="Back to start">
          <Logo />
        </Link>
        <DemoTag>Demo profile</DemoTag>
      </header>
      <main id="main" className="mx-auto max-w-2xl px-4 pb-16 sm:px-6">
        <h1 className="display text-3xl font-medium sm:text-4xl">Let&apos;s set up your profile</h1>
        <p className="mt-2 mb-8 text-ink-2">About two minutes. Households see your first name, photo, studies, introduction and habits — never your budget or e-mail.</p>
        <div className="rounded-3xl bg-card p-5 shadow-[var(--shadow-card)] ring-1 ring-line/70 sm:p-8">
          <ProfileForm
            mode="onboarding"
            initial={{
              id: p.id,
              firstName: p.firstName,
              lastName: p.lastName,
              photoUrl: p.photoUrl,
              university: p.university,
              homeUniversity: p.homeUniversity,
              subject: p.subject,
              studyLevel: p.studyLevel as "bachelor",
              studentStatus: p.studentStatus as "regular",
              arrivalDate: p.arrivalDate,
              departureDate: p.departureDate,
              budgetMaxChf: p.budgetMaxChf,
              intro: p.intro,
              interests: p.interests,
              languages: p.languages,
              preferences: p.preferences,
            }}
          />
        </div>
      </main>
    </div>
  );
}
