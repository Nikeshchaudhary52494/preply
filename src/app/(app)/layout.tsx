import { AppSidebar } from "@/components/app-sidebar";
import { ImpersonationBanner } from "@/components/impersonation-banner";
import { isAdmin, requireUser } from "@/lib/auth";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();
  const admin = await isAdmin();

  return (
    <>
      <ImpersonationBanner />
      <div className="flex flex-1 flex-col lg:flex-row">
        <AppSidebar email={user.email ?? ""} isAdmin={admin} />
        <main className="min-w-0 flex-1 px-4 py-6 lg:px-10 lg:py-8">
          <div className="mx-auto w-full max-w-5xl">{children}</div>
        </main>
      </div>
    </>
  );
}
