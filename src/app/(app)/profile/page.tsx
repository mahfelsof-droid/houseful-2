import Link from "next/link";
import { getDb } from "@/server/db/client";
import { requirePageUserId } from "@/server/auth";
import { getOwnProfile } from "@/server/services/profiles";
import { ProfileForm } from "@/components/client/profile-form";
import { ActionForm, SubmitButton } from "@/components/client/action-form";
import { startVerificationAction, confirmVerificationAction } from "@/app/actions";
import { Card, DemoTag, Field, Input, PageHeader, LinkButton, Notice, SectionTitle, VerificationBadge } from "@/components/ui";
import { Building2, PackageOpen, BookOpen, Eye } from "lucide-react";

export const metadata = { title: "Your profile" };

export default async function ProfilePage() {
  const uid = await requirePageUserId();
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
      <Card className="mb-8 space-y-4">
        <SectionTitle aside={<DemoTag>Simulated verification</DemoTag>}>University verification</SectionTitle>
        <div className="flex flex-wrap items-center gap-2">
          <VerificationBadge verification={p.verification} />
          {p.verificationEmail && <span className="text-xs text-ink-3">({p.verificationEmail} — stays private)</span>}
        </div>
        <p className="text-sm text-ink-2">
          Verify a university e-mail (e.g. <code>@student.unisg.ch</code>, <code>@ethz.ch</code>, or a partner <code>.edu</code> domain) to show a verified badge on your public profile. No real e-mail is sent in this demo.
        </p>
        {p.verification.status !== "verified" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <ActionForm action={startVerificationAction} className="space-y-2" showSuccess>
              <Field id="uni-email" label="University e-mail" labelClassName="text-xs font-semibold text-ink-2">
                <Input id="uni-email" name="email" type="email" required defaultValue={p.verificationEmail ?? ""} placeholder="name@student.unisg.ch" />
              </Field>
              <SubmitButton variant="secondary" size="sm">
                {p.verification.status === "pending" ? "Re-generate demo code" : "Send demo verification code"}
              </SubmitButton>
            </ActionForm>
            {p.verification.status === "pending" && p.pendingDemoCode && (
              <div className="space-y-3 rounded-xl border border-dashed border-butter bg-butter-50/60 p-3.5">
                <Notice tone="demo" title={`Demo code: ${p.pendingDemoCode}`}>
                  Enter this 6-digit code below to complete simulated verification.
                </Notice>
                <ActionForm action={confirmVerificationAction} className="flex items-end gap-2" showSuccess successToast="University verified (demo)">
                  <Field id="uni-code" label="6-digit code" labelClassName="text-xs font-semibold text-ink-2" className="flex-1">
                    <Input id="uni-code" name="code" inputMode="numeric" pattern="\d{6}" maxLength={6} required placeholder="123456" />
                  </Field>
                  <SubmitButton size="sm">Verify</SubmitButton>
                </ActionForm>
              </div>
            )}
          </div>
        )}
      </Card>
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
