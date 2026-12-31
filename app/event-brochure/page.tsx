import type { Metadata } from "next";
import "./event-brochure.css";
import { PDF } from "@/components/prospectus/content";
import {
  About,
  Campus,
  ComingUp,
  Community,
  Cover,
  HowWeRun,
  PastHackathons,
  Tools,
} from "@/components/prospectus/story";
import {
  Bar,
  CommunityPartners,
  Contact,
  Sponsors,
  SponsorTiers,
  Teams,
  Ways,
  WhySponsor,
} from "@/components/prospectus/sponsor";

/*
 * The hackathon brochure: a document to send to companies and colleges, about
 * all our hackathons and not one of them. It has no site menu or footer, is
 * only linked from /hackathons and stays out of search. It prints as A4, one
 * section a page (scripts/prospectus-pdf.mjs makes the PDF).
 */

const TITLE = "Hackathon brochure 2027";
const DESCRIPTION =
  "What Studio1's hackathons look like, who has backed them, and how to sponsor or host one.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  robots: { index: false, follow: false },
  openGraph: {
    title: `${TITLE} | Studio1`,
    description: DESCRIPTION,
    url: "/event-brochure",
    siteName: "Studio1",
    type: "website",
    images: [
      {
        url: "/assets/prospectus/share.jpg",
        width: 1200,
        height: 630,
        alt: "Studio1 hackathon brochure 2027",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${TITLE} | Studio1`,
    description: DESCRIPTION,
    images: ["/assets/prospectus/share.jpg"],
  },
};

export default function EventBrochurePage() {
  return (
    <main className="pros-doc bg-[#100e0d] [color-scheme:light]">
      <Bar pdf={PDF} />
      <Cover />
      <About />
      <PastHackathons />
      <HowWeRun />
      <Tools />
      <ComingUp />
      <Community />
      <Campus />
      <Ways />
      <WhySponsor />
      <SponsorTiers />
      <Sponsors />
      <CommunityPartners />
      <Teams />
      <Contact />
    </main>
  );
}
