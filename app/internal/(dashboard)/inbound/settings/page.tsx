import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/internal/ui";
import { SettingsForm } from "@/components/internal/inbound/settings-form";
import { requireInbound } from "@/lib/internal/inbound/access";
import { agentSpend, getAgentSettings } from "@/lib/internal/inbound/data";
import { canSeeMoney } from "@/lib/internal/session";

export const metadata: Metadata = { title: "Inbound settings" };

/** What the agent and the sorter may do on their own, and its limits. Founders only. */
export default async function InboundSettingsPage() {
  const staff = await requireInbound();
  if (!canSeeMoney(staff)) redirect("/inbound");
  // Founders only (checked just above), so the spend can be read.
  const [settings, spend] = await Promise.all([
    getAgentSettings(),
    agentSpend(),
  ]);
  return (
    <>
      <PageHeader
        title="Inbound settings"
        description="What the agent does by itself, the rules it follows and its limits. Only the founders see this page."
      />
      <SettingsForm
        initial={settings}
        spend={
          spend
            ? {
                monthUsd: spend.monthUsd,
                searchCalls: spend.searchCalls,
                partial: spend.monthPartial,
              }
            : null
        }
      />
    </>
  );
}
