import type { Metadata } from "next";
import Link from "next/link";
import { CaretLeft } from "@/components/internal/icons";
import { IdCardView } from "@/components/internal/team/id-card-view";
import { PageHeader } from "@/components/internal/ui";
import { requireMember, staffName } from "@/lib/internal/session";
import { COMPANY } from "@/lib/internal/team/company";
import { isStaffEmail } from "@/lib/internal/roles";
import { PERSON_KINDS, photoUrl } from "@/lib/internal/team/shared";

export const metadata: Metadata = { title: "ID card" };

const monthYear = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
const fullDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/**
 * Everyone who works in the dashboard gets a Studio1 ID card of their own:
 * employees and interns from their team-list row, and anyone not on the list
 * yet (a writer, someone just approved) from their sign-in.
 */
export default async function IdCardPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [staff, params] = await Promise.all([requireMember(), searchParams]);
  const person = staff.person;

  const name = staffName(staff);
  const joined = person?.joined_on ? new Date(`${person.joined_on}T00:00:00Z`) : null;
  const kind = person ? PERSON_KINDS[person.kind] : isStaffEmail(staff.email) ? "Team member" : "Writer";
  const role = person?.designation || kind;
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
        download={params.download === "1"}
        card={{
          org: "Studio1",
          // Top right, in small capitals: what they are at Studio1.
          year: kind,
          name,
          role,
          member: person?.employee_code || "—",
          // The corner code opens the company's site.
          qr: `https://${COMPANY.website}`,
          // Their uploaded photo, printed as a dot portrait.
          photo: photoUrl(person),
          access: joined ? `Since ${monthYear.format(joined)}` : COMPANY.website,
        }}
        fields={[
          { label: "Name", value: name },
          { label: "Employee ID", value: person?.employee_code || "Not set yet" },
          { label: "Designation", value: person?.designation || "Not set yet" },
          { label: "Type", value: kind },
          { label: "Joined", value: joined ? fullDate.format(joined) : "Not set yet" },
          { label: "Company", value: COMPANY.legalName },
        ]}
      />
    </>
  );
}
