import { COMPANY } from "@/lib/internal/team/company";

export type IdCardDetails = {
  name: string;
  /** Designation, or Employee / Intern when there's none. */
  role: string;
  /** Employee ID; empty when it isn't set yet. */
  code: string;
  /** "12 March 2025", or empty. */
  joined: string;
  type: string;
  email: string;
  /** Their photo, from this site; null draws their initials. */
  photo: string | null;
};

// Studio1's three colours: black card, white type, orange accents.
const BLACK = "#111113";
const PANEL = "#1b1b1e";
const WHITE = "#fafaf7";
const MUTED = "#9a9a9f";
const ORANGE = "#f97316";

const W = 1080;
const H = 1680;

function loadImage(src: string) {
  return new Promise<HTMLImageElement | null>((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (
    (
      (parts[0]?.[0] ?? "") +
      (parts.length > 1 ? (parts[parts.length - 1][0] ?? "") : "")
    ).toUpperCase() || "S1"
  );
}

/** Shrinks the type until the text fits the width. */
function fit(
  ctx: CanvasRenderingContext2D,
  text: string,
  weight: number,
  size: number,
  max: number,
  family: string,
) {
  let px = size;
  do {
    ctx.font = `${weight} ${px}px ${family}`;
    px -= 2;
  } while (ctx.measureText(text).width > max && px > 24);
}

/** The ID card as a PNG: a portrait card in the brand colours, drawn in the browser. */
export async function idCardPng(card: IdCardDetails): Promise<Blob | null> {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const family =
    getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
  await document.fonts?.ready;

  // Card
  ctx.fillStyle = BLACK;
  ctx.beginPath();
  ctx.roundRect(0, 0, W, H, 64);
  ctx.fill();
  ctx.save();
  ctx.clip();

  // Orange band across the top, with the lanyard slot
  ctx.fillStyle = ORANGE;
  ctx.fillRect(0, 0, W, 330);
  ctx.fillStyle = BLACK;
  ctx.beginPath();
  ctx.roundRect(W / 2 - 110, 54, 220, 34, 17);
  ctx.fill();
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.fillStyle = BLACK;
  ctx.font = `600 64px ${family}`;
  ctx.fillText("Studio1", 80, 216);
  ctx.textAlign = "right";
  ctx.font = `500 26px ${family}`;
  ctx.fillText("TEAM ID", W - 80, 212);

  // Photo, over the band's edge
  const cx = W / 2;
  const cy = 420;
  const r = 170;
  ctx.fillStyle = BLACK;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 14, 0, Math.PI * 2);
  ctx.fill();
  const photo = card.photo ? await loadImage(card.photo) : null;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  if (photo) {
    const side = Math.min(photo.naturalWidth, photo.naturalHeight);
    ctx.drawImage(
      photo,
      (photo.naturalWidth - side) / 2,
      (photo.naturalHeight - side) / 2,
      side,
      side,
      cx - r,
      cy - r,
      r * 2,
      r * 2,
    );
  } else {
    ctx.fillStyle = PANEL;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.fillStyle = WHITE;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `500 120px ${family}`;
    ctx.fillText(initials(card.name), cx, cy + 6);
  }
  ctx.restore();

  // Name and designation
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = WHITE;
  fit(ctx, card.name, 600, 78, W - 160, family);
  ctx.fillText(card.name, cx, 730);
  ctx.fillStyle = ORANGE;
  fit(ctx, card.role, 500, 38, W - 200, family);
  ctx.fillText(card.role, cx, 800);

  // Details
  const rows: [string, string][] = [
    ["Employee ID", card.code || "—"],
    ["Joined", card.joined || "—"],
    ["Type", card.type],
    ["Email", card.email],
  ];
  let y = 900;
  ctx.fillStyle = PANEL;
  ctx.beginPath();
  ctx.roundRect(80, y, W - 160, rows.length * 124 + 24, 36);
  ctx.fill();
  y += 12;
  rows.forEach(([label, value], index) => {
    if (index > 0) {
      ctx.fillStyle = "#2c2c30";
      ctx.fillRect(124, y, W - 248, 2);
    }
    ctx.textAlign = "left";
    ctx.fillStyle = MUTED;
    ctx.font = `500 26px ${family}`;
    ctx.fillText(label.toUpperCase(), 124, y + 50);
    ctx.fillStyle = WHITE;
    fit(ctx, value, 500, 40, W - 248, family);
    ctx.fillText(value, 124, y + 100);
    y += 124;
  });

  // Foot
  ctx.fillStyle = ORANGE;
  ctx.fillRect(0, H - 20, W, 20);
  ctx.textAlign = "center";
  ctx.fillStyle = MUTED;
  ctx.font = `500 26px ${family}`;
  ctx.fillText(`${COMPANY.legalName}  ·  ${COMPANY.website}`, cx, H - 76);
  ctx.restore();

  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}

/** Makes the card and saves it as "Studio1 ID - Name.png". False when the browser couldn't draw it. */
export async function downloadIdCard(card: IdCardDetails) {
  const blob = await idCardPng(card);
  if (!blob) return false;
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `Studio1 ID - ${card.name.replace(/[^\w .-]+/g, "").trim() || "card"}.png`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
