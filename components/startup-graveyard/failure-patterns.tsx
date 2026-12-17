"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, ArrowCounterClockwise } from "@phosphor-icons/react/dist/ssr";
import { Container } from "@/components/home/ui";
import { IndexBar, MUTED, PaperSection } from "@/components/paper/paper-sections";
import { CARD, LABEL } from "@/components/startup-graveyard/graveyard-shared";
import {
  ANSWER_LABELS,
  CHECK_QUESTIONS,
  FAILURE_PATTERNS,
  scoreCheck,
  type Answer,
  type AreaScore,
} from "@/lib/startup-failure-patterns";
import { PRINT } from "@/lib/paper";
import { cn } from "@/lib/utils";

export type PatternExamples = Record<string, { count: number; names: string[] }>;

const LEVEL: Record<AreaScore["level"], { label: string; className: string }> = {
  high: { label: "Fix first", className: "bg-[#141414] text-[#f4efe7]" },
  medium: { label: "Watch", className: "bg-[#fff1e6] text-[#c2410c]" },
  low: { label: "Low", className: "bg-[#141414]/[0.06] text-[#141414]/60" },
};

/** The eight ways tech startups die, then a self-test against them. */
export function FailurePatterns({ index, examples }: { index: number; examples: PatternExamples }) {
  return (
    <PaperSection id="patterns" tone="paper" className="!pt-4 pb-14 md:!pt-6 md:pb-16">
      <Container>
        <IndexBar index={index} name="Why tech startups fail" aside="8 patterns from this graveyard" />
        <ul role="list" className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {FAILURE_PATTERNS.map((pattern, position) => {
            const example = examples[pattern.slug];
            return (
              <li key={pattern.slug} className={cn("flex min-w-0 flex-col p-5", CARD)}>
                <span className="flex items-baseline justify-between gap-3">
                  <span className="text-[12px] font-medium tabular-nums" style={{ color: PRINT }}>
                    {String(position + 1).padStart(2, "0")}
                  </span>
                  {example?.count ? (
                    <span className="text-[12px] tabular-nums text-[#141414]/50">{example.count} startups</span>
                  ) : null}
                </span>
                <span className="mt-2 text-[17px] font-medium leading-[1.2] tracking-[-0.03em]">{pattern.title}</span>
                <span className={cn("mt-2 text-[13.5px] leading-[1.5]", MUTED)}>{pattern.summary}</span>
                <span className="mt-3 block">
                  <span className={LABEL}>Warning signs</span>
                  <ul role="list" className="mt-1.5 grid gap-1 text-[13px] leading-[1.45]">
                    {pattern.signs.map((sign) => (
                      <li key={sign} className="flex gap-2">
                        <span aria-hidden className="mt-[7px] size-1.5 shrink-0 rounded-full" style={{ background: PRINT }} />
                        {sign}
                      </li>
                    ))}
                  </ul>
                </span>
                {example?.names.length ? (
                  <span className="mt-auto pt-4 text-[12.5px] leading-[1.45] text-[#141414]/55">
                    Examples: {example.names.join(", ")}
                  </span>
                ) : null}
                {example?.count ? (
                  <a
                    href={`?cause=${pattern.causes[0]}#graves`}
                    className="mt-3 inline-flex items-center gap-1.5 self-start text-[13px] font-medium underline decoration-[#f97316] decoration-2 underline-offset-[5px]"
                  >
                    See them <ArrowRight weight="bold" className="size-3.5" />
                  </a>
                ) : null}
              </li>
            );
          })}
        </ul>
        <FailureCheck examples={examples} />
      </Container>
    </PaperSection>
  );
}

/** Growth questions, scored in the browser; nothing is sent anywhere. */
function FailureCheck({ examples }: { examples: PatternExamples }) {
  const [answers, setAnswers] = useState<Partial<Record<string, Answer>>>({});
  const [shown, setShown] = useState(false);
  const answered = Object.keys(answers).length;
  const results = useMemo(() => scoreCheck(answers).slice(0, 3), [answers]);

  return (
    <div id="failure-check" className={cn("mt-10 grid scroll-mt-28 gap-8 p-6 md:p-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:gap-12", CARD)}>
      <div>
        <p className={LABEL}>Self-test</p>
        <h3 className="mt-2 text-[26px] font-medium leading-[1.1] tracking-[-0.04em]">Which growth problem could sink your startup?</h3>
        <p className={cn("mt-2 text-[14px]", MUTED)}>
          {CHECK_QUESTIONS.length} questions on how developers find, try and stick with your product. Answers stay in your
          browser.
        </p>
        <ol className="mt-6 grid gap-4">
          {CHECK_QUESTIONS.map((question, position) => (
            <li key={question.id} className="grid gap-2">
              <span className="text-[14.5px] leading-[1.45]">
                <span className="mr-2 tabular-nums text-[#141414]/45">{position + 1}.</span>
                {question.text}
              </span>
              <span role="radiogroup" aria-label={question.text} className="flex gap-1.5">
                {([2, 1, 0] as Answer[]).map((value) => {
                  const on = answers[question.id] === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => setAnswers((current) => ({ ...current, [question.id]: value }))}
                      className={cn(
                        "h-8 rounded-full px-3.5 text-[12.5px] font-medium transition-colors",
                        on ? "bg-[#141414] text-[#f4efe7]" : "bg-white ring-1 ring-inset ring-[#141414]/[0.12] hover:bg-[#f8f5ef]",
                      )}
                    >
                      {ANSWER_LABELS[value]}
                    </button>
                  );
                })}
              </span>
            </li>
          ))}
        </ol>
      </div>

      <div className="lg:sticky lg:top-28 lg:self-start">
        {shown ? (
          <div aria-live="polite">
            <p className={LABEL}>Your top growth fixes</p>
            <ol className="mt-3 grid gap-3">
              {results.map((result) => (
                <li key={result.area.slug} className="rounded-[6px] bg-white p-4 ring-1 ring-inset ring-[#141414]/[0.08]">
                  <span className="flex items-center justify-between gap-3">
                    <span className="text-[16px] font-medium tracking-[-0.02em]">{result.area.title}</span>
                    <span className={cn("shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold", LEVEL[result.level].className)}>
                      {LEVEL[result.level].label}
                    </span>
                  </span>
                  <span className={cn("mt-1.5 block text-[13.5px] leading-[1.5]", MUTED)}>{result.area.problem}</span>
                  <span className="mt-2 block text-[13.5px] leading-[1.5]">
                    <span className="font-medium">Fix: </span>
                    {result.area.fix}
                  </span>
                  <span className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <Link
                      href={result.area.service.href}
                      className="inline-flex items-center gap-1.5 text-[13px] font-medium underline decoration-[#f97316] decoration-2 underline-offset-[5px]"
                    >
                      {result.area.service.label} <ArrowRight weight="bold" className="size-3.5" />
                    </Link>
                    {examples[result.area.pattern]?.names.length ? (
                      <span className="text-[12px] text-[#141414]/50">
                        Examples: {examples[result.area.pattern].names.slice(0, 2).join(", ")}
                      </span>
                    ) : null}
                  </span>
                </li>
              ))}
            </ol>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <a
                href="#contact"
                className="inline-flex h-10 items-center gap-2 rounded-full bg-[#141414] px-4 text-[13px] font-medium text-[#f4efe7]"
              >
                Get a growth plan from Studio1 <ArrowRight weight="bold" className="size-4" />
              </a>
              <button
                type="button"
                onClick={() => {
                  setAnswers({});
                  setShown(false);
                }}
                className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#141414]/60 hover:text-[#141414]"
              >
                <ArrowCounterClockwise weight="bold" className="size-3.5" /> Start over
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-[6px] bg-[#141414] p-6 text-[#f4efe7]">
            <p className="text-[11px] font-medium uppercase tracking-[0.16em]" style={{ color: PRINT }}>
              {answered} of {CHECK_QUESTIONS.length} answered
            </p>
            <p className="mt-2 text-[20px] font-medium leading-[1.2] tracking-[-0.03em]">
              See the three growth problems to fix first, and how Studio1 would fix them.
            </p>
            <button
              type="button"
              disabled={answered < 5}
              onClick={() => setShown(true)}
              className="mt-5 inline-flex h-10 items-center gap-2 rounded-full bg-[#f4efe7] px-4 text-[13px] font-medium text-[#141414] disabled:opacity-40"
            >
              {answered < 5 ? `Answer ${5 - answered} more` : "See my risks"} <ArrowRight weight="bold" className="size-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
