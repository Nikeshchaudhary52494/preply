import { Eye } from "lucide-react";
import { stopViewingAs } from "@/app/auth/actions";
import { Button } from "@/components/ui/button";
import { getUser } from "@/lib/auth";
import { getImpersonation } from "@/lib/impersonation";

// Shown on every page while an admin is viewing the app as another user.
export async function ImpersonationBanner() {
  const user = await getUser();
  if (!(await getImpersonation(user?.id))) return null;
  return (
    <div
      role="status"
      className="bg-foreground text-background flex flex-wrap items-center justify-center gap-3 px-4 py-2 text-sm"
    >
      <Eye className="size-4" aria-hidden />
      <span>
        Viewing as <strong>{user?.email}</strong>. Anything you do happens on
        their account.
      </span>
      <form action={stopViewingAs}>
        <Button
          type="submit"
          size="sm"
          className="bg-lime text-foreground hover:bg-lime/80"
        >
          Back to admin
        </Button>
      </form>
    </div>
  );
}
