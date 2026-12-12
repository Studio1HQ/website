import "server-only";
import { redirect } from "next/navigation";
import {
  canSeeMoney,
  homeFor,
  requireMember,
  type Staff,
} from "@/lib/internal/session";

/**
 * Who uses Mail (lists and campaigns): the founders and community managers
 * import lists and send; community viewers can look but not send. Templates
 * keep their own rule (whoever emails from a pipeline).
 */
export type MailAccess = "send" | "read";

export function mailAccess(
  staff: Pick<Staff, "email" | "status" | "community">,
): MailAccess | null {
  if (canSeeMoney(staff) || staff.community === "manager") return "send";
  if (staff.community === "viewer") return "read";
  return null;
}

/** Mail pages and actions: "read" to open them, "send" to change lists or send. */
export async function requireMail(
  need: MailAccess = "read",
): Promise<Staff & { mail: MailAccess }> {
  const staff = await requireMember();
  const access = mailAccess(staff);
  if (!access) redirect(homeFor(staff));
  if (need === "send" && access !== "send") redirect("/mail?denied=1");
  return { ...staff, mail: access };
}
