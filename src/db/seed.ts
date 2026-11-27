import * as dotenv from "dotenv";
dotenv.config();

import { createClient } from "@libsql/client";
import { inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/libsql";
import * as bcrypt from "bcryptjs";
import { randomUUID } from "crypto";
import * as schema from "./schema";
import { buildAutoJournalLines, type KspCoaMap } from "../features/accounting/calculations";

const dbUrl = process.env.DATABASE_URL || "file:local.db";
const dbAuthToken = process.env.DATABASE_AUTH_TOKEN || undefined;
const client = createClient({ url: dbUrl, authToken: dbAuthToken });
const db = drizzle(client, { schema });

async function seed() {
  console.log("🌱 Starting SIKO (Koperasi Simpan Pinjam - Single Branch) database seeding...");

  const now = new Date();

  // 1. Permissions Definition (SIKO Single-Branch + Core RBAC)
  const permissionsList = [
    {
      id: "perm-dash-view",
      code: "dashboard.view",
      name: "Lihat Dashboard KSP",
      group: "Utama",
      description: "Akses halaman ringkasan KPI anggota, simpanan, pinjaman, dan grafik bunga",
    },
    {
      id: "perm-sav-read",
      code: "savings.read",
      name: "Lihat Data Simpanan & Buku Tabungan",
      group: "Simpanan",
      description: "Melihat simpanan pokok, wajib, sukarela, SHU, dan buku tabungan",
    },
    {
      id: "perm-sav-confirm",
      code: "savings.confirm",
      name: "Konfirmasi Pembayaran Simpanan & SHU",
      group: "Simpanan",
      description: "Mengonfirmasi potongan gaji/transfer simpanan dan menambah distribusi SHU",
    },
    {
      id: "perm-loan-read",
      code: "loans.read",
      name: "Lihat Monitor Pinjaman & Buku Hutang",
      group: "Pinjaman",
      description: "Melihat monitor pinjaman, cicilan, pelunasan dipercepat, dan buku hutang",
    },
    {
      id: "perm-loan-confirm",
      code: "loans.confirm",
      name: "Konfirmasi Cicilan, Import & Pelunasan",
      group: "Pinjaman",
      description: "Mengonfirmasi pembayaran cicilan, import cicilan, dan pelunasan dipercepat",
    },
    {
      id: "perm-app-loans",
      code: "approvals.loans",
      name: "Approval & Pencairan Pinjaman",
      group: "Approval",
      description: "Menyetujui/merevisi pengajuan pinjaman dan mengunggah bukti transfer pencairan",
    },
    {
      id: "perm-app-withdrawals",
      code: "approvals.withdrawals",
      name: "Approval Penarikan & Export Pencairan",
      group: "Approval",
      description:
        "Menyetujui penarikan simpanan, upload bukti transfer, dan export batch pencairan",
    },
    {
      id: "perm-app-settlements",
      code: "approvals.settlements",
      name: "Approval & Revisi Pelunasan Dipercepat",
      group: "Approval",
      description: "Menyetujui, menyunting nominal, dan merevisi penalti pelunasan dipercepat",
    },
    {
      id: "perm-master-members-read",
      code: "master.members.read",
      name: "Lihat Master Data Anggota",
      group: "Master Data",
      description: "Melihat daftar anggota koperasi beserta status dan undangan",
    },
    {
      id: "perm-master-members-manage",
      code: "master.members.manage",
      name: "Kelola Anggota & Kirim Undangan",
      group: "Master Data",
      description: "Menambah/mengubah data anggota dan mengirim undangan aktivasi",
    },
    {
      id: "perm-master-org-read",
      code: "master.org.read",
      name: "Lihat Profil Koperasi & Struktur",
      group: "Master Data",
      description: "Melihat profil koperasi, unit bisnis, sub unit bisnis, dan eselon",
    },
    {
      id: "perm-master-org-manage",
      code: "master.org.manage",
      name: "Kelola Profil Koperasi & Struktur",
      group: "Master Data",
      description: "Mengubah profil koperasi dan CRUD unit bisnis, sub unit bisnis, serta eselon",
    },
    {
      id: "perm-settings-manage",
      code: "settings.manage",
      name: "Kelola Pengaturan Bunga & Pemetaan Akun",
      group: "Pengaturan",
      description: "Mengatur suku bunga simpanan, bunga pinjaman, dan pemetaan akun COA",
    },
    {
      id: "perm-acc-read",
      code: "accounting.read",
      name: "Lihat Akuntansi & Laporan Keuangan",
      group: "Akuntansi",
      description:
        "Melihat kas & bank, AR pinjaman, AP simpanan, jurnal umum, buku besar, COA, neraca saldo, laba rugi (PHU), dan neraca",
    },
    {
      id: "perm-acc-manage",
      code: "accounting.manage",
      name: "Kelola Jurnal, Kas/Bank, COA & Tutup Buku",
      group: "Akuntansi",
      description:
        "Mencatat kas masuk/keluar, sinkronisasi jurnal otomatis, jurnal penyesuaian, akrual bunga simpanan, kelola COA, dan tutup buku",
    },
    {
      id: "perm-users-read",
      code: "users.read",
      name: "Lihat Daftar Pengguna",
      group: "Administrasi & RBAC",
      description: "Akses melihat menu dan data pengguna admin sistem",
    },
    {
      id: "perm-users-create",
      code: "users.create",
      name: "Tambah Pengguna",
      group: "Administrasi & RBAC",
      description: "Kemampuan membuat akun pengguna admin baru",
    },
    {
      id: "perm-users-edit",
      code: "users.edit",
      name: "Ubah Pengguna",
      group: "Administrasi & RBAC",
      description: "Kemampuan memperbarui data dan status pengguna admin",
    },
    {
      id: "perm-users-delete",
      code: "users.delete",
      name: "Hapus Pengguna",
      group: "Administrasi & RBAC",
      description: "Kemampuan menghapus akun pengguna admin",
    },
    {
      id: "perm-roles-read",
      code: "roles.read",
      name: "Lihat Role & Hak Akses",
      group: "Administrasi & RBAC",
      description: "Akses melihat menu dan data role/peran",
    },
    {
      id: "perm-roles-manage",
      code: "roles.manage",
      name: "Kelola Role & Permissions",
      group: "Administrasi & RBAC",
      description: "Kemampuan membuat, mengedit izin menu, dan menghapus role",
    },
    {
      id: "perm-reports-view",
      code: "reports.view",
      name: "Lihat Laporan & Audit Trail",
      group: "Administrasi & RBAC",
      description: "Akses ke menu laporan rekapitulasi dan jejak audit sistem",
    },
    {
      id: "perm-member-portal",
      code: "member.portal",
      name: "Akses Portal Anggota Mobile PWA",
      group: "Portal Anggota",
      description:
        "Akses penuh ke aplikasi PWA anggota untuk simpanan, pinjaman, riwayat, dan profil mandiri",
    },
  ];

  console.log("-> Seeding permissions...");
  await db.delete(schema.rolePermissions);
  await db.delete(schema.permissions);
  await db.insert(schema.permissions).values(permissionsList);

  // 2. Dynamic Navigation Menus (Single Branch - separate route per menu)
  const menusList = [
    {
      id: "menu-dashboard",
      title: "Dashboard",
      path: "/dashboard",
      icon: "LayoutDashboard",
      requiredPermission: "dashboard.view",
      category: "Utama",
      sortOrder: 1,
      isActive: true,
    },
    {
      id: "menu-sav-pokok",
      title: "Simpanan Pokok",
      path: "/dashboard/simpanan/pokok",
      icon: "Wallet",
      requiredPermission: "savings.read",
      category: "Simpanan",
      sortOrder: 2,
      isActive: true,
    },
    {
      id: "menu-sav-wajib",
      title: "Simpanan Wajib",
      path: "/dashboard/simpanan/wajib",
      icon: "PiggyBank",
      requiredPermission: "savings.read",
      category: "Simpanan",
      sortOrder: 3,
      isActive: true,
    },
    {
      id: "menu-sav-sukarela",
      title: "Simpanan Sukarela",
      path: "/dashboard/simpanan/sukarela",
      icon: "Coins",
      requiredPermission: "savings.read",
      category: "Simpanan",
      sortOrder: 4,
      isActive: true,
    },
    {
      id: "menu-sav-shu",
      title: "Sisa Hasil Usaha",
      path: "/dashboard/simpanan/shu",
      icon: "Award",
      requiredPermission: "savings.read",
      category: "Simpanan",
      sortOrder: 5,
      isActive: true,
    },
    {
      id: "menu-sav-buku",
      title: "Buku Tabungan",
      path: "/dashboard/simpanan/buku-tabungan",
      icon: "BookOpen",
      requiredPermission: "savings.read",
      category: "Simpanan",
      sortOrder: 6,
      isActive: true,
    },
    {
      id: "menu-loan-monitor",
      title: "Monitor Pinjaman",
      path: "/dashboard/pinjaman",
      icon: "Landmark",
      requiredPermission: "loans.read",
      category: "Pinjaman",
      sortOrder: 7,
      isActive: true,
    },
    {
      id: "menu-loan-cicilan",
      title: "Pembayaran Cicilan",
      path: "/dashboard/pinjaman/cicilan",
      icon: "Receipt",
      requiredPermission: "loans.read",
      category: "Pinjaman",
      sortOrder: 8,
      isActive: true,
    },
    {
      id: "menu-loan-pelunasan",
      title: "Pelunasan Dipercepat",
      path: "/dashboard/pinjaman/pelunasan",
      icon: "CheckCircle2",
      requiredPermission: "loans.read",
      category: "Pinjaman",
      sortOrder: 9,
      isActive: true,
    },
    {
      id: "menu-loan-buku-hutang",
      title: "Buku Hutang",
      path: "/dashboard/pinjaman/buku-hutang",
      icon: "BookMarked",
      requiredPermission: "loans.read",
      category: "Pinjaman",
      sortOrder: 10,
      isActive: true,
    },
    {
      id: "menu-app-pinjaman",
      title: "Approval Pinjaman",
      path: "/dashboard/approval/pinjaman",
      icon: "FileCheck2",
      requiredPermission: "approvals.loans",
      category: "Approval",
      sortOrder: 11,
      isActive: true,
    },
    {
      id: "menu-app-penarikan",
      title: "Approval Penarikan",
      path: "/dashboard/approval/penarikan",
      icon: "ArrowDownToLine",
      requiredPermission: "approvals.withdrawals",
      category: "Approval",
      sortOrder: 12,
      isActive: true,
    },
    {
      id: "menu-app-pelunasan",
      title: "Approval Pelunasan",
      path: "/dashboard/approval/pelunasan",
      icon: "BadgeCheck",
      requiredPermission: "approvals.settlements",
      category: "Approval",
      sortOrder: 13,
      isActive: true,
    },
    // Akuntansi KSP (Lean & Automated - Separate Route per Menu + AR Pinjaman & AP Simpanan)
    {
      id: "menu-acc-kas-bank",
      title: "Kas & Bank",
      path: "/dashboard/akuntansi/kas-bank",
      icon: "Landmark",
      requiredPermission: "accounting.read",
      category: "Akuntansi",
      sortOrder: 14,
      isActive: true,
    },
    {
      id: "menu-acc-ar-pinjaman",
      title: "AR Pinjaman (Piutang)",
      path: "/dashboard/akuntansi/ar-pinjaman",
      icon: "TrendingUp",
      requiredPermission: "accounting.read",
      category: "Akuntansi",
      sortOrder: 15,
      isActive: true,
    },
    {
      id: "menu-acc-ap-simpanan",
      title: "AP Simpanan (Kewajiban)",
      path: "/dashboard/akuntansi/ap-simpanan",
      icon: "Coins",
      requiredPermission: "accounting.read",
      category: "Akuntansi",
      sortOrder: 16,
      isActive: true,
    },
    {
      id: "menu-acc-jurnal",
      title: "Jurnal Umum",
      path: "/dashboard/akuntansi/jurnal",
      icon: "ScrollText",
      requiredPermission: "accounting.read",
      category: "Akuntansi",
      sortOrder: 17,
      isActive: true,
    },
    {
      id: "menu-acc-buku-besar",
      title: "Buku Besar (GL)",
      path: "/dashboard/akuntansi/buku-besar",
      icon: "BookOpen",
      requiredPermission: "accounting.read",
      category: "Akuntansi",
      sortOrder: 18,
      isActive: true,
    },
    {
      id: "menu-acc-coa",
      title: "Daftar Akun (COA)",
      path: "/dashboard/akuntansi/coa",
      icon: "ListTree",
      requiredPermission: "accounting.read",
      category: "Akuntansi",
      sortOrder: 19,
      isActive: true,
    },
    {
      id: "menu-acc-neraca-saldo",
      title: "Neraca Saldo",
      path: "/dashboard/akuntansi/neraca-saldo",
      icon: "Scale",
      requiredPermission: "accounting.read",
      category: "Akuntansi",
      sortOrder: 20,
      isActive: true,
    },
    {
      id: "menu-acc-laba-rugi",
      title: "Laba Rugi (PHU)",
      path: "/dashboard/akuntansi/laba-rugi",
      icon: "BarChart3",
      requiredPermission: "accounting.read",
      category: "Akuntansi",
      sortOrder: 21,
      isActive: true,
    },
    {
      id: "menu-acc-neraca",
      title: "Neraca",
      path: "/dashboard/akuntansi/neraca",
      icon: "PieChart",
      requiredPermission: "accounting.read",
      category: "Akuntansi",
      sortOrder: 22,
      isActive: true,
    },
    {
      id: "menu-acc-perubahan-ekuitas",
      title: "Perubahan Ekuitas",
      path: "/dashboard/akuntansi/perubahan-ekuitas",
      icon: "Layers",
      requiredPermission: "accounting.read",
      category: "Akuntansi",
      sortOrder: 23,
      isActive: true,
    },
    {
      id: "menu-acc-arus-kas",
      title: "Arus Kas (SAK EP)",
      path: "/dashboard/akuntansi/arus-kas",
      icon: "Wallet",
      requiredPermission: "accounting.read",
      category: "Akuntansi",
      sortOrder: 24,
      isActive: true,
    },
    // Master Data (Single Branch: Profil Koperasi + Anggota + Unit Bisnis + Sub Unit Bisnis + Eselon)
    {
      id: "menu-master-anggota",
      title: "Anggota",
      path: "/dashboard/master/anggota",
      icon: "UserCheck",
      requiredPermission: "master.members.read",
      category: "Master Data",
      sortOrder: 23,
      isActive: true,
    },
    {
      id: "menu-master-profil",
      title: "Profil Koperasi",
      path: "/dashboard/master/profil-koperasi",
      icon: "Building2",
      requiredPermission: "master.org.read",
      category: "Master Data",
      sortOrder: 24,
      isActive: true,
    },
    {
      id: "menu-master-unit-bisnis",
      title: "Unit Bisnis",
      path: "/dashboard/master/unit-bisnis",
      icon: "Briefcase",
      requiredPermission: "master.org.read",
      category: "Master Data",
      sortOrder: 25,
      isActive: true,
    },
    {
      id: "menu-master-sub-bisnis",
      title: "Sub Unit Bisnis",
      path: "/dashboard/master/sub-bisnis",
      icon: "GitBranch",
      requiredPermission: "master.org.read",
      category: "Master Data",
      sortOrder: 26,
      isActive: true,
    },
    {
      id: "menu-master-eselon",
      title: "Eselon",
      path: "/dashboard/master/eselon",
      icon: "Layers",
      requiredPermission: "master.org.read",
      category: "Master Data",
      sortOrder: 27,
      isActive: true,
    },
    // Pengaturan
    {
      id: "menu-set-bunga-simpanan",
      title: "Bunga Simpanan",
      path: "/dashboard/settings/bunga-simpanan",
      icon: "Percent",
      requiredPermission: "settings.manage",
      category: "Pengaturan",
      sortOrder: 28,
      isActive: true,
    },
    {
      id: "menu-set-bunga-pinjaman",
      title: "Bunga Pinjaman",
      path: "/dashboard/settings/bunga-pinjaman",
      icon: "Calculator",
      requiredPermission: "settings.manage",
      category: "Pengaturan",
      sortOrder: 29,
      isActive: true,
    },
    {
      id: "menu-set-pemetaan-akun",
      title: "Pemetaan Akun",
      path: "/dashboard/settings/pemetaan-akun",
      icon: "SlidersHorizontal",
      requiredPermission: "settings.manage",
      category: "Pengaturan",
      sortOrder: 30,
      isActive: true,
    },
    // Administrasi & Audit
    {
      id: "menu-users",
      title: "Manajemen Pengguna",
      path: "/dashboard/users",
      icon: "Users",
      requiredPermission: "users.read",
      category: "Administrasi & Audit",
      sortOrder: 31,
      isActive: true,
    },
    {
      id: "menu-roles",
      title: "Role & Hak Akses",
      path: "/dashboard/roles",
      icon: "ShieldCheck",
      requiredPermission: "roles.read",
      category: "Administrasi & Audit",
      sortOrder: 32,
      isActive: true,
    },
    {
      id: "menu-reports",
      title: "Pelaporan & Audit Trail",
      path: "/dashboard/reports",
      icon: "FileBarChart",
      requiredPermission: "reports.view",
      category: "Administrasi & Audit",
      sortOrder: 33,
      isActive: true,
    },
  ];

  console.log("-> Seeding navigation menus...");
  await db.delete(schema.navigationMenus);
  await db.insert(schema.navigationMenus).values(menusList);

  // 3. Roles Definition
  const superAdminRoleId = "role-superadmin";
  const adminRoleId = "role-admin";
  const staffRoleId = "role-staff";
  const memberRoleId = "role-member";

  const rolesData = [
    {
      id: superAdminRoleId,
      name: "Super Admin KSP",
      code: "SUPER_ADMIN",
      description: "Akses penuh seluruh modul SIKO, approval, pengaturan bunga, dan RBAC",
      isSystem: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: adminRoleId,
      name: "Admin Pengurus Koperasi",
      code: "ADMIN",
      description: "Mengelola simpanan, pinjaman, approval pencairan, dan master data anggota",
      isSystem: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: staffRoleId,
      name: "Staff Operasional Koperasi",
      code: "STAFF",
      description: "Verifikasi pembayaran simpanan, cicilan, buku tabungan, dan buku hutang",
      isSystem: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: memberRoleId,
      name: "Anggota Koperasi",
      code: "MEMBER",
      description:
        "Anggota koperasi aktif dengan akses mandiri ke Portal Mobile PWA Simpanan dan Pinjaman",
      isSystem: true,
      createdAt: now,
      updatedAt: now,
    },
  ];

  for (const r of rolesData) {
    await db
      .insert(schema.roles)
      .values(r)
      .onConflictDoUpdate({
        target: schema.roles.id,
        set: { name: r.name, description: r.description, updatedAt: now },
      });
  }

  // 4. Role Permissions
  const superAdminPerms = permissionsList.map((p) => ({
    id: randomUUID(),
    roleId: superAdminRoleId,
    permissionId: p.id,
  }));

  const adminPermCodes = [
    "dashboard.view",
    "savings.read",
    "savings.confirm",
    "loans.read",
    "loans.confirm",
    "approvals.loans",
    "approvals.withdrawals",
    "approvals.settlements",
    "master.members.read",
    "master.members.manage",
    "master.org.read",
    "master.org.manage",
    "settings.manage",
    "accounting.read",
    "accounting.manage",
    "reports.view",
    "users.read",
    "roles.read",
  ];
  const adminPerms = permissionsList
    .filter((p) => adminPermCodes.includes(p.code))
    .map((p) => ({ id: randomUUID(), roleId: adminRoleId, permissionId: p.id }));

  const staffPermCodes = [
    "dashboard.view",
    "savings.read",
    "savings.confirm",
    "loans.read",
    "loans.confirm",
    "accounting.read",
    "master.members.read",
    "reports.view",
  ];
  const staffPerms = permissionsList
    .filter((p) => staffPermCodes.includes(p.code))
    .map((p) => ({ id: randomUUID(), roleId: staffRoleId, permissionId: p.id }));

  const memberPerms = permissionsList
    .filter((p) => p.code === "member.portal")
    .map((p) => ({ id: randomUUID(), roleId: memberRoleId, permissionId: p.id }));

  await db
    .insert(schema.rolePermissions)
    .values([...superAdminPerms, ...adminPerms, ...staffPerms, ...memberPerms]);

  // 5. Default Users
  console.log("-> Seeding default admin & demo member users...");
  const defaultPasswordHash = bcrypt.hashSync("Password123!", 10);
  const defaultPinHash = bcrypt.hashSync("123456", 10);
  const defaultUsers = [
    {
      id: "user-superadmin",
      name: "Hendra Wijaya (Super Admin KSP)",
      email: "superadmin@sundawa.id",
      passwordHash: defaultPasswordHash,
      roleId: superAdminRoleId,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "user-admin",
      name: "Budi Santoso (Pengurus Koperasi)",
      email: "admin@sundawa.id",
      passwordHash: defaultPasswordHash,
      roleId: adminRoleId,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "user-staff",
      name: "Siti Rahma (Staff Operasional)",
      email: "staff@sundawa.id",
      passwordHash: defaultPasswordHash,
      roleId: staffRoleId,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "user-member-002",
      name: "Banyu Pratama",
      email: "banyu.pratama@demo-ksp.id",
      passwordHash: defaultPasswordHash,
      roleId: memberRoleId,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "user-member-001",
      name: "Fauzi Hasan",
      email: "fauzi.hasan@demo-ksp.id",
      passwordHash: defaultPasswordHash,
      roleId: memberRoleId,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
  ];

  for (const user of defaultUsers) {
    await db
      .insert(schema.users)
      .values(user)
      .onConflictDoUpdate({
        target: schema.users.id,
        set: {
          name: user.name,
          email: user.email,
          passwordHash: user.passwordHash,
          roleId: user.roleId,
          isActive: user.isActive,
          updatedAt: now,
        },
      });
  }

  // 6. Single-Branch Cooperative Profile
  console.log("-> Seeding Single-Branch Cooperative Profile...");
  await db
    .insert(schema.cooperativeProfile)
    .values({
      id: "coop-main",
      code: "KSP-SIKO-01",
      name: "Koperasi Simpan Pinjam SIKO",
      bankName: "BCA",
      accountNumber: "101-0023-4401",
      address: "Jl. Merdeka Raya No. 10, Jakarta Pusat",
      phone: "(021) 555-0199",
      email: "admin@demo-ksp.id",
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: schema.cooperativeProfile.id,
      set: {
        name: "Koperasi Simpan Pinjam SIKO",
        bankName: "BCA",
        accountNumber: "101-0023-4401",
        updatedAt: now,
      },
    });

  // 7. Business Units & Sub Business Units
  const buData = [
    {
      id: "bu-layanan",
      name: "Layanan & Operasional",
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "bu-keuangan",
      name: "Keuangan & Administrasi",
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    { id: "bu-umum", name: "Umum & Logistik", isActive: true, createdAt: now, updatedAt: now },
  ];
  for (const bu of buData) {
    await db
      .insert(schema.businessUnits)
      .values(bu)
      .onConflictDoUpdate({
        target: schema.businessUnits.id,
        set: { name: bu.name, isActive: bu.isActive, updatedAt: now },
      });
  }

  const subBuData = [
    {
      id: "subbu-rawat",
      name: "Pelayanan Anggota",
      businessUnitId: "bu-layanan",
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "subbu-akuntansi",
      name: "Akuntansi & Payroll",
      businessUnitId: "bu-keuangan",
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "subbu-sdm",
      name: "SDM & Pengembangan",
      businessUnitId: "bu-keuangan",
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "subbu-pengadaan",
      name: "Pengadaan & Aset",
      businessUnitId: "bu-umum",
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
  ];
  for (const sbu of subBuData) {
    await db
      .insert(schema.subBusinessUnits)
      .values(sbu)
      .onConflictDoUpdate({
        target: schema.subBusinessUnits.id,
        set: {
          name: sbu.name,
          businessUnitId: sbu.businessUnitId,
          isActive: sbu.isActive,
          updatedAt: now,
        },
      });
  }

  // 8. Echelons (Eselon)
  const echelonsData = [
    {
      id: "ech-1",
      name: "Eselon I (Manajer)",
      mandatoryDeduction: 250000,
      voluntaryDeduction: 200000,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "ech-2",
      name: "Eselon II (Supervisor)",
      mandatoryDeduction: 150000,
      voluntaryDeduction: 100000,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "ech-3",
      name: "Eselon III (Staf Senior)",
      mandatoryDeduction: 100000,
      voluntaryDeduction: 50000,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "ech-4",
      name: "Eselon IV (Staf Pelaksana)",
      mandatoryDeduction: 75000,
      voluntaryDeduction: 25000,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
  ];
  for (const ech of echelonsData) {
    await db
      .insert(schema.echelons)
      .values(ech)
      .onConflictDoUpdate({
        target: schema.echelons.id,
        set: {
          name: ech.name,
          mandatoryDeduction: ech.mandatoryDeduction,
          voluntaryDeduction: ech.voluntaryDeduction,
          isActive: ech.isActive,
          updatedAt: now,
        },
      });
  }

  // 9. Members (Single Branch)
  const membersData = [
    {
      id: "mem-001",
      nip: "0020110701",
      nik: "3171021208900001",
      name: "Fauzi Hasan",
      position: "Koordinator Operasional",
      echelonId: "ech-2",
      businessUnitId: "bu-layanan",
      subBusinessUnitId: "subbu-rawat",
      email: "fauzi.hasan@demo-ksp.id",
      phone: "081288901122",
      address: "Jl. Cempaka Putih Tengah No. 18, Jakarta Pusat",
      maritalStatus: "Kawin",
      religion: "Islam",
      pinHash: defaultPinHash,
      bankName: "BCA",
      bankAccountNumber: "5410982341",
      bankAccountHolder: "Fauzi Hasan",
      monthlySalary: 12000000,
      invitationStatus: "TERDAFTAR",
      status: "AKTIF",
      joinedAt: "2023-03-15",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "mem-002",
      nip: "0020110704",
      nik: "3175042505920002",
      name: "Banyu Pratama",
      position: "Analis Keuangan",
      echelonId: "ech-3",
      businessUnitId: "bu-keuangan",
      subBusinessUnitId: "subbu-akuntansi",
      email: "banyu.pratama@demo-ksp.id",
      phone: "081237583452",
      address: "Jl. Merkuri 12 No. 34, Bandung",
      maritalStatus: "Belum Kawin",
      religion: "Islam",
      pinHash: defaultPinHash,
      bankName: "Mandiri",
      bankAccountNumber: "1240098712345",
      bankAccountHolder: "Banyu Pratama",
      monthlySalary: 9500000,
      invitationStatus: "TERDAFTAR",
      status: "AKTIF",
      joinedAt: "2023-06-20",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "mem-003",
      nip: "0020110709",
      nik: "3275011409880003",
      name: "Lulu Kartika",
      position: "Kepala Unit Layanan",
      echelonId: "ech-1",
      businessUnitId: "bu-layanan",
      subBusinessUnitId: "subbu-rawat",
      email: "lulu.kartika@demo-ksp.id",
      bankName: "BCA",
      bankAccountNumber: "6021873412",
      bankAccountHolder: "Lulu Kartika",
      monthlySalary: 18500000,
      isRelatedParty: true,
      pdpConsentAt: now,
      invitationStatus: "TERDAFTAR",
      status: "AKTIF",
      joinedAt: "2022-11-10",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "mem-004",
      nip: "0020110712",
      nik: "3276020804940004",
      name: "Velia Anggraini",
      position: "Staf Administrasi",
      echelonId: "ech-4",
      businessUnitId: "bu-keuangan",
      subBusinessUnitId: "subbu-sdm",
      email: "velia.anggraini@demo-ksp.id",
      bankName: "BNI",
      bankAccountNumber: "0891234512",
      bankAccountHolder: "Velia Anggraini",
      monthlySalary: 7000000,
      invitationStatus: "BELUM_DIKIRIM",
      status: "AKTIF",
      joinedAt: "2024-01-12",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "mem-005",
      nip: "0020110718",
      nik: "3275031707890005",
      name: "Raka Nugraha",
      position: "Supervisor Logistik",
      echelonId: "ech-2",
      businessUnitId: "bu-umum",
      subBusinessUnitId: "subbu-pengadaan",
      email: "raka.nugraha@demo-ksp.id",
      bankName: "BRI",
      bankAccountNumber: "034101009283501",
      bankAccountHolder: "Raka Nugraha",
      monthlySalary: 11500000,
      invitationStatus: "TERKIRIM",
      status: "AKTIF",
      joinedAt: "2023-08-01",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "mem-006",
      nip: "0020110722",
      nik: "3276052110910006",
      name: "Nadia Kusuma",
      position: "Staf Payroll",
      echelonId: "ech-3",
      businessUnitId: "bu-keuangan",
      subBusinessUnitId: "subbu-akuntansi",
      email: "nadia.kusuma@demo-ksp.id",
      bankName: "BCA",
      bankAccountNumber: "7110234891",
      bankAccountHolder: "Nadia Kusuma",
      monthlySalary: 9000000,
      invitationStatus: "BELUM_DIKIRIM",
      status: "TIDAK_AKTIF",
      joinedAt: "2022-05-09",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "mem-007",
      nip: "0020110727",
      nik: "3271030303930007",
      name: "Dimas Saputra",
      position: "Staf Pengadaan",
      echelonId: "ech-4",
      businessUnitId: "bu-umum",
      subBusinessUnitId: "subbu-pengadaan",
      email: "dimas.saputra@demo-ksp.id",
      bankName: "Mandiri",
      bankAccountNumber: "1330019283746",
      bankAccountHolder: "Dimas Saputra",
      monthlySalary: 7200000,
      invitationStatus: "TERDAFTAR",
      status: "DITANGGUHKAN",
      joinedAt: "2024-02-20",
      createdAt: now,
      updatedAt: now,
    },
  ];
  for (const m of membersData) {
    await db
      .insert(schema.members)
      .values(m)
      .onConflictDoUpdate({
        target: schema.members.id,
        set: {
          name: m.name,
          position: m.position,
          echelonId: m.echelonId,
          businessUnitId: m.businessUnitId,
          email: m.email,
          phone: "phone" in m ? m.phone : null,
          address: "address" in m ? m.address : null,
          maritalStatus: "maritalStatus" in m ? m.maritalStatus : null,
          religion: "religion" in m ? m.religion : null,
          pinHash: "pinHash" in m ? m.pinHash : null,
          monthlySalary: m.monthlySalary,
          isRelatedParty: "isRelatedParty" in m ? Boolean(m.isRelatedParty) : false,
          pdpConsentAt: now,
          invitationStatus: m.invitationStatus,
          status: m.status,
          updatedAt: now,
        },
      });
  }

  // 9b. Member Bank Accounts & Supporting Documents (Mobile PWA Profile)
  const memberBankSeed = [
    {
      id: "mbank-002-1",
      memberId: "mem-002",
      bankName: "Mandiri",
      accountNumber: "1240098712345",
      accountHolder: "Banyu Pratama",
      isPrimary: true,
      createdAt: now,
    },
    {
      id: "mbank-002-2",
      memberId: "mem-002",
      bankName: "BCA",
      accountNumber: "5410056367",
      accountHolder: "Banyu Pratama",
      isPrimary: false,
      createdAt: now,
    },
    {
      id: "mbank-002-3",
      memberId: "mem-002",
      bankName: "BRI",
      accountNumber: "03410128572670",
      accountHolder: "Banyu Pratama",
      isPrimary: false,
      createdAt: now,
    },
    {
      id: "mbank-001-1",
      memberId: "mem-001",
      bankName: "BCA",
      accountNumber: "5410982341",
      accountHolder: "Fauzi Hasan",
      isPrimary: true,
      createdAt: now,
    },
  ];
  for (const mb of memberBankSeed) {
    await db
      .insert(schema.memberBankAccounts)
      .values(mb)
      .onConflictDoUpdate({
        target: schema.memberBankAccounts.id,
        set: {
          bankName: mb.bankName,
          accountNumber: mb.accountNumber,
          accountHolder: mb.accountHolder,
          isPrimary: mb.isPrimary,
        },
      });
  }

  const memberDocSeed = [
    {
      id: "mdoc-002-ktp",
      memberId: "mem-002",
      docType: "KTP",
      title: "KTP Elektronik Anggota",
      objectKey: "uploads/member-docs/mem-002-ktp.pdf",
      fileName: "ktp_banyu_pratama.pdf",
      status: "TERVERIFIKASI",
      uploadedAt: "2023-06-20",
      createdAt: now,
    },
    {
      id: "mdoc-002-slip",
      memberId: "mem-002",
      docType: "SLIP_GAJI",
      title: "Slip Gaji Terakhir",
      objectKey: "uploads/member-docs/mem-002-slip.pdf",
      fileName: "slip_gaji_banyu.pdf",
      status: "TERVERIFIKASI",
      uploadedAt: "2026-10-28",
      createdAt: now,
    },
    {
      id: "mdoc-002-rek",
      memberId: "mem-002",
      docType: "BUKU_REKENING",
      title: "Halaman Depan Buku Rekening Mandiri",
      objectKey: "uploads/member-docs/mem-002-rekening.jpg",
      fileName: "buku_rek_mandiri.jpg",
      status: "TERVERIFIKASI",
      uploadedAt: "2023-06-20",
      createdAt: now,
    },
  ];
  for (const md of memberDocSeed) {
    await db
      .insert(schema.memberDocuments)
      .values(md)
      .onConflictDoUpdate({
        target: schema.memberDocuments.id,
        set: {
          title: md.title,
          status: md.status,
          uploadedAt: md.uploadedAt,
        },
      });
  }

  // 10. Savings Transactions
  console.log("-> Seeding Simpanan & SHU...");
  const savingsData = [
    {
      id: "sav-p-1",
      memberId: "mem-001",
      type: "POKOK",
      direction: "SETORAN",
      amount: 500000,
      balanceAfter: 500000,
      transactionDate: "2026-11-05",
      periodMonth: "2026-11",
      status: "PENDING",
      confirmedBy: null,
      confirmedAt: null,
      notes: "Potongan gaji simpanan pokok anggota baru",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "sav-p-2",
      memberId: "mem-002",
      type: "POKOK",
      direction: "SETORAN",
      amount: 500000,
      balanceAfter: 500000,
      transactionDate: "2026-11-03",
      periodMonth: "2026-11",
      status: "CONFIRMED",
      confirmedBy: "Budi Santoso",
      confirmedAt: now,
      notes: "Potongan payroll terkonfirmasi",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "sav-p-3",
      memberId: "mem-003",
      type: "POKOK",
      direction: "SETORAN",
      amount: 500000,
      balanceAfter: 500000,
      transactionDate: "2026-10-25",
      periodMonth: "2026-10",
      status: "CONFIRMED",
      confirmedBy: "Budi Santoso",
      confirmedAt: now,
      notes: "Simpanan pokok awal",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "sav-p-4",
      memberId: "mem-005",
      type: "POKOK",
      direction: "SETORAN",
      amount: 500000,
      balanceAfter: 500000,
      transactionDate: "2026-11-10",
      periodMonth: "2026-11",
      status: "PENDING",
      confirmedBy: null,
      confirmedAt: null,
      notes: "Menunggu konfirmasi potongan payroll",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "sav-w-1",
      memberId: "mem-001",
      type: "WAJIB",
      direction: "SETORAN",
      amount: 150000,
      balanceAfter: 3450000,
      transactionDate: "2026-11-01",
      periodMonth: "2026-11",
      status: "PENDING",
      confirmedBy: null,
      confirmedAt: null,
      notes: "Potongan simpanan wajib November 2026",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "sav-w-2",
      memberId: "mem-003",
      type: "WAJIB",
      direction: "SETORAN",
      amount: 250000,
      balanceAfter: 6250000,
      transactionDate: "2026-11-01",
      periodMonth: "2026-11",
      status: "CONFIRMED",
      confirmedBy: "Budi Santoso",
      confirmedAt: now,
      notes: "Potongan gaji Eselon I",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "sav-w-3",
      memberId: "mem-004",
      type: "WAJIB",
      direction: "SETORAN",
      amount: 75000,
      balanceAfter: 1650000,
      transactionDate: "2026-11-02",
      periodMonth: "2026-11",
      status: "PENDING",
      confirmedBy: null,
      confirmedAt: null,
      notes: "Potongan gaji Eselon IV",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "sav-w-4",
      memberId: "mem-006",
      type: "WAJIB",
      direction: "SETORAN",
      amount: 100000,
      balanceAfter: 2400000,
      transactionDate: "2026-10-28",
      periodMonth: "2026-10",
      status: "CONFIRMED",
      confirmedBy: "Siti Rahma",
      confirmedAt: now,
      notes: "Potongan payroll Oktober 2026",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "sav-sp-1",
      memberId: "mem-001",
      type: "SUKARELA_PAYROLL",
      direction: "SETORAN",
      amount: 300000,
      balanceAfter: 4800000,
      transactionDate: "2026-11-04",
      periodMonth: "2026-11",
      status: "PENDING",
      confirmedBy: null,
      confirmedAt: null,
      notes: "Simpanan sukarela payroll bulanan",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "sav-st-1",
      memberId: "mem-002",
      type: "SUKARELA_TRANSFER",
      direction: "SETORAN",
      amount: 1000000,
      balanceAfter: 5500000,
      transactionDate: "2026-11-12",
      periodMonth: "2026-11",
      status: "PENDING",
      confirmedBy: null,
      confirmedAt: null,
      notes: "Transfer Mandiri Ref #TRF-88291",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "sav-sp-2",
      memberId: "mem-003",
      type: "SUKARELA_PAYROLL",
      direction: "SETORAN",
      amount: 500000,
      balanceAfter: 9500000,
      transactionDate: "2026-11-01",
      periodMonth: "2026-11",
      status: "CONFIRMED",
      confirmedBy: "Budi Santoso",
      confirmedAt: now,
      notes: "Potongan sukarela payroll",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "sav-st-2",
      memberId: "mem-005",
      type: "SUKARELA_TRANSFER",
      direction: "PENARIKAN",
      amount: 750000,
      balanceAfter: 2250000,
      transactionDate: "2026-11-08",
      periodMonth: "2026-11",
      status: "CONFIRMED",
      confirmedBy: "Budi Santoso",
      confirmedAt: now,
      notes: "Pencairan penarikan simpanan sukarela",
      createdAt: now,
      updatedAt: now,
    },
  ];
  for (const s of savingsData) {
    await db
      .insert(schema.savingsTransactions)
      .values(s)
      .onConflictDoUpdate({
        target: schema.savingsTransactions.id,
        set: { amount: s.amount, status: s.status, updatedAt: now },
      });
  }

  // SHU Distributions
  const shuData = [
    {
      id: "shu-1",
      memberId: "mem-001",
      echelonId: "ech-2",
      fiscalYear: 2025,
      amount: 1850000,
      distributionDate: "2026-11-01",
      status: "PENDING",
      confirmedBy: null,
      confirmedAt: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "shu-2",
      memberId: "mem-003",
      echelonId: "ech-1",
      fiscalYear: 2025,
      amount: 3250000,
      distributionDate: "2026-11-01",
      status: "CONFIRMED",
      confirmedBy: "Budi Santoso",
      confirmedAt: now,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "shu-3",
      memberId: "mem-005",
      echelonId: "ech-2",
      fiscalYear: 2025,
      amount: 1450000,
      distributionDate: "2026-11-02",
      status: "PENDING",
      confirmedBy: null,
      confirmedAt: null,
      createdAt: now,
      updatedAt: now,
    },
  ];
  for (const shu of shuData) {
    await db
      .insert(schema.shuDistributions)
      .values(shu)
      .onConflictDoUpdate({
        target: schema.shuDistributions.id,
        set: { amount: shu.amount, status: shu.status, updatedAt: now },
      });
  }

  // 11. Loans, Documents, Installments, Settlements, Withdrawals
  console.log("-> Seeding Pinjaman, Cicilan, Pelunasan & Approval...");
  const loansData = [
    {
      id: "loan-001",
      transactionCode: "SP2026110001",
      memberId: "mem-001",
      requestedAmount: 100000000,
      approvedAmount: 100000000,
      tenorMonths: 48,
      annualInterestRate: 5.0,
      adminFee: 1000000,
      riskSavings: 500000,
      totalInterest: 20000000,
      totalPayable: 120000000,
      monthlyInstallment: 2500000,
      disbursedAmount: 98500000,
      remainingPrincipal: 100000000,
      remainingInterest: 20000000,
      bankName: "BCA",
      bankAccountNumber: "5410982341",
      bankAccountHolder: "Fauzi Hasan",
      sourceAccount: null,
      transferProofRef: null,
      status: "PENDING_APPROVAL",
      applicationDate: "2026-11-18",
      disbursedDate: null,
      reviewedBy: null,
      reviewedAt: null,
      reviewNote: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "loan-002",
      transactionCode: "SP2026100002",
      memberId: "mem-003",
      requestedAmount: 24000000,
      approvedAmount: 24000000,
      tenorMonths: 12,
      annualInterestRate: 10.0,
      adminFee: 240000,
      riskSavings: 120000,
      totalInterest: 2400000,
      totalPayable: 26400000,
      monthlyInstallment: 2200000,
      disbursedAmount: 23640000,
      remainingPrincipal: 18000000,
      remainingInterest: 1800000,
      bankName: "BCA",
      bankAccountNumber: "6021873412",
      bankAccountHolder: "Lulu Kartika",
      sourceAccount: "BCA Operasional KSP - 101-0023-4401",
      transferProofRef: "BUKTI-TRF-SP2026100002.pdf",
      status: "ACTIVE",
      applicationDate: "2026-08-15",
      disbursedDate: "2026-09-01",
      reviewedBy: "Budi Santoso",
      reviewedAt: now,
      reviewNote: "Disetujui sesuai plafon Eselon I",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "loan-003",
      transactionCode: "SP2026090003",
      memberId: "mem-004",
      requestedAmount: 12000000,
      approvedAmount: 12000000,
      tenorMonths: 12,
      annualInterestRate: 10.0,
      adminFee: 120000,
      riskSavings: 60000,
      totalInterest: 1200000,
      totalPayable: 13200000,
      monthlyInstallment: 1100000,
      disbursedAmount: 11820000,
      remainingPrincipal: 9000000,
      remainingInterest: 900000,
      bankName: "BNI",
      bankAccountNumber: "0891234512",
      bankAccountHolder: "Velia Anggraini",
      sourceAccount: "BCA Operasional KSP - 101-0023-4401",
      transferProofRef: "BUKTI-TRF-SP2026090003.pdf",
      status: "ACTIVE",
      applicationDate: "2026-08-20",
      disbursedDate: "2026-09-01",
      reviewedBy: "Budi Santoso",
      reviewedAt: now,
      reviewNote: "Disetujui penuh",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "loan-004",
      transactionCode: "SP2026110004",
      memberId: "mem-005",
      requestedAmount: 30000000,
      approvedAmount: 25000000,
      tenorMonths: 24,
      annualInterestRate: 10.0,
      adminFee: 250000,
      riskSavings: 125000,
      totalInterest: 5000000,
      totalPayable: 30000000,
      monthlyInstallment: 1250000,
      disbursedAmount: 24625000,
      remainingPrincipal: 25000000,
      remainingInterest: 5000000,
      bankName: "BRI",
      bankAccountNumber: "034101009283501",
      bankAccountHolder: "Raka Nugraha",
      sourceAccount: null,
      transferProofRef: null,
      status: "APPROVED",
      applicationDate: "2026-11-12",
      disbursedDate: null,
      reviewedBy: "Budi Santoso",
      reviewedAt: now,
      reviewNote: "Disetujui dengan revisi plafon ke Rp 25.000.000, menunggu upload bukti transfer",
      createdAt: now,
      updatedAt: now,
    },
  ];
  for (const l of loansData) {
    await db
      .insert(schema.loans)
      .values(l)
      .onConflictDoUpdate({
        target: schema.loans.id,
        set: { status: l.status, updatedAt: now },
      });
  }

  // Loan Documents
  const docsData = [
    {
      id: "doc-1",
      loanId: "loan-001",
      docType: "BUKU_REKENING",
      fileName: "buku_rekening_fauzi.pdf",
      status: "TERVERIFIKASI",
      uploadedAt: "2026-11-18",
    },
    {
      id: "doc-2",
      loanId: "loan-001",
      docType: "SLIP_GAJI",
      fileName: "slip_gaji_nov2026_fauzi.pdf",
      status: "TERVERIFIKASI",
      uploadedAt: "2026-11-18",
    },
    {
      id: "doc-3",
      loanId: "loan-001",
      docType: "KTP",
      fileName: "ktp_fauzi.jpg",
      status: "TERVERIFIKASI",
      uploadedAt: "2026-11-18",
    },
    {
      id: "doc-4",
      loanId: "loan-001",
      docType: "KK",
      fileName: "kk_fauzi.pdf",
      status: "TERVERIFIKASI",
      uploadedAt: "2026-11-18",
    },
    {
      id: "doc-5",
      loanId: "loan-001",
      docType: "SURAT_PERNYATAAN_KUASA",
      fileName: "surat_kuasa_fauzi.pdf",
      status: "MENUNGGU",
      uploadedAt: "2026-11-18",
    },
    {
      id: "doc-6",
      loanId: "loan-004",
      docType: "BUKU_REKENING",
      fileName: "buku_rek_raka.pdf",
      status: "TERVERIFIKASI",
      uploadedAt: "2026-11-12",
    },
    {
      id: "doc-7",
      loanId: "loan-004",
      docType: "SLIP_GAJI",
      fileName: "slip_gaji_raka.pdf",
      status: "TERVERIFIKASI",
      uploadedAt: "2026-11-12",
    },
    {
      id: "doc-8",
      loanId: "loan-004",
      docType: "KTP",
      fileName: "ktp_raka.jpg",
      status: "TERVERIFIKASI",
      uploadedAt: "2026-11-12",
    },
    {
      id: "doc-9",
      loanId: "loan-004",
      docType: "KK",
      fileName: "kk_raka.pdf",
      status: "TERVERIFIKASI",
      uploadedAt: "2026-11-12",
    },
    {
      id: "doc-10",
      loanId: "loan-004",
      docType: "SURAT_PERNYATAAN_KUASA",
      fileName: "surat_kuasa_raka.pdf",
      status: "TERVERIFIKASI",
      uploadedAt: "2026-11-12",
    },
  ];
  for (const d of docsData) {
    await db.insert(schema.loanDocuments).values(d).onConflictDoNothing();
  }

  // Loan Installments
  const installmentsData = [
    {
      id: "inst-1",
      loanId: "loan-002",
      memberId: "mem-003",
      installmentNumber: 1,
      paymentMethod: "REGULAR",
      principalAmount: 2000000,
      interestAmount: 200000,
      totalAmount: 2200000,
      dueDate: "2026-09-30",
      paidDate: "2026-09-28",
      status: "CONFIRMED",
      confirmedBy: "Budi Santoso",
      confirmedAt: now,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "inst-2",
      loanId: "loan-002",
      memberId: "mem-003",
      installmentNumber: 2,
      paymentMethod: "REGULAR",
      principalAmount: 2000000,
      interestAmount: 200000,
      totalAmount: 2200000,
      dueDate: "2026-10-30",
      paidDate: "2026-10-29",
      status: "CONFIRMED",
      confirmedBy: "Budi Santoso",
      confirmedAt: now,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "inst-3",
      loanId: "loan-002",
      memberId: "mem-003",
      installmentNumber: 3,
      paymentMethod: "REGULAR",
      principalAmount: 2000000,
      interestAmount: 200000,
      totalAmount: 2200000,
      dueDate: "2026-11-30",
      paidDate: "2026-11-25",
      status: "PENDING_CONFIRMATION",
      confirmedBy: null,
      confirmedAt: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "inst-4",
      loanId: "loan-003",
      memberId: "mem-004",
      installmentNumber: 1,
      paymentMethod: "REGULAR",
      principalAmount: 1000000,
      interestAmount: 100000,
      totalAmount: 1100000,
      dueDate: "2026-09-30",
      paidDate: "2026-09-30",
      status: "CONFIRMED",
      confirmedBy: "Siti Rahma",
      confirmedAt: now,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "inst-5",
      loanId: "loan-003",
      memberId: "mem-004",
      installmentNumber: 2,
      paymentMethod: "PAY_LATER",
      principalAmount: 1000000,
      interestAmount: 100000,
      totalAmount: 1100000,
      dueDate: "2026-10-30",
      paidDate: "2026-11-15",
      status: "PENDING_CONFIRMATION",
      confirmedBy: null,
      confirmedAt: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "inst-6",
      loanId: "loan-003",
      memberId: "mem-004",
      installmentNumber: 3,
      paymentMethod: "PAY_LATER",
      principalAmount: 1000000,
      interestAmount: 100000,
      totalAmount: 1100000,
      dueDate: "2026-11-30",
      paidDate: null,
      status: "UNPAID",
      confirmedBy: null,
      confirmedAt: null,
      createdAt: now,
      updatedAt: now,
    },
  ];
  for (const inst of installmentsData) {
    await db.insert(schema.loanInstallments).values(inst).onConflictDoNothing();
  }

  // Loan Settlements
  const settlementsData = [
    {
      id: "settle-1",
      loanId: "loan-002",
      memberId: "mem-003",
      settlementType: "SETORAN",
      periodRange: "4 - 12",
      remainingAmount: 18000000,
      penaltyRate: 3.0,
      penaltyAmount: 540000,
      totalPayment: 18540000,
      bankName: "BCA",
      bankAccountNumber: "6021873412",
      bankAccountHolder: "Lulu Kartika",
      requestDate: "2026-11-20",
      approvalStatus: "PENDING",
      paymentStatus: "PENDING",
      approvedBy: null,
      approvedAt: null,
      confirmedBy: null,
      confirmedAt: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "settle-2",
      loanId: "loan-003",
      memberId: "mem-004",
      settlementType: "TOP_UP",
      periodRange: "3 - 12",
      remainingAmount: 9000000,
      penaltyRate: 3.0,
      penaltyAmount: 270000,
      totalPayment: 9270000,
      bankName: "BNI",
      bankAccountNumber: "0891234512",
      bankAccountHolder: "Velia Anggraini",
      requestDate: "2026-11-22",
      approvalStatus: "APPROVED",
      paymentStatus: "PENDING",
      approvedBy: "Budi Santoso",
      approvedAt: now,
      confirmedBy: null,
      confirmedAt: null,
      createdAt: now,
      updatedAt: now,
    },
  ];
  for (const st of settlementsData) {
    await db.insert(schema.loanSettlements).values(st).onConflictDoNothing();
  }

  // Withdrawal Requests
  const withdrawalsData = [
    {
      id: "wd-1",
      memberId: "mem-001",
      savingsType: "SUKARELA",
      amount: 1500000,
      bankName: "BCA",
      bankAccountNumber: "5410982341",
      bankAccountHolder: "Fauzi Hasan",
      transferProofRef: null,
      batchCode: "GRP20261126",
      requestDate: "2026-11-21",
      status: "PENDING",
      reviewedBy: null,
      reviewedAt: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "wd-2",
      memberId: "mem-003",
      savingsType: "SUKARELA",
      amount: 2500000,
      bankName: "BCA",
      bankAccountNumber: "6021873412",
      bankAccountHolder: "Lulu Kartika",
      transferProofRef: null,
      batchCode: "GRP20261126",
      requestDate: "2026-11-22",
      status: "APPROVED",
      reviewedBy: "Budi Santoso",
      reviewedAt: now,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "wd-3",
      memberId: "mem-005",
      savingsType: "SUKARELA",
      amount: 750000,
      bankName: "BRI",
      bankAccountNumber: "034101009283501",
      bankAccountHolder: "Raka Nugraha",
      transferProofRef: "BUKTI-WD-003.pdf",
      batchCode: "GRP20261110",
      requestDate: "2026-11-08",
      status: "DISBURSED",
      reviewedBy: "Budi Santoso",
      reviewedAt: now,
      createdAt: now,
      updatedAt: now,
    },
  ];
  for (const w of withdrawalsData) {
    await db.insert(schema.withdrawalRequests).values(w).onConflictDoNothing();
  }

  // 12. Settings: Bunga Simpanan & Bunga Pinjaman
  console.log("-> Seeding Settings (Bunga & Pemetaan Akun)...");
  const interestData = [
    {
      id: "int-sav-pokok",
      scope: "SIMPANAN",
      category: "SIMPANAN_POKOK",
      label: "Bunga Simpanan Pokok",
      interestType: "FLAT",
      ratePercent: 2.5,
      updatedAt: now,
    },
    {
      id: "int-sav-wajib",
      scope: "SIMPANAN",
      category: "SIMPANAN_WAJIB",
      label: "Bunga Simpanan Wajib",
      interestType: "FLAT",
      ratePercent: 4.0,
      updatedAt: now,
    },
    {
      id: "int-sav-sukarela",
      scope: "SIMPANAN",
      category: "SIMPANAN_SUKARELA",
      label: "Bunga Simpanan Sukarela",
      interestType: "PROGRESIF",
      ratePercent: 5.5,
      updatedAt: now,
    },
    {
      id: "int-loan-default",
      scope: "PINJAMAN",
      category: "PINJAMAN",
      label: "Bunga Pinjaman",
      interestType: "FLAT",
      ratePercent: 10.0,
      updatedAt: now,
    },
  ];
  for (const i of interestData) {
    await db
      .insert(schema.interestSettings)
      .values(i)
      .onConflictDoUpdate({
        target: schema.interestSettings.id,
        set: {
          label: i.label,
          interestType: i.interestType,
          ratePercent: i.ratePercent,
          updatedAt: now,
        },
      });
  }

  const mappingsData = [
    {
      id: "map-sav-pokok",
      scope: "SIMPANAN",
      mappingKey: "SIMPANAN_POKOK",
      label: "Simpanan Pokok (Ekuitas SAK EP)",
      accountCode: "3110-02",
      accountName: "Modal Simpanan Pokok Anggota",
      updatedAt: now,
    },
    {
      id: "map-sav-wajib",
      scope: "SIMPANAN",
      mappingKey: "SIMPANAN_WAJIB",
      label: "Simpanan Wajib (Ekuitas SAK EP)",
      accountCode: "3110-03",
      accountName: "Modal Simpanan Wajib Anggota",
      updatedAt: now,
    },
    {
      id: "map-sav-sukarela",
      scope: "SIMPANAN",
      mappingKey: "SIMPANAN_SUKARELA",
      label: "Simpanan Sukarela (Kewajiban Likuid)",
      accountCode: "2110-03",
      accountName: "Hutang Simpanan Sukarela Anggota",
      updatedAt: now,
    },
    {
      id: "map-sav-bunga",
      scope: "SIMPANAN",
      mappingKey: "BIAYA_BUNGA",
      label: "Biaya Bunga",
      accountCode: "5110-01",
      accountName: "Beban Bunga Simpanan Anggota",
      updatedAt: now,
    },
    {
      id: "map-loan-piutang",
      scope: "PINJAMAN",
      mappingKey: "PIUTANG",
      label: "Piutang",
      accountCode: "1130-01",
      accountName: "Piutang Pinjaman Anggota",
      updatedAt: now,
    },
    {
      id: "map-loan-piutang-bunga",
      scope: "PINJAMAN",
      mappingKey: "PIUTANG_BUNGA",
      label: "Piutang Bunga",
      accountCode: "1130-02",
      accountName: "Piutang Bunga Pinjaman",
      updatedAt: now,
    },
    {
      id: "map-loan-penalty",
      scope: "PINJAMAN",
      mappingKey: "PENALTY",
      label: "Penalty",
      accountCode: "4120-01",
      accountName: "Pendapatan Penalti Pelunasan Dipercepat",
      updatedAt: now,
    },
    {
      id: "map-loan-risiko",
      scope: "PINJAMAN",
      mappingKey: "TABUNGAN_RESIKO",
      label: "Tabungan Resiko",
      accountCode: "2120-01",
      accountName: "Dana Cadangan Tabungan Resiko",
      updatedAt: now,
    },
    {
      id: "map-loan-adm",
      scope: "PINJAMAN",
      mappingKey: "PENDAPATAN_ADM",
      label: "Pendapatan ADM",
      accountCode: "4110-02",
      accountName: "Pendapatan Administrasi Pinjaman",
      updatedAt: now,
    },
    {
      id: "map-loan-bunga",
      scope: "PINJAMAN",
      mappingKey: "PENDAPATAN_BUNGA",
      label: "Pendapatan Bunga",
      accountCode: "4110-01",
      accountName: "Pendapatan Bunga Pinjaman Anggota",
      updatedAt: now,
    },
  ];
  for (const m of mappingsData) {
    await db
      .insert(schema.accountMappings)
      .values(m)
      .onConflictDoUpdate({
        target: schema.accountMappings.id,
        set: {
          label: m.label,
          accountCode: m.accountCode,
          accountName: m.accountName,
          updatedAt: now,
        },
      });
  }

  // 13. Accounting: Lean KSP Chart of Accounts (Strictly Balanced Opening Debit = 380M, Credit = 380M)
  console.log("-> Seeding KSP Chart of Accounts, Kas/Bank & Automated Journals...");
  const coaSeedData = [
    // ASET (DEBIT: 25M + 250M + 75M + 0 + 0 + 30M = 380,000,000)
    {
      id: "coa-1110-01",
      code: "1110-01",
      name: "Kas Tunai Koperasi",
      accountType: "ASET",
      normalBalance: "DEBIT",
      openingBalance: 25000000,
      isSystem: true,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "coa-1110-02",
      code: "1110-02",
      name: "Bank BCA Operasional KSP",
      accountType: "ASET",
      normalBalance: "DEBIT",
      openingBalance: 250000000,
      isSystem: true,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "coa-1110-03",
      code: "1110-03",
      name: "Bank Mandiri KSP",
      accountType: "ASET",
      normalBalance: "DEBIT",
      openingBalance: 75000000,
      isSystem: true,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "coa-1130-01",
      code: "1130-01",
      name: "Piutang Pinjaman Anggota",
      accountType: "ASET",
      normalBalance: "DEBIT",
      openingBalance: 0,
      isSystem: true,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "coa-1130-02",
      code: "1130-02",
      name: "Piutang Bunga Pinjaman",
      accountType: "ASET",
      normalBalance: "DEBIT",
      openingBalance: 0,
      isSystem: true,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "coa-1210-01",
      code: "1210-01",
      name: "Inventaris & Peralatan Kantor",
      accountType: "ASET",
      normalBalance: "DEBIT",
      openingBalance: 30000000,
      isSystem: false,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    // KEWAJIBAN (KREDIT: 50M + 10M + 0 + 20M = 80,000,000)
    {
      id: "coa-2110-03",
      code: "2110-03",
      name: "Hutang Simpanan Sukarela Anggota",
      accountType: "KEWAJIBAN",
      normalBalance: "KREDIT",
      openingBalance: 50000000,
      isSystem: true,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "coa-2120-01",
      code: "2120-01",
      name: "Dana Cadangan Tabungan Resiko",
      accountType: "KEWAJIBAN",
      normalBalance: "KREDIT",
      openingBalance: 10000000,
      isSystem: true,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "coa-2130-01",
      code: "2130-01",
      name: "Hutang Bunga Simpanan",
      accountType: "KEWAJIBAN",
      normalBalance: "KREDIT",
      openingBalance: 0,
      isSystem: true,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "coa-2140-01",
      code: "2140-01",
      name: "Hutang Pembagian SHU Anggota",
      accountType: "KEWAJIBAN",
      normalBalance: "KREDIT",
      openingBalance: 20000000,
      isSystem: true,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    // EKUITAS SAK EP (KREDIT: 200M + 35M + 65M + 0 = 300,000,000 -> Total Kewajiban + Ekuitas = 380,000,000)
    {
      id: "coa-3110-01",
      code: "3110-01",
      name: "Modal Penyertaan & Cadangan Koperasi",
      accountType: "EKUITAS",
      normalBalance: "KREDIT",
      openingBalance: 200000000,
      isSystem: true,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "coa-3110-02",
      code: "3110-02",
      name: "Modal Simpanan Pokok Anggota",
      accountType: "EKUITAS",
      normalBalance: "KREDIT",
      openingBalance: 35000000,
      isSystem: true,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "coa-3110-03",
      code: "3110-03",
      name: "Modal Simpanan Wajib Anggota",
      accountType: "EKUITAS",
      normalBalance: "KREDIT",
      openingBalance: 65000000,
      isSystem: true,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "coa-3120-01",
      code: "3120-01",
      name: "SHU Ditahan Tahun Lalu",
      accountType: "EKUITAS",
      normalBalance: "KREDIT",
      openingBalance: 0,
      isSystem: true,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    // PENDAPATAN (KREDIT)
    {
      id: "coa-4110-01",
      code: "4110-01",
      name: "Pendapatan Bunga Pinjaman Anggota",
      accountType: "PENDAPATAN",
      normalBalance: "KREDIT",
      openingBalance: 0,
      isSystem: true,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "coa-4110-02",
      code: "4110-02",
      name: "Pendapatan Administrasi Pinjaman",
      accountType: "PENDAPATAN",
      normalBalance: "KREDIT",
      openingBalance: 0,
      isSystem: true,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "coa-4120-01",
      code: "4120-01",
      name: "Pendapatan Penalti Pelunasan Dipercepat",
      accountType: "PENDAPATAN",
      normalBalance: "KREDIT",
      openingBalance: 0,
      isSystem: true,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "coa-4130-01",
      code: "4130-01",
      name: "Pendapatan Jasa Bank & Lain-lain",
      accountType: "PENDAPATAN",
      normalBalance: "KREDIT",
      openingBalance: 0,
      isSystem: false,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    // BEBAN (DEBIT)
    {
      id: "coa-5110-01",
      code: "5110-01",
      name: "Beban Bunga Simpanan Anggota",
      accountType: "BEBAN",
      normalBalance: "DEBIT",
      openingBalance: 0,
      isSystem: true,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "coa-5210-01",
      code: "5210-01",
      name: "Beban Gaji & Honor Pengurus/Staf",
      accountType: "BEBAN",
      normalBalance: "DEBIT",
      openingBalance: 0,
      isSystem: false,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "coa-5210-02",
      code: "5210-02",
      name: "Beban Listrik, Air & Internet",
      accountType: "BEBAN",
      normalBalance: "DEBIT",
      openingBalance: 0,
      isSystem: false,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "coa-5210-03",
      code: "5210-03",
      name: "Beban ATK & Keperluan Kantor",
      accountType: "BEBAN",
      normalBalance: "DEBIT",
      openingBalance: 0,
      isSystem: false,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "coa-5210-04",
      code: "5210-04",
      name: "Beban Rapat Anggota (RAT) & Pembinaan",
      accountType: "BEBAN",
      normalBalance: "DEBIT",
      openingBalance: 0,
      isSystem: false,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "coa-5210-05",
      code: "5210-05",
      name: "Beban Administrasi Bank",
      accountType: "BEBAN",
      normalBalance: "DEBIT",
      openingBalance: 0,
      isSystem: false,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    // SAK EP 2025 & Regulatory Compliance Accounts (CKPN, PPh 4(2), Dana Cadangan Pasal 41)
    {
      id: "coa-1130-99",
      code: "1130-99",
      name: "Cadangan Kerugian Penurunan Nilai (CKPN) Piutang",
      accountType: "ASET",
      normalBalance: "KREDIT",
      openingBalance: 0,
      isSystem: true,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "coa-2150-01",
      code: "2150-01",
      name: "Hutang PPh Final Pasal 4(2) Simpanan",
      accountType: "KEWAJIBAN",
      normalBalance: "KREDIT",
      openingBalance: 0,
      isSystem: true,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "coa-3120-02",
      code: "3120-02",
      name: "Dana Cadangan Koperasi (UU 25/1992 Pasal 41)",
      accountType: "EKUITAS",
      normalBalance: "KREDIT",
      openingBalance: 0,
      isSystem: true,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "coa-5120-01",
      code: "5120-01",
      name: "Beban Penyisihan Piutang Tak Tertagih (CKPN)",
      accountType: "BEBAN",
      normalBalance: "DEBIT",
      openingBalance: 0,
      isSystem: true,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
  ];

  await db
    .delete(schema.chartOfAccounts)
    .where(inArray(schema.chartOfAccounts.code, ["2110-01", "2110-02"]));

  for (const c of coaSeedData) {
    await db
      .insert(schema.chartOfAccounts)
      .values(c)
      .onConflictDoUpdate({
        target: schema.chartOfAccounts.code,
        set: {
          name: c.name,
          accountType: c.accountType,
          normalBalance: c.normalBalance,
          openingBalance: c.openingBalance,
          isActive: c.isActive,
          updatedAt: now,
        },
      });
  }

  const cashBankSeed = [
    {
      id: "cb-bca-main",
      name: "BCA Operasional Utama KSP",
      bankName: "BCA",
      accountNumber: "101-0023-4401",
      coaCode: "1110-02",
      purpose: "Pencairan Pinjaman, Setoran Simpanan & Payroll",
      isActive: true,
      updatedAt: now,
    },
    {
      id: "cb-mandiri",
      name: "Mandiri Simpan Pinjam",
      bankName: "Mandiri",
      accountNumber: "124-000-9918273",
      coaCode: "1110-03",
      purpose: "Tampungan Transfer Simpanan Sukarela & Cicilan",
      isActive: true,
      updatedAt: now,
    },
    {
      id: "cb-kas-tunai",
      name: "Kas Kecil / Tunai Kantor KSP",
      bankName: "KAS TUNAI",
      accountNumber: "BRANKAS-KSP-01",
      coaCode: "1110-01",
      purpose: "Biaya Operasional Harian Kantor Koperasi",
      isActive: true,
      updatedAt: now,
    },
  ];

  for (const cb of cashBankSeed) {
    await db
      .insert(schema.cashBankAccounts)
      .values(cb)
      .onConflictDoUpdate({
        target: schema.cashBankAccounts.id,
        set: {
          name: cb.name,
          bankName: cb.bankName,
          accountNumber: cb.accountNumber,
          coaCode: cb.coaCode,
          purpose: cb.purpose,
          updatedAt: now,
        },
      });
  }

  // Clear and deterministically rebuild auto-journals + sample operational expenses
  await db.delete(schema.journalLines);
  await db.delete(schema.journalEntries);

  const seedCoaMap: KspCoaMap = {
    bankDefault: { code: "1110-02", name: "Bank BCA Operasional KSP" },
    simpananPokok: { code: "3110-02", name: "Modal Simpanan Pokok Anggota" },
    simpananWajib: { code: "3110-03", name: "Modal Simpanan Wajib Anggota" },
    simpananSukarela: { code: "2110-03", name: "Hutang Simpanan Sukarela Anggota" },
    biayaBungaSimpanan: { code: "5110-01", name: "Beban Bunga Simpanan Anggota" },
    hutangShu: { code: "2140-01", name: "Hutang Pembagian SHU Anggota" },
    piutangPinjaman: { code: "1130-01", name: "Piutang Pinjaman Anggota" },
    tabunganResiko: { code: "2120-01", name: "Dana Cadangan Tabungan Resiko" },
    pendapatanAdm: { code: "4110-02", name: "Pendapatan Administrasi Pinjaman" },
    pendapatanBunga: { code: "4110-01", name: "Pendapatan Bunga Pinjaman Anggota" },
    pendapatanPenalti: { code: "4120-01", name: "Pendapatan Penalti Pelunasan Dipercepat" },
  };

  const memberNameById = new Map(membersData.map((m) => [m.id, m.name]));
  let seq = 1;
  const pendingSeedEntries: Array<typeof schema.journalEntries.$inferInsert> = [];
  const pendingSeedLines: Array<typeof schema.journalLines.$inferInsert> = [];

  const insertSeedJournal = async (params: {
    entryDate: string;
    description: string;
    sourceType: string;
    sourceKey: string | null;
    lines: Array<{
      accountCode: string;
      accountName: string;
      debit: number;
      credit: number;
      memo: string;
    }>;
  }) => {
    const totalDebit = params.lines.reduce((s, l) => s + l.debit, 0);
    const totalCredit = params.lines.reduce((s, l) => s + l.credit, 0);
    if (totalDebit <= 0 || totalDebit !== totalCredit) return;

    const journalId = `jrn-seed-${String(seq).padStart(3, "0")}`;
    const periodMonth = params.entryDate.slice(0, 7);
    const journalNumber = `JRN-${periodMonth.replace("-", "")}-${String(seq).padStart(4, "0")}`;
    seq += 1;

    pendingSeedEntries.push({
      id: journalId,
      journalNumber,
      entryDate: params.entryDate,
      periodMonth,
      description: params.description,
      sourceType: params.sourceType,
      sourceKey: params.sourceKey,
      totalDebit,
      totalCredit,
      createdBy: "System Auto-Journal",
      createdAt: now,
    });

    for (let idx = 0; idx < params.lines.length; idx++) {
      const l = params.lines[idx]!;
      pendingSeedLines.push({
        id: `${journalId}-L${idx + 1}`,
        journalId,
        accountCode: l.accountCode,
        accountName: l.accountName,
        debit: l.debit,
        credit: l.credit,
        memo: l.memo,
      });
    }
  };

  for (const sav of savingsData) {
    if (sav.status !== "CONFIRMED") continue;
    const memberName = memberNameById.get(sav.memberId) ?? "Anggota";
    await insertSeedJournal({
      entryDate: sav.transactionDate,
      description: `${sav.direction === "PENARIKAN" ? "Penarikan" : "Setoran"} Simpanan (${sav.type}) - ${memberName}`,
      sourceType: "AUTO_SAVINGS",
      sourceKey: `SAVINGS:${sav.id}`,
      lines: buildAutoJournalLines(
        {
          kind: "SAVINGS_CONFIRMED",
          savingsType: sav.type,
          direction: sav.direction,
          amount: sav.amount,
          memberName,
        },
        seedCoaMap
      ),
    });
  }

  for (const shu of shuData) {
    if (shu.status !== "CONFIRMED") continue;
    const memberName = memberNameById.get(shu.memberId) ?? "Anggota";
    await insertSeedJournal({
      entryDate: shu.distributionDate,
      description: `Pembayaran SHU Tahun ${shu.fiscalYear} - ${memberName}`,
      sourceType: "AUTO_SHU",
      sourceKey: `SHU:${shu.id}`,
      lines: buildAutoJournalLines(
        {
          kind: "SHU_CONFIRMED",
          amount: shu.amount,
          fiscalYear: shu.fiscalYear,
          memberName,
        },
        seedCoaMap
      ),
    });
  }

  for (const loan of loansData) {
    if (!["DISBURSED", "ACTIVE", "PAID_OFF"].includes(loan.status)) continue;
    const memberName = memberNameById.get(loan.memberId) ?? "Anggota";
    await insertSeedJournal({
      entryDate: loan.disbursedDate ?? loan.applicationDate,
      description: `Pencairan Pinjaman ${loan.transactionCode} - ${memberName}`,
      sourceType: "AUTO_LOAN_DISBURSE",
      sourceKey: `LOAN_DISBURSE:${loan.id}`,
      lines: buildAutoJournalLines(
        {
          kind: "LOAN_DISBURSED",
          approvedAmount: loan.approvedAmount,
          adminFee: loan.adminFee,
          riskSavings: loan.riskSavings,
          disbursedAmount: loan.disbursedAmount,
          memberName,
          transactionCode: loan.transactionCode,
        },
        seedCoaMap
      ),
    });
  }

  for (const inst of installmentsData) {
    if (inst.status !== "CONFIRMED") continue;
    const memberName = memberNameById.get(inst.memberId) ?? "Anggota";
    await insertSeedJournal({
      entryDate: inst.paidDate ?? inst.dueDate,
      description: `Setoran Cicilan ke-${inst.installmentNumber} - ${memberName}`,
      sourceType: "AUTO_INSTALLMENT",
      sourceKey: `INSTALLMENT:${inst.id}`,
      lines: buildAutoJournalLines(
        {
          kind: "INSTALLMENT_CONFIRMED",
          principalAmount: inst.principalAmount,
          interestAmount: inst.interestAmount,
          totalAmount: inst.totalAmount,
          installmentNumber: inst.installmentNumber,
          memberName,
        },
        seedCoaMap
      ),
    });
  }

  for (const wd of withdrawalsData) {
    if (wd.status !== "DISBURSED") continue;
    const memberName = memberNameById.get(wd.memberId) ?? "Anggota";
    await insertSeedJournal({
      entryDate: wd.requestDate,
      description: `Pencairan Penarikan Simpanan (${wd.savingsType}) - ${memberName}`,
      sourceType: "AUTO_WITHDRAWAL",
      sourceKey: `WITHDRAWAL:${wd.id}`,
      lines: buildAutoJournalLines(
        {
          kind: "WITHDRAWAL_DISBURSED",
          savingsType: wd.savingsType,
          amount: wd.amount,
          memberName,
        },
        seedCoaMap
      ),
    });
  }

  // Operational Cash-Out Expenses (Quick Cashier Mode examples)
  await insertSeedJournal({
    entryDate: "2026-11-05",
    description: "Pembayaran Tagihan Listrik & Internet Kantor KSP November 2026",
    sourceType: "CASH_OUT",
    sourceKey: "SEED_EXP_UTILITY_202611",
    lines: [
      {
        accountCode: "5210-02",
        accountName: "Beban Listrik, Air & Internet",
        debit: 325000,
        credit: 0,
        memo: "Tagihan PLN & Fiber Internet Kantor KSP",
      },
      {
        accountCode: "1110-01",
        accountName: "Kas Tunai Koperasi",
        debit: 0,
        credit: 325000,
        memo: "Kas keluar operasional kantor",
      },
    ],
  });

  await insertSeedJournal({
    entryDate: "2026-11-14",
    description: "Pembelian Kertas Buku Tabungan & ATK Layanan Anggota",
    sourceType: "CASH_OUT",
    sourceKey: "SEED_EXP_ATK_202611",
    lines: [
      {
        accountCode: "5210-03",
        accountName: "Beban ATK & Keperluan Kantor",
        debit: 145000,
        credit: 0,
        memo: "Pembelian ATK & map berkas pinjaman",
      },
      {
        accountCode: "1110-01",
        accountName: "Kas Tunai Koperasi",
        debit: 0,
        credit: 145000,
        memo: "Kas keluar operasional kantor",
      },
    ],
  });

  if (pendingSeedEntries.length > 0) {
    await db.insert(schema.journalEntries).values(pendingSeedEntries);
  }
  if (pendingSeedLines.length > 0) {
    await db.insert(schema.journalLines).values(pendingSeedLines);
  }

  await db
    .insert(schema.accountingPeriods)
    .values({
      id: "period-2026-09",
      periodMonth: "2026-09",
      isClosed: true,
      closedBy: "Budi Santoso (Pengurus Koperasi)",
      closedAt: now,
    })
    .onConflictDoUpdate({
      target: schema.accountingPeriods.periodMonth,
      set: { isClosed: true, closedBy: "Budi Santoso (Pengurus Koperasi)", closedAt: now },
    });

  console.log("✅ SIKO (Single Branch + Automated KSP Accounting) database seeded successfully!");
  process.exit(0);
}

seed().catch((err) => {
  console.error("❌ Seeding failed:", err);
  process.exit(1);
});
