import { ImageResponse } from "next/og";
import { brand } from "@/config/brand";

// The picture shown when a Busongo link is shared (WhatsApp, LinkedIn, X).
export const alt = `${brand.name}: research and backtesting for Zambian markets`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  const host = brand.siteUrl.replace(/^https?:\/\//, "");
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#070b14", color: "#e6ebf5", padding: 72 }}>
        <div style={{ display: "flex", color: "#10b981", fontSize: 44, fontWeight: 800 }}>{brand.name}</div>
        <div style={{ display: "flex", marginTop: 48, fontSize: 64, fontWeight: 800, lineHeight: 1.1, maxWidth: 980 }}>Research and backtesting for Zambian markets</div>
        <div style={{ display: "flex", marginTop: 28, fontSize: 32, color: "#8a96b0", lineHeight: 1.35, maxWidth: 1000 }}>LuSE shares · GRZ bonds and T-bills · the kwacha and the street dollar premium · Bank of Zambia rates</div>
        <div style={{ display: "flex", flexGrow: 1 }} />
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 28 }}>
          <span style={{ color: "#10b981" }}>{host}</span>
          <span style={{ color: "#8a96b0" }}>For research and education. Not investment advice.</span>
        </div>
      </div>
    ),
    size,
  );
}
