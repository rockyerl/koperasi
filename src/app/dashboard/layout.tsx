import React from "react";
import { requireAuth } from "@/lib/auth/context";
import { getDynamicSidebarNavigation, Sidebar, Header } from "@/features/navigation";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await requireAuth();
  const dynamicCategories = await getDynamicSidebarNavigation(session);

  return (
    <div className="flex min-h-screen bg-sundawa-bg font-sans antialiased text-sundawa-text">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2.5 focus:rounded-lg focus:bg-sundawa-navy focus:text-white focus:font-semibold focus:shadow-lg"
      >
        Lewati ke konten utama
      </a>

      <Sidebar categories={dynamicCategories} currentUser={session} />

      <div className="flex-1 flex flex-col min-w-0">
        <Header currentUser={session} />
        <main id="main-content" className="flex-1 p-4 sm:p-6 md:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
