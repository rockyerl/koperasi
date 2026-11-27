import { requireMemberSession } from "@/lib/auth/context";
import { MemberBottomNav } from "@/features/member-portal/components/bottom-nav";

export const dynamic = "force-dynamic";

export default async function MemberLayout({ children }: { children: React.ReactNode }) {
  await requireMemberSession();
  return (
    <div className="min-h-dvh bg-sundawa-bg">
      <main id="main-content" className="mx-auto max-w-md min-h-dvh px-5 pt-6 pb-28">
        {children}
      </main>
      <MemberBottomNav />
    </div>
  );
}
