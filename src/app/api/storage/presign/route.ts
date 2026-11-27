import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth/session";
import { getKspObjectPresignedUrl } from "@/lib/storage";
import { isStoredObjectKey } from "@/lib/utils";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi tidak terautentikasi" }, { status: 401 });
  }

  const key = request.nextUrl.searchParams.get("key")?.trim() ?? "";
  if (!isStoredObjectKey(key)) {
    return NextResponse.json({ error: "Referensi objek tidak valid" }, { status: 400 });
  }

  // Per-member S3 document isolation (UU PDP & SEC-07)
  if (session.roleCode === "MEMBER") {
    const mid = session.memberId;
    if (!mid || (!key.includes(`/${mid}/`) && !key.includes(`/${mid}-`))) {
      return NextResponse.json(
        { error: "Akses ditolak: Anda hanya berwenang membuka dokumen milik Anda sendiri." },
        { status: 403 }
      );
    }
  }

  try {
    const signedUrl = await getKspObjectPresignedUrl(key, 900);

    await logAudit({
      actorId: session.userId,
      actorEmail: session.email,
      action: "DOCUMENT_PRESIGNED_VIEW",
      resource: "object_storage",
      details: { key },
    });

    return NextResponse.redirect(signedUrl, {
      status: 302,
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal membuat tautan dokumen";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
