import type { Metadata } from "next";
import Link from "@/components/internal/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CaretRight } from "@/components/internal/icons";
import { SiteLogo } from "@/components/internal/site-logo";
import { AgentMarkdown } from "@/components/internal/inbound/agent-markdown";
import { LeadMainAction } from "@/components/internal/inbound/lead-controls";
import {
  Card,
  CardTitle,
  Notice,
  formatDate,
  relativeDate,
} from "@/components/internal/ui";
import { requireInbound } from "@/lib/internal/inbound/access";
import {
  getInboundLead,
  readAgentMarkdown,
} from "@/lib/internal/inbound/data";
import {
  pickFile,
  researchFiles,
  wasResearched,
} from "@/lib/internal/inbound/lead-page";
import type { AgentFile } from "@/lib/internal/inbound/schema";
import { httpUrl } from "@/lib/internal/inbound/wording";
import { canSeeMoney } from "@/lib/internal/session";
import { cn } from "@/lib/utils";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ doc?: string | string[]; run?: string | string[] }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [, { id }] = await Promise.all([requireInbound(), params]);
  const lead = await getInboundLead(id.toLowerCase());
  return {
    title: lead && lead !== "error" ? `${lead.org.name} research` : "Research",
  };
}

/**
 * What the agent found for a lead, beside what it was given and did, for a
 * founder to check before anything goes out: its brief (findings and
 * sources) on the left, the worker's notes on the run (the lead's words and
 * profile it was handed, every search and page it read, what it delivered)
 * on the right. Earlier versions of each are a click away, and a change is
 * one ask to the agent.
 */
export default async function LeadResearchPage({ params, searchParams }: Props) {
  const [staff, { id }, query] = await Promise.all([
    requireInbound(),
    params,
    searchParams,
  ]);
  const lead = await getInboundLead(id.toLowerCase());
  if (lead === "error")
    return (
      <Notice tone="warning">
        Couldn&apos;t load this lead. Reload in a minute.
      </Notice>
    );
  if (!lead) notFound();

  const { org, events } = lead;
  const { documents, runs } = researchFiles(lead.files);
  const doc = pickFile(documents, query.doc);
  const run = pickFile(runs, query.run);
  const [docText, runText] = await Promise.all([
    doc ? readAgentMarkdown(doc) : null,
    run ? readAgentMarkdown(run) : null,
  ]);
  for (const file of [doc, run])
    if (file) console.info(`[inbound] ${staff.email} read the file ${file.id}`);

  const href = (next: { doc?: AgentFile | null; run?: AgentFile | null }) => {
    const search = new URLSearchParams();
    const d = "doc" in next ? next.doc : doc;
    const r = "run" in next ? next.run : run;
    if (d && d.id !== documents[0]?.id) search.set("doc", d.id);
    if (r && r.id !== runs[0]?.id) search.set("run", r.id);
    const tail = search.toString();
    return `/inbound/${org.id}/research${tail ? `?${tail}` : ""}`;
  };

  return (
    <div className="flex min-w-0 flex-col gap-4 lg:h-[clamp(32rem,calc(100dvh-7.5rem),60rem)]">
      <header className="flex shrink-0 flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <Link
            href={`/inbound/${org.id}`}
            className="mb-1.5 inline-flex items-center gap-1 text-[13px] text-[var(--i-muted)] hover:text-[var(--i-ink)]"
          >
            <ArrowLeft size={13} /> {org.name}
          </Link>
          <h1 className="flex min-w-0 items-center gap-3 text-[22px] font-medium leading-tight tracking-[-0.02em] md:text-[26px]">
            <SiteLogo
              path={`/inbound/${org.id}/logo`}
              name={org.name}
              website={httpUrl(org.website)}
              size={30}
            />
            <span className="min-w-0 truncate">Research</span>
          </h1>
          <p className="mt-1.5 max-w-2xl text-[13px] text-[var(--i-muted)]">
            What the agent found, with its sources, and what it was given and
            did on each run. Spot something wrong or missing? Ask the agent.
          </p>
        </div>
        <LeadMainAction
          orgId={org.id}
          stage={org.stage}
          kind="ask"
          isFounder={canSeeMoney(staff)}
          researched={wasResearched(events)}
        />
      </header>

      <div className="grid min-h-0 gap-4 lg:flex-1 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
        <MarkdownCard
          title="What it found"
          files={documents}
          current={doc}
          text={docText}
          hrefFor={(file) => href({ doc: file })}
          empty="No brief yet. The agent writes one when it researches the company."
        />
        <MarkdownCard
          title="What it had and did"
          files={runs}
          current={run}
          text={runText}
          hrefFor={(file) => href({ run: file })}
          empty="No run notes yet. The worker writes them after each run, from 4 December 2026 on."
        />
      </div>
    </div>
  );
}

function MarkdownCard({
  title,
  files,
  current,
  text,
  hrefFor,
  empty,
}: {
  title: string;
  files: AgentFile[];
  current: AgentFile | null;
  text: Awaited<ReturnType<typeof readAgentMarkdown>> | null;
  hrefFor: (file: AgentFile) => string;
  empty: string;
}) {
  return (
    <Card className="flex min-h-0 min-w-0 flex-col">
      <CardTitle
        action={
          current ? (
            <Versions files={files} current={current} hrefFor={hrefFor} />
          ) : null
        }
      >
        {title}
      </CardTitle>
      <div className="internal-scroll-fade min-h-0 flex-1 overflow-y-auto px-5 pb-7 pt-0.5">
        {!current ? (
          <p className="text-[13px] text-[var(--i-muted)]">{empty}</p>
        ) : !text || !text.ok ? (
          <Notice tone="warning">
            {text && !text.ok ? text.message : "Couldn't read that file."}
          </Notice>
        ) : (
          <>
            <AgentMarkdown source={text.text} />
            {text.cut ? (
              <p className="mt-4 text-[12px] text-[var(--i-muted)]">
                The file is longer than this page shows. Open it from the
                lead&apos;s files for the rest.
              </p>
            ) : null}
          </>
        )}
      </div>
    </Card>
  );
}

/** Which version is shown, and the others as links. */
function Versions({
  files,
  current,
  hrefFor,
}: {
  files: AgentFile[];
  current: AgentFile;
  hrefFor: (file: AgentFile) => string;
}) {
  const label = (file: AgentFile) =>
    `${file.name} · ${relativeDate(file.created_at)}`;
  if (files.length < 2)
    return (
      <span
        className="truncate text-[12px] text-[var(--i-muted)]"
        title={formatDate(current.created_at)}
      >
        {label(current)}
      </span>
    );
  return (
    <details className="group/versions relative min-w-0">
      <summary className="inline-flex max-w-[16rem] cursor-pointer list-none items-center gap-1 truncate rounded text-[12px] text-[var(--i-muted)] hover:text-[var(--i-ink)] [&::-webkit-details-marker]:hidden">
        <span className="truncate">{label(current)}</span>
        <CaretRight
          size={11}
          className="shrink-0 rotate-90 transition-transform group-open/versions:-rotate-90"
        />
      </summary>
      <ul className="absolute right-0 z-20 mt-1.5 max-h-72 w-72 overflow-y-auto rounded-xl border border-[var(--i-line)] bg-[var(--i-panel)] p-1 shadow-[var(--i-shadow-sm)]">
        {files.map((file) => (
          <li key={file.id}>
            <Link
              href={hrefFor(file)}
              title={formatDate(file.created_at)}
              className={cn(
                "block truncate rounded-lg px-2.5 py-1.5 text-[12.5px] hover:bg-[var(--i-sunken)]",
                file.id === current.id
                  ? "font-medium text-[var(--i-ink)]"
                  : "text-[var(--i-ink-2)]",
              )}
            >
              {label(file)}
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}
