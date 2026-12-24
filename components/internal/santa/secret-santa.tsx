"use client";

import { useState, type InputHTMLAttributes } from "react";
import {
  drawSanta as drawAction,
  joinSanta as joinAction,
  leaveSanta as leaveAction,
  revealSanta as revealAction,
  saveSantaEntry as saveEntryAction,
  saveSantaGift as saveGiftAction,
} from "@/app/internal/(dashboard)/secret-santa/actions";
import { GiftWrap } from "@/components/internal/santa/gift-wrap";
import { SantaBanner } from "@/components/internal/santa/banner";
import { X } from "@/components/internal/icons";
import { guarded } from "@/components/internal/guarded";
import { Label, TeamDialog, useTeamAction } from "@/components/internal/team/kit";
import { TeamAvatar } from "@/components/internal/team-photos";
import { Card, CardTitle, ExternalLink, buttonClass, iconButtonClass, inputClass, textareaClass } from "@/components/internal/ui";
import {
  MAX_PRICE,
  MAX_WISHES,
  MIN_PEOPLE,
  MIN_PRICE,
  shopName,
  type Address,
  type SantaView,
} from "@/lib/internal/santa/shared";
import { formatMoney } from "@/lib/internal/team/shared";
import { cn } from "@/lib/utils";

const draw = guarded(drawAction);
const join = guarded(joinAction);
const leave = guarded(leaveAction);
const reveal = guarded(revealAction);
const saveGift = guarded(saveGiftAction);
const saveEntry = guarded(saveEntryAction);

type Phase = "before" | "open" | "after";

/** The banner, then joining (or who I got and their gift) with who's in beside it. */
export function SecretSanta({
  view,
  phase,
  canJoin,
  founder,
}: {
  view: SantaView;
  phase: Phase;
  canJoin: boolean;
  founder: boolean;
}) {
  const [title, text] = bannerText(view, phase);
  const revealed = view.stage === "revealed";
  return (
    <div className="space-y-4">
      <SantaBanner title={title}>{text}</SantaBanner>
      {phase === "before" ? null : (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0 space-y-4">
            {view.stage !== "open" ? (
              <Drawn view={view} canEdit={phase === "open"} />
            ) : canJoin && phase === "open" ? (
              <EntryForm key={view.mine ? "in" : "out"} view={view} />
            ) : null}
            {revealed ? <Pairs view={view} /> : null}
          </div>
          <People view={view} founder={founder && (phase === "open" || view.stage === "drawn")} />
        </div>
      )}
    </div>
  );
}

/** What the banner says at each step. */
function bannerText(view: SantaView, phase: Phase): [string, string] {
  if (phase === "before") return ["Santa's on his way", "Secret Santa opens on 24 December and runs until 2 January."];
  if (view.stage === "revealed") return ["The secret's out", "See who gave what. Thank your Santa!"];
  if (phase === "after") return ["That's a wrap", "Secret Santa closed on 2 January."];
  if (view.stage === "drawn")
    return ["Names are drawn", "Send the person you got a gift by 2 January, and don't tell anyone it's you."];
  if (view.mine) return ["You're on the list", "You'll get a notification when names are drawn."];
  return [
    "Ho ho ho, join in",
    `Add your wishlist and address. When names are drawn, you'll get someone to send a gift of ₹${MIN_PRICE} to ₹${MAX_PRICE}.`,
  ];
}

const NO_WISH = { item: "", price: "", link: "" };

/** My wishlist and address: joins me before the draw, and can still change until the reveal. */
function EntryForm({ view, onSaved }: { view: SantaView; onSaved?: () => void }) {
  const { pending, run } = useTeamAction();
  const { mine } = view;
  const open = view.stage === "open";
  const [wishes, setWishes] = useState(
    mine?.wishes.length ? mine.wishes.map((wish) => ({ ...wish, price: String(wish.price) })) : [NO_WISH],
  );
  const [address, setAddress] = useState<Address>(
    mine?.address ?? { name: view.name, phone: "", address: "", city: "", state: "", pin: "" },
  );
  const [note, setNote] = useState(mine?.note ?? "");
  const setWish = (at: number, key: keyof typeof NO_WISH, value: string) =>
    setWishes((now) => now.map((wish, index) => (index === at ? { ...wish, [key]: value } : wish)));
  const addressInput = (key: keyof Address, label: string, props: InputHTMLAttributes<HTMLInputElement> = {}) => (
    <Label label={label}>
      <input
        className={inputClass()}
        value={address[key]}
        onChange={(event) => setAddress((now) => ({ ...now, [key]: event.target.value }))}
        required
        {...props}
      />
    </Label>
  );
  return (
    <Card>
      <CardTitle>{mine ? "Your wishlist" : "Join in"}</CardTitle>
      <form
        className="space-y-6 px-5 pb-5 pt-2"
        onSubmit={(event) => {
          event.preventDefault();
          const entry = { wishes, address, note };
          run(() => (open ? join(entry) : saveEntry(entry)), onSaved);
        }}
      >
        <fieldset className="space-y-3">
          <legend className="mb-2 text-[13px] font-medium">
            What you&apos;d like
            <span className="font-normal text-[var(--i-muted)]"> · up to {MAX_WISHES}, your Santa picks one</span>
          </legend>
          {wishes.map((wish, index) => (
            <div key={index} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_96px_minmax(0,1.2fr)_32px]">
              <input
                className={inputClass()}
                aria-label={`Wish ${index + 1}`}
                placeholder="Item"
                value={wish.item}
                onChange={(event) => setWish(index, "item", event.target.value)}
                maxLength={120}
                required
              />
              <input
                className={inputClass()}
                aria-label={`Wish ${index + 1} price in rupees`}
                placeholder={`₹${MIN_PRICE}–${MAX_PRICE}`}
                type="number"
                inputMode="numeric"
                min={MIN_PRICE}
                max={MAX_PRICE}
                step={1}
                value={wish.price}
                onChange={(event) => setWish(index, "price", event.target.value)}
                required
              />
              <input
                className={inputClass()}
                aria-label={`Wish ${index + 1} link to buy`}
                placeholder="Amazon, Flipkart or other link"
                type="url"
                value={wish.link}
                onChange={(event) => setWish(index, "link", event.target.value)}
                maxLength={2000}
                required
              />
              {wishes.length > 1 ? (
                <button
                  type="button"
                  aria-label={`Remove wish ${index + 1}`}
                  className={cn(iconButtonClass(), "self-center")}
                  onClick={() => setWishes((now) => now.filter((_, at) => at !== index))}
                >
                  <X size={14} />
                </button>
              ) : null}
            </div>
          ))}
          {wishes.length < MAX_WISHES ? (
            <button
              type="button"
              className={buttonClass("secondary", "sm")}
              onClick={() => setWishes((now) => [...now, NO_WISH])}
            >
              Add another
            </button>
          ) : null}
        </fieldset>
        <fieldset className="space-y-3">
          <legend className="mb-2 text-[13px] font-medium">
            Where to send it
            <span className="font-normal text-[var(--i-muted)]"> · only your Santa sees this, deleted at the reveal</span>
          </legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {addressInput("name", "Full name", { maxLength: 80, autoComplete: "name" })}
            {addressInput("phone", "Mobile number", { type: "tel", maxLength: 20, autoComplete: "tel" })}
          </div>
          <Label label="Address">
            <textarea
              className={textareaClass}
              rows={2}
              value={address.address}
              onChange={(event) => setAddress((now) => ({ ...now, address: event.target.value }))}
              maxLength={300}
              placeholder="Flat, building, street, landmark"
              autoComplete="street-address"
              required
            />
          </Label>
          <div className="grid gap-3 sm:grid-cols-3">
            {addressInput("city", "City", { maxLength: 60, autoComplete: "address-level2" })}
            {addressInput("state", "State", { maxLength: 60, autoComplete: "address-level1" })}
            {addressInput("pin", "PIN code", { inputMode: "numeric", maxLength: 7, autoComplete: "postal-code" })}
          </div>
        </fieldset>
        <Label label="Anything else" hint="optional">
          <input
            className={inputClass()}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={500}
            placeholder="Size M, no nuts"
          />
        </Label>
        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" disabled={pending} className={buttonClass("primary")}>
            {mine ? "Save" : "Join"}
          </button>
          {mine && open ? (
            <button type="button" disabled={pending} className={buttonClass("ghost")} onClick={() => run(leave)}>
              Leave
            </button>
          ) : null}
        </div>
      </form>
    </Card>
  );
}

/**
 * After the draw: who I got, what they'd like, where to send it and the gift
 * I pick. Once the round has closed (3 January on) nothing saves any more, so
 * without `canEdit` it only shows.
 */
function Drawn({ view, canEdit }: { view: SantaView; canEdit: boolean }) {
  const { recipient, gift } = view;
  const [editing, setEditing] = useState(false);
  if (!recipient)
    return (
      <Card className="px-5 py-4 text-[13.5px] text-[var(--i-muted)]">
        Names are drawn, and you&apos;re not in this year&apos;s draw.
      </Card>
    );
  const drawn = view.stage === "drawn";
  const card = (
    <>
      <Card>
        <CardTitle>You got</CardTitle>
        <div className="space-y-4 px-5 pb-5 pt-2">
          <div className="flex items-center gap-3">
            <TeamAvatar name={recipient.name} email={recipient.email} size={48} />
            <div className="min-w-0">
              <p className="truncate text-[18px] font-medium">{recipient.name}</p>
              {drawn ? <p className="text-[12.5px] text-[var(--i-muted)]">Keep it a secret</p> : null}
            </div>
          </div>
          {drawn ? (
            <GiftPicker recipient={recipient} gift={gift} locked={!canEdit} />
          ) : gift ? (
            <div className="text-[13.5px]">
              <p>
                {gift.gift} · {formatMoney(gift.price)}
              </p>
              {gift.link ? <ExternalLink href={gift.link}>{shopName(gift.link)}</ExternalLink> : null}
            </div>
          ) : null}
        </div>
      </Card>
      {drawn && canEdit ? (
        editing ? (
          <EntryForm view={view} onSaved={() => setEditing(false)} />
        ) : (
          <button type="button" className={buttonClass("secondary", "sm")} onClick={() => setEditing(true)}>
            Change your wishlist or address
          </button>
        )
      ) : null}
    </>
  );
  // The first look is a present to open; after that (or once revealed) it's just the card.
  return drawn ? <GiftWrap id={String(view.year)}>{card}</GiftWrap> : card;
}

/** Their wishes (choosing one fills in the gift), their address, and the gift itself. */
function GiftPicker({
  recipient,
  gift,
  locked,
}: {
  recipient: NonNullable<SantaView["recipient"]>;
  gift: SantaView["gift"];
  /** The round has closed: show what was picked, with nothing to change. */
  locked: boolean;
}) {
  const { pending, run } = useTeamAction();
  const [form, setForm] = useState({
    gift: gift?.gift ?? "",
    price: gift ? String(gift.price) : "",
    link: gift?.link ?? "",
  });
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) =>
    setForm((now) => ({ ...now, [key]: event.target.value }));
  const { address } = recipient;
  return (
    <>
      <div>
        <p className="text-[12px] text-[var(--i-muted)]">They&apos;d like</p>
        <ul className="mt-1 divide-y divide-[var(--i-line)]">
          {recipient.wishes.map((wish) => {
            const chosen = form.gift === wish.item && form.link === wish.link;
            return (
              <li key={wish.item + wish.link} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-[13.5px]">
                <span className="min-w-0 flex-1 break-words">
                  {wish.item} · {formatMoney(wish.price)}
                </span>
                <ExternalLink href={wish.link}>{shopName(wish.link)}</ExternalLink>
                {locked ? null : (
                  <button
                    type="button"
                    aria-pressed={chosen}
                    className={buttonClass("secondary", "sm")}
                    onClick={() => setForm({ gift: wish.item, price: String(wish.price), link: wish.link })}
                  >
                    {chosen ? "Chosen" : "Choose"}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        {recipient.note ? <p className="mt-1 break-words text-[13.5px]">Also: {recipient.note}</p> : null}
      </div>
      {address ? (
        <div>
          <p className="text-[12px] text-[var(--i-muted)]">Send it to</p>
          <address className="mt-1 whitespace-pre-wrap break-words text-[13.5px] not-italic">
            {`${address.name}, ${address.phone}\n${address.address}\n${address.city}, ${address.state} ${address.pin}`}
          </address>
          <p className="mt-1 text-[12px] text-[var(--i-muted)]">
            Order it as a gift to this address, without your name on it.
          </p>
        </div>
      ) : null}
      {locked ? (
        <p className="border-t border-[var(--i-line)] pt-4 text-[13.5px]">
          {gift ? `Your gift: ${gift.gift} · ${formatMoney(gift.price)}` : "You didn't pick a gift."}
        </p>
      ) : (
        <form
          className="space-y-4 border-t border-[var(--i-line)] pt-4"
          onSubmit={(event) => {
            event.preventDefault();
            run(() => saveGift(form));
          }}
        >
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_110px_minmax(0,1fr)]">
            <Label label="Your gift">
              <input
                className={inputClass()}
                value={form.gift}
                onChange={set("gift")}
                maxLength={120}
                placeholder="Choose above, or your own idea"
                required
              />
            </Label>
            <Label label="Price (₹)">
              <input
                className={inputClass()}
                type="number"
                inputMode="numeric"
                min={MIN_PRICE}
                max={MAX_PRICE}
                step={1}
                value={form.price}
                onChange={set("price")}
                placeholder={`${MIN_PRICE}–${MAX_PRICE}`}
                required
              />
            </Label>
            <Label label="Link" hint="optional">
              <input
                className={inputClass()}
                type="url"
                value={form.link}
                onChange={set("link")}
                maxLength={2000}
                placeholder="https://"
              />
            </Label>
          </div>
          <button type="submit" disabled={pending} className={buttonClass("primary")}>
            {gift ? "Save gift" : "Pick this gift"}
          </button>
        </form>
      )}
    </>
  );
}

function Pairs({ view }: { view: SantaView }) {
  return (
    <Card>
      <CardTitle>Who gave what</CardTitle>
      <ul className="divide-y divide-[var(--i-line)] px-5 pb-3">
        {view.pairs.map((pair) => (
          <li key={pair.from} className="flex flex-wrap justify-between gap-x-4 gap-y-0.5 py-2.5 text-[13.5px]">
            <span>
              <span className="font-medium">{pair.from}</span> to <span className="font-medium">{pair.to}</span>
            </span>
            <span className="text-[var(--i-muted)]">
              {pair.gift ? `${pair.gift} · ${formatMoney(pair.price)}` : "No gift picked"}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function People({ view, founder }: { view: SantaView; founder: boolean }) {
  const { pending, run } = useTeamAction();
  const [asking, setAsking] = useState(false);
  const open = view.stage === "open";
  const few = view.joined.length < MIN_PEOPLE;
  const left = view.waiting.length;
  return (
    <Card>
      <CardTitle>{view.joined.length} in</CardTitle>
      <div className="px-5 pb-5">
        <ul className="max-h-[320px] space-y-2 overflow-y-auto">
          {[...view.joined, ...(open ? view.waiting : [])].map((person, index) => {
            const waiting = index >= view.joined.length;
            return (
              <li key={person.email} className={cn("flex items-center gap-2.5 text-[13.5px]", waiting && "opacity-50")}>
                <TeamAvatar name={person.name} email={person.email} size={24} />
                <span className="min-w-0 truncate">{person.name}</span>
                {waiting ? <span className="ml-auto shrink-0 text-[12px]">Not in yet</span> : null}
              </li>
            );
          })}
        </ul>
        {founder && view.stage !== "revealed" ? (
          <div className="mt-4 border-t border-[var(--i-line)] pt-4">
            <button
              type="button"
              className={buttonClass("primary", "sm")}
              disabled={pending || (open && few)}
              onClick={() => setAsking(true)}
            >
              {open ? "Draw names" : "Reveal everyone"}
            </button>
            <p className="mt-2 text-[12px] text-[var(--i-muted)]">
              {open
                ? few
                  ? `Needs at least ${MIN_PEOPLE} people.`
                  : "Only founders see this button. You won't see the other pairs."
                : `${view.picked} of ${view.joined.length} have picked a gift. Once they've been given, this shows everyone who gave what.`}
            </p>
          </div>
        ) : null}
      </div>
      <TeamDialog
        open={asking}
        onOpenChange={setAsking}
        title={open ? `Draw names for ${view.joined.length} people?` : "Reveal who gave what?"}
        footer={
          <>
            <button type="button" className={buttonClass("ghost", "sm")} onClick={() => setAsking(false)}>
              Cancel
            </button>
            <button
              type="button"
              className={buttonClass("primary", "sm")}
              disabled={pending}
              onClick={() => run(open ? draw : reveal, () => setAsking(false))}
            >
              {open ? "Draw names" : "Reveal"}
            </button>
          </>
        }
      >
        <p className="text-[13.5px] leading-relaxed">
          {open
            ? `${left ? `${left} ${left === 1 ? "person hasn't" : "people haven't"} joined and will be left out. ` : ""}Nobody can join or leave after this, and everyone in it is told on the bell. This can't be undone.`
            : "Everyone who can open this page will see every pair, gifts can no longer change, and the addresses are deleted. Do it once every gift has arrived. This can't be undone."}
        </p>
      </TeamDialog>
    </Card>
  );
}
