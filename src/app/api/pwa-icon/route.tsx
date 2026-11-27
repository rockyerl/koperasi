import { ImageResponse } from "next/og";
import { type NextRequest } from "next/server";

export const runtime = "edge";

export function GET(request: NextRequest) {
  const rawSize = Number(request.nextUrl.searchParams.get("size") ?? "192");
  const size = rawSize === 512 ? 512 : 192;
  const isMaskable = request.nextUrl.searchParams.get("maskable") === "1";

  const borderRadius = isMaskable ? 0 : Math.round(size * 0.22);
  const badgeSize = Math.round(size * 0.62);
  const fontSize = Math.round(size * 0.24);
  const subtitleSize = Math.round(size * 0.085);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#0e1e30",
          borderRadius,
        }}
      >
        <div
          style={{
            width: badgeSize,
            height: badgeSize,
            borderRadius: Math.round(badgeSize * 0.24),
            border: `${Math.max(3, Math.round(size * 0.018))}px solid #dbc977`,
            backgroundColor: "#1d3451",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            color: "#dbc977",
          }}
        >
          <span
            style={{
              fontSize,
              fontWeight: 800,
              letterSpacing: "-0.03em",
              lineHeight: 1,
            }}
          >
            SIKO
          </span>
          <span
            style={{
              marginTop: Math.round(size * 0.03),
              fontSize: subtitleSize,
              fontWeight: 600,
              color: "#ffffff",
              letterSpacing: "0.14em",
            }}
          >
            SUNDAWA
          </span>
        </div>
      </div>
    ),
    {
      width: size,
      height: size,
    }
  );
}
