import { ArrowUpRight, Check } from "@phosphor-icons/react/dist/ssr";
import { Container } from "@/components/home/ui";
import { IndexBar, PaperSection, SectionHead } from "@/components/paper/paper-sections";
import { PRINT } from "@/lib/paper";

const BOOKING_URL = "https://cal.com/studio1/collab";

const OPTIONS = [
  {
    name: "SEO and AEO audit",
    lead: "Find out where you stand.",
    description:
      "We check how your product shows up on Google and in ChatGPT, Perplexity and Google AI for the questions your buyers ask, and hand back a ranked plan.",
    points: [
      "The questions buyers ask Google and AI tools",
      "Where you rank, and who AI answers name instead of you",
      "Crawler access, llms.txt, rendering and technical SEO issues",
      "A ranked list of pages to fix and pages to write",
    ],
  },
  {
    name: "Sprint",
    lead: "Fix the biggest gaps.",
    description:
      "We fix the pages and technical issues that matter most, so search engines and AI tools can find your product and quote it.",
    points: [
      "Direct answers on your key pages",
      "Comparison and alternatives pages",
      "Technical fixes: crawlers, structured data, llms.txt",
      "Before and after checks on Google and in AI answers",
    ],
  },
  {
    name: "Monthly program",
    lead: "Keep showing up.",
    description:
      "We publish new content each month where you're missing, refresh what slips, and report what changed in rankings and AI answers.",
    points: [
      "New tutorials, guides and comparisons each month",
      "Monthly checks on Google, ChatGPT, Perplexity and Gemini",
      "Refreshes for pages that lose rankings or citations",
      "A report on rankings, citations and AI referral traffic",
    ],
  },
];

/** The three ways to buy SEO and AEO, each booked through a call. */
export default function WaysToWork({ index }: { index: number }) {
  return (
    <PaperSection id="ways-to-work" tone="paper">
      <Container>
        <IndexBar index={index} name="Ways to work with us" aside="Scoped on a call" />
        <SectionHead
          title="Three ways to work with us"
          description="Start with an audit, fix the biggest gaps in a sprint, or keep a monthly program running. We scope each one on a call."
        />
        <ul role="list" className="mt-10 grid gap-4 lg:grid-cols-3">
          {OPTIONS.map((option) => (
            <li
              key={option.name}
              className="flex flex-col rounded-[6px] bg-[#fbf9f5] p-6 ring-1 ring-inset ring-[#141414]/[0.08] md:p-7"
            >
              <p className="text-[13px] font-medium uppercase tracking-[0.14em] text-[#141414]/55">{option.name}</p>
              <h3 className="mt-3 text-[24px] font-medium leading-[1.15] tracking-[-0.035em]">{option.lead}</h3>
              <p className="mt-3 text-[15px] leading-[1.6] text-[#141414]/70">{option.description}</p>
              <ul role="list" className="mb-7 mt-5 grid gap-2.5 text-[14.5px] leading-[1.5]">
                {option.points.map((point) => (
                  <li key={point} className="flex gap-2.5">
                    <Check weight="bold" className="mt-[3px] size-4 shrink-0" style={{ color: PRINT }} />
                    {point}
                  </li>
                ))}
              </ul>
              <a
                href={BOOKING_URL}
                target="_blank"
                rel="noopener"
                className="group mt-auto inline-flex items-center gap-3 self-start rounded-full bg-[#141414] py-2 pl-5 pr-2 text-[15px] font-medium text-white"
              >
                Book a call
                <span
                  className="flex size-8 items-center justify-center rounded-full transition-transform duration-300 group-hover:rotate-45"
                  style={{ background: PRINT }}
                >
                  <ArrowUpRight weight="bold" className="size-3.5" />
                </span>
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-8 max-w-[720px] text-[15px] leading-[1.6] text-[#141414]/70">
          We can&apos;t promise any engine will quote you. Nobody controls what Google or an AI tool shows. We make your
          pages easier to find and easier to quote, and we show you what changed.
        </p>
      </Container>
    </PaperSection>
  );
}
