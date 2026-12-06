import { Logo } from "@/components/logo";
import { LinkButton } from "@/components/ui";

export default function NotFound() {
  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-6 text-center">
      <Logo />
      <h1 className="display mt-8 text-3xl font-medium">This page doesn&apos;t exist</h1>
      <p className="mt-2 text-ink-2">The Space, request or conversation may have been removed — or the demo data was reset.</p>
      <LinkButton href="/" className="mt-6">
        Back to Discover
      </LinkButton>
    </main>
  );
}
