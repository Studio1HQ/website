/**
 * The 3D tick: the notched badge from the hackathon brochure, in the print
 * orange. It is a matte render, so it is a small picture and not an icon.
 */
export function Tick3d({ className }: { className?: string }) {
  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src="/assets/pricing/tick-3d.webp"
      alt=""
      width={96}
      height={96}
      decoding="async"
      className={className}
    />
  );
}
