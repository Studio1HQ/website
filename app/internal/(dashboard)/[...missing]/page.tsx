import { notFound } from "next/navigation";
import { requireMember } from "@/lib/internal/session";

/**
 * Any dashboard address with no page of its own. Signed-out people go to
 * the sign-in page first, like everywhere else; then it's the dashboard's
 * own "not here" page instead of the public site's.
 */
export default async function MissingPage() {
  await requireMember();
  notFound();
}
