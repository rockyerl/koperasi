"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { DynamicIcon } from "./dynamic-icon";
import { Badge } from "@/shared";
import { logoutAction } from "@/features/auth/actions";
import type { NavigationCategoryGroup } from "../service";
import type { SessionPayload } from "@/lib/auth/session";
import { cn } from "@/lib/utils";
import { LogOut, Shield, Menu, X, Landmark, ChevronDown } from "lucide-react";

interface SidebarProps {
  categories: NavigationCategoryGroup[];
  currentUser: SessionPayload;
}

function isRouteActive(pathname: string, itemPath: string): boolean {
  if (itemPath === "/dashboard" || itemPath === "/dashboard/pinjaman") {
    return pathname === itemPath;
  }
  return pathname === itemPath || pathname.startsWith(`${itemPath}/`);
}

export function Sidebar({ categories, currentUser }: SidebarProps) {
  const pathname = usePathname();
  const [isOpenMobile, setIsOpenMobile] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!isOpenMobile) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setIsOpenMobile(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpenMobile]);

  const toggleGroup = (category: string) => {
    setCollapsedGroups((prev) => ({
      ...prev,
      [category]: !prev[category],
    }));
  };

  const getRoleVariant = (code: string) => {
    switch (code) {
      case "SUPER_ADMIN":
        return "gold" as const;
      case "ADMIN":
        return "default" as const;
      case "STAFF":
        return "success" as const;
      default:
        return "outline" as const;
    }
  };

  const navContent = (
    <div className="sundawa-dark-surface flex flex-col h-full bg-sundawa-navy text-slate-200">
      <div className="flex items-center justify-between h-16 px-5 border-b border-sundawa-navy-light shrink-0">
        <Link href="/dashboard" className="flex items-center gap-3">
          <div className="flex items-center justify-center w-9 h-9 rounded-lg bg-sundawa-navy-light border border-sundawa-gold/40 text-sundawa-gold shrink-0">
            <Landmark className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <span className="font-bold text-white tracking-tight text-sm block leading-tight">
              SIKO SUNDAWA
            </span>
            <span className="text-[11px] text-sundawa-gold font-medium block">
              Koperasi Simpan Pinjam
            </span>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setIsOpenMobile(false)}
          aria-label="Tutup menu navigasi"
          className="lg:hidden min-h-11 min-w-11 inline-flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-sundawa-navy-light"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      <nav aria-label="Menu utama aplikasi" className="flex-1 overflow-y-auto px-3 py-4 space-y-4">
        {categories.length === 0 ? (
          <div className="px-3 py-4 text-xs text-slate-300 bg-sundawa-navy-light/50 rounded-lg text-center">
            Tidak ada menu yang diizinkan untuk peran Anda.
          </div>
        ) : (
          categories.map((group) => {
            const hasActiveChild = group.items.some((item) => isRouteActive(pathname, item.path));
            const isCollapsed = collapsedGroups[group.category] ?? false;

            return (
              <div key={group.category} className="space-y-1">
                <button
                  type="button"
                  aria-expanded={!isCollapsed}
                  onClick={() => toggleGroup(group.category)}
                  className="w-full min-h-9 flex items-center justify-between px-3 py-1.5 rounded-md text-xs font-semibold text-slate-300 hover:text-white hover:bg-sundawa-navy-light/50 transition-colors"
                >
                  <span className={cn(hasActiveChild && "text-sundawa-gold font-bold")}>
                    {group.category}
                  </span>
                  <ChevronDown
                    aria-hidden="true"
                    className={cn(
                      "w-3.5 h-3.5 transition-transform duration-150",
                      isCollapsed ? "-rotate-90" : "rotate-0"
                    )}
                  />
                </button>
                {!isCollapsed && (
                  <div className="space-y-0.5">
                    {group.items.map((item) => {
                      const isActive = isRouteActive(pathname, item.path);

                      return (
                        <Link
                          key={item.id}
                          href={item.path}
                          aria-current={isActive ? "page" : undefined}
                          onClick={() => setIsOpenMobile(false)}
                          className={cn(
                            "relative flex items-center gap-3 px-3 py-2.5 min-h-10 rounded-lg text-sm transition-colors",
                            isActive
                              ? "bg-sundawa-navy-light text-white font-semibold border-l-[3px] border-sundawa-gold pl-[9px]"
                              : "text-slate-300 hover:text-white hover:bg-sundawa-navy-light/60 font-medium"
                          )}
                        >
                          <DynamicIcon
                            name={item.icon}
                            aria-hidden="true"
                            className={cn(
                              "w-4 h-4 shrink-0",
                              isActive ? "text-sundawa-gold" : "text-slate-400"
                            )}
                          />
                          <span className="truncate">{item.title}</span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </nav>

      <div className="p-4 border-t border-sundawa-navy-light bg-sundawa-navy shrink-0">
        <div className="flex items-center gap-3 mb-3 overflow-hidden">
          <div
            aria-hidden="true"
            className="w-9 h-9 rounded-full bg-sundawa-navy-light border border-sundawa-gold/40 flex items-center justify-center font-bold text-xs text-sundawa-gold shrink-0"
          >
            {currentUser.name
              .split(" ")
              .map((n) => n[0])
              .slice(0, 2)
              .join("")
              .toUpperCase()}
          </div>
          <div className="truncate">
            <p className="text-xs font-semibold text-white truncate">{currentUser.name}</p>
            <p className="text-[11px] text-slate-300 truncate">{currentUser.email}</p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <Badge variant={getRoleVariant(currentUser.roleCode)}>
            <Shield className="w-3 h-3" aria-hidden="true" />
            <span>{currentUser.roleName}</span>
          </Badge>

          <form action={logoutAction}>
            <button
              type="submit"
              aria-label="Keluar dari sesi akun"
              title="Keluar dari sesi"
              className="min-h-11 min-w-11 -my-1.5 inline-flex items-center justify-center rounded-lg text-slate-300 hover:text-rose-300 hover:bg-sundawa-navy-light transition-colors"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <div className="lg:hidden fixed top-2.5 left-3 z-40 print-hidden">
        <button
          type="button"
          onClick={() => setIsOpenMobile(true)}
          aria-expanded={isOpenMobile}
          aria-label="Buka menu navigasi"
          className="min-h-11 px-3 inline-flex items-center gap-2 rounded-lg bg-sundawa-navy text-white text-xs font-semibold shadow-md border border-sundawa-navy-light"
        >
          <Menu className="w-4 h-4 text-sundawa-gold" aria-hidden="true" />
          <span>Menu</span>
        </button>
      </div>

      <aside className="hidden lg:block w-64 shrink-0 h-dvh sticky top-0 border-r border-sundawa-navy-light print-hidden">
        {navContent}
      </aside>

      {isOpenMobile && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Menu navigasi mobile"
          className="fixed inset-0 z-50 lg:hidden flex print-hidden"
        >
          <div
            className="fixed inset-0 bg-sundawa-navy/70 transition-opacity"
            onClick={() => setIsOpenMobile(false)}
          />
          <div className="relative w-72 max-w-[85vw] h-dvh z-10 shadow-2xl">{navContent}</div>
        </div>
      )}
    </>
  );
}
