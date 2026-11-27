import { db } from "@/db";
import { withdrawalRequests, members } from "@/db/schema";
import { desc, eq } from "drizzle-orm";

export interface WithdrawalRow {
  id: string;
  memberId: string;
  nip: string;
  memberName: string;
  savingsType: string;
  amount: number;
  bankName: string;
  bankAccountNumber: string;
  bankAccountHolder: string;
  transferProofRef: string | null;
  batchCode: string | null;
  requestDate: string;
  status: string;
  createdBy: string | null;
}

export async function getAllWithdrawalRequests(): Promise<WithdrawalRow[]> {
  const rows = await db
    .select({
      id: withdrawalRequests.id,
      memberId: withdrawalRequests.memberId,
      nip: members.nip,
      memberName: members.name,
      savingsType: withdrawalRequests.savingsType,
      amount: withdrawalRequests.amount,
      bankName: withdrawalRequests.bankName,
      bankAccountNumber: withdrawalRequests.bankAccountNumber,
      bankAccountHolder: withdrawalRequests.bankAccountHolder,
      transferProofRef: withdrawalRequests.transferProofRef,
      batchCode: withdrawalRequests.batchCode,
      requestDate: withdrawalRequests.requestDate,
      status: withdrawalRequests.status,
      createdBy: withdrawalRequests.createdBy,
    })
    .from(withdrawalRequests)
    .leftJoin(members, eq(withdrawalRequests.memberId, members.id))
    .orderBy(desc(withdrawalRequests.requestDate));

  return rows.map((r) => ({
    ...r,
    nip: r.nip ?? "-",
    memberName: r.memberName ?? "-",
  }));
}
