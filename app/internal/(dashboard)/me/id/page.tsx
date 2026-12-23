import type { Metadata } from "next";
import Link from "@/components/internal/link";
import { CaretLeft } from "@/components/internal/icons";
import { IdCardView } from "@/components/internal/team/id-card-view";
import { PageHeader } from "@/components/internal/ui";
import { requireMember } from "@/lib/internal/session";
import { idCardFor } from "@/lib/internal/team/id-card";

export const metadata: Metadata = { title: "ID card" };

/** Your own Studio1 ID card, full size (it's also on Your profile). */
export default async function IdCardPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [staff, params] = await Promise.all([requireMember(), searchParams]);
  const { card, fields } = idCardFor(staff);
  return (
    <>
      <PageHeader
        eyebrow={
          <Link href="/me" className="inline-flex items-center gap-1">
            <CaretLeft size={12} /> My day
          </Link>
        }
        title="ID card"
        description="Your Studio1 ID. Grab it, swing it, show it off."
      />
      <IdCardView download={params.download === "1"} card={card} fields={fields} />
    </>
  );
}
