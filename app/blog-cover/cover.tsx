import { readFile } from "fs/promises";
import path from "path";
import type { CSSProperties, ReactNode } from "react";
import { ImageResponse } from "next/og";
import { getAllPosts } from "@/lib/blog";
import { BLOG_COVER_SIZE } from "@/lib/blog-cover";
import { coverArtFor, titleLead, type CoverArtKey } from "@/lib/blog-cover-art";
import { INK, PRINT } from "@/lib/paper";

/*
 * Blog covers in the paper design, drawn with next/og at BLOG_COVER_SIZE: an
 * illustration picked from what the post is about, framed on the orange print
 * panel. No title on the image; every place a cover appears shows it already.
 */

const MUTED = "rgba(20,20,20,0.55)";
const LINE = "rgba(20,20,20,0.12)";
const CREAM = "#f4efe7";
const LOGO_PATH =
  "M0 35C0 16.6807 14.0744 1.64844 32 0.126953V141H51.0523C52.4308 137.344 54.7446 133.689 57.9938 130.033C61.1446 126.508 64.6892 123.44 68.6277 120.829C72.5662 118.349 76.3569 116.782 80 116.129V86.7544C75.4708 87.9292 71.3846 89.6919 67.7415 92.0415C64 94.5225 60.7508 97.46 57.9938 100.854C56.5345 102.72 55.2545 104.659 54.1539 106.671V0H125C144.33 0 160 15.6699 160 35V125C160 144.33 144.33 160 125 160H124V18H104.948C103.569 21.6816 101.255 25.3628 98.0062 29.0444C94.8554 32.5942 91.3108 35.6841 87.3723 38.314C83.4338 40.812 79.6431 42.3896 76 43.0474V72.6304C80.5292 71.4473 84.6154 69.6724 88.2585 67.3057C92 64.8076 95.2492 61.8491 98.0062 58.4307C99.4655 56.5513 100.745 54.5986 101.846 52.5723V160H35C15.67 160 0 144.33 0 125V35Z";

/**
 * The orange print panel: red-orange corners fading down to a warm peach
 * horizon. This sunrise gradient is the Studio1 blog cover look; keep it
 * even where the site pages themselves are flat paper.
 */
const PANEL: CSSProperties = {
  backgroundColor: "#fb8a1e",
  backgroundImage:
    "radial-gradient(circle at 0% 0%, #ff3a00 0%, rgba(255,58,0,0) 55%), radial-gradient(circle at 100% 0%, #ff3a00 0%, rgba(255,58,0,0) 55%), linear-gradient(180deg, #fb8a1e 0%, #f7a54a 40%, #eeb795 75%, #f2b38a 100%)",
};

const flex = (style: CSSProperties = {}): CSSProperties => ({ display: "flex", ...style });
const card = (style: CSSProperties = {}): CSSProperties =>
  flex({ flexDirection: "column", background: "#fff", boxShadow: "0 30px 60px -30px rgba(90,30,0,0.55)", ...style });

/** Small uppercase caption used across the illustrations. */
function Caption({ children, color = MUTED }: { children: ReactNode; color?: string }) {
  return <div style={flex({ fontSize: 15, fontWeight: 500, letterSpacing: "0.12em", color })}>{children}</div>;
}

function Tag({ children, dark = false }: { children: ReactNode; dark?: boolean }) {
  return (
    <div style={flex({ padding: "5px 9px", fontSize: 15, fontWeight: 500, color: dark ? CREAM : "#fff", background: dark ? INK : PRINT })}>
      {children}
    </div>
  );
}

/** A grey text line, standing in for copy. */
function Bar({ width, color = "rgba(20,20,20,0.12)", height = 12 }: { width: number | string; color?: string; height?: number }) {
  return <div style={flex({ width, height, borderRadius: 999, background: color })} />;
}

export function Mark({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 160 160">
      <path fillRule="evenodd" clipRule="evenodd" d={LOGO_PATH} fill={color} />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Illustrations, one per kind of post                                  */
/* ------------------------------------------------------------------ */

function Versus({ left, right }: { left: string; right: string }) {
  const side = (label: string, name: string, bars: number[], accent: boolean) => (
    <div style={card({ width: 500, padding: "26px 30px" })}>
      <Caption color={accent ? PRINT : MUTED}>{label}</Caption>
      <div style={flex({ marginTop: 8, fontSize: 34, fontWeight: 500, letterSpacing: "-0.03em" })}>{name}</div>
      <div style={flex({ flexDirection: "column", gap: 10, marginTop: 18 })}>
        {bars.map((width, index) => (
          <Bar key={index} width={`${width}%`} color={index === 0 && accent ? PRINT : undefined} />
        ))}
      </div>
    </div>
  );
  return (
    <div style={flex({ flexDirection: "column", alignItems: "center" })}>
      {side("OPTION A", left, [82, 64, 48], false)}
      <div
        style={flex({
          width: 92,
          height: 92,
          marginTop: -18,
          marginBottom: -18,
          borderRadius: 999,
          alignItems: "center",
          justifyContent: "center",
          background: INK,
          color: CREAM,
          fontSize: 30,
          fontWeight: 500,
          border: `6px solid ${CREAM}`,
        })}
      >
        vs
      </div>
      {side("OPTION B", right, [70, 88, 56], true)}
    </div>
  );
}

function Bench({ name }: { name: string }) {
  // Decorative bars, varied per model name so reviews don't look identical.
  const seed = Array.from(name).reduce((sum, char) => sum + char.charCodeAt(0), 0);
  const rows: [string, number][] = ["Coding", "Reasoning", "Long context", "Speed", "Cost"].map((label, index) => [
    label,
    52 + ((seed * (index + 3) * 7) % 42),
  ]);
  return (
    <div style={card({ width: 540, padding: "30px 32px" })}>
      <div style={flex({ justifyContent: "space-between", alignItems: "center" })}>
        <Caption>BENCHMARKS</Caption>
        <Tag>review</Tag>
      </div>
      <div style={flex({ marginTop: 10, fontSize: 36, fontWeight: 500, letterSpacing: "-0.035em" })}>{name}</div>
      <div style={flex({ flexDirection: "column", gap: 18, marginTop: 26 })}>
        {rows.map(([label, value], index) => (
          <div key={label} style={flex({ alignItems: "center", gap: 18 })}>
            <div style={flex({ width: 140, fontSize: 18, color: MUTED })}>{label}</div>
            <div style={flex({ flex: 1, height: 16, background: CREAM })}>
              <div style={flex({ width: `${value}%`, background: index === 0 ? PRINT : INK })} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * The Gemini mark, as LobeHub ships it (@lobehub/icons-static-svg, icons/gemini-color.svg,
 * MIT): one sparkle filled blue, with green, red and yellow washes. The path is copied, not redrawn.
 */
const GEMINI_SPARKLE =
  "M20.616 10.835a14.147 14.147 0 01-4.45-3.001 14.111 14.111 0 01-3.678-6.452.503.503 0 00-.975 0 14.134 14.134 0 01-3.679 6.452 14.155 14.155 0 01-4.45 3.001c-.65.28-1.318.505-2.002.678a.502.502 0 000 .975c.684.172 1.35.397 2.002.677a14.147 14.147 0 014.45 3.001 14.112 14.112 0 013.679 6.453.502.502 0 00.975 0c.172-.685.397-1.351.677-2.003a14.145 14.145 0 013.001-4.45 14.113 14.113 0 016.453-3.678.503.503 0 000-.975 13.245 13.245 0 01-2.003-.678z";

function GeminiMark({ size }: { size: number }) {
  const washes: [string, string, [number, number, number, number], number][] = [
    ["gemini-green", "#08B962", [7, 15.5, 11, 12], 1],
    ["gemini-red", "#F94543", [8, 5.5, 11.5, 11], 1],
    ["gemini-yellow", "#FABC12", [3.5, 13.5, 17.5, 12], 0.46],
  ];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24">
      <defs>
        {washes.map(([id, color, [x1, y1, x2, y2], end]) => (
          <linearGradient key={id} id={id} gradientUnits="userSpaceOnUse" x1={x1} y1={y1} x2={x2} y2={y2}>
            <stop stopColor={color} />
            <stop offset={end} stopColor={color} stopOpacity={0} />
          </linearGradient>
        ))}
      </defs>
      <path d={GEMINI_SPARKLE} fill="#3186FF" />
      {washes.map(([id]) => (
        <path key={id} d={GEMINI_SPARKLE} fill={`url(#${id})`} />
      ))}
    </svg>
  );
}

/** A Gemini model's own lockup (mark + name in Google Sans) on the review card, with what's new under it. */
function GeminiModel({ name, kind, features }: { name: string; kind: string; features: string[] }) {
  return (
    <div style={card({ padding: "30px 34px 32px" })}>
      <div style={flex({ justifyContent: "space-between", alignItems: "center" })}>
        <Caption>{kind}</Caption>
        <Tag>review</Tag>
      </div>
      <div style={flex({ alignItems: "center", gap: 18, marginTop: 30 })}>
        <GeminiMark size={64} />
        <div style={flex({ fontFamily: "Google Sans", fontSize: 54, fontWeight: 500, letterSpacing: "-0.01em", color: INK })}>
          Gemini {name}
        </div>
      </div>
      <div style={flex({ gap: 10, marginTop: 34 })}>
        {features.map((feature, index) => (
          <div
            key={feature}
            style={flex({
              padding: "8px 14px",
              fontSize: 18,
              fontWeight: 500,
              color: index === 0 ? "#fff" : INK,
              background: index === 0 ? PRINT : CREAM,
            })}
          >
            {feature}
          </div>
        ))}
      </div>
    </div>
  );
}

function Pricing() {
  const rows: [string, string][] = [
    ["Advice only", "$"],
    ["Part-time lead", "$$"],
    ["Embedded team", "$$$"],
  ];
  return (
    <div style={flex({ position: "relative" })}>
      <div style={card({ width: 500, padding: "32px 34px" })}>
        <Caption>ENGAGEMENT MODELS</Caption>
        <div style={flex({ flexDirection: "column", marginTop: 18 })}>
          {rows.map(([label, price]) => (
            <div
              key={label}
              style={flex({ justifyContent: "space-between", padding: "16px 0", borderBottom: `2px dashed ${LINE}`, fontSize: 24 })}
            >
              <span>{label}</span>
              <span style={{ fontWeight: 500, color: PRINT }}>{price}</span>
            </div>
          ))}
        </div>
        <div style={flex({ justifyContent: "space-between", marginTop: 20, paddingTop: 16, borderTop: `3px solid ${INK}`, fontSize: 26, fontWeight: 500 })}>
          <span>Fractional</span>
          <span>per month</span>
        </div>
      </div>
      <div
        style={flex({
          position: "absolute",
          right: -40,
          top: -34,
          padding: "10px 16px",
          border: `3px solid ${INK}`,
          background: CREAM,
          fontSize: 22,
          fontWeight: 500,
          transform: "rotate(8deg)",
        })}
      >
        PART-TIME
      </div>
    </div>
  );
}

function Doc({ file, lines }: { file: string; lines: { text?: string; bar?: number; accent?: boolean; indent?: boolean }[] }) {
  return (
    <div style={card({ width: 560 })}>
      <div style={flex({ alignItems: "center", gap: 8, padding: "16px 20px", borderBottom: `1px solid ${LINE}`, background: CREAM })}>
        {[0, 1, 2].map((dot) => (
          <div key={dot} style={flex({ width: 12, height: 12, borderRadius: 999, background: "rgba(20,20,20,0.18)" })} />
        ))}
        <div style={flex({ marginLeft: 14, padding: "5px 12px", background: "#fff", fontSize: 17, fontWeight: 500 })}>{file}</div>
      </div>
      <div style={flex({ flexDirection: "column", gap: 16, padding: "26px 30px 32px" })}>
        {lines.map((line, index) =>
          line.text ? (
            <div
              key={index}
              style={flex({
                fontSize: 22,
                fontWeight: line.accent ? 500 : 400,
                color: line.accent ? INK : MUTED,
                paddingLeft: line.indent ? 22 : 0,
              })}
            >
              {line.text}
            </div>
          ) : (
            <div key={index} style={flex({ paddingLeft: line.indent ? 22 : 0 })}>
              <Bar width={line.bar ?? 300} color={line.accent ? PRINT : undefined} />
            </div>
          ),
        )}
      </div>
    </div>
  );
}

function Answer() {
  return (
    <div style={flex({ flexDirection: "column", width: 560, gap: 18 })}>
      <div style={flex({ alignSelf: "flex-end", maxWidth: 420, padding: "18px 22px", background: INK, color: CREAM, fontSize: 22, lineHeight: 1.35 })}>
        What&apos;s the best tool for this job?
      </div>
      <div style={card({ padding: "24px 26px" })}>
        <Caption>AI ANSWER</Caption>
        <div style={flex({ flexDirection: "column", gap: 12, marginTop: 16 })}>
          <div style={flex({ alignItems: "center", gap: 14, padding: "14px 16px", background: "#fdf0e4", border: `2px solid ${PRINT}` })}>
            <span style={{ fontSize: 22, fontWeight: 500, color: PRINT }}>1</span>
            <span style={{ fontSize: 22, fontWeight: 500 }}>Your tool</span>
            <div style={flex({ marginLeft: "auto" })}>
              <Tag>cited</Tag>
            </div>
          </div>
          {[2, 3].map((rank) => (
            <div key={rank} style={flex({ alignItems: "center", gap: 14, padding: "12px 16px" })}>
              <span style={{ fontSize: 22, color: MUTED }}>{rank}</span>
              <Bar width={rank === 2 ? 220 : 170} />
            </div>
          ))}
        </div>
        <div style={flex({ gap: 8, marginTop: 14, paddingTop: 16, borderTop: `1px solid ${LINE}` })}>
          {["docs", "github", "reddit"].map((source) => (
            <div key={source} style={flex({ padding: "5px 11px", border: `1px solid ${LINE}`, fontSize: 15, color: MUTED })}>
              {source}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** A generative answer with numbered citations, your page first among its sources. */
function Citations() {
  const marker = (n: number, accent = false) => (
    <div
      style={flex({
        width: 26,
        height: 26,
        alignItems: "center",
        justifyContent: "center",
        fontSize: 15,
        fontWeight: 500,
        color: accent ? "#fff" : MUTED,
        background: accent ? PRINT : CREAM,
      })}
    >
      {n}
    </div>
  );
  const sources: [string, boolean][] = [
    ["yourtool.dev/docs", true],
    ["github.com", false],
    ["reddit.com", false],
  ];
  return (
    <div style={card({ width: 560, padding: "28px 30px" })}>
      <div style={flex({ justifyContent: "space-between", alignItems: "center" })}>
        <Caption>GENERATED ANSWER</Caption>
        <Tag dark>GEO</Tag>
      </div>
      <div style={flex({ flexDirection: "column", gap: 14, marginTop: 22 })}>
        <div style={flex({ alignItems: "center", gap: 10 })}>
          <Bar width={360} />
          {marker(1, true)}
        </div>
        <div style={flex({ alignItems: "center", gap: 10 })}>
          <Bar width={300} />
          {marker(2)}
        </div>
        <div style={flex({ alignItems: "center", gap: 10 })}>
          <Bar width={250} color={PRINT} />
          {marker(1, true)}
        </div>
      </div>
      <div style={flex({ flexDirection: "column", marginTop: 22, paddingTop: 8, borderTop: `1px solid ${LINE}` })}>
        {sources.map(([source, cited], index) => (
          <div
            key={source}
            style={flex({
              alignItems: "center",
              gap: 14,
              marginTop: 10,
              padding: "10px 14px",
              background: cited ? "#fdf0e4" : "transparent",
              border: cited ? `2px solid ${PRINT}` : "2px solid transparent",
            })}
          >
            {marker(index + 1, cited)}
            <span style={{ fontSize: 20, fontWeight: cited ? 500 : 400, color: cited ? INK : MUTED }}>{source}</span>
            {cited ? (
              <div style={flex({ marginLeft: "auto" })}>
                <Tag>cited twice</Tag>
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}

/** A search box, the answer shown above the links, and the follow-up questions. */
function AnswerBox() {
  return (
    <div style={flex({ flexDirection: "column", width: 560, gap: 16 })}>
      <div style={flex({ alignItems: "center", gap: 14, padding: "16px 22px", borderRadius: 999, background: "#fff", boxShadow: "0 20px 40px -26px rgba(20,20,20,0.4)" })}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
          <circle cx="10.5" cy="10.5" r="6.5" stroke={INK} strokeWidth="2.2" />
          <path d="m15.5 15.5 5 5" stroke={INK} strokeWidth="2.2" strokeLinecap="round" />
        </svg>
        <span style={{ fontSize: 21 }}>what is answer engine optimization?</span>
      </div>
      <div style={card({ padding: "24px 28px" })}>
        <div style={flex({ justifyContent: "space-between", alignItems: "center" })}>
          <Caption>THE ANSWER</Caption>
          <Tag>AEO</Tag>
        </div>
        <div style={flex({ marginTop: 14, fontSize: 24, fontWeight: 500, letterSpacing: "-0.02em" })}>Answer first, in 40 to 60 words.</div>
        <div style={flex({ flexDirection: "column", gap: 10, marginTop: 14 })}>
          <Bar width={430} />
          <Bar width={360} />
        </div>
        <div style={flex({ alignItems: "center", gap: 10, marginTop: 18, fontSize: 17, color: MUTED })}>
          <div style={flex({ width: 14, height: 14, background: PRINT })} />
          yourtool.dev
        </div>
      </div>
      <div style={card({ padding: "6px 28px" })}>
        {["People also ask: is AEO the same as SEO?", "How do I get cited in AI answers?"].map((question, index) => (
          <div
            key={question}
            style={flex({
              alignItems: "center",
              justifyContent: "space-between",
              padding: "14px 0",
              borderTop: index ? `1px solid ${LINE}` : "none",
              fontSize: 19,
              color: index ? MUTED : INK,
            })}
          >
            <span>{question}</span>
            <span style={{ color: MUTED }}>⌄</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Scorecard() {
  const engines = ["ChatGPT", "Perplexity", "Gemini"];
  // Which of the 12 prompts mentioned the tool, per engine (illustrative).
  const hits = ["110100110010", "011011010110", "100110011001"];
  return (
    <div style={card({ width: 580, padding: "30px 32px" })}>
      <div style={flex({ justifyContent: "space-between", alignItems: "center" })}>
        <Caption>12 PROMPTS × 3 ENGINES</Caption>
        <Tag dark>audit</Tag>
      </div>
      <div style={flex({ flexDirection: "column", gap: 14, marginTop: 24 })}>
        {engines.map((engine, row) => (
          <div key={engine} style={flex({ alignItems: "center", gap: 16 })}>
            <div style={flex({ width: 118, fontSize: 18, color: MUTED })}>{engine}</div>
            <div style={flex({ gap: 6 })}>
              {hits[row].split("").map((hit, col) => (
                <div
                  key={col}
                  style={flex({
                    width: 28,
                    height: 28,
                    background: hit === "1" ? PRINT : CREAM,
                    border: hit === "1" ? "none" : `1px solid ${LINE}`,
                  })}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
      <div style={flex({ alignItems: "center", gap: 10, marginTop: 22, paddingTop: 16, borderTop: `1px solid ${LINE}`, fontSize: 16, color: MUTED })}>
        <div style={flex({ width: 14, height: 14, background: PRINT })} />
        <span>mentioned</span>
        <div style={flex({ width: 14, height: 14, marginLeft: 14, background: CREAM, border: `1px solid ${LINE}` })} />
        <span>missing</span>
      </div>
    </div>
  );
}

function Funnel({
  caption = "BEYOND PAGEVIEWS",
  labels = ["Pageviews", "Signups", "Activated", "Revenue"],
  tag = "ROI",
}: {
  caption?: string;
  labels?: [string, string, string, string];
  tag?: string;
}) {
  const stages: [string, number][] = labels.map((label, index) => [label, [400, 318, 250, 190][index]]);
  return (
    <div style={card({ width: 560, padding: "30px 32px" })}>
      <Caption>{caption}</Caption>
      <div style={flex({ flexDirection: "column", gap: 14, marginTop: 24 })}>
        {stages.map(([label, width], index) => (
          <div key={label} style={flex({ alignItems: "center", gap: 18 })}>
            <div
              style={flex({
                width,
                height: 58,
                alignItems: "center",
                paddingLeft: 18,
                background: index === stages.length - 1 ? PRINT : index === 0 ? CREAM : INK,
                color: index === 0 ? MUTED : "#fff",
                fontSize: 20,
                fontWeight: 500,
              })}
            >
              {label}
            </div>
            {index === stages.length - 1 ? <Tag dark>{tag}</Tag> : null}
          </div>
        ))}
      </div>
    </div>
  );
}

const LAUNCH_CHECKLIST: [string, boolean][] = [
  ["Docs before launch", false],
  ["Quickstart that works", true],
  ["Clear pricing page", false],
  ["Real code examples", true],
  ["A feedback loop", false],
];

/** Rows are [label, passed]; a failed row is struck through in print orange. */
function Checklist({
  caption = "LAUNCH CHECKLIST",
  tag = "3 misses",
  items = LAUNCH_CHECKLIST,
}: {
  caption?: string;
  tag?: string;
  items?: [string, boolean][];
}) {
  return (
    <div style={card({ width: 540, padding: "30px 32px" })}>
      <div style={flex({ justifyContent: "space-between", alignItems: "center" })}>
        <Caption>{caption}</Caption>
        <Tag>{tag}</Tag>
      </div>
      <div style={flex({ flexDirection: "column", marginTop: 14 })}>
        {items.map(([label, done]) => (
          <div key={label} style={flex({ alignItems: "center", gap: 16, padding: "14px 0", borderBottom: `1px solid ${LINE}` })}>
            <div
              style={flex({
                width: 30,
                height: 30,
                alignItems: "center",
                justifyContent: "center",
                background: done ? INK : PRINT,
                color: "#fff",
                fontSize: 18,
                fontWeight: 500,
              })}
            >
              {done ? "✓" : "×"}
            </div>
            <span style={{ fontSize: 22, color: done ? INK : MUTED, textDecoration: done ? "none" : "line-through" }}>{label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Network() {
  const nodes: [number, number, string][] = [
    [80, 90, "AK"],
    [300, 40, "JM"],
    [500, 110, "RS"],
    [540, 300, "LT"],
    [430, 470, "DV"],
    [190, 480, "NP"],
    [50, 320, "OW"],
  ];
  const center: [number, number] = [290, 270];
  return (
    <div style={flex({ position: "relative", width: 600, height: 560 })}>
      <svg width="600" height="560" viewBox="0 0 600 560" style={{ position: "absolute", left: 0, top: 0 }}>
        {nodes.map(([x, y], index) => (
          <line key={`c${index}`} x1={center[0]} y1={center[1]} x2={x} y2={y} stroke={INK} strokeOpacity="0.35" strokeWidth="2" />
        ))}
        {nodes.map(([x, y], index) => {
          const [nx, ny] = nodes[(index + 1) % nodes.length];
          return <line key={`r${index}`} x1={x} y1={y} x2={nx} y2={ny} stroke={INK} strokeOpacity="0.18" strokeWidth="2" strokeDasharray="4 8" />;
        })}
      </svg>
      {nodes.map(([x, y, initials], index) => (
        <div
          key={initials}
          style={flex({
            position: "absolute",
            left: x - 38,
            top: y - 38,
            width: 76,
            height: 76,
            borderRadius: 999,
            alignItems: "center",
            justifyContent: "center",
            background: index % 3 === 0 ? INK : "#fff",
            color: index % 3 === 0 ? CREAM : INK,
            fontSize: 22,
            fontWeight: 500,
            boxShadow: "0 18px 30px -18px rgba(90,30,0,0.6)",
          })}
        >
          {initials}
        </div>
      ))}
      <div
        style={flex({
          position: "absolute",
          left: center[0] - 74,
          top: center[1] - 74,
          width: 148,
          height: 148,
          borderRadius: 999,
          alignItems: "center",
          justifyContent: "center",
          background: CREAM,
          border: `4px solid ${INK}`,
        })}
      >
        <Mark size={72} color={PRINT} />
      </div>
    </div>
  );
}

function Tiles() {
  return (
    <div style={flex({ flexWrap: "wrap", width: 590, gap: 14 })}>
      {Array.from({ length: 10 }, (_, index) => {
        const tone = [PRINT, "#fff", INK, "#fff", CREAM][index % 5];
        const dark = tone === INK || tone === PRINT;
        return (
          <div
            key={index}
            style={flex({
              width: 106,
              height: 150,
              flexDirection: "column",
              justifyContent: "space-between",
              padding: 14,
              background: tone,
              color: dark ? "#fff" : INK,
              boxShadow: "0 18px 30px -20px rgba(90,30,0,0.55)",
            })}
          >
            <span style={{ fontSize: 30, fontWeight: 500, letterSpacing: "-0.04em" }}>{String(index + 1).padStart(2, "0")}</span>
            <Bar width={58} height={8} color={dark ? "rgba(255,255,255,0.45)" : "rgba(20,20,20,0.18)"} />
          </div>
        );
      })}
    </div>
  );
}

function Pages() {
  const page = (rotate: number, x: number, y: number, top: boolean) => (
    <div
      style={card({
        position: "absolute",
        left: x,
        top: y,
        width: 330,
        height: 430,
        padding: 26,
        gap: 14,
        transform: `rotate(${rotate}deg)`,
      })}
    >
      <div style={flex({ height: 150, background: top ? PRINT : CREAM, alignItems: "center", justifyContent: "center" })}>
        {top ? <Mark size={78} color={CREAM} /> : null}
      </div>
      <Bar width="90%" height={16} color={top ? INK : undefined} />
      <Bar width="70%" height={16} color={top ? INK : undefined} />
      <Bar width="96%" />
      <Bar width="84%" />
      <Bar width="60%" />
    </div>
  );
  return (
    <div style={flex({ position: "relative", width: 600, height: 540 })}>
      {page(-11, 30, 70, false)}
      {page(9, 240, 60, false)}
      {page(-1, 135, 40, true)}
    </div>
  );
}

function Terminal({ command, result = "→ decision ready" }: { command: string; result?: string }) {
  const lines: { bar?: number; color?: string; text?: string; indent?: number }[] = [
    { text: `$ ${command}`, color: CREAM },
    { bar: 360, color: "rgba(244,239,231,0.28)" },
    { bar: 280, color: PRINT, indent: 1 },
    { bar: 330, color: "rgba(244,239,231,0.28)", indent: 1 },
    { bar: 210, color: "rgba(244,239,231,0.28)", indent: 1 },
    { text: result, color: PRINT },
  ];
  return (
    <div style={flex({ flexDirection: "column", width: 560, background: INK, boxShadow: "0 30px 60px -30px rgba(60,20,0,0.7)" })}>
      <div style={flex({ alignItems: "center", gap: 8, padding: "16px 20px", borderBottom: "1px solid rgba(244,239,231,0.12)" })}>
        {[0, 1, 2].map((dot) => (
          <div key={dot} style={flex({ width: 12, height: 12, borderRadius: 999, background: "rgba(244,239,231,0.25)" })} />
        ))}
        <span style={{ marginLeft: 14, fontSize: 16, color: "rgba(244,239,231,0.6)" }}>terminal</span>
      </div>
      <div style={flex({ flexDirection: "column", gap: 20, padding: "30px 32px 36px" })}>
        {lines.map((line, index) =>
          line.text ? (
            <div key={index} style={flex({ fontSize: 24, color: line.color })}>
              {line.text}
            </div>
          ) : (
            <div key={index} style={flex({ paddingLeft: (line.indent ?? 0) * 28 })}>
              <Bar width={line.bar ?? 200} color={line.color} height={14} />
            </div>
          ),
        )}
      </div>
    </div>
  );
}

/** Tabler's outline GitHub mark (MIT), drawn with a stroke. */
const GITHUB_PATH =
  "M9 19c-4.3 1.4 -4.3 -2.5 -6 -3m12 5v-3.5c0 -1 .1 -1.4 -.5 -2c2.8 -.3 5.5 -1.4 5.5 -6a4.6 4.6 0 0 0 -1.3 -3.2a4.2 4.2 0 0 0 -.1 -3.2s-1.1 -.3 -3.5 1.3a12.3 12.3 0 0 0 -6.2 0c-2.4 -1.6 -3.5 -1.3 -3.5 -1.3a4.2 4.2 0 0 0 -.1 3.2a4.6 4.6 0 0 0 -1.3 3.2c0 4.6 2.7 5.7 5.5 6c-.6 .6 -.6 1.2 -.5 2v3.5";
const STAR_PATH = "M12 2.5l2.9 6.2 6.6.8-4.9 4.6 1.3 6.6L12 17.4l-5.9 3.3 1.3-6.6L2.5 9.5l6.6-.8z";

function StarHistory() {
  const W = 536;
  const H = 200;
  // Illustrative star count: flat, a jump at each launch moment, then a steady climb.
  const points: [number, number][] = [
    [0, 192], [80, 186], [150, 178], [178, 172], [206, 108], [250, 96], [300, 86],
    [330, 80], [362, 34], [420, 24], [480, 16], [W, 8],
  ];
  const line = points.map(([x, y], index) => `${index ? "L" : "M"}${x} ${y}`).join(" ");
  const launches: { x: number; y: number; label: string }[] = [
    { x: 206, y: 108, label: "Show HN" },
    { x: 362, y: 34, label: "Launch week" },
  ];
  return (
    <div style={card({ width: 600, padding: "28px 32px 26px" })}>
      <div style={flex({ justifyContent: "space-between", alignItems: "center" })}>
        <div style={flex({ alignItems: "center", gap: 12, fontSize: 24, fontWeight: 500, letterSpacing: "-0.02em" })}>
          <svg width={32} height={32} viewBox="0 0 24 24">
            <path d={GITHUB_PATH} fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span style={{ color: MUTED }}>your-org /</span>
          <span>launch</span>
        </div>
        <div style={flex({ alignItems: "center", gap: 6, padding: "6px 10px", background: PRINT, color: "#fff", fontSize: 18, fontWeight: 500 })}>
          <svg width={18} height={18} viewBox="0 0 24 24">
            <path d={STAR_PATH} fill="#fff" />
          </svg>
          12k
        </div>
      </div>
      <div style={flex({ marginTop: 18 })}>
        <Caption>STAR HISTORY</Caption>
      </div>
      <div style={flex({ position: "relative", width: W, height: H, flexShrink: 0, marginTop: 16 })}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", left: 0, top: 0 }}>
          {[0.25, 0.5, 0.75].map((row) => (
            <line key={row} x1="0" x2={W} y1={H * row} y2={H * row} stroke={LINE} strokeWidth="2" strokeDasharray="6 6" />
          ))}
          <path d={`${line} L${W} ${H} L0 ${H} Z`} fill={PRINT} fillOpacity="0.14" />
          <path d={line} fill="none" stroke={PRINT} strokeWidth="5" strokeLinejoin="round" strokeLinecap="round" />
          {launches.map(({ x, y }) => (
            <circle key={x} cx={x} cy={y} r="10" fill={INK} stroke="#fff" strokeWidth="4" />
          ))}
        </svg>
        {launches.map(({ x, y, label }) => (
          <div key={label} style={flex({ position: "absolute", left: x - 150, top: y - 14, width: 132, justifyContent: "flex-end" })}>
            <Tag dark>{label}</Tag>
          </div>
        ))}
      </div>
      <div style={flex({ justifyContent: "space-between", marginTop: 14, paddingTop: 12, borderTop: `1px solid ${LINE}`, fontSize: 15, color: MUTED })}>
        <span>Day 0</span>
        <span>Day 30</span>
        <span>Day 90</span>
      </div>
    </div>
  );
}

const PLAY_PATH = "M7 4.5v15l12.5-7.5z";
const UPVOTE_PATH = "M12 5l7.5 10h-15z";

/** A video frame with a play button, progress bar and chapter chips. */
function Player({ file, chapters }: { file: string; chapters: string[] }) {
  return (
    <div style={card({ width: 580 })}>
      <div style={flex({ alignItems: "center", justifyContent: "space-between", padding: "14px 20px", borderBottom: `1px solid ${LINE}`, background: CREAM })}>
        <div style={flex({ fontSize: 17, fontWeight: 500 })}>{file}</div>
        <Tag>demo</Tag>
      </div>
      <div style={flex({ position: "relative", height: 260, margin: "20px 22px 0", alignItems: "center", justifyContent: "center", background: INK })}>
        <div style={flex({ position: "absolute", left: 24, top: 24, flexDirection: "column", gap: 12 })}>
          <Bar width={220} height={10} color="rgba(244,239,231,0.3)" />
          <Bar width={150} height={10} color={PRINT} />
          <Bar width={250} height={10} color="rgba(244,239,231,0.3)" />
        </div>
        <div style={flex({ width: 96, height: 96, borderRadius: 999, alignItems: "center", justifyContent: "center", background: PRINT })}>
          <svg width={40} height={40} viewBox="0 0 24 24">
            <path d={PLAY_PATH} fill="#fff" />
          </svg>
        </div>
      </div>
      <div style={flex({ flexDirection: "column", gap: 16, padding: "18px 22px 24px" })}>
        <div style={flex({ height: 8, background: CREAM })}>
          <div style={flex({ width: "42%", background: PRINT })} />
        </div>
        <div style={flex({ gap: 8 })}>
          {chapters.map((chapter, index) => (
            <div
              key={chapter}
              style={flex({ padding: "5px 11px", border: `${index === 1 ? 2 : 1}px solid ${index === 1 ? PRINT : LINE}`, fontSize: 15, color: index === 1 ? INK : MUTED })}
            >
              {chapter}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** A launch video suite: the hero film, two thread clips and a short ad cut. */
function LaunchVideo() {
  const clip = (name: string, length: string, accent = false) => (
    <div style={card(accent ? { width: 230, border: `3px solid ${PRINT}` } : { width: 230 })}>
      <div style={flex({ height: 96, margin: "12px 12px 0", alignItems: "center", justifyContent: "center", background: INK })}>
        <div style={flex({ width: 40, height: 40, borderRadius: 999, alignItems: "center", justifyContent: "center", background: accent ? PRINT : "rgba(244,239,231,0.18)" })}>
          <svg width={18} height={18} viewBox="0 0 24 24">
            <path d={PLAY_PATH} fill="#fff" />
          </svg>
        </div>
      </div>
      <div style={flex({ alignItems: "center", justifyContent: "space-between", padding: "10px 14px 12px", fontSize: 15 })}>
        <div style={flex({ fontWeight: 500 })}>{name}</div>
        <div style={flex({ color: MUTED })}>{length}</div>
      </div>
    </div>
  );
  return (
    <div style={flex({ gap: 18, alignItems: "flex-start" })}>
      <div style={card({ width: 440 })}>
        <div style={flex({ alignItems: "center", justifyContent: "space-between", padding: "14px 20px", borderBottom: `1px solid ${LINE}`, background: CREAM })}>
          <div style={flex({ fontSize: 17, fontWeight: 500 })}>hero.mp4</div>
          <Tag>2:30</Tag>
        </div>
        <div style={flex({ position: "relative", height: 300, margin: "20px 22px 0", alignItems: "center", justifyContent: "center", background: INK })}>
          <div style={flex({ position: "absolute", left: 22, top: 22, flexDirection: "column", gap: 11 })}>
            <Bar width={190} height={10} color="rgba(244,239,231,0.3)" />
            <Bar width={120} height={10} color={PRINT} />
          </div>
          <div style={flex({ width: 92, height: 92, borderRadius: 999, alignItems: "center", justifyContent: "center", background: PRINT })}>
            <svg width={38} height={38} viewBox="0 0 24 24">
              <path d={PLAY_PATH} fill="#fff" />
            </svg>
          </div>
        </div>
        <div style={flex({ padding: "18px 22px 24px" })}>
          <div style={flex({ width: "100%", height: 8, background: CREAM })}>
            <div style={flex({ width: "38%", background: PRINT })} />
          </div>
        </div>
      </div>
      <div style={flex({ flexDirection: "column", gap: 14 })}>
        {clip("clip 1", "0:35")}
        {clip("clip 2", "0:40")}
        {clip("ad cut", "0:15", true)}
      </div>
    </div>
  );
}

/** A launch timeline from prep to the week after, launch day in print orange. */
function LaunchPlan() {
  const rows: [string, string][] = [
    ["6 weeks out", "Pick what is new"],
    ["2 weeks out", "Quickstart, demo, listing"],
    ["Launch day", "Reply to every comment"],
    ["Week 2", "Turn the spike into users"],
  ];
  return (
    <div style={card({ width: 560, padding: "30px 32px" })}>
      <div style={flex({ justifyContent: "space-between", alignItems: "center" })}>
        <Caption>LAUNCH PLAN</Caption>
        <Tag dark>T-0</Tag>
      </div>
      <div style={flex({ flexDirection: "column", marginTop: 14 })}>
        {rows.map(([when, what], index) => {
          const today = index === 2;
          return (
            <div key={when} style={flex({ alignItems: "center", gap: 18, padding: "16px 0", borderBottom: index < rows.length - 1 ? `1px solid ${LINE}` : "none" })}>
              <div style={flex({ width: 18, height: 18, background: today ? PRINT : index < 2 ? INK : CREAM, border: index > 2 ? `2px solid ${INK}` : "none" })} />
              <div style={flex({ width: 136, fontSize: 17, color: MUTED })}>{when}</div>
              <div style={flex({ fontSize: 22, fontWeight: today ? 500 : 400 })}>{what}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** A ranked link list with a Show HN post on top. */
function RankedList() {
  const upvote = (color: string) => (
    <svg width={18} height={18} viewBox="0 0 24 24">
      <path d={UPVOTE_PATH} fill={color} />
    </svg>
  );
  return (
    <div style={card({ width: 580, padding: "28px 30px" })}>
      <div style={flex({ justifyContent: "space-between", alignItems: "center" })}>
        <Caption>FRONT PAGE</Caption>
        <Tag dark>show</Tag>
      </div>
      <div style={flex({ flexDirection: "column", gap: 6, marginTop: 18 })}>
        <div style={flex({ flexDirection: "column", gap: 10, padding: "16px 18px", background: "#fdf0e4", border: `2px solid ${PRINT}` })}>
          <div style={flex({ alignItems: "center", gap: 12 })}>
            <span style={{ fontSize: 20, color: MUTED }}>1.</span>
            {upvote(PRINT)}
            <span style={{ fontSize: 22, fontWeight: 500 }}>Show HN: Your tool, in one line</span>
          </div>
          <div style={flex({ gap: 10, paddingLeft: 62 })}>
            <Bar width={90} height={9} color="rgba(20,20,20,0.2)" />
            <Bar width={120} height={9} color="rgba(20,20,20,0.2)" />
          </div>
        </div>
        {[2, 3, 4].map((rank) => (
          <div key={rank} style={flex({ alignItems: "center", gap: 12, padding: "14px 18px" })}>
            <span style={{ fontSize: 20, color: MUTED }}>{rank}.</span>
            {upvote("rgba(20,20,20,0.3)")}
            <Bar width={[300, 250, 330][rank - 2]} />
          </div>
        ))}
      </div>
    </div>
  );
}

/** A daily trending list with your repo first. */
function Trending() {
  const star = (fill: string) => (
    <svg width={18} height={18} viewBox="0 0 24 24">
      <path d={STAR_PATH} fill={fill} />
    </svg>
  );
  const github = (
    <svg width={26} height={26} viewBox="0 0 24 24">
      <path d={GITHUB_PATH} fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
  return (
    <div style={card({ width: 580, padding: "28px 30px" })}>
      <div style={flex({ justifyContent: "space-between", alignItems: "center" })}>
        <Caption>TRENDING TODAY</Caption>
        <Tag dark>daily</Tag>
      </div>
      <div style={flex({ flexDirection: "column", marginTop: 16 })}>
        <div style={flex({ alignItems: "center", gap: 14, padding: "16px 18px", background: "#fdf0e4", border: `2px solid ${PRINT}` })}>
          {github}
          <span style={{ fontSize: 22, color: MUTED }}>your-org /</span>
          <span style={{ fontSize: 22, fontWeight: 500 }}>launch</span>
          <div style={flex({ marginLeft: "auto", alignItems: "center", gap: 6, padding: "5px 10px", background: PRINT, color: "#fff", fontSize: 16, fontWeight: 500 })}>
            {star("#fff")}
            today
          </div>
        </div>
        {[260, 210, 290].map((width, index) => (
          <div key={index} style={flex({ alignItems: "center", gap: 14, padding: "16px 18px", borderBottom: index < 2 ? `1px solid ${LINE}` : "none" })}>
            {star("rgba(20,20,20,0.25)")}
            <Bar width={width} />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Adoption metrics, with raw stars struck off the top of the list. */
function Metrics() {
  const rows: [string, number][] = [
    ["Stars", 92],
    ["Weekly installs", 74],
    ["Active contributors", 52],
    ["Issues closed", 64],
    ["Returning users", 46],
  ];
  return (
    <div style={card({ width: 560, padding: "30px 32px" })}>
      <div style={flex({ justifyContent: "space-between", alignItems: "center" })}>
        <Caption>BEYOND STARS</Caption>
        <Tag>adoption</Tag>
      </div>
      <div style={flex({ flexDirection: "column", gap: 18, marginTop: 24 })}>
        {rows.map(([label, value], index) => (
          <div key={label} style={flex({ alignItems: "center", gap: 18 })}>
            <div style={flex({ width: 210, fontSize: 18, color: index === 0 ? MUTED : INK, textDecoration: index === 0 ? "line-through" : "none" })}>
              {label}
            </div>
            <div style={flex({ flex: 1, height: 16, background: CREAM })}>
              <div style={flex({ width: `${value}%`, background: index === 0 ? "rgba(20,20,20,0.16)" : index === 1 ? PRINT : INK })} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** A month of planned posts on a weekday grid. */
function Calendar() {
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri"];
  // One planned piece a few times a week; the rest stay open.
  const cells: (string | null)[] = [
    "Tutorial", null, "Clip", null, null,
    null, "Compare", null, "Video", null,
    "Launch", null, null, "Docs", null,
    null, "Guide", null, null, "Recap",
  ];
  const tone = (label: string) => (label === "Launch" ? PRINT : label === "Compare" || label === "Video" ? INK : "#fdf0e4");
  return (
    <div style={card({ width: 600, padding: "28px 30px" })}>
      <div style={flex({ justifyContent: "space-between", alignItems: "center" })}>
        <Caption>CONTENT CALENDAR</Caption>
        <Tag dark>month</Tag>
      </div>
      <div style={flex({ gap: 8, marginTop: 18 })}>
        {days.map((day) => (
          <div key={day} style={flex({ width: 100, fontSize: 15, color: MUTED })}>
            {day}
          </div>
        ))}
      </div>
      <div style={flex({ flexWrap: "wrap", gap: 8, marginTop: 10, width: 540 })}>
        {cells.map((label, index) => (
          <div
            key={index}
            style={flex({
              width: 100,
              height: 64,
              alignItems: "flex-end",
              padding: "8px 10px",
              background: label ? tone(label) : CREAM,
              color: label && tone(label) !== "#fdf0e4" ? "#fff" : INK,
              fontSize: 16,
              fontWeight: 500,
            })}
          >
            {label ?? ""}
          </div>
        ))}
      </div>
    </div>
  );
}

/** A creator's sponsored post: avatar, media with a play button, and link chips. */
/** A voice agent mid-call: a live waveform, the turn being taken, and the reply time. */
function VoiceWave() {
  const bars = [18, 34, 52, 80, 120, 96, 140, 110, 70, 128, 150, 104, 66, 92, 132, 84, 48, 72, 36, 22];
  return (
    <div style={card({ width: 600, padding: "26px 30px", gap: 18 })}>
      <div style={flex({ alignItems: "center", justifyContent: "space-between" })}>
        <Caption>VOICE AGENT · LIVE CALL</Caption>
        <Tag>0.4s reply</Tag>
      </div>
      <div style={flex({ alignItems: "center", justifyContent: "center", gap: 7, height: 170 })}>
        {bars.map((height, index) => (
          <div
            key={index}
            style={flex({ width: 14, height, borderRadius: 999, background: index >= 9 && index <= 14 ? PRINT : INK })}
          />
        ))}
      </div>
      <div style={flex({ gap: 12 })}>
        <div style={flex({ flex: 1, padding: "12px 14px", background: "rgba(20,20,20,0.06)", fontSize: 19, color: INK })}>Caller speaks</div>
        <div style={flex({ flex: 1, padding: "12px 14px", background: PRINT, fontSize: 19, color: CREAM })}>Agent replies</div>
      </div>
    </div>
  );
}

/** A GTM playbook: six plays on cards, one picked out. */
function GtmPlays() {
  const plays: { name: string; kind: string; hot?: boolean }[] = [
    { name: "People-led outbound", kind: "Sales" },
    { name: "Every invite is an ad", kind: "Product loop" },
    { name: "Free usage budget", kind: "Pricing", hot: true },
    { name: "Paid creator ads", kind: "Acquisition" },
    { name: "Bottom-up enterprise", kind: "Sales" },
    { name: "Pay per outcome", kind: "Pricing" },
  ];
  return (
    <div style={card({ width: 640, padding: "24px 26px", gap: 16 })}>
      <div style={flex({ alignItems: "center", justifyContent: "space-between" })}>
        <Caption>GTM PLAYBOOK · 2027</Caption>
        <Tag>10 plays</Tag>
      </div>
      <div style={flex({ flexWrap: "wrap", gap: 12 })}>
        {plays.map((play) => (
          <div
            key={play.name}
            style={flex({
              flexDirection: "column",
              justifyContent: "space-between",
              width: 186,
              height: 104,
              padding: "12px 14px",
              background: play.hot ? PRINT : "rgba(20,20,20,0.05)",
            })}
          >
            <span style={{ fontSize: 13, letterSpacing: 1.5, color: play.hot ? "rgba(244,239,231,0.8)" : MUTED }}>{play.kind.toUpperCase()}</span>
            <span style={{ fontSize: 21, fontWeight: 600, lineHeight: 1.15, color: play.hot ? CREAM : INK }}>{play.name}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** A system design sketch: requests flow through a load balancer and app to a sharded database. */
function SystemDiagram() {
  const box = (label: string, sub: string, tone: "light" | "dark" | "hot" = "light", width = 420) => (
    <div
      style={card({
        width,
        padding: "12px 20px",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        background: tone === "dark" ? INK : tone === "hot" ? PRINT : "#fff",
      })}
    >
      <span style={{ fontSize: 22, fontWeight: 600, color: tone === "light" ? INK : CREAM }}>{label}</span>
      <span style={{ fontSize: 15, color: tone === "light" ? MUTED : "rgba(244,239,231,0.75)" }}>{sub}</span>
    </div>
  );
  const link = <div style={flex({ width: 3, height: 16, background: "rgba(20,20,20,0.45)" })} />;
  return (
    <div style={flex({ flexDirection: "column", alignItems: "center", width: 560 })}>
      {box("Clients", "requests")}
      {link}
      {box("Load balancer", "staged rollout")}
      {link}
      {box("App", "modular monolith", "dark")}
      {link}
      {box("Query proxy", "routes by key", "hot")}
      <div style={flex({ width: 3, height: 16, background: "rgba(20,20,20,0.45)" })} />
      <div style={flex({ gap: 12 })}>
        {["Shard 1", "Shard 2", "Shard 3"].map((name) => (
          <div key={name} style={card({ width: 132, padding: "12px 0", alignItems: "center", justifyContent: "center" })}>
            <span style={{ fontSize: 19, fontWeight: 600, color: INK }}>{name}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** A lead flowing through an agent, with a person approving before anything goes out. */
function GtmPipeline() {
  const steps: { label: string; sub: string; dark?: boolean; hot?: boolean }[] = [
    { label: "Inbound lead", sub: "contact form" },
    { label: "Agent researches", sub: "CRM · web · calls", dark: true },
    { label: "Draft in Slack", sub: "reply + reasoning" },
    { label: "Rep approves", sub: "1 click", hot: true },
    { label: "CRM updated", sub: "opportunity" },
  ];
  return (
    <div style={flex({ flexDirection: "column", alignItems: "center", gap: 0, width: 520 })}>
      {steps.map((step, index) => (
        <div key={step.label} style={flex({ flexDirection: "column", alignItems: "center" })}>
          <div
            style={card({
              width: 420,
              padding: "14px 22px",
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              background: step.dark ? INK : step.hot ? PRINT : "#fff",
            })}
          >
            <span style={{ fontSize: 24, fontWeight: 600, color: step.dark || step.hot ? CREAM : INK }}>{step.label}</span>
            <span style={{ fontSize: 16, color: step.dark || step.hot ? "rgba(244,239,231,0.75)" : MUTED }}>{step.sub}</span>
          </div>
          {index < steps.length - 1 ? <div style={flex({ width: 3, height: 18, background: "rgba(20,20,20,0.45)" })} /> : null}
        </div>
      ))}
    </div>
  );
}

/** A product-led growth loop: every use shows the product to someone new. */
function GrowthLoop({ labels = ["User shares a link", "New visitor sees it", "Signs up", "Invites the team"] }: { labels?: [string, string, string, string] }) {
  const nodes: { label: string; x: number; y: number; hot?: boolean }[] = [
    { label: labels[0], x: 195, y: 0 },
    { label: labels[1], x: 395, y: 170, hot: true },
    { label: labels[2], x: 195, y: 340 },
    { label: labels[3], x: 0, y: 170 },
  ];
  return (
    <div style={flex({ position: "relative", width: 600, height: 420 })}>
      <div
        style={flex({
          position: "absolute",
          left: 150,
          top: 60,
          width: 300,
          height: 300,
          borderRadius: 999,
          border: `3px dashed rgba(20,20,20,0.35)`,
        })}
      />
      <div style={flex({ position: "absolute", left: 235, top: 172, width: 130, flexDirection: "column", alignItems: "center", gap: 6 })}>
        <span style={{ fontSize: 13, letterSpacing: "0.12em", color: MUTED }}>GROWTH LOOP</span>
        <span style={{ fontSize: 40, fontWeight: 700, color: INK }}>↻</span>
      </div>
      {nodes.map((node) => (
        <div
          key={node.label}
          style={card({
            position: "absolute",
            left: node.x,
            top: node.y,
            width: 210,
            padding: "16px 14px",
            alignItems: "center",
            background: node.hot ? PRINT : "#fff",
          })}
        >
          <span style={{ fontSize: 20, fontWeight: 600, color: node.hot ? CREAM : INK }}>{node.label}</span>
        </div>
      ))}
    </div>
  );
}

function Creator() {
  return (
    <div style={card({ width: 560, padding: "26px 28px" })}>
      <div style={flex({ alignItems: "center", gap: 14 })}>
        <div style={flex({ width: 56, height: 56, borderRadius: 999, alignItems: "center", justifyContent: "center", background: INK, color: CREAM, fontSize: 20, fontWeight: 500 })}>
          DV
        </div>
        <div style={flex({ flexDirection: "column", gap: 8 })}>
          <Bar width={160} height={12} color="rgba(20,20,20,0.5)" />
          <Bar width={110} height={10} />
        </div>
        <div style={flex({ marginLeft: "auto" })}>
          <Tag>sponsored</Tag>
        </div>
      </div>
      <div style={flex({ flexDirection: "column", gap: 10, marginTop: 18 })}>
        <Bar width="94%" />
        <Bar width="72%" />
      </div>
      <div style={flex({ height: 230, marginTop: 18, alignItems: "center", justifyContent: "center", background: PRINT })}>
        <div style={flex({ width: 84, height: 84, borderRadius: 999, alignItems: "center", justifyContent: "center", background: CREAM })}>
          <svg width={36} height={36} viewBox="0 0 24 24">
            <path d={PLAY_PATH} fill={PRINT} />
          </svg>
        </div>
      </div>
      <div style={flex({ gap: 8, marginTop: 16 })}>
        {["demo", "repo link", "docs link"].map((chip) => (
          <div key={chip} style={flex({ padding: "5px 11px", border: `1px solid ${LINE}`, fontSize: 15, color: MUTED })}>
            {chip}
          </div>
        ))}
      </div>
    </div>
  );
}

/** A founder's launch post with an install command, and creator quote posts stacking up beside it. */
function LaunchPost() {
  return (
    <div style={flex({ position: "relative", width: 720, height: 470 })}>
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          style={card({ position: "absolute", left: 380 + i * 30, top: 36 + i * 128, width: 300, padding: "16px 18px", gap: 10 })}
        >
          <div style={flex({ alignItems: "center", gap: 10 })}>
            <div style={flex({ width: 30, height: 30, borderRadius: 999, background: "rgba(20,20,20,0.18)" })} />
            <Bar width={110} height={10} color="rgba(20,20,20,0.4)" />
            <div style={flex({ marginLeft: "auto" })}>
              <Tag>quote</Tag>
            </div>
          </div>
          <Bar width="92%" height={10} />
          <Bar width="64%" height={10} />
        </div>
      ))}
      <div style={card({ position: "absolute", left: 0, top: 0, width: 440, padding: "22px 24px" })}>
        <div style={flex({ alignItems: "center", gap: 12 })}>
          <div style={flex({ width: 48, height: 48, borderRadius: 999, alignItems: "center", justifyContent: "center", background: INK, color: CREAM, fontSize: 18, fontWeight: 500 })}>
            {">_"}
          </div>
          <div style={flex({ flexDirection: "column", gap: 8 })}>
            <Bar width={130} height={11} color="rgba(20,20,20,0.5)" />
            <Bar width={90} height={9} />
          </div>
          <div style={flex({ marginLeft: "auto" })}>
            <Tag>launch</Tag>
          </div>
        </div>
        <div style={flex({ flexDirection: "column", gap: 9, marginTop: 16 })}>
          <Bar width="90%" />
          <Bar width="62%" />
        </div>
        <div style={flex({ marginTop: 14, padding: "10px 14px", background: INK, color: CREAM, fontSize: 17 })}>$ npx your-tool init</div>
        <div style={flex({ height: 150, marginTop: 12, alignItems: "center", justifyContent: "center", background: PRINT })}>
          <div style={flex({ width: 64, height: 64, borderRadius: 999, alignItems: "center", justifyContent: "center", background: CREAM })}>
            <svg width={28} height={28} viewBox="0 0 24 24">
              <path d={PLAY_PATH} fill={PRINT} />
            </svg>
          </div>
        </div>
        <div style={flex({ gap: 18, marginTop: 14, fontSize: 15, color: MUTED })}>
          <div style={flex({})}>0:55</div>
          <div style={flex({})}>replies</div>
          <div style={flex({})}>quotes</div>
          <div style={flex({})}>bookmarks</div>
        </div>
      </div>
    </div>
  );
}

/** A launch post's views climbing over its 48 hours on X, with the creator quotes stacked in the first two. */
function ViralLaunch() {
  const W = 560;
  const H = 210;
  // Illustrative cumulative views: a steep climb while the quotes land, then a long flat tail.
  const points: [number, number][] = [
    [0, 204], [30, 196], [60, 168], [90, 120], [120, 78], [160, 50], [220, 32], [300, 22], [400, 15], [W, 10],
  ];
  const line = points.map(([x, y], index) => `${index ? "L" : "M"}${x} ${y}`).join(" ");
  const quotes: [number, number][] = [[30, 196], [48, 182], [66, 160], [84, 130], [102, 102], [120, 78]];
  return (
    <div style={card({ width: 620, padding: "26px 30px 24px" })}>
      <div style={flex({ alignItems: "center", gap: 14 })}>
        <div style={flex({ width: 52, height: 52, borderRadius: 999, background: "rgba(20,20,20,0.18)" })} />
        <div style={flex({ flexDirection: "column", gap: 8 })}>
          <Bar width={150} height={12} color="rgba(20,20,20,0.5)" />
          <Bar width={100} height={10} />
        </div>
        <div style={flex({ marginLeft: "auto" })}>
          <Tag>launch</Tag>
        </div>
      </div>
      <div style={flex({ justifyContent: "space-between", alignItems: "flex-end", marginTop: 20 })}>
        <Caption>VIEWS, FIRST 48 HOURS</Caption>
        <div style={flex({ fontSize: 40, fontWeight: 500, letterSpacing: "-0.04em", lineHeight: 1 })}>
          <span>4.9</span>
          <span style={{ color: PRINT }}>M</span>
        </div>
      </div>
      <div style={flex({ position: "relative", width: W, height: H, flexShrink: 0, marginTop: 16 })}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", left: 0, top: 0 }}>
          {[0.25, 0.5, 0.75].map((row) => (
            <line key={row} x1="0" x2={W} y1={H * row} y2={H * row} stroke={LINE} strokeWidth="2" strokeDasharray="6 6" />
          ))}
          <rect x="0" y="0" width="120" height={H} fill={PRINT} fillOpacity="0.1" />
          <line x1="120" x2="120" y1="0" y2={H} stroke={INK} strokeOpacity="0.5" strokeWidth="2" strokeDasharray="6 6" />
          <path d={`${line} L${W} ${H} L0 ${H} Z`} fill={PRINT} fillOpacity="0.14" />
          <path d={line} fill="none" stroke={PRINT} strokeWidth="5" strokeLinejoin="round" strokeLinecap="round" />
          {quotes.map(([x, y]) => (
            <circle key={x} cx={x} cy={y} r="8" fill={INK} stroke="#fff" strokeWidth="3" />
          ))}
        </svg>
        <div style={flex({ position: "absolute", left: 132, top: 150 })}>
          <Tag dark>creator quotes</Tag>
        </div>
      </div>
      <div style={flex({ position: "relative", width: W, height: 32, marginTop: 14, borderTop: `1px solid ${LINE}`, fontSize: 15, color: MUTED })}>
        <span style={{ position: "absolute", left: 0, top: 12 }}>Hour 0</span>
        <span style={{ position: "absolute", left: 108, top: 12 }}>2h</span>
        <span style={{ position: "absolute", right: 0, top: 12 }}>48h</span>
      </div>
    </div>
  );
}

/** One canonical post fanning out to the platforms it is republished on. */
function CrossPost() {
  const targets: [string, number][] = [
    ["DEV", 40],
    ["Hashnode", 190],
    ["Medium", 340],
  ];
  return (
    <div style={flex({ position: "relative", width: 620, height: 440 })}>
      <svg width="620" height="440" viewBox="0 0 620 440" style={{ position: "absolute", left: 0, top: 0 }}>
        {targets.map(([name, y]) => (
          <line key={name} x1="300" y1="220" x2="398" y2={y + 40} stroke={INK} strokeOpacity="0.45" strokeWidth="3" strokeDasharray="8 8" />
        ))}
      </svg>
      <div style={card({ position: "absolute", left: 0, top: 100, width: 300, padding: "22px 24px", gap: 14 })}>
        <div style={flex({ justifyContent: "space-between", alignItems: "center" })}>
          <Caption>YOUR BLOG</Caption>
          <Tag>canonical</Tag>
        </div>
        <div style={flex({ height: 70, background: PRINT })} />
        <Bar width="92%" height={14} color={INK} />
        <Bar width="80%" />
        <Bar width="64%" />
      </div>
      {targets.map(([name, y]) => (
        <div key={name} style={card({ position: "absolute", left: 398, top: y, width: 220, height: 80, flexDirection: "row", alignItems: "center", gap: 14, padding: "0 20px" })}>
          <div style={flex({ width: 16, height: 16, background: INK })} />
          <span style={{ fontSize: 24, fontWeight: 500 }}>{name}</span>
        </div>
      ))}
    </div>
  );
}

/** An MCP server's registry listing: its tools and one-click install buttons per client. */
function McpServer() {
  const clients = ["Claude", "Cursor", "VS Code"];
  return (
    <div style={card({ width: 600, padding: "28px 30px" })}>
      <div style={flex({ justifyContent: "space-between", alignItems: "center" })}>
        <Caption>MCP REGISTRY</Caption>
        <Tag dark>listed</Tag>
      </div>
      <div style={flex({ alignItems: "center", gap: 16, marginTop: 20 })}>
        <div style={flex({ width: 60, height: 60, alignItems: "center", justifyContent: "center", background: INK, color: CREAM, fontSize: 22, fontWeight: 500 })}>
          {"{ }"}
        </div>
        <div style={flex({ flexDirection: "column", gap: 10 })}>
          <div style={flex({ fontSize: 26, fontWeight: 500 })}>your-tool-mcp</div>
          <Bar width={250} height={10} />
        </div>
      </div>
      <div style={flex({ flexDirection: "column", gap: 12, marginTop: 22, padding: "16px 18px", background: CREAM })}>
        <Caption>TOOLS</Caption>
        {["search_docs", "create_project", "deploy_preview"].map((tool) => (
          <div key={tool} style={flex({ alignItems: "center", gap: 12, fontSize: 20 })}>
            <div style={flex({ width: 9, height: 9, background: PRINT })} />
            <span>{tool}</span>
          </div>
        ))}
      </div>
      <div style={flex({ gap: 10, marginTop: 22 })}>
        {clients.map((client, index) => (
          <div
            key={client}
            style={flex({
              padding: "10px 15px",
              fontSize: 18,
              fontWeight: 500,
              color: index === 0 ? "#fff" : INK,
              background: index === 0 ? PRINT : "#fff",
              border: `2px solid ${index === 0 ? PRINT : INK}`,
            })}
          >
            {`Add to ${client}`}
          </div>
        ))}
      </div>
    </div>
  );
}

/** A coding agent comparing tools for a task and picking yours. */
function AgentPick() {
  const options: [string, boolean][] = [
    ["tool-a", false],
    ["your-tool", true],
    ["tool-c", false],
  ];
  const dim = "rgba(244,239,231,0.55)";
  return (
    <div style={flex({ flexDirection: "column", width: 580, background: INK, color: CREAM, boxShadow: "0 30px 60px -30px rgba(60,20,0,0.7)" })}>
      <div style={flex({ alignItems: "center", gap: 8, padding: "16px 20px", borderBottom: "1px solid rgba(244,239,231,0.12)" })}>
        {[0, 1, 2].map((dot) => (
          <div key={dot} style={flex({ width: 12, height: 12, borderRadius: 999, background: "rgba(244,239,231,0.25)" })} />
        ))}
        <span style={{ marginLeft: 14, fontSize: 16, color: dim }}>coding agent</span>
      </div>
      <div style={flex({ flexDirection: "column", gap: 16, padding: "28px 30px 32px" })}>
        <div style={flex({ fontSize: 23 })}>{"> add auth to this app"}</div>
        <div style={flex({ fontSize: 19, color: dim })}>Reading docs, comparing 3 options</div>
        <div style={flex({ flexDirection: "column", gap: 8, marginTop: 4 })}>
          {options.map(([name, picked]) => (
            <div
              key={name}
              style={flex({
                alignItems: "center",
                gap: 14,
                padding: "11px 14px",
                fontSize: 21,
                color: picked ? INK : dim,
                background: picked ? PRINT : "transparent",
                border: picked ? "none" : "1px solid rgba(244,239,231,0.16)",
              })}
            >
              <div style={flex({ width: 16, height: 16, background: picked ? INK : "transparent", border: picked ? "none" : `2px solid ${dim}` })} />
              <span style={{ fontWeight: picked ? 500 : 400 }}>{name}</span>
              {picked ? <span style={{ marginLeft: "auto", fontSize: 17, fontWeight: 500 }}>picked</span> : null}
            </div>
          ))}
        </div>
        <div style={flex({ fontSize: 21, color: PRINT, marginTop: 4 })}>{"$ npm install your-tool"}</div>
      </div>
    </div>
  );
}

/** Five days, one announcement each, day one in print orange. */
function LaunchWeek() {
  const days = ["Day 1", "Day 2", "Day 3", "Day 4", "Day 5"];
  return (
    <div style={card({ width: 680, padding: "28px 30px" })}>
      <div style={flex({ justifyContent: "space-between", alignItems: "center" })}>
        <Caption>LAUNCH WEEK</Caption>
        <Tag dark>5 drops</Tag>
      </div>
      <div style={flex({ gap: 10, marginTop: 22 })}>
        {days.map((day, index) => {
          const hero = index === 0;
          return (
            <div
              key={day}
              style={flex({
                flexDirection: "column",
                width: 116,
                gap: 12,
                padding: "14px 12px 16px",
                border: hero ? `3px solid ${PRINT}` : `1px solid ${LINE}`,
                background: hero ? "#fdf0e4" : "#fff",
              })}
            >
              <div style={flex({ fontSize: 17, fontWeight: 500, color: hero ? INK : MUTED })}>{day}</div>
              <div style={flex({ height: 84, alignItems: "center", justifyContent: "center", background: hero ? PRINT : CREAM })}>
                <div style={flex({ width: 30, height: 30, borderRadius: 999, background: hero ? "#fff" : "rgba(20,20,20,0.16)" })} />
              </div>
              <Bar width="92%" height={9} color={hero ? "rgba(20,20,20,0.45)" : undefined} />
              <Bar width="66%" height={9} />
            </div>
          );
        })}
      </div>
      <div style={flex({ justifyContent: "space-between", marginTop: 18, paddingTop: 14, borderTop: `1px solid ${LINE}`, fontSize: 16, color: MUTED })}>
        <span>Hero launch</span>
        <span>Integrations</span>
        <span>One more thing</span>
      </div>
    </div>
  );
}

/** A newsletter issue with the sponsor slot picked out. */
function Newsletter() {
  return (
    <div style={card({ width: 560 })}>
      <div style={flex({ alignItems: "center", justifyContent: "space-between", padding: "16px 22px", borderBottom: `1px solid ${LINE}`, background: CREAM })}>
        <div style={flex({ fontSize: 18, fontWeight: 500 })}>Dev Weekly · Issue 212</div>
        <Tag dark>sent</Tag>
      </div>
      <div style={flex({ flexDirection: "column", gap: 16, padding: "24px 26px 30px" })}>
        <Bar width="78%" height={16} color={INK} />
        <Bar width="92%" />
        <div style={flex({ flexDirection: "column", gap: 12, marginTop: 4, padding: "16px 18px", background: "#fdf0e4", border: `2px solid ${PRINT}` })}>
          <div style={flex({ alignItems: "center", justifyContent: "space-between" })}>
            <Caption color={PRINT}>SPONSOR</Caption>
            <Tag>primary</Tag>
          </div>
          <Bar width="86%" height={11} color="rgba(20,20,20,0.45)" />
          <Bar width="70%" height={11} />
          <div style={flex({ fontSize: 18, fontWeight: 500, color: PRINT })}>Try the quickstart →</div>
        </div>
        {[300, 360, 250].map((width) => (
          <div key={width} style={flex({ alignItems: "center", gap: 12 })}>
            <div style={flex({ width: 10, height: 10, background: INK })} />
            <Bar width={width} />
          </div>
        ))}
      </div>
    </div>
  );
}

/** A hackathon board: the submission clock and the top projects built on your tool. */
function Hackathon() {
  const rows: [string, number][] = [
    ["01", 230],
    ["02", 190],
    ["03", 160],
  ];
  return (
    <div style={card({ width: 600, padding: "28px 30px" })}>
      <div style={flex({ justifyContent: "space-between", alignItems: "center" })}>
        <Caption>HACKATHON</Caption>
        <Tag dark>live</Tag>
      </div>
      <div style={flex({ alignItems: "flex-end", gap: 16, marginTop: 18 })}>
        <div style={flex({ fontSize: 60, fontWeight: 500, letterSpacing: "-0.03em", lineHeight: 1 })}>
          <span>47:59</span>
          <span style={{ color: PRINT }}>:12</span>
        </div>
        <div style={flex({ fontSize: 18, color: MUTED, paddingBottom: 6 })}>left to submit</div>
      </div>
      <div style={flex({ flexDirection: "column", gap: 8, marginTop: 22 })}>
        {rows.map(([rank, width], index) => (
          <div
            key={rank}
            style={flex({
              alignItems: "center",
              gap: 14,
              padding: "13px 16px",
              background: index === 0 ? "#fdf0e4" : "transparent",
              border: index === 0 ? `2px solid ${PRINT}` : `1px solid ${LINE}`,
            })}
          >
            <span style={{ fontSize: 20, fontWeight: 500, color: index === 0 ? PRINT : MUTED }}>{rank}</span>
            <Bar width={width} height={11} color={index === 0 ? "rgba(20,20,20,0.45)" : undefined} />
            <div style={flex({ marginLeft: "auto" })}>{index === 0 ? <Tag>winner</Tag> : <Tag dark>demo</Tag>}</div>
          </div>
        ))}
      </div>
      <div style={flex({ gap: 18, marginTop: 18, paddingTop: 14, borderTop: `1px solid ${LINE}`, fontSize: 16, color: MUTED })}>
        <span>repo</span>
        <span>demo video</span>
        <span>write-up</span>
      </div>
    </div>
  );
}

/** DevRel's four pillars standing on one foundation: developer adoption. */
function Pillars() {
  const pillars = ["Advocacy", "Education", "Community", "Engineering"];
  return (
    <div style={card({ width: 660, padding: "28px 30px" })}>
      <div style={flex({ justifyContent: "space-between", alignItems: "center" })}>
        <Caption>DEVELOPER RELATIONS</Caption>
        <Tag dark>4 pillars</Tag>
      </div>
      <div style={flex({ gap: 12, marginTop: 22, alignItems: "flex-end" })}>
        {pillars.map((name, index) => {
          const hero = index === 1;
          return (
            <div
              key={name}
              style={flex({
                flexDirection: "column",
                width: 141,
                height: [230, 270, 250, 210][index],
                justifyContent: "space-between",
                padding: "16px 14px",
                background: hero ? PRINT : CREAM,
                color: hero ? "#fff" : INK,
              })}
            >
              <div style={flex({ width: 34, height: 34, borderRadius: 999, background: hero ? "#fff" : INK })} />
              <div style={flex({ flexDirection: "column", gap: 10 })}>
                <Bar width="80%" height={8} color={hero ? "rgba(255,255,255,0.5)" : "rgba(20,20,20,0.18)"} />
                <span style={{ fontSize: 21, fontWeight: 500 }}>{name}</span>
              </div>
            </div>
          );
        })}
      </div>
      <div style={flex({ justifyContent: "center", marginTop: 10, padding: "14px 0", background: INK, color: CREAM, fontSize: 20, fontWeight: 500, letterSpacing: "0.08em" })}>
        DEVELOPER ADOPTION
      </div>
    </div>
  );
}

/** A developer advocate's job card: the role, the skills it asks for, the portfolio that wins it. */
function RoleCard() {
  return (
    <div style={flex({ position: "relative" })}>
      <div style={card({ width: 580, padding: "30px 32px" })}>
        <Caption>OPEN ROLE</Caption>
        <div style={flex({ marginTop: 10, fontSize: 40, fontWeight: 500, letterSpacing: "-0.03em" })}>Developer Advocate</div>
        <div style={flex({ gap: 8, marginTop: 14 })}>
          <Tag dark>remote</Tag>
          <Tag dark>full-time</Tag>
        </div>
        <div style={flex({ gap: 10, marginTop: 22, flexWrap: "wrap" })}>
          {["Code", "Write", "Speak", "Community"].map((skill, index) => (
            <div
              key={skill}
              style={flex({ padding: "8px 14px", fontSize: 19, border: `2px solid ${index === 0 ? PRINT : LINE}`, color: index === 0 ? PRINT : INK })}
            >
              {skill}
            </div>
          ))}
        </div>
        <div style={flex({ flexDirection: "column", gap: 10, marginTop: 24, paddingTop: 18, borderTop: `1px solid ${LINE}` })}>
          <Caption>PORTFOLIO</Caption>
          {["repo / demo-app", "talk / 20 min", "tutorial / 2,400 words"].map((item, index) => (
            <div key={item} style={flex({ alignItems: "center", gap: 12, fontSize: 19 })}>
              <div style={flex({ width: 10, height: 10, background: index === 0 ? PRINT : INK })} />
              <span>{item}</span>
            </div>
          ))}
        </div>
      </div>
      <div
        style={flex({
          position: "absolute",
          right: -46,
          top: -30,
          padding: "10px 18px",
          border: `3px solid ${PRINT}`,
          background: CREAM,
          color: PRINT,
          fontSize: 24,
          fontWeight: 500,
          transform: "rotate(9deg)",
        })}
      >
        HIRED
      </div>
    </div>
  );
}

/** The developer journey as a track, from first search to telling others. */
function Journey() {
  const stages = ["Discover", "Try", "Build", "Ship", "Advocate"];
  const current = 2;
  return (
    <div style={card({ width: 720, padding: "30px 32px 34px" })}>
      <div style={flex({ justifyContent: "space-between", alignItems: "center" })}>
        <Caption>DEVELOPER JOURNEY</Caption>
        <Tag>stage 3 of 5</Tag>
      </div>
      <div style={flex({ position: "relative", marginTop: 40, justifyContent: "space-between" })}>
        <div style={flex({ position: "absolute", left: 30, right: 30, top: 28, height: 4, background: LINE })} />
        <div style={flex({ position: "absolute", left: 30, width: 300, top: 28, height: 4, background: PRINT })} />
        {stages.map((stage, index) => {
          const done = index < current;
          const here = index === current;
          return (
            <div key={stage} style={flex({ flexDirection: "column", alignItems: "center", gap: 14, width: 120 })}>
              <div
                style={flex({
                  width: 60,
                  height: 60,
                  borderRadius: 999,
                  alignItems: "center",
                  justifyContent: "center",
                  background: here ? PRINT : done ? INK : "#fff",
                  border: here ? `6px solid #fdd9b5` : `3px solid ${done ? INK : LINE}`,
                  color: here || done ? "#fff" : MUTED,
                  fontSize: 20,
                  fontWeight: 500,
                })}
              >
                {index + 1}
              </div>
              <span style={{ fontSize: 20, fontWeight: 500, color: here ? PRINT : done ? INK : MUTED }}>{stage}</span>
              <Bar width={76} height={8} color={here ? "rgba(20,20,20,0.35)" : undefined} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** A first API call that succeeds, and the weekly curve of new callers behind it. */
function ApiAdoption() {
  const weeks = [18, 24, 22, 34, 46, 58, 80, 104];
  return (
    <div style={card({ width: 620 })}>
      <div style={flex({ flexDirection: "column", gap: 12, padding: "24px 28px", background: INK, color: CREAM })}>
        <div style={flex({ alignItems: "center", gap: 12, fontSize: 21 })}>
          <span style={{ color: "#fdb27a", fontWeight: 500 }}>POST</span>
          <span>/v1/generate</span>
        </div>
        <div style={flex({ alignItems: "center", gap: 12, fontSize: 19 })}>
          <div style={flex({ padding: "4px 10px", background: PRINT, color: "#fff", fontWeight: 500 })}>200 OK</div>
          <span style={{ color: "rgba(244,239,231,0.6)" }}>first call · 312 ms</span>
        </div>
      </div>
      <div style={flex({ flexDirection: "column", padding: "22px 28px 26px" })}>
        <div style={flex({ justifyContent: "space-between", alignItems: "center" })}>
          <Caption>NEW DEVELOPERS / WEEK</Caption>
          <Tag>↑ adoption</Tag>
        </div>
        <div style={flex({ alignItems: "flex-end", gap: 12, height: 150, marginTop: 18 })}>
          {weeks.map((height, index) => (
            <div key={index} style={flex({ width: 52, height: height * 1.4, background: index === weeks.length - 1 ? PRINT : index > 4 ? INK : "rgba(20,20,20,0.16)" })} />
          ))}
        </div>
      </div>
    </div>
  );
}

/** A credits voucher: programs stacked by category, with a perforated stub. */
function Credits() {
  const rows: [string, number][] = [
    ["Cloud", 240],
    ["AI APIs", 190],
    ["Database", 130],
    ["Email", 90],
  ];
  return (
    <div style={flex({ boxShadow: "0 30px 60px -30px rgba(90,30,0,0.55)" })}>
      <div style={flex({ flexDirection: "column", width: 470, padding: "30px 32px", background: "#fff" })}>
        <div style={flex({ justifyContent: "space-between", alignItems: "center" })}>
          <Caption>STARTUP CREDITS</Caption>
          <Tag dark>stacked</Tag>
        </div>
        <div style={flex({ flexDirection: "column", marginTop: 16 })}>
          {rows.map(([label, width], index) => (
            <div key={label} style={flex({ alignItems: "center", gap: 16, padding: "14px 0", borderBottom: `2px dashed ${LINE}` })}>
              <span style={{ width: 120, fontSize: 21 }}>{label}</span>
              <Bar width={width} height={14} color={index === 0 ? PRINT : "rgba(20,20,20,0.25)"} />
            </div>
          ))}
        </div>
        <div style={flex({ justifyContent: "space-between", marginTop: 18, fontSize: 26, fontWeight: 500 })}>
          <span>Free to apply</span>
          <span style={{ color: PRINT }}>$0</span>
        </div>
      </div>
      <div style={flex({ flexDirection: "column", width: 0, borderLeft: `3px dashed ${LINE}` })} />
      <div
        style={flex({
          width: 130,
          alignItems: "center",
          justifyContent: "center",
          background: PRINT,
          color: "#fff",
          fontSize: 26,
          fontWeight: 500,
          letterSpacing: "0.1em",
        })}
      >
        <div style={flex({ transform: "rotate(-90deg)" })}>APPLY</div>
      </div>
    </div>
  );
}

/** A forum thread where a useful post earns its upvotes and replies. */
function Thread() {
  return (
    <div style={card({ width: 620 })}>
      <div style={flex({ alignItems: "center", gap: 12, padding: "16px 24px", borderBottom: `1px solid ${LINE}`, background: CREAM })}>
        <div style={flex({ width: 30, height: 30, borderRadius: 999, background: PRINT })} />
        <span style={{ fontSize: 19, fontWeight: 500 }}>r/yourstack</span>
        <span style={{ fontSize: 17, color: MUTED }}>· 4h</span>
      </div>
      <div style={flex({ gap: 20, padding: "22px 24px 24px" })}>
        <div style={flex({ flexDirection: "column", alignItems: "center", gap: 6 })}>
          <svg width={30} height={30} viewBox="0 0 24 24">
            <path d={UPVOTE_PATH} fill={PRINT} />
          </svg>
          <span style={{ fontSize: 22, fontWeight: 500, color: PRINT }}>412</span>
        </div>
        <div style={flex({ flexDirection: "column", gap: 12, flex: 1 })}>
          <div style={flex({ fontSize: 24, fontWeight: 500, letterSpacing: "-0.02em" })}>How we cut our build time in half</div>
          <Bar width="94%" />
          <Bar width="80%" />
          <div style={flex({ padding: "10px 14px", background: INK, color: CREAM, fontSize: 17 })}>$ git clone example-repo</div>
          {[300, 240].map((width, index) => (
            <div key={width} style={flex({ alignItems: "center", gap: 12, marginLeft: 24 + index * 24 })}>
              <div style={flex({ width: 4, height: 30, background: LINE })} />
              <Bar width={width} height={10} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Three agencies scored on the same questions, one shortlisted. */
function Shortlist() {
  const rows = ["Real bylines", "Code that runs", "Tracks signups", "Pilot month"];
  const marks = [
    [true, true, false],
    [true, false, false],
    [true, true, false],
    [true, false, true],
  ];
  return (
    <div style={card({ width: 640, padding: "28px 30px" })}>
      <div style={flex({ justifyContent: "space-between", alignItems: "center" })}>
        <Caption>AGENCY SHORTLIST</Caption>
        <Tag dark>scored</Tag>
      </div>
      <div style={flex({ marginTop: 18, paddingBottom: 10, borderBottom: `3px solid ${INK}`, fontSize: 19, fontWeight: 500 })}>
        <span style={{ width: 250 }} />
        {["A", "B", "C"].map((name, index) => (
          <div key={name} style={flex({ width: 110, justifyContent: "center", color: index === 0 ? PRINT : INK })}>
            Agency {name}
          </div>
        ))}
      </div>
      {rows.map((row, r) => (
        <div key={row} style={flex({ alignItems: "center", padding: "13px 0", borderBottom: `1px solid ${LINE}`, fontSize: 20 })}>
          <span style={{ width: 250 }}>{row}</span>
          {marks[r].map((ok, c) => (
            <div key={c} style={flex({ width: 110, justifyContent: "center" })}>
              <div
                style={flex({
                  width: 30,
                  height: 30,
                  alignItems: "center",
                  justifyContent: "center",
                  background: ok ? (c === 0 ? PRINT : INK) : "transparent",
                  border: ok ? "none" : `2px solid ${LINE}`,
                  color: "#fff",
                  fontSize: 18,
                  fontWeight: 500,
                })}
              >
                {ok ? "✓" : ""}
              </div>
            </div>
          ))}
        </div>
      ))}
      <div style={flex({ justifyContent: "flex-end", marginTop: 16, fontSize: 20, fontWeight: 500, color: PRINT })}>Book the pilot →</div>
    </div>
  );
}

/** A results page for a developer's search, with the tool's docs ranked first. */
function SearchResults() {
  return (
    <div style={card({ width: 640, padding: "26px 28px" })}>
      <div style={flex({ alignItems: "center", gap: 12, padding: "14px 20px", borderRadius: 999, border: `2px solid ${INK}`, fontSize: 20 })}>
        <svg width={22} height={22} viewBox="0 0 24 24">
          <circle cx="10" cy="10" r="6.5" fill="none" stroke={INK} strokeWidth="2.5" />
          <path d="M15 15l6 6" stroke={INK} strokeWidth="2.5" />
        </svg>
        <span>how to add auth to a next.js app</span>
      </div>
      <div style={flex({ flexDirection: "column", gap: 10, marginTop: 20 })}>
        <div style={flex({ flexDirection: "column", gap: 9, padding: "16px 18px", background: "#fdf0e4", border: `2px solid ${PRINT}` })}>
          <div style={flex({ alignItems: "center", justifyContent: "space-between" })}>
            <span style={{ fontSize: 16, color: MUTED }}>docs.yourtool.dev › guides › nextjs</span>
            <Tag>#1</Tag>
          </div>
          <div style={flex({ fontSize: 22, fontWeight: 500, color: PRINT })}>Add auth to Next.js in 5 minutes</div>
          <Bar width="88%" height={10} color="rgba(20,20,20,0.3)" />
        </div>
        {[2, 3].map((rank) => (
          <div key={rank} style={flex({ flexDirection: "column", gap: 9, padding: "12px 18px" })}>
            <Bar width={[220, 260][rank - 2]} height={9} color="rgba(20,20,20,0.2)" />
            <Bar width={[380, 330][rank - 2]} height={14} color="rgba(20,20,20,0.35)" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** A sample-app repo, ready to copy and deploy. */
function Template() {
  const files = ["app/page.tsx", "lib/client.ts", ".env.example", "README.md"];
  return (
    <div style={card({ width: 600 })}>
      <div style={flex({ alignItems: "center", justifyContent: "space-between", padding: "18px 24px", borderBottom: `1px solid ${LINE}` })}>
        <div style={flex({ alignItems: "center", gap: 12 })}>
          <svg width={26} height={26} viewBox="0 0 24 24">
            <path d={GITHUB_PATH} fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span style={{ fontSize: 21, fontWeight: 500 }}>examples / chat-app</span>
        </div>
        <Tag dark>template</Tag>
      </div>
      <div style={flex({ flexDirection: "column", padding: "8px 24px" })}>
        {files.map((file, index) => (
          <div key={file} style={flex({ alignItems: "center", gap: 14, padding: "11px 0", borderBottom: index < files.length - 1 ? `1px solid ${LINE}` : "none", fontSize: 19 })}>
            <div style={flex({ width: 14, height: 16, background: index === 0 ? PRINT : "rgba(20,20,20,0.2)" })} />
            <span>{file}</span>
          </div>
        ))}
      </div>
      <div style={flex({ gap: 12, padding: "16px 24px 24px" })}>
        <div style={flex({ padding: "12px 18px", background: INK, color: CREAM, fontSize: 19, fontWeight: 500 })}>Use this template</div>
        <div style={flex({ padding: "12px 18px", background: PRINT, color: "#fff", fontSize: 19, fontWeight: 500 })}>▲ Deploy</div>
      </div>
    </div>
  );
}

/** Two teams' working days on one clock, with the overlap and the async handoff marked. */
function TimeZones() {
  const hours = Array.from({ length: 24 }, (_, hour) => hour);
  const row = (city: string, start: number, accent: boolean) => (
    <div style={flex({ alignItems: "center", gap: 16 })}>
      <span style={{ width: 180, fontSize: 20, fontWeight: 500, whiteSpace: "nowrap" }}>{city}</span>
      <div style={flex({ gap: 3 })}>
        {hours.map((hour) => {
          const working = (hour - start + 24) % 24 < 9;
          const overlap = hour >= 14 && hour < 16;
          return (
            <div
              key={hour}
              style={flex({
                width: 15,
                height: 40,
                background: working ? (overlap ? PRINT : accent ? INK : "rgba(20,20,20,0.45)") : "rgba(20,20,20,0.08)",
              })}
            />
          );
        })}
      </div>
    </div>
  );
  return (
    <div style={card({ width: 680, padding: "28px 30px" })}>
      <div style={flex({ justifyContent: "space-between", alignItems: "center" })}>
        <Caption>ONE TEAM, TWO TIME ZONES</Caption>
        <Tag>overlap</Tag>
      </div>
      <div style={flex({ flexDirection: "column", gap: 14, marginTop: 24 })}>
        {row("Bengaluru", 7, true)}
        {row("San Francisco", 14, false)}
      </div>
      <div style={flex({ justifyContent: "space-between", marginTop: 20, paddingTop: 14, borderTop: `1px solid ${LINE}`, fontSize: 17, color: MUTED })}>
        <span>Draft overnight</span>
        <span style={{ color: PRINT, fontWeight: 500 }}>Live review</span>
        <span>Ship by morning</span>
      </div>
    </div>
  );
}

/** Your tool in the middle of the frameworks and platforms developers already use. */
function Integrations() {
  const tiles: [number, number][] = [
    [0, 0],
    [1, 0],
    [2, 0],
    [0, 1],
    [2, 1],
    [0, 2],
    [1, 2],
    [2, 2],
  ];
  const size = 150;
  const gap = 30;
  const at = (n: number) => n * (size + gap);
  return (
    <div style={flex({ position: "relative", width: at(2) + size, height: at(2) + size })}>
      <svg width={at(2) + size} height={at(2) + size} style={{ position: "absolute", left: 0, top: 0 }}>
        {tiles.map(([x, y], index) => (
          <line
            key={index}
            x1={at(1) + size / 2}
            y1={at(1) + size / 2}
            x2={at(x) + size / 2}
            y2={at(y) + size / 2}
            stroke={INK}
            strokeOpacity="0.4"
            strokeWidth="3"
            strokeDasharray="6 8"
          />
        ))}
      </svg>
      {tiles.map(([x, y], index) => {
        const listed = index === 2;
        return (
          <div
            key={index}
            style={flex({
              position: "absolute",
              left: at(x),
              top: at(y),
              width: size,
              height: size,
              flexDirection: "column",
              justifyContent: "space-between",
              padding: 16,
              background: listed ? "#fdf0e4" : "#fff",
              border: listed ? `3px solid ${PRINT}` : "none",
              boxShadow: "0 18px 30px -20px rgba(90,30,0,0.55)",
            })}
          >
            <div style={flex({ width: 40, height: 40, borderRadius: index % 2 ? 999 : 8, background: listed ? PRINT : [INK, CREAM, "rgba(20,20,20,0.25)"][index % 3] })} />
            {listed ? <span style={{ fontSize: 18, fontWeight: 500, color: PRINT }}>listed ✓</span> : <Bar width={80} height={9} />}
          </div>
        );
      })}
      <div
        style={flex({
          position: "absolute",
          left: at(1),
          top: at(1),
          width: size,
          height: size,
          alignItems: "center",
          justifyContent: "center",
          background: INK,
        })}
      >
        <Mark size={78} color={PRINT} />
      </div>
    </div>
  );
}

/** A sponsored post in a developer feed, with the numbers that judge it. */
function AdSlot() {
  return (
    <div style={flex({ flexDirection: "column", gap: 14, width: 600 })}>
      <div style={card({ padding: "22px 26px", gap: 14, border: `3px solid ${PRINT}` })}>
        <div style={flex({ alignItems: "center", justifyContent: "space-between" })}>
          <div style={flex({ alignItems: "center", gap: 12 })}>
            <div style={flex({ width: 36, height: 36, background: INK })} />
            <Bar width={130} height={12} color="rgba(20,20,20,0.45)" />
          </div>
          <Tag>sponsored</Tag>
        </div>
        <div style={flex({ fontSize: 25, fontWeight: 500, letterSpacing: "-0.02em" })}>Ship auth in one command</div>
        <div style={flex({ padding: "12px 16px", background: INK, color: CREAM, fontSize: 19 })}>$ npm i your-sdk</div>
        <div style={flex({ fontSize: 19, fontWeight: 500, color: PRINT })}>Try the quickstart →</div>
      </div>
      <div style={flex({ gap: 14 })}>
        {[
          ["CTR", 0.6],
          ["CPC", 0.4],
          ["Signups", 0.85],
        ].map(([label, fill]) => (
          <div key={label as string} style={card({ flex: 1, padding: "14px 16px", gap: 10 })}>
            <Caption>{(label as string).toUpperCase()}</Caption>
            <div style={flex({ height: 10, background: LINE })}>
              <div style={flex({ width: `${(fill as number) * 100}%`, background: label === "Signups" ? PRINT : INK })} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Open core: a free self-hosted tier, then the paid lines teams and companies cross. */
function OpenCore() {
  const tiers: [string, string, string[]][] = [
    ["Open source", "free", ["Self-host", "Core features"]],
    ["Team", "cloud", ["Hosted", "Seats", "Support"]],
    ["Enterprise", "contract", ["SSO + SCIM", "Audit logs", "SLA"]],
  ];
  return (
    <div style={flex({ gap: 14, alignItems: "flex-end" })}>
      {tiers.map(([name, kind, items], index) => {
        const hero = index === 1;
        return (
          <div
            key={name}
            style={card({
              width: 220,
              padding: "24px 22px",
              gap: 14,
              background: hero ? INK : "#fff",
              color: hero ? CREAM : INK,
              border: hero ? `3px solid ${PRINT}` : "none",
              height: [300, 360, 330][index],
            })}
          >
            <Caption color={hero ? "#fdb27a" : MUTED}>{kind.toUpperCase()}</Caption>
            <div style={flex({ fontSize: 28, fontWeight: 500, letterSpacing: "-0.02em" })}>{name}</div>
            <div style={flex({ flexDirection: "column", gap: 10, marginTop: 6 })}>
              {items.map((item) => (
                <div key={item} style={flex({ alignItems: "center", gap: 10, fontSize: 18 })}>
                  <div style={flex({ width: 9, height: 9, background: hero ? PRINT : INK })} />
                  <span>{item}</span>
                </div>
              ))}
            </div>
            {index === 0 ? (
              <div style={flex({ alignItems: "center", gap: 8, marginTop: "auto", fontSize: 18 })}>
                <svg width={20} height={20} viewBox="0 0 24 24">
                  <path d={STAR_PATH} fill={PRINT} />
                </svg>
                <span>12.4k</span>
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

/** Three headstones for dead AI startups; one sprouts a second-life idea. */
function Graveyard() {
  const stones: [string, string, number][] = [
    ["Wrapper", "2023 – 2025", 290],
    ["App builder", "2024 – 2026", 350],
    ["Agent", "2022 – 2026", 310],
  ];
  return (
    <div style={flex({ gap: 18, alignItems: "flex-end", position: "relative" })}>
      {stones.map(([name, years, height], index) => {
        const hero = index === 1;
        return (
          <div
            key={name}
            style={flex({
              flexDirection: "column",
              alignItems: "center",
              width: 200,
              height,
              padding: "38px 18px 22px",
              borderRadius: "100px 100px 10px 10px",
              background: hero ? "#fff" : "#e6dfd4",
              border: hero ? `3px solid ${PRINT}` : "none",
              boxShadow: "0 24px 44px -28px rgba(20,20,20,0.45)",
              gap: 10,
            })}
          >
            <Caption>HERE LIES</Caption>
            <div style={flex({ fontSize: 26, fontWeight: 500, letterSpacing: "-0.03em", textAlign: "center" })}>{name}</div>
            <div style={flex({ fontSize: 17, color: MUTED })}>{years}</div>
            <div
              style={flex({
                marginTop: 10,
                padding: "4px 12px",
                border: `2px solid ${hero ? PRINT : INK}`,
                color: hero ? PRINT : INK,
                borderRadius: 6,
                fontSize: 14,
                fontWeight: 600,
                letterSpacing: "0.12em",
                transform: "rotate(-6deg)",
              })}
            >
              {["SHUT DOWN", "PIVOTED", "ACQUI-HIRED"][index]}
            </div>
            {hero ? (
              <div
                style={flex({
                  marginTop: "auto",
                  alignItems: "center",
                  gap: 8,
                  padding: "8px 14px",
                  borderRadius: 999,
                  background: PRINT,
                  color: "#fff",
                  fontSize: 16,
                  fontWeight: 500,
                })}
              >
                <svg width={18} height={18} viewBox="0 0 24 24">
                  <path d="M12 21V11M12 11C12 7 9 5 5 5c0 4 3 6 7 6zM12 13c0-4 3-6 7-6 0 4-3 6-7 6z" stroke="#fff" strokeWidth={2} fill="none" />
                </svg>
                <span>Second life</span>
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

/** One credit's economics: the token cost underneath, the price on top, and gross vs net. */
function AiPricing() {
  const rows: [string, string, boolean][] = [
    ["Credit price", "$1.00", false],
    ["Token cost", "−$0.38", false],
    ["Margin", "62%", true],
  ];
  return (
    <div style={flex({ position: "relative" })}>
      <div style={card({ width: 540, padding: "30px 34px" })}>
        <div style={flex({ justifyContent: "space-between", alignItems: "center" })}>
          <Caption>1 CREDIT = 1 AGENT RUN</Caption>
          <Tag dark>usage</Tag>
        </div>
        <div style={flex({ flexDirection: "column", marginTop: 14 })}>
          {rows.map(([label, value, hero]) => (
            <div
              key={label}
              style={flex({
                justifyContent: "space-between",
                alignItems: "center",
                padding: "15px 0",
                borderTop: hero ? `2px solid ${INK}` : "1px dashed rgba(20,20,20,0.18)",
                fontSize: hero ? 26 : 22,
                fontWeight: hero ? 600 : 400,
              })}
            >
              <span>{label}</span>
              <span style={{ color: hero ? PRINT : INK }}>{value}</span>
            </div>
          ))}
        </div>
        <div style={flex({ gap: 10, marginTop: 16 })}>
          {["Gross", "Net"].map((option, index) => (
            <div
              key={option}
              style={flex({
                padding: "8px 18px",
                borderRadius: 999,
                fontSize: 17,
                fontWeight: 500,
                background: index === 1 ? INK : "transparent",
                color: index === 1 ? CREAM : INK,
                border: `2px solid ${INK}`,
              })}
            >
              {option}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** A rate card for technical content: what each format costs, per piece or per month. */
function RateCard() {
  const rows: [string, string, number][] = [
    ["Tutorial", "$$", 0],
    ["Sample app + post", "$$$", 1],
    ["Docs page", "$", 0],
    ["Demo video", "$$$", 0],
  ];
  return (
    <div style={flex({ position: "relative" })}>
      <div style={card({ width: 540, padding: "30px 34px" })}>
        <div style={flex({ justifyContent: "space-between", alignItems: "center" })}>
          <Caption>RATE CARD</Caption>
          <Tag dark>per piece</Tag>
        </div>
        <div style={flex({ flexDirection: "column", marginTop: 14 })}>
          {rows.map(([label, price, hero]) => (
            <div
              key={label}
              style={flex({
                justifyContent: "space-between",
                alignItems: "center",
                padding: "15px 0",
                borderBottom: `2px dashed ${LINE}`,
                fontSize: 23,
                fontWeight: hero ? 500 : 400,
              })}
            >
              <span>{label}</span>
              <span style={{ fontWeight: 500, color: PRINT, letterSpacing: "0.08em" }}>{price}</span>
            </div>
          ))}
        </div>
        <div style={flex({ justifyContent: "space-between", alignItems: "center", marginTop: 18, paddingTop: 16, borderTop: `3px solid ${INK}` })}>
          <span style={{ fontSize: 24, fontWeight: 500 }}>Retainer</span>
          <div style={flex({ gap: 8 })}>
            {[0, 1, 2, 3].map((index) => (
              <div key={index} style={flex({ width: 26, height: 26, background: index < 3 ? INK : "rgba(20,20,20,0.15)" })} />
            ))}
          </div>
        </div>
      </div>
      <div
        style={flex({
          position: "absolute",
          right: -44,
          top: -30,
          padding: "10px 16px",
          border: `3px solid ${PRINT}`,
          background: CREAM,
          color: PRINT,
          fontSize: 22,
          fontWeight: 500,
          transform: "rotate(8deg)",
        })}
      >
        COST / OUTCOME
      </div>
    </div>
  );
}

/** Token share by month: agents (orange) overtaking people (ink) on model APIs. */
function TokenShare() {
  const months = [19, 24, 31, 38, 46, 52, 58, 63, 68, 72, 76, 79];
  return (
    <div style={card({ width: 680, padding: "28px 30px" })}>
      <div style={flex({ justifyContent: "space-between", alignItems: "center" })}>
        <Caption>SHARE OF TOKENS</Caption>
        <div style={flex({ gap: 14, fontSize: 15, color: MUTED })}>
          <div style={flex({ alignItems: "center", gap: 6 })}>
            <div style={flex({ width: 12, height: 12, background: PRINT })} />
            agents
          </div>
          <div style={flex({ alignItems: "center", gap: 6 })}>
            <div style={flex({ width: 12, height: 12, background: "rgba(20,20,20,0.18)" })} />
            people
          </div>
        </div>
      </div>
      <div style={flex({ alignItems: "flex-end", gap: 10, height: 230, marginTop: 22 })}>
        {months.map((agents, index) => (
          <div key={index} style={flex({ flexDirection: "column", width: 40, height: 230 })}>
            <div style={flex({ height: `${100 - agents}%`, background: "rgba(20,20,20,0.12)" })} />
            <div style={flex({ height: `${agents}%`, background: index === months.length - 1 ? PRINT : index > 5 ? "#f79a52" : "#fbc79a" })} />
          </div>
        ))}
      </div>
      <div style={flex({ justifyContent: "space-between", marginTop: 16, paddingTop: 14, borderTop: `1px solid ${LINE}`, fontSize: 16, color: MUTED })}>
        <span>Dec 2025</span>
        <span style={{ color: PRINT, fontWeight: 500 }}>79% agents</span>
        <span>Nov 2026</span>
      </div>
    </div>
  );
}

export function PrintMark() {
  return (
    <div style={flex({ width: 380, height: 380, alignItems: "center", justifyContent: "center", background: CREAM })}>
      <Mark size={220} color={PRINT} />
    </div>
  );
}

/** `scale` overrides the panel's zoom for art too tall to fit the cover at it. */
export type Art = { label: string; node: ReactNode; scale?: number };

/** Picks the illustration from what the post is about. */
/** Labelled bars in a card: one highlighted, the rest ink. Values are relative widths. */
function BarCard({ caption, tag, rows }: { caption: string; tag: string; rows: [string, number, boolean?][] }) {
  return (
    <div style={card({ width: 580, padding: "30px 32px" })}>
      <div style={flex({ justifyContent: "space-between", alignItems: "center" })}>
        <Caption>{caption}</Caption>
        <Tag dark>{tag}</Tag>
      </div>
      <div style={flex({ flexDirection: "column", gap: 18, marginTop: 24 })}>
        {rows.map(([label, value, hot]) => (
          <div key={label} style={flex({ alignItems: "center", gap: 18 })}>
            <div style={flex({ width: 150, fontSize: 21, fontWeight: 500 })}>{label}</div>
            <div style={flex({ flex: 1, height: 26, background: CREAM })}>
              <div style={flex({ width: `${value}%`, background: hot ? PRINT : INK })} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Rows with a note on the right; the highlighted row is the reader's repo. */
function RowCard({ caption, tag, rows }: { caption: string; tag: string; rows: [string, string, boolean?][] }) {
  return (
    <div style={card({ width: 580, padding: "28px 30px" })}>
      <div style={flex({ justifyContent: "space-between", alignItems: "center" })}>
        <Caption>{caption}</Caption>
        <Tag dark>{tag}</Tag>
      </div>
      <div style={flex({ flexDirection: "column", marginTop: 16 })}>
        {rows.map(([label, note, hot]) => (
          <div
            key={label}
            style={flex({
              justifyContent: "space-between",
              alignItems: "center",
              padding: "16px 18px",
              background: hot ? "#fdf0e4" : "#fff",
              border: hot ? `2px solid ${PRINT}` : "2px solid #fff",
              borderBottom: hot ? `2px solid ${PRINT}` : `2px solid ${CREAM}`,
            })}
          >
            <span style={{ fontSize: 23, fontWeight: 500 }}>{label}</span>
            <span style={{ fontSize: 18, color: hot ? PRINT : MUTED }}>{note}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** A line over time with one marked point. Coordinates are in a 516 by 220 box. */
function LineCard({ caption, tag, points, mark, from, to }: { caption: string; tag: string; points: [number, number][]; mark: number; from: string; to: string }) {
  const path = points.map(([x, y], index) => `${index ? "L" : "M"}${x} ${y}`).join(" ");
  const [markX, markY] = points[mark];
  return (
    <div style={card({ width: 580, padding: "30px 32px" })}>
      <div style={flex({ justifyContent: "space-between", alignItems: "center" })}>
        <Caption>{caption}</Caption>
        <Tag>{tag}</Tag>
      </div>
      <svg width={516} height={230} viewBox="0 0 516 230" style={{ marginTop: 22 }}>
        <path d="M0 220H516" stroke="rgba(20,20,20,0.2)" strokeWidth="2" fill="none" />
        <path d={`${path} L516 220 L0 220 Z`} fill="#fdf0e4" />
        <path d={path} fill="none" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
        <circle cx={markX} cy={markY} r="10" fill={PRINT} stroke="#fff" strokeWidth="3" />
      </svg>
      <div style={flex({ justifyContent: "space-between", marginTop: 10, fontSize: 17, color: MUTED })}>
        <span>{from}</span>
        <span>{to}</span>
      </div>
    </div>
  );
}

const doc = (file: string, lines: Parameters<typeof Doc>[0]["lines"]) => <Doc file={file} lines={lines} />;

/** Each illustration's drawing; some take names from the title. */
const ART: Record<CoverArtKey, (post: CoverPost) => Art> = {
  citations: () => ({ label: "citations.fig", node: <Citations /> }),
  "answer-box": () => ({ label: "answer-box.fig", node: <AnswerBox />, scale: 1.2 }),
  versus: (post) => {
    const [left, right] = titleLead(post.title).split(/\s+vs\.?\s+/i);
    return {
      label: "versus.fig",
      node: right ? <Versus left={left} right={right} /> : <Versus left="Incumbent" right="Your tool" />,
    };
  },
  benchmarks: (post) => ({ label: "benchmarks.fig", node: <Bench name={titleLead(post.title).replace(/\s+review$/i, "")} /> }),
  "nano-banana": (post) => {
    // "Nano Banana 3 Review: ..." -> "Nano Banana 3", and nano-banana-3.fig
    const name = titleLead(post.title).replace(/\s+review$/i, "");
    return {
      label: `${name.toLowerCase().replace(/\s+/g, "-")}.fig`,
      node: <GeminiModel name={name} kind="IMAGE MODEL" features={["layers", "transparency", "masks", "SVG", "8K"]} />,
    };
  },
  readme: () => ({
    label: "README.md",
    node: doc("README.md", [
      { text: "# your-tool", accent: true },
      { text: "> What it does, in one line" },
      { text: "## Quickstart", accent: true },
      { text: "npm install your-tool", indent: true },
      { bar: 300, indent: true },
      { bar: 220, accent: true },
    ]),
  }),
  trending: () => ({ label: "trending.fig", node: <Trending /> }),
  metrics: () => ({ label: "metrics.fig", node: <Metrics /> }),
  "show-hn": () => ({ label: "show-hn.fig", node: <RankedList /> }),
  "star-history": () => ({ label: "star-history.fig", node: <StarHistory /> }),
  "llms-txt": () => ({
    label: "llms.txt",
    node: doc("llms.txt", [
      { text: "# Your devtool", accent: true },
      { text: "> What it does, in one line" },
      { text: "## Docs", accent: true },
      { text: "- [Quickstart](/docs/start)", indent: true },
      { text: "- [API reference](/docs/api)", indent: true },
      { bar: 260, indent: true },
    ]),
  }),
  tutorial: () => ({
    label: "tutorial.md",
    node: doc("tutorial.md", [
      { text: "# Build a job queue", accent: true },
      { text: "Step 1: Start the worker", accent: true },
      { text: "You should see: Worker ready", indent: true },
      { text: "Step 2: Submit a job", accent: true },
      { text: "You should see: Job done", indent: true },
      { bar: 260, accent: true },
    ]),
  }),
  "docs-index": () => ({
    label: "docs/index.md",
    node: doc("docs/index.md", [
      { text: "# Docs", accent: true },
      { text: "Tutorials: learn by doing", indent: true },
      { text: "How-to guides: finish a task", indent: true },
      { text: "Reference: look it up", indent: true },
      { text: "Explanation: understand why", indent: true },
      { bar: 300, accent: true },
    ]),
  }),
  quickstart: () => ({
    label: "quickstart.md",
    node: doc("docs/quickstart.md", [
      { text: "# Quickstart", accent: true },
      { bar: 420 },
      { bar: 340 },
      { text: "Cited by AI answers", accent: true },
      { bar: 380, accent: true },
      { bar: 260 },
    ]),
  }),
  answer: () => ({ label: "answer.fig", node: <Answer /> }),
  scorecard: () => ({ label: "audit.fig", node: <Scorecard /> }),
  funnel: (post) =>
    /devrel/i.test(post.title)
      ? { label: "devrel-roi.fig", node: <Funnel caption="DEVREL ROI" labels={["Reach", "Engaged", "Activated", "Revenue"]} /> }
      : /buildathon/i.test(post.title)
        ? { label: "buildathon.fig", node: <Funnel caption="BUILDATHON ROI" labels={["Registered", "Submitted", "Eligible", "Active"]} /> }
        : { label: "funnel.fig", node: <Funnel /> },
  "dx-audit": () => ({
    label: "dx-audit.fig",
    node: (
      <Checklist
        caption="DX AUDIT"
        tag="3 findings"
        items={[
          ["First result in minutes", false],
          ["Quickstart up to date", true],
          ["Errors say what to do", false],
          ["Access in a few steps", true],
          ["Docs AI can cite", false],
        ]}
      />
    ),
  }),
  "creator-fit": () => ({ label: "creator-fit.fig", node: <Versus left="Reach" right="Fit" /> }),
  "creator-post": () => ({ label: "creator-post.fig", node: <Creator /> }),
  pricing: () => ({ label: "pricing.fig", node: <Pricing /> }),
  checklist: () => ({ label: "checklist.fig", node: <Checklist /> }),
  community: () => ({ label: "community.fig", node: <Network />, scale: 1.05 }),
  projects: () => ({ label: "projects.fig", node: <Tiles /> }),
  calendar: () => ({ label: "calendar.fig", node: <Calendar /> }),
  alternatives: () => ({ label: "alternatives.fig", node: <Versus left="Incumbent" right="Your tool" /> }),
  "cross-post": () => ({ label: "cross-post.fig", node: <CrossPost /> }),
  content: () => ({ label: "content.fig", node: <Pages />, scale: 1.05 }),
  "demo-script": () => ({
    label: "demo-script.md",
    node: doc("demo-script.md", [
      { text: "0:00  The problem, in one line", accent: true },
      { bar: 380 },
      { text: "0:20  Install and first call", accent: true },
      { bar: 320 },
      { text: "1:30  The real result", accent: true },
      { bar: 260, accent: true },
    ]),
  }),
  "launch-video": () => ({ label: "launch-videos.fig", node: <LaunchVideo />, scale: 0.95 }),
  video: () => ({ label: "demo.fig", node: <Player file="demo.mp4" chapters={["Install", "First call", "Deploy"]} /> }),
  youtube: () => ({ label: "channel.fig", node: <Player file="youtube / tutorial" chapters={["Intro", "Build", "Ship"]} /> }),
  "what-is": (post) => {
    const name = titleLead(post.title).replace(/^what is\s+/i, "").replace(/\?.*$/, "") || "your-tool";
    return { label: "terminal", node: <Terminal command={`${name.toLowerCase()} --explain`} /> };
  },
  build: () => ({ label: "terminal", node: <Terminal command="pnpm install && pnpm dev" result="→ running locally" /> }),
  "code-tests": () => ({ label: "docs-tests", node: <Terminal command="node test-samples.mjs docs" result="→ every sample passed" /> }),
  "docs-test": () => ({
    label: "docs-test.md",
    node: doc("docs-test.md", [
      { text: "# Task 3: Fix a 401 error", accent: true },
      { text: "Tester 1: finished, 6 min", indent: true },
      { text: "Tester 2: stuck on search", indent: true },
      { text: "# What to fix first", accent: true },
      { text: "Link the error to its fix", indent: true },
      { bar: 260, accent: true },
    ]),
  }),
  "hello-world": () => ({ label: "terminal", node: <Terminal command="npx create-your-app" result="→ Hello, world!" /> }),
  devrel: () => ({ label: "devrel.fig", node: <Network />, scale: 1.05 }),
  "viral-launch": () => ({ label: "viral-launch.fig", node: <ViralLaunch />, scale: 1.1 }),
  "launch-post": () => ({ label: "launch-post.fig", node: <LaunchPost />, scale: 1.15 }),
  "launch-plan": () => ({ label: "launch-plan.fig", node: <LaunchPlan /> }),
  "mcp-server": () => ({ label: "mcp-server.fig", node: <McpServer /> }),
  "agent-pick": () => ({ label: "agent.fig", node: <AgentPick /> }),
  "launch-week": () => ({ label: "launch-week.fig", node: <LaunchWeek />, scale: 1.25 }),
  newsletter: () => ({ label: "issue.fig", node: <Newsletter /> }),
  hackathon: () => ({ label: "hackathon.fig", node: <Hackathon /> }),
  pillars: () => ({ label: "devrel.fig", node: <Pillars /> }),
  "token-share": () => ({ label: "tokens.fig", node: <TokenShare />, scale: 1.3 }),
  "role-card": () => ({ label: "role.fig", node: <RoleCard /> }),
  journey: () => ({ label: "journey.fig", node: <Journey />, scale: 1.6 }),
  "api-adoption": () => ({ label: "first-call.fig", node: <ApiAdoption />, scale: 1.5 }),
  "rate-card": () => ({ label: "rate-card.fig", node: <RateCard /> }),
  credits: () => ({ label: "credits.fig", node: <Credits /> }),
  thread: () => ({ label: "thread.fig", node: <Thread /> }),
  shortlist: () => ({ label: "shortlist.fig", node: <Shortlist /> }),
  "search-results": () => ({ label: "search.fig", node: <SearchResults /> }),
  template: () => ({ label: "template.fig", node: <Template /> }),
  "time-zones": () => ({ label: "time-zones.fig", node: <TimeZones /> }),
  integrations: () => ({ label: "integrations.fig", node: <Integrations />, scale: 1.3 }),
  "ad-slot": () => ({ label: "ad.fig", node: <AdSlot /> }),
  "open-core": () => ({ label: "open-core.fig", node: <OpenCore /> }),
  graveyard: () => ({ label: "graveyard.fig", node: <Graveyard /> }),
  "gtm-pipeline": () => ({ label: "lead-agent.fig", node: <GtmPipeline /> }),
  "voice-wave": () => ({ label: "voice-agent.fig", node: <VoiceWave /> }),
  "system-diagram": () => ({ label: "architecture.fig", node: <SystemDiagram /> }),
  "gtm-plays": () => ({ label: "gtm-playbook.fig", node: <GtmPlays /> }),
  "growth-loop": () => ({ label: "growth-loop.fig", node: <GrowthLoop /> }),
  "ai-pricing": () => ({ label: "pricing.fig", node: <AiPricing /> }),
  "repo-search": () => ({
    label: "github-search.fig",
    node: <RowCard caption="REPO SEARCH" tag="best match" rows={[["your-org/clear-name", "#1", true], ["big-org/toolkit", "#2"], ["old-org/project", "#3"], ["some-org/app", "#4"]]} />,
  }),
  "awesome-list": () => ({
    label: "awesome-list.md",
    node: doc("README.md", [
      { text: "# Awesome Dev Tools", accent: true },
      { text: "## Agents" },
      { bar: 320, indent: true },
      { text: "+ your-tool: what it does", accent: true, indent: true },
      { bar: 260, indent: true },
      { bar: 340, indent: true },
    ]),
  }),
  "star-plateau": () => ({
    label: "star-plateau.fig",
    node: <LineCard caption="TOTAL STARS" tag="stalled" points={[[0, 205], [70, 190], [120, 90], [170, 66], [250, 60], [340, 57], [430, 55], [516, 54]]} mark={3} from="launch" to="today" />,
  }),
  "trending-bar": () => ({
    label: "stars-today.fig",
    node: <BarCard caption="STARS TO TREND" tag="daily" rows={[["Python", 92], ["TypeScript", 36], ["Rust", 34], ["Go", 17, true], ["Java", 5]]} />,
  }),
  "after-trending": () => ({
    label: "after-trending.fig",
    node: <LineCard caption="STARS PER DAY" tag="you trended" points={[[0, 204], [90, 202], [130, 190], [165, 24], [200, 80], [245, 128], [310, 170], [400, 194], [516, 202]]} mark={3} from="day 0" to="day 30" />,
  }),
  "github-signals": () => ({
    label: "github-signals.fig",
    node: <RowCard caption="REPO SIGNALS" tag="to Slack" rows={[["SSO question in an issue", "reply", true], ["3 pull requests, 1 company", "high"], ["Fork with commits", "medium"], ["New star", "low"]]} />,
  }),
  "gtm-scorecard": () => ({
    label: "scorecard.fig",
    node: <BarCard caption="GTM ENGINEER" tag="scorecard" rows={[["Builds", 90, true], ["Data sense", 74], ["Writing", 62], ["Sales sense", 54]]} />,
  }),
  "launch-timeline": () => ({
    label: "launch.fig",
    node: <RowCard caption="LAUNCH PLAYBOOK" tag="120 days" rows={[["Day -30", "fix the repo"], ["Day -14", "line up channels"], ["Launch day", "go", true], ["Day 90", "review"]]} />,
  }),
  "oss-pipeline": () => ({
    label: "pipeline.fig",
    node: <Funnel caption="OPEN SOURCE TO REVENUE" labels={["Stars", "Users", "Companies", "Customers"]} tag="first 10" />,
  }),
  "growth-tools": () => ({
    label: "growth-tools.fig",
    node: <Checklist caption="GITHUB GROWTH TOOLS" tag="tested" items={[["Star history API", true], ["Traffic export", true], ["Stargazer scrapers", false], ["Download stats", true], ["Trending rank", true]]} />,
  }),
  "gtm-skills": () => ({
    label: "SKILL.md",
    node: doc("skills/gtm/SKILL.md", [
      { text: "name: launch-brief", accent: true },
      { text: "Use when planning a launch" },
      { text: "1. Read the docs", indent: true },
      { text: "2. Name one user", indent: true },
      { bar: 300, indent: true },
      { bar: 220, accent: true },
    ]),
  }),
  "growth-loops": () => ({
    label: "oss-loop.fig",
    node: <GrowthLoop labels={["Dev ships with it", "Others see a badge", "They install it", "They add a plugin"]} />,
  }),
  mark: () => ({ label: "studio1-mark", node: <PrintMark /> }),
};

/** What a cover needs from a post. Dashboard drafts pass the same shape. */
export type CoverPost = { title: string; tags: readonly string[]; coverArt?: string | null };

function artFor(post: CoverPost): Art {
  return ART[coverArtFor(post)](post);
}

/* ------------------------------------------------------------------ */
/* Composition                                                          */
/* ------------------------------------------------------------------ */

/** Design-tool selection frame around the illustration, with its layer label. */
export function Frame({ label, children }: { label: string; children: ReactNode }) {
  const handle: CSSProperties = { position: "absolute", width: 16, height: 16, background: "#fff", border: `2px solid ${INK}` };
  return (
    <div style={flex({ position: "relative", padding: 18, border: `2px solid ${INK}` })}>
      <div style={{ ...handle, left: -9, top: -9 }} />
      <div style={{ ...handle, right: -9, top: -9 }} />
      <div style={{ ...handle, left: -9, bottom: -9 }} />
      <div style={{ ...handle, right: -9, bottom: -9 }} />
      <div
        style={flex({
          position: "absolute",
          left: -2,
          top: -42,
          padding: "7px 11px",
          background: INK,
          color: CREAM,
          fontSize: 18,
          fontWeight: 500,
        })}
      >
        {label}
      </div>
      {children}
      <div style={flex({ position: "absolute", right: -40, bottom: -46 })}>
        <svg width="50" height="50" viewBox="0 0 24 24">
          <path d="M3.5 2.5 21 10.2l-7.6 2.3-3.3 7.8z" fill={INK} stroke="#fff" strokeWidth="1.2" />
        </svg>
      </div>
    </div>
  );
}

/**
 * Gradient orange panel with the glowing horizon and the framed illustration.
 * `zoom` shrinks the whole composition for smaller canvases (Open Graph cards),
 * so a cover and its share card are the same picture at two sizes.
 */
export function Panel({
  art,
  width,
  height = BLOG_COVER_SIZE.height,
  scale = 1,
  zoom = 1,
}: {
  art: Art;
  width: number;
  height?: number;
  scale?: number;
  zoom?: number;
}) {
  return (
    // No overflow clip here: next/og drops SVGs (icons, charts, the cursor) inside
    // the scaled frame when an ancestor clips. The canvas edge clips anyway.
    <div style={flex({ position: "relative", width, height: "100%", alignItems: "center", justifyContent: "center", ...PANEL })}>
      {/* Horizon: a soft glowing arc rising from the bottom edge */}
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        style={{ position: "absolute", left: 0, top: 0 }}
      >
        <defs>
          <radialGradient id="horizon" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fb8a1e" />
            <stop offset="55%" stopColor="#f9a53f" />
            <stop offset="92%" stopColor="#f6c78a" />
            <stop offset="97%" stopColor="#fff0d7" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#fff0d7" stopOpacity="0" />
          </radialGradient>
        </defs>
        <ellipse
          cx={width / 2}
          cy={height + 420 * zoom}
          rx={Math.max(width * 0.72, 620 * zoom)}
          ry={680 * zoom}
          fill="url(#horizon)"
          opacity="0.9"
        />
      </svg>
      <div style={flex({ transform: `scale(${(art.scale ?? scale) * zoom})` })}>
        <Frame label={art.label}>{art.node}</Frame>
      </div>
    </div>
  );
}

let fonts: ReturnType<typeof readFonts> | undefined;

async function readFonts() {
  const fontsDir = path.join(process.cwd(), "app/fonts");
  const [regular, medium, googleSans] = await Promise.all([
    readFile(path.join(fontsDir, "Studio1Sans-Regular.ttf")),
    readFile(path.join(fontsDir, "Studio1Sans-Medium.ttf")),
    // Google Sans Medium, Latin only (OFL, see GoogleSans-OFL.txt): Gemini model names on review covers.
    readFile(path.join(fontsDir, "GoogleSans-Medium.ttf")),
  ]);
  return [
    { name: "Studio1 Sans", data: regular, weight: 400 as const, style: "normal" as const },
    { name: "Studio1 Sans", data: medium, weight: 500 as const, style: "normal" as const },
    { name: "Google Sans", data: googleSans, weight: 500 as const, style: "normal" as const },
  ];
}

/** Studio1 Sans for next/og, read from disk once per server instance. */
export function loadFonts() {
  fonts ??= readFonts();
  return fonts;
}

export function getCoverPost(slug: string) {
  return getAllPosts().find((post) => post.slug === slug) ?? null;
}

export function coverStaticParams() {
  return getAllPosts().map((post) => ({ slug: post.slug }));
}

/**
 * A post's cover: its illustration on the orange print panel, no title (the
 * page shows it). At OG_SIZE it is the post's share card: the same picture,
 * zoomed to the 1.91:1 canvas social networks expect.
 */
export async function renderCover(post: CoverPost, size: { width: number; height: number } = BLOG_COVER_SIZE) {
  return new ImageResponse(
    (
      <div style={flex({ width: "100%", height: "100%", fontFamily: "Studio1 Sans", color: INK })}>
        <Panel
          art={artFor(post)}
          width={size.width}
          height={size.height}
          scale={1.4}
          zoom={size.height / BLOG_COVER_SIZE.height}
        />
      </div>
    ),
    { ...size, fonts: await loadFonts() },
  );
}
