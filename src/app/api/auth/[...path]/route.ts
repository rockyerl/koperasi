import { NextResponse, type NextRequest } from "next/server";
import { getNeonAuthServer } from "@/lib/auth/neon-server";

type RouteContext = { params: Promise<{ path: string[] }> };

function unconfiguredResponse() {
  return NextResponse.json(
    { error: "Neon Auth (NEON_AUTH_BASE_URL) belum dikonfigurasi." },
    { status: 503 }
  );
}

export async function GET(req: NextRequest, ctx: RouteContext) {
  const auth = getNeonAuthServer();
  if (!auth) return unconfiguredResponse();
  return auth.handler().GET(req, ctx);
}

export async function POST(req: NextRequest, ctx: RouteContext) {
  const auth = getNeonAuthServer();
  if (!auth) return unconfiguredResponse();
  return auth.handler().POST(req, ctx);
}

export async function PUT(req: NextRequest, ctx: RouteContext) {
  const auth = getNeonAuthServer();
  if (!auth) return unconfiguredResponse();
  return auth.handler().PUT(req, ctx);
}

export async function DELETE(req: NextRequest, ctx: RouteContext) {
  const auth = getNeonAuthServer();
  if (!auth) return unconfiguredResponse();
  return auth.handler().DELETE(req, ctx);
}

export async function PATCH(req: NextRequest, ctx: RouteContext) {
  const auth = getNeonAuthServer();
  if (!auth) return unconfiguredResponse();
  return auth.handler().PATCH(req, ctx);
}
