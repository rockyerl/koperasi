import React from "react";
import { requirePermission } from "@/lib/auth/context";
import { getAllLoans, getAllInstallments, DebtBookView } from "@/features/loans";

export default async function BukuHutangPage() {
  await requirePermission("loans.read");
  const [loans, installments] = await Promise.all([getAllLoans(), getAllInstallments()]);

  return <DebtBookView loans={loans} installments={installments} />;
}
