import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CaretLeft } from "@/components/internal/icons";
import { IdCardView } from "@/components/internal/team/id-card-view";
import { PageHeader } from "@/components/internal/ui";
import { requireMember } from "@/lib/internal/session";
import { COMPANY } from "@/lib/internal/team/company";
import { PERSON_KINDS, displayName, istNow } from "@/lib/internal/team/shared";

export const metadata: Metadata = { title: "ID card" };

const monthYear = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
const fullDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** Everyone on the team list gets a Studio1 ID card: their own, from their roster row. */
export default async function IdCardPage() {
  const staff = await requireMember();
  const person = staff.person;
  if (!person) redirect("/me");

  const name = displayName(person);
  const joined = person.joined_on ? new Date(`${person.joined_on}T00:00:00Z`) : null;
  const kind = PERSON_KINDS[person.kind];
  const role = person.designation || kind;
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
      <IdCardView
        card={{
          org: "Studio1",
          year: joined ? String(joined.getUTCFullYear()) : istNow().date.slice(0, 4),
          name,
          role,
          member: person.employee_code || "—",
          access: joined ? `Since ${monthYear.format(joined)}` : kind,
        }}
        fields={[
          { label: "Name", value: name },
          { label: "Employee ID", value: person.employee_code || "Not set yet" },
          { label: "Designation", value: person.designation || "Not set yet" },
          { label: "Type", value: kind },
          { label: "Joined", value: joined ? fullDate.format(joined) : "Not set yet" },
          { label: "Company", value: COMPANY.legalName },
        ]}
      />
    </>
  );
}
