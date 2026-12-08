import { isStaffEmail } from "@/lib/internal/roles";
import { staffName, type Staff } from "@/lib/internal/session";
import { COMPANY } from "@/lib/internal/team/company";
import { idCardLink } from "@/lib/internal/team/id-verify";
import { PERSON_KINDS, photoUrl } from "@/lib/internal/team/shared";
import { teamPortrait } from "@/lib/internal/team/team-portrait";

const monthYear = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
const fullDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/**
 * What goes on someone's Studio1 ID card, and the same details as a list.
 * Everyone who works in the dashboard gets one: employees and interns from
 * their team-list row, and anyone not on the list yet (a writer, someone
 * just approved) from their sign-in.
 */
export function idCardFor(staff: Pick<Staff, "email" | "name" | "person">) {
  const person = staff.person;
  const name = staffName(staff);
  const joined = person?.joined_on ? new Date(`${person.joined_on}T00:00:00Z`) : null;
  // The card is issued by Studio1, so it carries the dot portrait made for
  // the team page; only someone without one gets their uploaded photo.
  const portrait = teamPortrait(name);
  const kind = person ? PERSON_KINDS[person.kind] : isStaffEmail(staff.email) ? "Team member" : "Writer";
  return {
    card: {
      org: "Studio1",
      // Top right, in small capitals: what they are at Studio1.
      year: kind,
      name,
      role: person?.designation || kind,
      member: person?.employee_code || "—",
      access: joined ? `Since ${monthYear.format(joined)}` : COMPANY.website,
      // The corner code opens their page on the site, which says the card is
      // real and whose it is (the company's site until they have an ID).
      qr: idCardLink(person?.employee_code),
      photo: portrait ?? photoUrl(person),
      // The team portrait is a dot print already and goes on as it is.
      printed: Boolean(portrait),
    },
    fields: [
      { label: "Name", value: name },
      { label: "Employee ID", value: person?.employee_code || "Not set yet" },
      { label: "Designation", value: person?.designation || "Not set yet" },
      { label: "Type", value: kind },
      { label: "Joined", value: joined ? fullDate.format(joined) : "Not set yet" },
      { label: "Company", value: COMPANY.legalName },
    ],
  };
}
