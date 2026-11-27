import { ImpersonationBanner } from "@/components/impersonation-banner";
import { requireUser } from "@/lib/auth";

// Distraction-free shell for taking a test: no navigation.
export default async function FocusLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireUser();
  return (
    <>
      <ImpersonationBanner />
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 py-4">
        {children}
      </div>
    </>
  );
}
