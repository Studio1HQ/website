import Link from "next/link";
import { ArrowRight, DownloadSimple } from "@phosphor-icons/react/dist/ssr";
import { Container } from "@/components/home/ui";
import { IndexBar, MUTED, PaperSection } from "@/components/paper/paper-sections";
import { CARD, CopyButton, LABEL, StatusStamp } from "@/components/startup-graveyard/graveyard-shared";
import { formatMoney, type GraveyardStatus } from "@/lib/ai-startup-graveyard";
import { CREDITS, CREDITS_PATH, creditsSummary } from "@/lib/startup-credits";
import { deathsByYear, formatMonth, yearOf, type YearCount } from "@/lib/startup-graveyard";
import { PRINT } from "@/lib/paper";
import { cn } from "@/lib/utils";

type Grave = {
  id: string;
  name: string;
  oneLiner: string;
  status: GraveyardStatus;
  founded: number | null;
  died: string;
  fundingUsd: number | null;
  google?: boolean;
};

/** One year's dead, as small headstones. */
export function InMemoriam({ index, year, startups }: { index: number; year: number; startups: Grave[] }) {
  if (!startups.length) return null;
  const raised = startups.reduce((sum, startup) => sum + (startup.fundingUsd ?? 0), 0);
  return (
    <PaperSection id="in-memoriam" tone="paper" className="!pt-4 pb-14 md:!pt-6 md:pb-16">
      <Container>
        <IndexBar
          index={index}
          name={`${year} in memoriam`}
          aside={`${startups.length} ${startups.some((startup) => startup.google) ? "startups and products" : "startups"}${
            raised ? ` · ${formatMoney(raised)} raised` : ""
          }`}
        />
        <ul role="list" className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {startups.map((startup) => (
            <li
              key={startup.id}
              className={cn("flex flex-col items-center rounded-t-[48px] px-3 pb-4 pt-6 text-center", CARD)}
            >
              <span className="text-[10px] font-medium uppercase tracking-[0.2em] text-[#141414]/45">
                {startup.founded ? `${startup.founded} – ` : "† "}
                {formatMonth(startup.died)}
              </span>
              <span className="mt-1.5 text-[16px] font-medium leading-[1.15] tracking-[-0.03em]">{startup.name}</span>
              <span className={cn("mt-1.5 line-clamp-2 text-[12.5px] leading-[1.4]", MUTED)}>{startup.oneLiner}</span>
              <span className="mt-auto flex flex-wrap items-center justify-center gap-2 pt-3">
                <StatusStamp status={startup.status} />
                {startup.fundingUsd ? (
                  <span className="text-[12px] font-medium tabular-nums">{formatMoney(startup.fundingUsd)}</span>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      </Container>
    </PaperSection>
  );
}

/** The best-funded graves, ranked, with a bar for the money raised. */
export function BiggestBurns({ startups }: { startups: Grave[] }) {
  if (startups.length < 3) return null;
  const max = startups[0].fundingUsd ?? 1;
  return (
    <div>
      <h2 className="text-[22px] font-medium tracking-[-0.035em]">Most money raised</h2>
      <p className={cn("mt-1.5 text-[14px]", MUTED)}>Startups that raised the most before they ended.</p>
      <ol className={cn("mt-5 overflow-hidden", CARD)}>
        {startups.map((startup, position) => (
          <li
            key={startup.id}
            className="grid grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-x-3 border-b border-[#141414]/[0.07] px-4 py-3 last:border-b-0"
          >
            <span className="text-[13px] font-medium tabular-nums text-[#141414]/45">{position + 1}</span>
            <span className="min-w-0">
              <span className="flex items-center gap-2">
                <span className="truncate text-[15px] font-medium tracking-[-0.02em]">{startup.name}</span>
                <span className="shrink-0 text-[12px] tabular-nums text-[#141414]/45">
                  {startup.founded ? `${startup.founded}–` : ""}
                  {yearOf(startup.died)}
                </span>
              </span>
              <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-[#141414]/[0.07]">
                <span
                  className="block h-full rounded-full"
                  style={{ width: `${((startup.fundingUsd ?? 0) / max) * 100}%`, background: PRINT }}
                />
              </span>
            </span>
            <span className="text-[15px] font-medium tabular-nums tracking-[-0.02em]">{formatMoney(startup.fundingUsd ?? 0)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Breakdown({ row }: { row: YearCount }) {
  return (
    <>
      {row.shutDown} shut down · {row.acquired} acquired · {row.pivoted} pivoted
    </>
  );
}

/**
 * Deaths per year, one series. Years from `highlightFrom` are picked out in
 * orange and labelled; every bar has a hover breakdown, and a hidden table
 * carries the same numbers for screen readers.
 */
export function DeathsByYear({
  startups,
  from,
  highlightFrom,
  highlightLabel,
}: {
  startups: Grave[];
  from?: number;
  highlightFrom?: number;
  highlightLabel?: string;
}) {
  const { years, earlier } = deathsByYear(startups, from);
  if (years.length < 3) return null;
  const max = Math.max(...years.map((row) => row.total));
  const hot = (year: number) => highlightFrom !== undefined && year >= highlightFrom;
  return (
    <div>
      <h2 className="text-[22px] font-medium tracking-[-0.035em]">Shutdowns by year</h2>
      <p className={cn("mt-1.5 text-[14px]", MUTED)}>
        Startups in this graveyard by the year they ended
        {earlier ? `; ${earlier} more ended before ${years[0].year}` : ""}.
        {highlightLabel ? (
          <>
            {" "}
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span aria-hidden className="inline-block size-2.5 rounded-[2px]" style={{ background: PRINT }} />
              {highlightLabel}
            </span>
          </>
        ) : null}
      </p>
      <div className={cn("mt-5 px-4 pb-3 pt-8", CARD)} aria-hidden>
        <div className="flex h-[220px] items-end gap-[2px]">
          {years.map((row) => (
            <div key={row.year} className="group relative flex h-full min-w-0 flex-1 flex-col justify-end">
              {(hot(row.year) || years.length <= 8) && row.total ? (
                <span className="mb-1 text-center text-[11px] font-medium tabular-nums text-[#141414]/70">{row.total}</span>
              ) : null}
              <span
                className="block w-full rounded-t-[4px] transition-opacity group-hover:opacity-75"
                style={{
                  height: `${(row.total / max) * 100}%`,
                  minHeight: row.total ? 3 : 0,
                  background: hot(row.year) ? PRINT : "#141414",
                }}
              />
              <span className="pointer-events-none absolute bottom-full left-1/2 z-10 hidden w-max -translate-x-1/2 rounded-[6px] bg-[#141414] px-2.5 py-1.5 text-[11.5px] leading-[1.35] text-[#f4efe7] shadow-lg group-hover:block">
                <span className="block font-medium">
                  {row.year}: {row.total}
                </span>
                <Breakdown row={row} />
              </span>
            </div>
          ))}
        </div>
        <div className="mt-2 flex gap-[2px] border-t border-[#141414]/[0.12] pt-2">
          {years.map((row, position) => (
            <span
              key={row.year}
              className={cn(
                "min-w-0 flex-1 text-center text-[10.5px] tabular-nums text-[#141414]/50",
                position % 2 === 1 && position !== years.length - 1 && "max-sm:invisible",
              )}
            >
              {position === 0 || position === years.length - 1 ? row.year : `’${String(row.year).slice(2)}`}
            </span>
          ))}
        </div>
      </div>
      {highlightFrom !== undefined ? <EraCallout years={years} earlier={earlier} from={highlightFrom} /> : null}
      <table className="sr-only">
        <caption>Startups by the year they ended</caption>
        <thead>
          <tr>
            <th scope="col">Year</th>
            <th scope="col">Total</th>
            <th scope="col">Shut down</th>
            <th scope="col">Acquired</th>
            <th scope="col">Pivoted</th>
          </tr>
        </thead>
        <tbody>
          {years.map((row) => (
            <tr key={row.year}>
              <th scope="row">{row.year}</th>
              <td>{row.total}</td>
              <td>{row.shutDown}</td>
              <td>{row.acquired}</td>
              <td>{row.pivoted}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** How much of the graveyard falls in the highlighted era. */
function EraCallout({ years, earlier, from }: { years: YearCount[]; earlier: number; from: number }) {
  const all = earlier + years.reduce((sum, row) => sum + row.total, 0);
  const era = years.filter((row) => row.year >= from);
  const inEra = era.reduce((sum, row) => sum + row.total, 0);
  const peak = [...era].sort((a, b) => b.total - a.total)[0];
  if (!all || !inEra || !peak) return null;
  return (
    <dl className="mt-5 grid grid-cols-3 gap-4 border-t border-[#141414]/[0.12] pt-5">
      <div>
        <dt className="text-[12.5px] text-[#141414]/55">since {from}</dt>
        <dd className="mt-1 text-[26px] font-medium leading-none tracking-[-0.045em]">{inEra}</dd>
      </div>
      <div>
        <dt className="text-[12.5px] text-[#141414]/55">of the graveyard</dt>
        <dd className="mt-1 text-[26px] font-medium leading-none tracking-[-0.045em]">{Math.round((inEra / all) * 100)}%</dd>
      </div>
      <div>
        <dt className="text-[12.5px] text-[#141414]/55">worst year</dt>
        <dd className="mt-1 text-[26px] font-medium leading-none tracking-[-0.045em]">{peak.year}</dd>
      </div>
    </dl>
  );
}

/** Biggest burns and shutdowns by year, side by side. */
export function GraveyardRecord({ index, children }: { index: number; children: React.ReactNode }) {
  return (
    <PaperSection id="record" tone="paper" className="!pt-4 pb-14 md:!pt-6 md:pb-16">
      <Container>
        <IndexBar index={index} name="By the numbers" aside="Funding as reported" />
        <div className="mt-8 grid gap-10 lg:grid-cols-2 lg:gap-12">{children}</div>
      </Container>
    </PaperSection>
  );
}

/** A band that sends builders to the live credits directory. */
export function CreditsBanner() {
  const summary = creditsSummary(CREDITS.programs);
  return (
    <PaperSection tone="paper" className="!pt-0 pb-14 md:pb-16">
      <Container>
        <Link
          href={CREDITS_PATH}
          className="group grid gap-5 rounded-[6px] bg-[#141414] px-6 py-7 text-[#f4efe7] md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:px-10 md:py-9"
        >
          <span>
            <span className="block text-[11px] font-medium uppercase tracking-[0.16em]" style={{ color: PRINT }}>
              Starting something new?
            </span>
            <span className="mt-2 block text-[26px] font-medium leading-[1.1] tracking-[-0.04em] md:text-[32px]">
              {formatMoney(summary.totalUsd)} in startup and AI credits you can still claim
            </span>
            <span className="mt-2 block text-[15px] text-[#f4efe7]/65">
              {summary.count} programs from {summary.companies} companies, most with no VC needed.
            </span>
          </span>
          <span className="inline-flex items-center gap-2 justify-self-start rounded-full bg-[#f4efe7] px-5 py-3 text-[14px] font-medium text-[#141414] transition-transform group-hover:translate-x-0.5 md:justify-self-end">
            Browse the credits <ArrowRight weight="bold" className="size-4" />
          </span>
        </Link>
      </Container>
    </PaperSection>
  );
}

/** Download links and a ready-to-paste citation. */
export function CiteDataset({
  name,
  path,
  jsonPath,
  csvPath,
  updatedAt,
}: {
  name: string;
  path: string;
  jsonPath: string;
  csvPath: string;
  updatedAt: string;
}) {
  const citation = `Studio1, "${name}", updated ${formatMonth(updatedAt.slice(0, 7))}, https://www.studio1hq.com${path}`;
  return (
    <div className={cn("mt-16 grid gap-5 p-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:p-8", CARD)}>
      <div className="min-w-0">
        <p className={LABEL}>Cite this dataset</p>
        <p className="mt-2 break-words font-mono text-[13px] leading-[1.6]">{citation}</p>
        <p className={cn("mt-2 text-[13px]", MUTED)}>Free to reuse under CC BY 4.0 with a link back.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <CopyButton text={citation} />
        {[
          { label: "CSV", href: csvPath },
          { label: "JSON", href: jsonPath },
        ].map((file) => (
          <a
            key={file.label}
            href={file.href}
            download
            className="inline-flex h-10 items-center gap-2 rounded-full bg-white px-4 text-[13px] font-medium ring-1 ring-inset ring-[#141414]/[0.12] hover:bg-[#f8f5ef]"
          >
            <DownloadSimple weight="bold" className="size-4" /> {file.label}
          </a>
        ))}
      </div>
    </div>
  );
}
