import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";
import { resolveAuthSecret } from "@/lib/auth/secret";

const SESSION_COOKIE_NAME = "sundawa_session";

let cachedMiddlewareSecret: string | null = null;
let cachedMiddlewareBytes: Uint8Array | null = null;

function getAuthSecretKey(): Uint8Array {
  const secret = resolveAuthSecret();
  if (secret !== cachedMiddlewareSecret || !cachedMiddlewareBytes) {
    cachedMiddlewareSecret = secret;
    cachedMiddlewareBytes = new TextEncoder().encode(secret);
  }
  return cachedMiddlewareBytes;
}

// Route permission mappings for pre-flight routing protection (Layer 1 Defense-in-Depth)
const ROUTE_PERMISSIONS: Record<string, string> = {
  "/dashboard/simpanan": "savings.read",
  "/dashboard/pinjaman": "loans.read",
  "/dashboard/approval/pinjaman": "approvals.loans",
  "/dashboard/approval/penarikan": "approvals.withdrawals",
  "/dashboard/approval/pelunasan": "approvals.settlements",
  "/dashboard/akuntansi": "accounting.read",
  "/dashboard/master/anggota": "master.members.read",
  "/dashboard/master/profil-koperasi": "master.org.read",
  "/dashboard/master/unit-bisnis": "master.org.read",
  "/dashboard/master/sub-bisnis": "master.org.read",
  "/dashboard/master/eselon": "master.org.read",
  "/dashboard/settings": "settings.manage",
  "/dashboard/users": "users.read",
  "/dashboard/roles": "roles.read",
  "/dashboard/reports": "reports.view",
};

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;

  let sessionPayload: {
    roleCode?: string;
    permissions?: string[];
    memberId?: string;
  } | null = null;

  if (token) {
    try {
      const secretKey = getAuthSecretKey();
      const { payload } = await jwtVerify(token, secretKey);
      sessionPayload = payload as {
        roleCode?: string;
        permissions?: string[];
        memberId?: string;
      };
    } catch {
      sessionPayload = null;
    }
  }

  const homeRoute = sessionPayload?.roleCode === "MEMBER" ? "/anggota" : "/dashboard";

  // 1. If accessing /login while already authenticated -> redirect to role home
  if (pathname === "/login") {
    if (sessionPayload) {
      return NextResponse.redirect(new URL(homeRoute, request.url));
    }
    return NextResponse.next();
  }

  // 2. If accessing root / -> redirect to role home if logged in, else /login
  if (pathname === "/") {
    if (sessionPayload) {
      return NextResponse.redirect(new URL(homeRoute, request.url));
    }
    return NextResponse.redirect(new URL("/login", request.url));
  }

  // 3. Protected /anggota Mobile PWA routes (strict member isolation)
  if (pathname.startsWith("/anggota")) {
    if (!sessionPayload) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("from", pathname);
      return NextResponse.redirect(loginUrl);
    }

    const canAccessPortal =
      sessionPayload.roleCode === "MEMBER" ||
      sessionPayload.roleCode === "SUPER_ADMIN" ||
      sessionPayload.permissions?.includes("member.portal");

    if (!canAccessPortal || !sessionPayload.memberId) {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }

    return NextResponse.next();
  }

  // 4. Protected /dashboard Backoffice routes (block MEMBER role strictly)
  if (pathname.startsWith("/dashboard")) {
    if (!sessionPayload) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("from", pathname);
      return NextResponse.redirect(loginUrl);
    }

    if (sessionPayload.roleCode === "MEMBER") {
      return NextResponse.redirect(new URL("/anggota", request.url));
    }

    // Check specific path permissions
    for (const [routePrefix, requiredPerm] of Object.entries(ROUTE_PERMISSIONS)) {
      if (pathname.startsWith(routePrefix)) {
        const isSuperAdmin = sessionPayload.roleCode === "SUPER_ADMIN";
        const hasPerm = sessionPayload.permissions?.includes(requiredPerm);
        if (!isSuperAdmin && !hasPerm) {
          return NextResponse.redirect(new URL("/dashboard/forbidden", request.url));
        }
      }
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};
