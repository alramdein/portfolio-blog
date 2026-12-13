import { readFile } from "node:fs/promises";
import { ImageResponse } from "next/og";

type Variant = "blog" | "admin";

const BG = "#0F0F0E";
const AMBER = "#F0A050";

let serif: Promise<Buffer> | undefined;

function loadFont() {
  serif ??= readFile(new URL("../assets/instrument-serif-400.woff", import.meta.url));
  return serif;
}

export async function brandIcon(variant: Variant, px: number, rounded = true) {
  const admin = variant === "admin";
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: admin ? AMBER : BG,
          color: admin ? BG : AMBER,
          borderRadius: rounded ? "50%" : 0,
          border: rounded ? `${Math.max(1.5, px * 0.047)}px solid ${AMBER}` : "none",
          fontSize: px * 0.48,
          paddingTop: px * 0.05,
          fontFamily: "Instrument Serif",
        }}
      >
        AR
      </div>
    ),
    { width: px, height: px, fonts: [{ name: "Instrument Serif", data: await loadFont(), weight: 400, style: "normal" }] },
  );
}

export const cardSize = { width: 1200, height: 630 };

export async function brandCard(title: string, kicker: string) {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 80,
          backgroundColor: BG,
          backgroundImage: "radial-gradient(ellipse 70% 60% at 50% 0%, rgba(240,160,80,0.14), transparent 70%)",
          color: "#EDE8DF",
          fontFamily: "Instrument Serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 64,
              height: 64,
              borderRadius: "50%",
              border: `3px solid ${AMBER}`,
              color: AMBER,
              fontSize: 30,
              paddingTop: 3,
            }}
          >
            AR
          </div>
          <div style={{ fontSize: 32, color: "#A8A398" }}>{kicker}</div>
        </div>
        <div style={{ fontSize: title.length > 60 ? 68 : 84, lineHeight: 1.05, letterSpacing: -1, maxWidth: 1000 }}>{title}</div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 30, color: "#A8A398" }}>
          <span>Alif Ramdani</span>
          <span style={{ color: AMBER }}>blog.aliframdani.com</span>
        </div>
      </div>
    ),
    { ...cardSize, fonts: [{ name: "Instrument Serif", data: await loadFont(), weight: 400, style: "normal" }] },
  );
}
