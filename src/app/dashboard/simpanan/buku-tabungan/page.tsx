import React from "react";
import { requirePermission } from "@/lib/auth/context";
import { getAllSavingsTransactions, PassbookView } from "@/features/savings";
import { getMembersWithDetails } from "@/features/master-data";

export default async function BukuTabunganPage() {
  await requirePermission("savings.read");
  const [transactions, members] = await Promise.all([
    getAllSavingsTransactions(),
    getMembersWithDetails(),
  ]);

  return <PassbookView transactions={transactions} members={members} />;
}
