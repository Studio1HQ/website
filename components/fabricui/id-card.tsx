"use client";

import * as React from "react";
import { mount } from "@/lib/fabricui/mount";
import { createIdCard, CARD_TEXT } from "@/lib/fabricui/id-card-engine";
import "./id-card.css";

const useIsoLayoutEffect = typeof window !== "undefined" ? React.useLayoutEffect : React.useEffect;

type Engine = ReturnType<typeof createIdCard>;

export type IdCardProps = Omit<React.HTMLAttributes<HTMLDivElement>, "children"> & {
  /** The holder's name, large across the lower half. */
  name?: string;
  /** Under the name. */
  role?: string;
  /** The wordmark in the top left. */
  org?: string;
  /** Top right, dimmed. */
  year?: string;
  /** The member number, bottom left. */
  member?: string;
  /** What it gets you into, bottom right. */
  access?: string;
  /** What the QR code in the bottom right corner opens (a short link); empty for no code. */
  qr?: string;
  /** The holder's photo (a same-site address): printed above the name as a dot portrait. */
  photo?: string | null;
  /** The photo is already a dot print (a team page portrait): printed as it is, not turned into dots again. */
  printed?: boolean;
  /** Scroll (or pinch) over the card to get close to the weave; zoomed all the way out, scrolling on moves the page. Off, the wheel always scrolls the page. Default on. */
  zoom?: boolean;
  /** It drops in on its strap and the strap catches it. Off, it's already hanging there. Default on. */
  entrance?: boolean;
  /** It plays on its own, like a product video: a light breeze, a slow turn now and then, and the camera pushing in on the weave and back out. It doesn't take the pointer (no grabbing; with zoom on, the wheel still zooms). Default off. */
  autoplay?: boolean;
  /** Called once the card is woven and hanging. */
  onReady?: () => void;
};

/**
 * ID card: a woven fabric ID card hanging on a stitched lanyard strap, on
 * black. It drops in and the strap catches it; take hold of the card and it
 * follows your hand, swings and creases like cloth. Its text is printed into
 * the weave. Always the dark scene, in either theme.
 */
export function IdCard({
  name = CARD_TEXT.name,
  role = CARD_TEXT.role,
  org = CARD_TEXT.org,
  year = CARD_TEXT.year,
  member = CARD_TEXT.member,
  access = CARD_TEXT.access,
  qr = CARD_TEXT.qr,
  photo = null,
  printed = false,
  zoom = true,
  entrance = true,
  autoplay = false,
  onReady,
  className,
  ...props
}: IdCardProps) {
  const root = React.useRef<HTMLDivElement>(null);
  const stage = React.useRef<HTMLDivElement>(null);
  const engine = React.useRef<Engine | null>(null);
  // the photo, once it has loaded (the engine prints from the picture itself)
  const [portrait, setPortrait] = React.useState<HTMLImageElement | null>(null);
  React.useEffect(() => {
    if (!photo) { setPortrait(null); return; }
    let live = true;
    const image = new Image();
    image.onload = () => { if (live) setPortrait(image); };
    image.onerror = () => { if (live) setPortrait(null); };
    image.src = photo;
    return () => { live = false; };
  }, [photo]);

  const latest = React.useRef({ text: { name, role, org, year, member, access, qr, photo: portrait, printed }, zoom, entrance, autoplay, onReady });
  useIsoLayoutEffect(() => { latest.current = { text: { name, role, org, year, member, access, qr, photo: portrait, printed }, zoom, entrance, autoplay, onReady }; });

  useIsoLayoutEffect(() => {
    const { text, zoom, entrance, autoplay } = latest.current;
    const m = mount(() => createIdCard(stage.current!, {
      root: root.current!,
      text,
      zoom,
      entrance,
      autoplay,
      onReady: () => latest.current.onReady?.(),
    }));
    engine.current = m.instance;
    return () => { m.dispose(); engine.current = null; };
  }, []);

  // text: re-bake the card's ink (skipped on the first run: the engine bakes it as it sets up)
  const first = React.useRef(true);
  React.useEffect(() => {
    if (first.current) { first.current = false; return; }
    engine.current?.setText({ name, role, org, year, member, access, qr, photo: portrait, printed });
  }, [name, role, org, year, member, access, qr, portrait, printed]);
  React.useEffect(() => { engine.current?.setZoom(zoom); }, [zoom]);

  return (
    <div
      ref={root}
      data-zoom={zoom ? "" : undefined}
      data-autoplay={autoplay ? "" : undefined}
      role="img"
      aria-label={[org, name, role].filter(Boolean).join(", ") + " ID card"}
      className={["fui fui-id-card idcard", className].filter(Boolean).join(" ")}
      {...props}
    >
      <div ref={stage} className="idcard__stage" />
    </div>
  );
}
