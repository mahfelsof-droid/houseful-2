import Link from "next/link";
import { getDb } from "@/server/db/client";
import { requireUserId } from "@/server/auth";
import { getOwnProfile } from "@/server/services/profiles";
import { ProfileForm } from "@/components/client/profile-form";
import { PageHeader, LinkButton } from "@/components/ui";
import { Building2, PackageOpen, BookOpen, Eye } from "lucide-react";

export const metadata = { title: "Your profile" };

export default async function ProfilePage() {
  const uid = await requireUserId();
  const p = getOwnProfile(getDb(), uid);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        eyebrow="Your profile"
        title={`${p.firstName} ${p.lastName}`}
        actions={
          <LinkButton href={`/people/${uid}`} variant="secondary">
            <Eye aria-hidden className="size-4" /> See what others see
          </LinkButton>
        }
      >
        Your budget, dates and e-mail ({p.email}) stay private. Profiles are structured data — households see your studies, introduction, interests and habits.
      </PageHeader>
      <nav aria-label="More" className="mb-8 grid grid-cols-3 gap-2 md:hidden">
        {[
          ["/host", "Host", Building2],
          ["/arrival", "Arrival", PackageOpen],
          ["/about", "About data", BookOpen],
        ].map(([href, label, Icon]) => {
          const I = Icon as typeof Building2;
          return (
            <Link key={href as string} href={href as string} className="flex flex-col items-center gap-1 rounded-xl bg-card py-3 text-xs font-semibold ring-1 ring-line">
              <I aria-hidden className="size-5 text-pine" />
              {label as string}
            </Link>
          );
        })}
      </nav>
      <ProfileForm
        mode="edit"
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
  );
}
