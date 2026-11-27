import { sqliteTable, text, integer, real, index } from "drizzle-orm/sqlite-core";
import { relations } from "drizzle-orm";

// ---------------------------------------------------------------------------
// Core RBAC & Auth Tables (SUNDAWA Standard)
// ---------------------------------------------------------------------------
export const roles = sqliteTable("roles", {
  id: text("id").primaryKey(),
  name: text("name").notNull().unique(),
  code: text("code").notNull().unique(),
  description: text("description"),
  isSystem: integer("is_system", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

export const permissions = sqliteTable("permissions", {
  id: text("id").primaryKey(),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  group: text("group").notNull(),
  description: text("description"),
});

export const rolePermissions = sqliteTable(
  "role_permissions",
  {
    id: text("id").primaryKey(),
    roleId: text("role_id")
      .notNull()
      .references(() => roles.id, { onDelete: "cascade" }),
    permissionId: text("permission_id")
      .notNull()
      .references(() => permissions.id, { onDelete: "cascade" }),
  },
  (table) => [
    index("idx_role_perms_role").on(table.roleId),
    index("idx_role_perms_perm").on(table.permissionId),
  ]
);

export const navigationMenus = sqliteTable(
  "navigation_menus",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    path: text("path").notNull(),
    icon: text("icon").notNull(),
    requiredPermission: text("required_permission").notNull(),
    category: text("category").notNull().default("General"),
    sortOrder: integer("sort_order").notNull().default(0),
    isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  },
  (table) => [index("idx_nav_active_sort").on(table.isActive, table.sortOrder)]
);

export const users = sqliteTable(
  "users",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    passwordHash: text("password_hash").notNull(),
    roleId: text("role_id")
      .notNull()
      .references(() => roles.id),
    isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [
    index("idx_users_role_active").on(table.roleId, table.isActive),
    index("idx_users_created_at").on(table.createdAt),
  ]
);

export const auditLogs = sqliteTable(
  "audit_logs",
  {
    id: text("id").primaryKey(),
    actorId: text("actor_id"),
    actorEmail: text("actor_email"),
    action: text("action").notNull(),
    resource: text("resource").notNull(),
    details: text("details"),
    ipAddress: text("ip_address"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [
    index("idx_audit_created_at").on(table.createdAt),
    index("idx_audit_actor").on(table.actorId),
  ]
);

// ---------------------------------------------------------------------------
// SIKO Single-Branch Profile & Master Data Tables
// ---------------------------------------------------------------------------
export const cooperativeProfile = sqliteTable("cooperative_profile", {
  id: text("id").primaryKey(),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  bankName: text("bank_name").notNull().default("BCA"),
  accountNumber: text("account_number").notNull(),
  address: text("address").notNull().default(""),
  phone: text("phone").notNull().default(""),
  email: text("email").notNull().default(""),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

export const businessUnits = sqliteTable("business_units", {
  id: text("id").primaryKey(),
  name: text("name").notNull().unique(),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

export const subBusinessUnits = sqliteTable(
  "sub_business_units",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    businessUnitId: text("business_unit_id").references(() => businessUnits.id, {
      onDelete: "set null",
    }),
    isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [index("idx_subbu_bu").on(table.businessUnitId)]
);

export const echelons = sqliteTable("echelons", {
  id: text("id").primaryKey(),
  name: text("name").notNull().unique(),
  mandatoryDeduction: integer("mandatory_deduction").notNull().default(0),
  voluntaryDeduction: integer("voluntary_deduction").notNull().default(0),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

export const members = sqliteTable(
  "members",
  {
    id: text("id").primaryKey(),
    nip: text("nip").notNull().unique(),
    nik: text("nik").notNull(),
    name: text("name").notNull(),
    position: text("position").notNull(),
    echelonId: text("echelon_id")
      .notNull()
      .references(() => echelons.id),
    businessUnitId: text("business_unit_id").references(() => businessUnits.id, {
      onDelete: "set null",
    }),
    subBusinessUnitId: text("sub_business_unit_id").references(() => subBusinessUnits.id, {
      onDelete: "set null",
    }),
    email: text("email").notNull().unique(),
    phone: text("phone"),
    address: text("address"),
    maritalStatus: text("marital_status"),
    religion: text("religion"),
    pinHash: text("pin_hash"),
    bankName: text("bank_name").notNull().default("BCA"),
    bankAccountNumber: text("bank_account_number").notNull().default(""),
    bankAccountHolder: text("bank_account_holder").notNull().default(""),
    monthlySalary: integer("monthly_salary").notNull().default(8000000),
    isRelatedParty: integer("is_related_party", { mode: "boolean" }).default(false),
    pdpConsentAt: integer("pdp_consent_at", { mode: "timestamp_ms" }),
    invitationStatus: text("invitation_status").notNull().default("BELUM_DIKIRIM"), // BELUM_DIKIRIM | TERKIRIM | TERDAFTAR
    status: text("status").notNull().default("AKTIF"), // AKTIF | TIDAK_AKTIF | DITANGGUHKAN
    joinedAt: text("joined_at").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [
    index("idx_members_status").on(table.status),
    index("idx_members_echelon").on(table.echelonId),
    index("idx_members_bu").on(table.businessUnitId),
  ]
);

export const memberBankAccounts = sqliteTable(
  "member_bank_accounts",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    bankName: text("bank_name").notNull(),
    accountNumber: text("account_number").notNull(),
    accountHolder: text("account_holder").notNull(),
    isPrimary: integer("is_primary", { mode: "boolean" }).notNull().default(false),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [index("idx_member_banks_member").on(table.memberId)]
);

export const memberDocuments = sqliteTable(
  "member_documents",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    docType: text("doc_type").notNull(), // KTP | KK | SLIP_GAJI | BUKU_REKENING | NPWP
    title: text("title").notNull(),
    objectKey: text("object_key").notNull(),
    fileName: text("file_name").notNull(),
    status: text("status").notNull().default("MENUNGGU"), // TERVERIFIKASI | MENUNGGU
    uploadedAt: text("uploaded_at").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [index("idx_member_docs_member").on(table.memberId)]
);

// ---------------------------------------------------------------------------
// SIKO Simpanan & SHU Tables (Single Branch)
// ---------------------------------------------------------------------------
export const savingsTransactions = sqliteTable(
  "savings_transactions",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    type: text("type").notNull(), // POKOK | WAJIB | SUKARELA_PAYROLL | SUKARELA_TRANSFER
    direction: text("direction").notNull().default("SETORAN"), // SETORAN | PENARIKAN
    amount: integer("amount").notNull(),
    balanceAfter: integer("balance_after").notNull().default(0),
    transactionDate: text("transaction_date").notNull(), // YYYY-MM-DD
    periodMonth: text("period_month").notNull(), // YYYY-MM
    status: text("status").notNull().default("PENDING"), // PENDING | CONFIRMED
    confirmedBy: text("confirmed_by"),
    confirmedAt: integer("confirmed_at", { mode: "timestamp_ms" }),
    transferProofRef: text("transfer_proof_ref"),
    notes: text("notes"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [
    index("idx_savings_type_date").on(table.type, table.transactionDate),
    index("idx_savings_date").on(table.transactionDate),
    index("idx_savings_member_status").on(table.memberId, table.status),
    index("idx_savings_status_dir").on(table.status, table.direction),
  ]
);

export const shuDistributions = sqliteTable(
  "shu_distributions",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    echelonId: text("echelon_id").references(() => echelons.id, { onDelete: "set null" }),
    fiscalYear: integer("fiscal_year").notNull(),
    amount: integer("amount").notNull(),
    distributionDate: text("distribution_date").notNull(),
    status: text("status").notNull().default("PENDING"), // PENDING | CONFIRMED
    confirmedBy: text("confirmed_by"),
    confirmedAt: integer("confirmed_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [
    index("idx_shu_year_date").on(table.fiscalYear, table.distributionDate),
    index("idx_shu_member_status").on(table.memberId, table.status),
  ]
);

// ---------------------------------------------------------------------------
// SIKO Pinjaman, Cicilan, Pelunasan & Penarikan Tables (Single Branch)
// ---------------------------------------------------------------------------
export const loans = sqliteTable(
  "loans",
  {
    id: text("id").primaryKey(),
    transactionCode: text("transaction_code").notNull().unique(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    requestedAmount: integer("requested_amount").notNull(),
    approvedAmount: integer("approved_amount").notNull(),
    tenorMonths: integer("tenor_months").notNull(),
    interestMethod: text("interest_method").notNull().default("FLAT"), // FLAT | EFEKTIF
    annualInterestRate: real("annual_interest_rate").notNull().default(10.0),
    adminFee: integer("admin_fee").notNull().default(0),
    riskSavings: integer("risk_savings").notNull().default(0),
    totalInterest: integer("total_interest").notNull().default(0),
    totalPayable: integer("total_payable").notNull().default(0),
    monthlyInstallment: integer("monthly_installment").notNull().default(0),
    disbursedAmount: integer("disbursed_amount").notNull().default(0),
    remainingPrincipal: integer("remaining_principal").notNull().default(0),
    remainingInterest: integer("remaining_interest").notNull().default(0),
    bankName: text("bank_name").notNull(),
    bankAccountNumber: text("bank_account_number").notNull(),
    bankAccountHolder: text("bank_account_holder").notNull(),
    sourceAccount: text("source_account"),
    transferProofRef: text("transfer_proof_ref"),
    status: text("status").notNull().default("PENDING_APPROVAL"), // PENDING_APPROVAL | REVISED | APPROVED | DISBURSED | ACTIVE | PAID_OFF | REJECTED
    applicationDate: text("application_date").notNull(),
    disbursedDate: text("disbursed_date"),
    createdBy: text("created_by"),
    reviewedBy: text("reviewed_by"),
    reviewedAt: integer("reviewed_at", { mode: "timestamp_ms" }),
    reviewNote: text("review_note"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [
    index("idx_loans_app_date").on(table.applicationDate),
    index("idx_loans_status_date").on(table.status, table.applicationDate),
    index("idx_loans_member_status").on(table.memberId, table.status),
  ]
);

export const loanDocuments = sqliteTable(
  "loan_documents",
  {
    id: text("id").primaryKey(),
    loanId: text("loan_id")
      .notNull()
      .references(() => loans.id, { onDelete: "cascade" }),
    docType: text("doc_type").notNull(), // BUKU_REKENING | SLIP_GAJI | KTP | KK | SURAT_PERNYATAAN_KUASA
    fileName: text("file_name").notNull(),
    status: text("status").notNull().default("TERVERIFIKASI"), // TERVERIFIKASI | MENUNGGU
    uploadedAt: text("uploaded_at").notNull(),
  },
  (table) => [index("idx_loan_docs_loan").on(table.loanId)]
);

export const loanInstallments = sqliteTable(
  "loan_installments",
  {
    id: text("id").primaryKey(),
    loanId: text("loan_id")
      .notNull()
      .references(() => loans.id, { onDelete: "cascade" }),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    installmentNumber: integer("installment_number").notNull(),
    paymentMethod: text("payment_method").notNull().default("REGULAR"), // REGULAR | PAY_LATER
    principalAmount: integer("principal_amount").notNull(),
    interestAmount: integer("interest_amount").notNull(),
    totalAmount: integer("total_amount").notNull(),
    dueDate: text("due_date").notNull(),
    paidDate: text("paid_date"),
    status: text("status").notNull().default("UNPAID"), // UNPAID | PENDING_CONFIRMATION | CONFIRMED
    confirmedBy: text("confirmed_by"),
    confirmedAt: integer("confirmed_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [
    index("idx_inst_loan_status_due").on(table.loanId, table.status, table.dueDate),
    index("idx_inst_due_num").on(table.dueDate, table.installmentNumber),
    index("idx_inst_status").on(table.status),
    index("idx_inst_member_status").on(table.memberId, table.status),
  ]
);

export const loanSettlements = sqliteTable(
  "loan_settlements",
  {
    id: text("id").primaryKey(),
    loanId: text("loan_id")
      .notNull()
      .references(() => loans.id, { onDelete: "cascade" }),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    settlementType: text("settlement_type").notNull().default("SETORAN"), // SETORAN | TOP_UP
    periodRange: text("period_range").notNull(),
    remainingAmount: integer("remaining_amount").notNull(),
    penaltyRate: real("penalty_rate").notNull().default(3.0),
    penaltyAmount: integer("penalty_amount").notNull(),
    totalPayment: integer("total_payment").notNull(),
    bankName: text("bank_name").notNull(),
    bankAccountNumber: text("bank_account_number").notNull(),
    bankAccountHolder: text("bank_account_holder").notNull(),
    requestDate: text("request_date").notNull(),
    approvalStatus: text("approval_status").notNull().default("PENDING"), // PENDING | APPROVED | REJECTED
    paymentStatus: text("payment_status").notNull().default("PENDING"), // PENDING | CONFIRMED
    approvedBy: text("approved_by"),
    approvedAt: integer("approved_at", { mode: "timestamp_ms" }),
    confirmedBy: text("confirmed_by"),
    confirmedAt: integer("confirmed_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [
    index("idx_settle_req_date").on(table.requestDate),
    index("idx_settle_approval_payment").on(table.approvalStatus, table.paymentStatus),
    index("idx_settle_loan").on(table.loanId),
  ]
);

export const withdrawalRequests = sqliteTable(
  "withdrawal_requests",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    savingsType: text("savings_type").notNull().default("SUKARELA"), // POKOK | WAJIB | SUKARELA
    amount: integer("amount").notNull(),
    bankName: text("bank_name").notNull(),
    bankAccountNumber: text("bank_account_number").notNull(),
    bankAccountHolder: text("bank_account_holder").notNull(),
    transferProofRef: text("transfer_proof_ref"),
    batchCode: text("batch_code"),
    requestDate: text("request_date").notNull(),
    status: text("status").notNull().default("PENDING"), // PENDING | APPROVED | DISBURSED | REJECTED
    createdBy: text("created_by"),
    reviewedBy: text("reviewed_by"),
    reviewedAt: integer("reviewed_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [
    index("idx_wd_req_date").on(table.requestDate),
    index("idx_wd_member_status").on(table.memberId, table.status),
    index("idx_wd_status").on(table.status),
  ]
);

// ---------------------------------------------------------------------------
// SIKO Settings Tables (Bunga & Pemetaan Akun COA)
// ---------------------------------------------------------------------------
export const interestSettings = sqliteTable(
  "interest_settings",
  {
    id: text("id").primaryKey(),
    scope: text("scope").notNull(), // SIMPANAN | PINJAMAN
    category: text("category").notNull().unique(), // SIMPANAN_POKOK | SIMPANAN_WAJIB | SIMPANAN_SUKARELA | PINJAMAN
    label: text("label").notNull(),
    interestType: text("interest_type").notNull().default("FLAT"), // FLAT | EFEKTIF | PROGRESIF
    ratePercent: real("rate_percent").notNull().default(0),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [index("idx_interest_scope").on(table.scope)]
);

export const accountMappings = sqliteTable(
  "account_mappings",
  {
    id: text("id").primaryKey(),
    scope: text("scope").notNull(), // SIMPANAN | PINJAMAN
    mappingKey: text("mapping_key").notNull().unique(),
    label: text("label").notNull(),
    accountCode: text("account_code").notNull(),
    accountName: text("account_name").notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [index("idx_acc_map_scope").on(table.scope)]
);

// ---------------------------------------------------------------------------
// SIKO Lean Accounting Tables (COA, Cash/Bank, Auto-Journal, Period Lock)
// ---------------------------------------------------------------------------
export const chartOfAccounts = sqliteTable(
  "chart_of_accounts",
  {
    id: text("id").primaryKey(),
    code: text("code").notNull().unique(),
    name: text("name").notNull(),
    accountType: text("account_type").notNull(), // ASET | KEWAJIBAN | EKUITAS | PENDAPATAN | BEBAN
    normalBalance: text("normal_balance").notNull(), // DEBIT | KREDIT
    openingBalance: integer("opening_balance").notNull().default(0),
    isSystem: integer("is_system", { mode: "boolean" }).notNull().default(false),
    isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [index("idx_coa_type_active").on(table.accountType, table.isActive)]
);

export const cashBankAccounts = sqliteTable(
  "cash_bank_accounts",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    bankName: text("bank_name").notNull(),
    accountNumber: text("account_number").notNull(),
    coaCode: text("coa_code").notNull(),
    purpose: text("purpose").notNull().default(""),
    isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [index("idx_cb_coa").on(table.coaCode)]
);

export const journalEntries = sqliteTable(
  "journal_entries",
  {
    id: text("id").primaryKey(),
    journalNumber: text("journal_number").notNull().unique(),
    entryDate: text("entry_date").notNull(), // YYYY-MM-DD
    periodMonth: text("period_month").notNull(), // YYYY-MM
    description: text("description").notNull(),
    sourceType: text("source_type").notNull(), // AUTO_SAVINGS | AUTO_LOAN_DISBURSE | AUTO_INSTALLMENT | AUTO_SETTLEMENT | AUTO_WITHDRAWAL | AUTO_SHU | CASH_IN | CASH_OUT | ACCRUAL_SAVINGS_INTEREST | MANUAL_ADJUSTMENT
    sourceKey: text("source_key").unique(),
    totalDebit: integer("total_debit").notNull().default(0),
    totalCredit: integer("total_credit").notNull().default(0),
    createdBy: text("created_by").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [
    index("idx_jrn_date_created").on(table.entryDate, table.createdAt),
    index("idx_jrn_period").on(table.periodMonth),
    index("idx_jrn_source_type").on(table.sourceType),
  ]
);

export const journalLines = sqliteTable(
  "journal_lines",
  {
    id: text("id").primaryKey(),
    journalId: text("journal_id")
      .notNull()
      .references(() => journalEntries.id, { onDelete: "cascade" }),
    accountCode: text("account_code").notNull(),
    accountName: text("account_name").notNull(),
    debit: integer("debit").notNull().default(0),
    credit: integer("credit").notNull().default(0),
    memo: text("memo"),
  },
  (table) => [
    index("idx_jline_journal").on(table.journalId),
    index("idx_jline_account").on(table.accountCode),
  ]
);

export const accountingPeriods = sqliteTable("accounting_periods", {
  id: text("id").primaryKey(),
  periodMonth: text("period_month").notNull().unique(), // YYYY-MM
  isClosed: integer("is_closed", { mode: "boolean" }).notNull().default(false),
  closedBy: text("closed_by"),
  closedAt: integer("closed_at", { mode: "timestamp_ms" }),
});

// ---------------------------------------------------------------------------
// Drizzle Relations
// ---------------------------------------------------------------------------
export const rolesRelations = relations(roles, ({ many }) => ({
  users: many(users),
  rolePermissions: many(rolePermissions),
}));

export const permissionsRelations = relations(permissions, ({ many }) => ({
  rolePermissions: many(rolePermissions),
}));

export const rolePermissionsRelations = relations(rolePermissions, ({ one }) => ({
  role: one(roles, {
    fields: [rolePermissions.roleId],
    references: [roles.id],
  }),
  permission: one(permissions, {
    fields: [rolePermissions.permissionId],
    references: [permissions.id],
  }),
}));

export const usersRelations = relations(users, ({ one }) => ({
  role: one(roles, {
    fields: [users.roleId],
    references: [roles.id],
  }),
}));

export const businessUnitsRelations = relations(businessUnits, ({ many }) => ({
  subBusinessUnits: many(subBusinessUnits),
}));

export const subBusinessUnitsRelations = relations(subBusinessUnits, ({ one }) => ({
  businessUnit: one(businessUnits, {
    fields: [subBusinessUnits.businessUnitId],
    references: [businessUnits.id],
  }),
}));

export const membersRelations = relations(members, ({ one, many }) => ({
  echelon: one(echelons, {
    fields: [members.echelonId],
    references: [echelons.id],
  }),
  businessUnit: one(businessUnits, {
    fields: [members.businessUnitId],
    references: [businessUnits.id],
  }),
  bankAccounts: many(memberBankAccounts),
  documents: many(memberDocuments),
  savingsTransactions: many(savingsTransactions),
  loans: many(loans),
}));

export const memberBankAccountsRelations = relations(memberBankAccounts, ({ one }) => ({
  member: one(members, {
    fields: [memberBankAccounts.memberId],
    references: [members.id],
  }),
}));

export const memberDocumentsRelations = relations(memberDocuments, ({ one }) => ({
  member: one(members, {
    fields: [memberDocuments.memberId],
    references: [members.id],
  }),
}));

export const loansRelations = relations(loans, ({ one, many }) => ({
  member: one(members, {
    fields: [loans.memberId],
    references: [members.id],
  }),
  documents: many(loanDocuments),
  installments: many(loanInstallments),
  settlements: many(loanSettlements),
}));

// ---------------------------------------------------------------------------
// Exported Inferred Types
// ---------------------------------------------------------------------------
export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Role = typeof roles.$inferSelect;
export type NewRole = typeof roles.$inferInsert;
export type Permission = typeof permissions.$inferSelect;
export type NavigationMenu = typeof navigationMenus.$inferSelect;
export type AuditLog = typeof auditLogs.$inferSelect;

export type CooperativeProfile = typeof cooperativeProfile.$inferSelect;
export type BusinessUnit = typeof businessUnits.$inferSelect;
export type SubBusinessUnit = typeof subBusinessUnits.$inferSelect;
export type Echelon = typeof echelons.$inferSelect;
export type Member = typeof members.$inferSelect;
export type MemberBankAccount = typeof memberBankAccounts.$inferSelect;
export type MemberDocument = typeof memberDocuments.$inferSelect;
export type SavingsTransaction = typeof savingsTransactions.$inferSelect;
export type ShuDistribution = typeof shuDistributions.$inferSelect;
export type Loan = typeof loans.$inferSelect;
export type LoanDocument = typeof loanDocuments.$inferSelect;
export type LoanInstallment = typeof loanInstallments.$inferSelect;
export type LoanSettlement = typeof loanSettlements.$inferSelect;
export type WithdrawalRequest = typeof withdrawalRequests.$inferSelect;
export type InterestSetting = typeof interestSettings.$inferSelect;
export type AccountMapping = typeof accountMappings.$inferSelect;
export type ChartOfAccount = typeof chartOfAccounts.$inferSelect;
export type CashBankAccount = typeof cashBankAccounts.$inferSelect;
export type JournalEntry = typeof journalEntries.$inferSelect;
export type JournalLine = typeof journalLines.$inferSelect;
export type AccountingPeriod = typeof accountingPeriods.$inferSelect;
