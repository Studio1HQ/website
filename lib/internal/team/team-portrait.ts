import { TEAM } from "@/data/team";

/** A name as letters and single spaces, lower case, so small differences match. */
const plain = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

const PORTRAITS = TEAM.flatMap((tier) => tier.members)
  .filter((member) => member.name && member.portrait && !member.open)
  .map((member) => ({
    words: plain(member.name as string),
    portrait: member.portrait as string,
  }));

/**
 * The dot portrait Studio1 made of someone for the team page, by their name.
 * The ID card is issued by the company, so it carries this picture, not one
 * they uploaded. The full name has to match, or one has to be the other with
 * a middle or last name left off ("Shivam" for "Shivam Katare"); when that
 * fits more than one person, no one is picked.
 */
export function teamPortrait(name: string | null | undefined) {
  const words = plain(name ?? "");
  if (!words.length) return null;
  const exact = PORTRAITS.find(
    (entry) => entry.words.join(" ") === words.join(" "),
  );
  if (exact) return exact.portrait;
  const close = PORTRAITS.filter((entry) => {
    const [short, long] =
      words.length <= entry.words.length
        ? [words, entry.words]
        : [entry.words, words];
    return short[0] === long[0] && short.every((word) => long.includes(word));
  });
  return close.length === 1 ? close[0].portrait : null;
}
