import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { DepositForm } from "@/features/member-portal/components/deposit-form";

export default function AddSavingsPage() {
  return (
    <div className="space-y-5">
      <Link
        href="/anggota/simpanan"
        className="inline-flex items-center gap-1 text-sm text-sundawa-muted min-h-11"
      >
        <ChevronLeft className="w-4 h-4" aria-hidden="true" /> Kembali
      </Link>
      <h1 className="text-xl font-bold text-sundawa-text">Tambah Simpanan</h1>
      <DepositForm />
    </div>
  );
}
