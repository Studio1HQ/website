import {
  AgencyListRoute,
  agencyListMetadata,
} from "@/components/pages/compare/agency-list-route";

const SLUG = "best-open-source-growth-agencies";

export const generateMetadata = () => agencyListMetadata(SLUG);

export default function Page() {
  return <AgencyListRoute slug={SLUG} />;
}
