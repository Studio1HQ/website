import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "@/components/internal/link";
import {
  PageHeader,
  segmentClass,
  segmentedClass,
} from "@/components/internal/ui";
import {
  ProspectSettingsForm,
  SearchSettingsForm,
  SettingsForm,
} from "@/components/internal/inbound/settings-form";
import { requireInbound } from "@/lib/internal/inbound/access";
import { agentSpend, getAgentSettings } from "@/lib/internal/inbound/data";
import { watchedCount } from "@/lib/internal/gtm/prospects";
import { one } from "@/lib/internal/community/stats";
import { canSeeMoney } from "@/lib/internal/session";

export const metadata: Metadata = { title: "Inbound settings" };

const PATH = "/inbound/settings";

/** The page's three parts, one tab each, so each fits one screen. */
const TABS = [
  { key: "agent", label: "The agent" },
  { key: "prospects", label: "Prospects" },
  { key: "search", label: "Search" },
] as const;
type Tab = (typeof TABS)[number]["key"];

/**
 * What the agent and the sorter may do on their own and its limits; how it
 * watches Outreach prospects and what a good fit is; and what the founders
 * change about the search router. Founders only.
 */
export default async function InboundSettingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [staff, params] = await Promise.all([requireInbound(), searchParams]);
  if (!canSeeMoney(staff)) redirect("/inbound");
  const tab: Tab =
    TABS.find((item) => item.key === one(params.tab))?.key ?? "agent";
  // Founders only (checked just above), so the spend can be read.
  const [settings, spend, watched] = await Promise.all([
    getAgentSettings(),
    tab === "prospects" ? Promise.resolve(null) : agentSpend(),
    tab === "prospects" ? watchedCount() : Promise.resolve(null),
  ]);
  const monthSpend = spend
    ? {
        monthUsd: spend.monthUsd,
        searchCalls: spend.searchCalls,
        partial: spend.monthPartial,
      }
    : null;
  return (
    <>
      {/* The tabs sit in the header, not on a row of their own, so each
          tab's page still fits one screen. */}
      <PageHeader
        title="Inbound settings"
        description="What the agent does by itself, its limits, prospects and search. Founders only."
        actions={
          <nav aria-label="Settings" className={segmentedClass}>
            {TABS.map((item) => (
              <Link
                key={item.key}
                href={item.key === "agent" ? PATH : `${PATH}?tab=${item.key}`}
                aria-current={item.key === tab ? "page" : undefined}
                className={segmentClass(item.key === tab)}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        }
      />
      {tab === "prospects" ? (
        <ProspectSettingsForm
          initial={{ watch: settings.watch, fit_profile: settings.fit_profile }}
          watched={watched}
        />
      ) : tab === "search" ? (
        <SearchSettingsForm initial={settings.search} spend={monthSpend} />
      ) : (
        <SettingsForm initial={settings} spend={monthSpend} />
      )}
    </>
  );
}
