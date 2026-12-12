"use client";

import { useState } from "react";

/*
 * The cost figure in the Nano Banana 3 review: pick how many of each asset a
 * launch needs and see the bill. Prices are Google's paid-tier list prices
 * (aistudio.google.com/docs/pricing, read 9 Dec 2026). Thinking figures come
 * from Richard Davey's early-access tests (nano-banana-3.sixfingerpunch.com):
 * minimal and low thinking report none, high thinks for 950 to 3,100 tokens.
 * Layered SVGs are left out: nobody has a dependable cost for one yet.
 */

const PER_M = {
  image: { standard: 30, batch: 15 },
  text: { standard: 7.5, batch: 3.75 },
  input: { standard: 1.5, batch: 0.75 },
} as const;

const TOKENS = { "1K": 1120, "2K": 1680, "4K": 3780, "8K": 11340 } as const;

/** Each upscale bills this many input tokens per image sent, per the docs. */
const UPSCALE_INPUT_TOKENS = 1120;
/** Nano Banana Pro, for comparison: one 1K or 2K image. */
const PRO_PER_IMAGE = 0.134;

/** Per-request assumptions, from early testers and Google's docs. */
const MEASURED = {
  /** Minimal thinking reported no thinking tokens in early tests. */
  thinkingDraft: 0,
  /** The middle of the 950 to 3,100 tokens high thinking used. */
  thinkingFinal: 2000,
  /** Layer splits at the top of that range. */
  thinkingSplit: 3100,
  /** One input image, as the docs bill it for an upscale. */
  inputPerEdit: 1120,
  /** The docs say a split returns 3 to 6 layers. */
  layersPerSplit: 4,
};

type Mode = "standard" | "batch";

type Row = {
  key: string;
  label: string;
  hint: string;
  initial: number;
  max: number;
};

const ROWS: Row[] = [
  { key: "drafts", label: "Drafts at 1K", hint: "minimal thinking", initial: 12, max: 60 },
  { key: "finals", label: "Finals at 2K", hint: "high thinking", initial: 3, max: 30 },
  { key: "edits", label: "Edits and resizes at 2K", hint: "reframes, translations, masks", initial: 4, max: 30 },
  { key: "splits", label: "Layer splits at 2K", hint: `${MEASURED.layersPerSplit} layers each`, initial: 1, max: 10 },
  { key: "up4k", label: "Upscales to 4K", hint: "from a 2K final", initial: 1, max: 20 },
  { key: "up8k", label: "Upscales to 8K", hint: "from a 2K final", initial: 0, max: 10 },
];

function money(value: number) {
  if (value === 0) return "$0";
  return value < 1 ? `$${value.toFixed(4)}` : `$${value.toFixed(2)}`;
}

function cost(tokens: number, perMillion: number) {
  return (tokens * perMillion) / 1_000_000;
}

export function NanoBananaCost() {
  const [counts, setCounts] = useState<Record<string, number>>(() =>
    Object.fromEntries(ROWS.map((row) => [row.key, row.initial])),
  );
  const [mode, setMode] = useState<Mode>("standard");
  const [thinking, setThinking] = useState(true);

  const n = (key: string) => counts[key] ?? 0;
  const image = PER_M.image[mode];
  const text = PER_M.text[mode];
  const input = PER_M.input[mode];
  const think = (tokens: number) => (thinking ? cost(tokens, text) : 0);

  const lines = [
    {
      label: `${n("drafts")} drafts at 1K`,
      value: n("drafts") * (cost(TOKENS["1K"], image) + think(MEASURED.thinkingDraft)),
    },
    {
      label: `${n("finals")} finals at 2K`,
      value: n("finals") * (cost(TOKENS["2K"], image) + think(MEASURED.thinkingFinal)),
    },
    {
      label: `${n("edits")} edits and resizes at 2K`,
      value:
        n("edits") *
        (cost(TOKENS["2K"], image) + cost(MEASURED.inputPerEdit, input) + think(MEASURED.thinkingFinal)),
    },
    {
      label: `${n("splits")} layer split${n("splits") === 1 ? "" : "s"}, ${MEASURED.layersPerSplit} layers each`,
      value:
        n("splits") *
        (MEASURED.layersPerSplit * cost(TOKENS["2K"], image) +
          cost(MEASURED.inputPerEdit, input) +
          think(MEASURED.thinkingSplit)),
    },
    {
      // Upscales stay at the standard rate: Batch halves generation only here.
      label: `${n("up4k")} upscale${n("up4k") === 1 ? "" : "s"} to 4K`,
      value:
        n("up4k") *
        (cost(TOKENS["4K"], PER_M.image.standard) + cost(UPSCALE_INPUT_TOKENS, PER_M.input.standard)),
    },
    {
      label: `${n("up8k")} upscale${n("up8k") === 1 ? "" : "s"} to 8K`,
      value:
        n("up8k") *
        (cost(TOKENS["8K"], PER_M.image.standard) + cost(UPSCALE_INPUT_TOKENS, PER_M.input.standard)),
    },
  ];
  const total = lines.reduce((sum, line) => sum + line.value, 0);
  const generated = n("drafts") + n("finals") + n("edits");
  const pro = generated * PRO_PER_IMAGE;
  // Images only on both sides, so thinking doesn't tilt the comparison.
  const ours =
    n("drafts") * cost(TOKENS["1K"], image) + (n("finals") + n("edits")) * cost(TOKENS["2K"], image);

  return (
    <figure className="not-prose my-12 overflow-hidden rounded-[6px] bg-white ring-1 ring-inset ring-[#141414]/[0.08]">
      <figcaption className="flex flex-wrap items-center justify-between gap-3 border-b border-[#141414]/10 bg-[#f4efe7] px-5 py-3">
        <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#141414]/55">
          What a launch kit costs
        </span>
        <span className="flex gap-1 rounded-full bg-white p-1 ring-1 ring-inset ring-[#141414]/10">
          {(["standard", "batch"] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setMode(option)}
              aria-pressed={mode === option}
              className={`rounded-full px-3 py-1 text-[12.5px] font-medium capitalize transition-colors ${
                mode === option ? "bg-[#141414] text-white" : "text-[#141414]/60 hover:text-[#141414]"
              }`}
            >
              {option}
            </button>
          ))}
        </span>
      </figcaption>

      <div className="grid gap-0 md:grid-cols-[1fr_1fr]">
        <div className="border-b border-[#141414]/10 p-5 md:border-b-0 md:border-r">
          <ul className="space-y-3">
            {ROWS.map((row) => (
              <li key={row.key} className="flex items-center justify-between gap-4">
                <span className="min-w-0">
                  <span className="block text-[14.5px] font-medium text-[#141414]">{row.label}</span>
                  <span className="block text-[12.5px] text-[#141414]/50">{row.hint}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1">
                  <Step
                    label={`Fewer ${row.label.toLowerCase()}`}
                    onClick={() => setCounts((c) => ({ ...c, [row.key]: Math.max(0, n(row.key) - 1) }))}
                  >
                    −
                  </Step>
                  <span className="w-8 text-center text-[15px] font-medium tabular-nums text-[#141414]">
                    {n(row.key)}
                  </span>
                  <Step
                    label={`More ${row.label.toLowerCase()}`}
                    onClick={() => setCounts((c) => ({ ...c, [row.key]: Math.min(row.max, n(row.key) + 1) }))}
                  >
                    +
                  </Step>
                </span>
              </li>
            ))}
          </ul>
          <label className="mt-5 flex cursor-pointer items-center gap-2.5 text-[13.5px] text-[#141414]/70">
            <input
              type="checkbox"
              checked={thinking}
              onChange={(event) => setThinking(event.target.checked)}
              className="size-4 accent-[#f97316]"
            />
            Count thinking tokens, at early testers' numbers
          </label>
        </div>

        <div className="flex flex-col p-5">
          <table className="w-full text-[13.5px]">
            <tbody>
              {lines.map((line) => (
                <tr key={line.label} className="border-b border-[#141414]/[0.07] last:border-b-0">
                  <td className="py-2 pr-3 text-[#141414]/70">{line.label}</td>
                  <td className="py-2 text-right font-medium tabular-nums text-[#141414]">{money(line.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-auto pt-5">
            <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#141414]/50">Total</div>
            <div className="mt-1 text-[40px] font-medium leading-none tracking-[-0.03em] text-[#141414] tabular-nums">
              ${total.toFixed(2)}
            </div>
            {generated > 0 ? (
              <p className="mt-3 text-[13px] leading-relaxed text-[#141414]/60">
                For the images alone, the {generated} generated here would cost {money(pro)} on Nano Banana
                Pro, against {money(ours)} on Nano Banana 3.
                {mode === "batch" ? " Batch halves generation and thinking; upscales stay at the standard rate." : ""}
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </figure>
  );
}

function Step({ label, onClick, children }: { label: string; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="grid size-7 place-items-center rounded-full text-[16px] leading-none text-[#141414]/70 ring-1 ring-inset ring-[#141414]/15 transition-colors hover:bg-[#f4efe7] hover:text-[#141414]"
    >
      {children}
    </button>
  );
}
