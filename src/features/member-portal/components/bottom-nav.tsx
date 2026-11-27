"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { History, Home, User } from "lucide-react";

const TABS = [
  { href: "/anggota", label: "Beranda", icon: Home, exact: true },
  { href: "/anggota/riwayat", label: "Riwayat", icon: History, exact: false },
  { href: "/anggota/akun", label: "Akun", icon: User, exact: false },
];

export function MemberBottomNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Navigasi utama anggota"
      className="fixed bottom-0 inset-x-0 z-30 bg-white border-t border-sundawa-border pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="mx-auto max-w-md grid grid-cols-3">
        {TABS.map((t) => {
          const active = t.exact ? pathname === t.href : pathname.startsWith(t.href);
          const Icon = t.icon;
          return (
            <li key={t.href}>
              <Link
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={`min-h-14 flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
                  active ? "text-brand-600" : "text-sundawa-muted"
                }`}
              >
                <Icon className="w-6 h-6" aria-hidden="true" />
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
