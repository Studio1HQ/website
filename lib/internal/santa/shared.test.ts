import { describe, expect, it } from "vitest";
import { canJoinSanta, cleanEntry, cleanGift, santaPhase, santaSeason, santaView, shopName, type SantaGift } from "@/lib/internal/santa/shared";

const person = (name: string, over: object = {}) => ({
  email: `${name}@studio1hq.com`,
  name: name.toUpperCase(),
  active: true,
  ...over,
});
const HOME = { name: "A", phone: "98765 43210", address: "1 Test Street", city: "Kolkata", state: "West Bengal", pin: "700001" };
const gift = (name: string, to: string | null): SantaGift => ({
  email: `${name}@studio1hq.com`,
  gift: `gift from ${name}`,
  price: 300,
  link: "",
  note: "",
  wishes: [{ item: `wish of ${name}`, price: 300, link: "https://amazon.in/x" }],
  address: { ...HOME, address: `home of ${name}` },
  gives_to: to && `${to}@studio1hq.com`,
});

describe("cleanGift", () => {
  it("takes ₹100 to ₹500 in whole rupees", () => {
    const price = (value: unknown) => cleanGift({ gift: "Mug", price: value }).ok;
    expect([100, "₹500", "250"].map(price)).toEqual([true, true, true]);
    expect([99, 501, "250.50", "", "free", null].map(price)).toEqual(Array(6).fill(false));
  });

  it("needs a name and only takes web links", () => {
    expect(cleanGift({ gift: " ", price: 200 }).ok).toBe(false);
    expect(cleanGift({ gift: "Mug", price: 200, link: "javascript:alert(1)" }).ok).toBe(false);
    expect(cleanGift({ gift: "Mug", price: 200, link: "https://example.com/mug" }).ok).toBe(true);
  });
});

describe("cleanEntry", () => {
  const wish = { item: "Mug", price: "450", link: "https://www.amazon.in/dp/x" };
  const entry = (over: object) => cleanEntry({ wishes: [wish], address: HOME, note: "", ...over });

  it("takes wishes with a price and a link, and an address", () => {
    const result = entry({});
    expect(result.ok && result.value.wishes).toEqual([{ ...wish, price: 450 }]);
    expect(result.ok && result.value.address).toEqual(HOME);
  });

  it("refuses a wish over the limit or without a link, and no wishes at all", () => {
    expect(entry({ wishes: [{ ...wish, price: 501 }] }).ok).toBe(false);
    expect(entry({ wishes: [{ ...wish, link: "" }] }).ok).toBe(false);
    expect(entry({ wishes: [] }).ok).toBe(false);
  });

  it("drops what the database can't store: a NUL, and half an emoji cut off at the limit", () => {
    const result = entry({
      wishes: [{ ...wish, item: "x".repeat(119) + "🎁" }],
      address: { ...HOME, city: "Kol\u0000kata" },
      note: "no\u0000 nuts 🎁",
    });
    expect(result.ok && result.value.wishes[0].item).toBe("x".repeat(119));
    expect(result.ok && result.value.address?.city).toBe("Kolkata");
    expect(result.ok && result.value.note).toBe("no nuts 🎁");
    const picked = cleanGift({ gift: "🎁".repeat(60) + "!", price: 200 });
    expect(picked.ok && picked.value.gift).toBe("🎁".repeat(60));
  });

  it("needs a full address, a mobile number and a PIN code", () => {
    for (const over of [{ address: "" }, { city: " " }, { phone: "12345" }, { pin: "7000" }])
      expect(entry({ address: { ...HOME, ...over } }).ok).toBe(false);
    expect(entry({ address: { ...HOME, phone: "+91 98765-43210", pin: "700 001" } }).ok).toBe(true);
  });
});

it("names the shop", () => {
  expect(["https://www.amazon.in/dp/x", "https://amzn.in/d/x", "https://dl.flipkart.com/s/x", "https://www.etsy.com/x", "https://notamazon.in/x"].map(shopName)).toEqual(
    ["Amazon", "Amazon", "Flipkart", "etsy.com", "notamazon.in"],
  );
});

describe("canJoinSanta", () => {
  it("is for everyone active at Studio1", () => {
    expect(canJoinSanta(person("a"))).toBe(true);
    expect(canJoinSanta(person("a", { active: false }))).toBe(false);
    expect(canJoinSanta(person("a", { email: "a@gmail.com" }))).toBe(false);
    expect(canJoinSanta(null)).toBe(false);
  });
});

describe("santaView", () => {
  const people = ["a", "b", "c", "d"].map((name) => person(name));
  const gifts = [gift("a", "b"), gift("b", "c"), gift("c", "a")];
  const me = "a@studio1hq.com";

  it("shows only who's in before the draw", () => {
    const view = santaView({ year: 2026, stage: "open" }, gifts, people, me);
    expect(view.recipient).toBeNull();
    expect(JSON.stringify(view)).not.toMatch(/(home|wish) of [bcd]/);
    expect(view.joined).toHaveLength(3);
    expect(view.waiting.map((item) => item.name)).toEqual(["D"]);
  });

  it("shows my recipient after it, and nothing of anyone else's", () => {
    const view = santaView({ year: 2026, stage: "drawn" }, gifts, people, me);
    expect(view.recipient).toMatchObject({ name: "B", address: { address: "home of b" } });
    expect(view.recipient?.wishes[0].item).toBe("wish of b");
    expect(view.gift?.gift).toBe("gift from a");
    expect(view.picked).toBe(3);
    expect(view.pairs).toEqual([]);
    const sent = JSON.stringify(view);
    for (const secret of ["gift from b", "gift from c", "wish of c", "home of c"]) expect(sent).not.toContain(secret);
  });

  it("shows every pair once revealed", () => {
    const view = santaView({ year: 2026, stage: "revealed" }, gifts, people, me);
    expect(view.pairs.map((pair) => `${pair.from}>${pair.to}`)).toEqual(["A>B", "B>C", "C>A"]);
  });
});

it("is open from 24 December to 2 January", () => {
  const days = ["2026-12-23", "2026-12-24", "2027-01-02", "2027-01-03"];
  expect(days.map((day) => santaPhase(2026, day))).toEqual(["before", "open", "open", "after"]);
  expect(days.map(santaSeason)).toEqual([false, true, true, false]);
});
