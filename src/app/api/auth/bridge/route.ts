import { NextResponse, type NextRequest } from "next/server";
import { getNeonAuthServer } from "@/lib/auth/neon-server";
import { verifyNeonAuthJwt } from "@/lib/auth/jwks";
import { getDefaultHomeRoute } from "@/lib/auth/session";
import { bridgeVerifiedEmailToSikoSession } from "@/features/auth/service";

export const dynamic = "force-dynamic";

/**
 * Bridges an active Neon Auth session (from Google OAuth / Email OTP) or EdDSA Bearer JWT
 * into SIKO's Turso RBAC permission cookie (`sundawa_session`).
 */
export async function GET(request: NextRequest) {
  let verifiedEmail = "";
  let verifiedName = "";

  // 1. Check Authorization: Bearer <EdDSA JWT> verified against NEON_AUTH_JWKS_URL
  const authHeader = request.headers.get("authorization");
  if (authHeader?.toLowerCase().startsWith("bearer ")) {
    const rawToken = authHeader.slice(7).trim();
    const jwtIdentity = await verifyNeonAuthJwt(rawToken);
    if (jwtIdentity) {
      verifiedEmail = jwtIdentity.email;
      verifiedName = jwtIdentity.name;
    }
  }

  // 2. Otherwise read Managed Better Auth session via @neon/auth server cookie proxy
  if (!verifiedEmail) {
    const neonAuth = getNeonAuthServer();
    if (neonAuth) {
      try {
        const { data: sessionData } = await neonAuth.getSession();
        if (sessionData?.user?.email) {
          verifiedEmail = sessionData.user.email.trim().toLowerCase();
          verifiedName = sessionData.user.name?.trim() || verifiedEmail;
        }
      } catch {
        verifiedEmail = "";
      }
    }
  }

  if (!verifiedEmail) {
    return NextResponse.redirect(new URL("/login?error=neon_unauthenticated", request.url));
  }

  const bridged = await bridgeVerifiedEmailToSikoSession({
    email: verifiedEmail,
    fallbackName: verifiedName,
    authSource: "NEON_AUTH_SSO",
  });

  if (!bridged.success) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("error", bridged.error ?? "Akun belum terdaftar di KSP");
    return NextResponse.redirect(loginUrl);
  }

  const targetHome = getDefaultHomeRoute(bridged.user?.roleCode);
  return NextResponse.redirect(new URL(targetHome, request.url));
}
