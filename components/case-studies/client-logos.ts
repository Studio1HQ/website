import type { StaticImageData } from "next/image";
import {
  Brightdata,
  Copilotkit,
  CopilotkitFull,
  Eachlab,
  EachlabFull,
  Entelligence,
  EntelligenceFull,
  InsForge,
  InsForgeFull,
  Ittybit,
  IttybitFull,
  Jozu,
  JozuFull,
  LiteLLM,
  LiteLLMFull,
  Memori,
  MemoriFull,
  Nebius,
  NebiusFull,
  Permit,
  PermitFull,
  ScrapeGraph,
  Webcrumbs,
  WebcrumbsFull,
} from "@/constants/image";
import Corsair from "@/public/case-studies/corsair/corsair-logo.webp";
import Geniffy from "@/public/case-studies/geniffy/geniffy-logo.webp";
import Olostep from "@/public/case-studies/olostep/olostep-logo.webp";
import Velt from "@/public/assets/logos/velt.webp";
import VeltFull from "@/public/assets/logos/Velt-full.webp";
import OpenLore from "@/public/case-studies/openlore/openlore-logo.webp";
import Taku from "@/public/case-studies/taku/taku-logo.webp";
import Tensorlake from "@/public/case-studies/tensorlake/tensorlake-logo.webp";

export type ClientLogo = {
  /** Square mark, used in cards and fact strips. */
  icon: StaticImageData;
  /** Full wordmark, used in heroes and logo rows. Falls back to icon. */
  full?: StaticImageData;
};

/** Case-study slug → local client logo assets. */
export const clientLogos: Record<string, ClientLogo> = {
  brightdata: { icon: Brightdata },
  copilotkit: { icon: Copilotkit, full: CopilotkitFull },
  corsair: { icon: Corsair },
  eachlabs: { icon: Eachlab, full: EachlabFull },
  "entelligence-ai": { icon: Entelligence, full: EntelligenceFull },
  geniffy: { icon: Geniffy },
  insforge: { icon: InsForge, full: InsForgeFull },
  ittybit: { icon: Ittybit, full: IttybitFull },
  jozu: { icon: Jozu, full: JozuFull },
  litellm: { icon: LiteLLM, full: LiteLLMFull },
  memori: { icon: Memori, full: MemoriFull },
  nebius: { icon: Nebius, full: NebiusFull },
  olostep: { icon: Olostep },
  openlore: { icon: OpenLore },
  permit: { icon: Permit, full: PermitFull },
  scrapegraph: { icon: ScrapeGraph },
  taku: { icon: Taku },
  tensorlake: { icon: Tensorlake },
  velt: { icon: Velt, full: VeltFull },
  webcrumbs: { icon: Webcrumbs, full: WebcrumbsFull },
};

export function getClientLogo(slug: string): ClientLogo | null {
  return clientLogos[slug] ?? null;
}

/** Extra trusted brands shown on the case-studies logo wall (no case study yet). */
export const trustedClientMarks: {
  name: string;
  href: string;
  icon: StaticImageData;
}[] = [];
