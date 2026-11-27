import React from "react";
import type { SessionPayload } from "@/lib/auth/session";
import { Badge } from "@/shared";
import { ShieldCheck, Building2 } from "lucide-react";

interface HeaderProps {
  currentUser: SessionPayload;
}

export function Header({ currentUser }: HeaderProps) {
  return (
    <header className="h-16 shrink-0 bg-white border-b border-sundawa-border px-4 sm:px-6 flex items-center justify-between sticky top-0 z-30 print-hidden">
      <div className="pl-20 lg:pl-0 min-w-0">
        <p className="text-sm sm:text-base font-bold text-sundawa-text tracking-tight truncate">
          SIKO: Sistem Informasi Koperasi Simpan Pinjam
        </p>
        <p className="text-xs text-sundawa-muted hidden sm:block truncate">
          Operasional Simpanan, Pinjaman, Persetujuan, dan Akuntansi Satu Cabang
        </p>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-sundawa-bg border border-sundawa-border text-sundawa-text text-xs font-medium">
          <Building2 className="w-3.5 h-3.5 text-brand-600" aria-hidden="true" />
          <span>Kantor Utama KSP</span>
        </div>

        <Badge
          variant={currentUser.roleCode === "SUPER_ADMIN" ? "gold" : "default"}
          className="py-1 px-3"
        >
          <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{currentUser.roleName}</span>
        </Badge>
      </div>
    </header>
  );
}
