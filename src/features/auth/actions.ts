"use server";

import { redirect } from "next/navigation";
import { loginSchema, unifiedLoginSchema } from "./dto";
import { activateMemberWithNeonAuth, login, logout } from "./service";
import { getDefaultHomeRoute, getSession } from "@/lib/auth/session";

export interface ActionResult {
  success: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
}

export async function loginAction(
  _prevState: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  const rawIdentifier = (formData.get("identifier") ?? formData.get("email") ?? "").toString();
  const rawData = {
    identifier: rawIdentifier,
    password: (formData.get("password") ?? "").toString(),
  };

  const validation = unifiedLoginSchema.safeParse(rawData);
  if (!validation.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of validation.error.issues) {
      const field = issue.path[0]?.toString() || "form";
      fieldErrors[field] = issue.message;
    }
    return {
      success: false,
      error: "Mohon periksa nomor keanggotaan/email dan kata sandi Anda",
      fieldErrors,
    };
  }

  const result = await login({
    identifier: validation.data.identifier,
    password: validation.data.password,
  });
  if (!result.success) {
    return {
      success: false,
      error: result.error || "Gagal masuk ke sistem",
    };
  }

  redirect(getDefaultHomeRoute(result.user?.roleCode));
}

export async function activateNeonMemberAction(formData: FormData): Promise<ActionResult> {
  const rawData = {
    email: formData.get("email")?.toString() ?? "",
    password: formData.get("password")?.toString() ?? "",
  };

  const validation = loginSchema.safeParse(rawData);
  if (!validation.success) {
    return {
      success: false,
      error: validation.error.issues[0]?.message ?? "Email atau kata sandi belum memenuhi syarat",
    };
  }

  const result = await activateMemberWithNeonAuth(validation.data);
  if (!result.success) {
    return {
      success: false,
      error: result.error ?? "Gagal mengaktifkan akun anggota",
    };
  }

  redirect(getDefaultHomeRoute(result.user?.roleCode));
}

export async function logoutAction(): Promise<void> {
  const session = await getSession();
  await logout(session?.userId, session?.email);
  redirect("/login");
}
