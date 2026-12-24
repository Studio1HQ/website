import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { MusicButton } from "@/components/internal/santa/music-button";
import { SecretSanta } from "@/components/internal/santa/secret-santa";
import { Notice, PageHeader } from "@/components/internal/ui";
import { currentRound, listGifts } from "@/lib/internal/santa/data";
import { canJoinSanta, santaPhase, santaView } from "@/lib/internal/santa/shared";
import { canSeeMoney, homeFor, requireMember } from "@/lib/internal/session";
import { listActivePeople } from "@/lib/internal/team/people";
import { istNow } from "@/lib/internal/team/shared";

export const metadata: Metadata = { title: "Secret Santa" };

/**
 * Secret Santa, for the team: join with a wishlist, and after the draw see
 * who you got and pick their gift. Only santaView's answer reaches the browser, so nobody can find
 * the other pairs, the founders included.
 */
export default async function SecretSantaPage() {
  const staff = await requireMember();
  const founder = canSeeMoney(staff);
  if (!canJoinSanta(staff.person) && !founder) redirect(homeFor(staff));
  const [current, people] = await Promise.all([currentRound(), listActivePeople()]);
  const gifts = current.ok ? await listGifts(current.round.year) : current;
  const problem = !current.ok ? current.message : !gifts.ok ? gifts.message : !people.ok ? people.message : null;
  const phase = current.ok ? santaPhase(current.round.year, istNow().date) : "open";
  return (
    <>
      <PageHeader title="Secret Santa" actions={<MusicButton />} />
      {current.ok && gifts.ok && people.ok ? (
        <SecretSanta
          view={santaView(current.round, gifts.gifts, people.people, staff.email)}
          phase={phase}
          canJoin={canJoinSanta(staff.person)}
          founder={founder}
        />
      ) : (
        <Notice tone="warning">{problem}</Notice>
      )}
    </>
  );
}
