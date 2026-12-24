/**
 * Secret Santa: pure rules and types, safe for client components; data.ts
 * reads and writes. For everyone on the team list, interns included; not
 * outside writers.
 */

import { isStaffEmail } from "@/lib/internal/roles";
import { displayName, parseAmount, shortText, type TeamPerson } from "@/lib/internal/team/shared";

export const SANTA_MIGRATION_HINT =
  "Secret Santa needs supabase/migrations/20261224120000_secret_santa.sql, 20261224150000_secret_santa_draw_first.sql and 20261224170000_secret_santa_wishes_address.sql run in Supabase first.";

export const MIN_PRICE = 100;
export const MAX_PRICE = 500;
export const MAX_WISHES = 3;
/**
 * With three, the person you give to can't be your Santa, so it has to be the
 * third: everyone could work theirs out. Four is the fewest that keeps it
 * secret. The draw in SQL checks this too (20261224190000_secret_santa_min_four.sql).
 */
export const MIN_PEOPLE = 4;

export type SantaStage = "open" | "drawn" | "revealed";
export type SantaRound = { year: number; stage: SantaStage };

export type GiftInput = { gift: string; price: number; link: string };
export type Wish = { item: string; price: number; link: string };
export type Address = { name: string; phone: string; address: string; city: string; state: string; pin: string };
/** What someone joins with. The address is deleted at the reveal. */
export type SantaEntry = { wishes: Wish[]; address: Address | null; note: string };
/** One person's row: what they joined with, and after the draw who they give to and what. */
export type SantaGift = SantaEntry & {
  email: string;
  gift: string | null;
  price: number | null;
  link: string;
  gives_to: string | null;
};

type Person = Pick<TeamPerson, "email" | "active" | "name">;

/** Who can take part: everyone active at Studio1, interns included. */
export function canJoinSanta(person: Pick<Person, "email" | "active"> | null) {
  return person !== null && person.active && isStaffEmail(person.email);
}

/** When a round is open: 24 December to 2 January, both included (India time). */
export function santaPhase(year: number, today: string): "before" | "open" | "after" {
  if (today < `${year}-12-24`) return "before";
  return today <= `${year + 1}-01-02` ? "open" : "after";
}

/** The sidebar shows it while a round is open. */
export function santaSeason(today: string) {
  const year = Number(today.slice(0, 4));
  return santaPhase(year, today) === "open" || santaPhase(year - 1, today) === "open";
}

type Checked<T> = { ok: true; value: T } | { ok: false; message: string };

const fields = (value: unknown) => (value && typeof value === "object" ? (value as Record<string, unknown>) : {});

/**
 * Drops what Postgres refuses to store: a NUL, and half an emoji (cutting
 * text to length can split one). With the `u` flag the class only matches a
 * surrogate that has lost its pair.
 */
const storable = (text: string) => text.split("\u0000").join("").replace(/[\uD800-\uDFFF]/gu, "").trim();
/** One line of at most `max` characters. */
const line = (value: unknown, max: number) => storable(shortText(value, max));
/** Several lines (an address, a note) of at most `max` characters. */
const lines = (value: unknown, max: number) =>
  typeof value === "string" ? storable(value.replace(/\r\n/g, "\n").trim().slice(0, max)) : "";

function cleanPrice(value: unknown): Checked<number> {
  const price = parseAmount(value);
  return price !== null && Number.isInteger(price) && price >= MIN_PRICE && price <= MAX_PRICE
    ? { ok: true, value: price }
    : { ok: false, message: `The price should be ₹${MIN_PRICE} to ₹${MAX_PRICE}, in whole rupees.` };
}

/** A link to buy something, on any shop; "" when left empty. */
function cleanLink(value: unknown): Checked<string> {
  const link = typeof value === "string" ? storable(value) : "";
  if (!link) return { ok: true, value: "" };
  if (link.length > 2000) return { ok: false, message: "That link is too long. Use the shop's Share link." };
  const url = URL.canParse(link) ? new URL(link) : null;
  return url && /^https?:$/.test(url.protocol)
    ? { ok: true, value: link }
    : { ok: false, message: "The link should start with https://" };
}

/** "Amazon", "Flipkart", or the shop's address. */
export function shopName(link: string) {
  const host = URL.canParse(link) ? new URL(link).hostname.replace(/^www\./, "") : "";
  if (/(^|\.)(amazon\.(in|com|co\.uk)|amzn\.(in|to|eu))$/.test(host)) return "Amazon";
  if (/(^|\.)(flipkart\.com|fkrt\.(it|cc|co))$/.test(host)) return "Flipkart";
  return host || "Link";
}

/** Checks what someone joins with: one to three wishes, and where to send the gift. */
export function cleanEntry(value: unknown): Checked<SantaEntry> {
  const input = fields(value);
  const wishes: Wish[] = [];
  for (const raw of Array.isArray(input.wishes) ? input.wishes.slice(0, MAX_WISHES) : []) {
    const wish = fields(raw);
    const item = line(wish.item, 120);
    const price = cleanPrice(wish.price);
    const link = cleanLink(wish.link);
    if (!item) return { ok: false, message: "Say what each wish is." };
    if (!price.ok) return price;
    if (!link.ok) return link;
    if (!link.value) return { ok: false, message: `Add a link to buy "${item}".` };
    wishes.push({ item, price: price.value, link: link.value });
  }
  if (!wishes.length) return { ok: false, message: "Add at least one thing you'd like." };

  const from = fields(input.address);
  const address: Address = {
    name: line(from.name, 80),
    phone: line(from.phone, 20),
    address: lines(from.address, 300),
    city: line(from.city, 60),
    state: line(from.state, 60),
    pin: line(from.pin, 10).replace(/\s/g, ""),
  };
  if (!address.name || !address.address || !address.city || !address.state)
    return { ok: false, message: "Fill in the whole delivery address." };
  if (!/^(\+?91|0)?[6-9]\d{9}$/.test(address.phone.replace(/[\s-]/g, "")))
    return { ok: false, message: "Enter a 10-digit mobile number for the courier." };
  if (!/^[1-9]\d{5}$/.test(address.pin)) return { ok: false, message: "The PIN code should be 6 digits." };

  const note = lines(input.note, 500);
  return { ok: true, value: { wishes, address, note } };
}

/** Checks the gift someone picked for the person they got. */
export function cleanGift(value: unknown): Checked<GiftInput> {
  const input = fields(value);
  const gift = line(input.gift, 120);
  if (!gift) return { ok: false, message: "Say what the gift is." };
  const price = cleanPrice(input.price);
  if (!price.ok) return price;
  const link = cleanLink(input.link);
  if (!link.ok) return link;
  return { ok: true, value: { gift, price: price.value, link: link.value } };
}

export type SantaView = {
  year: number;
  stage: SantaStage;
  /** My name, to start the address with. */
  name: string;
  /** My wishlist and address, or null if I haven't joined. */
  mine: SantaEntry | null;
  /** The gift I picked for them, or null until I have. */
  gift: GiftInput | null;
  /** Who I give to, with their wishlist and address. Only after the draw. */
  recipient: ({ email: string; name: string } & SantaEntry) | null;
  joined: { email: string; name: string }[];
  /** How many have picked their gift; a count, so it gives nobody away. */
  picked: number;
  /** People on the team who haven't joined. */
  waiting: { email: string; name: string }[];
  /** Every gift, only once revealed. */
  pairs: { from: string; to: string; gift: string | null; price: number | null }[];
};

/**
 * What one person may see. This is all the page sends to the browser, so
 * other people's gifts and pairs stay on the server until the reveal, for
 * the founders too.
 */
export function santaView(
  round: SantaRound,
  gifts: readonly SantaGift[],
  people: readonly Person[],
  me: string,
): SantaView {
  const names = new Map(people.map((person) => [person.email, displayName(person)]));
  const named = (email: string) => ({ email, name: names.get(email) ?? displayName({ email }) });
  const own = gifts.find((item) => item.email === me);
  const target = round.stage === "open" ? null : (own?.gives_to ?? null);
  const theirs = target ? gifts.find((item) => item.email === target) : undefined;
  const entry = (item: SantaGift): SantaEntry => ({ wishes: item.wishes, address: item.address, note: item.note });
  // Before the draw: who'd be in it now. After: who was.
  const eligible = people.filter(canJoinSanta).map((person) => person.email);
  const joined = gifts
    .filter((item) => (round.stage === "open" ? eligible.includes(item.email) : item.gives_to !== null))
    .map((item) => item.email);
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);
  return {
    year: round.year,
    stage: round.stage,
    name: named(me).name,
    mine: own ? entry(own) : null,
    gift: own?.gift && own.price !== null ? { gift: own.gift, price: own.price, link: own.link } : null,
    recipient: theirs ? { ...named(theirs.email), ...entry(theirs) } : null,
    joined: joined.map(named).sort(byName),
    picked: gifts.filter((item) => item.gives_to !== null && item.gift).length,
    waiting: eligible
      .filter((email) => !joined.includes(email))
      .map(named)
      .sort(byName),
    pairs:
      round.stage === "revealed"
        ? gifts
            .flatMap((item) =>
              item.gives_to
                ? [{ from: named(item.email).name, to: named(item.gives_to).name, gift: item.gift, price: item.price }]
                : [],
            )
            .sort((a, b) => a.from.localeCompare(b.from))
        : [],
  };
}
