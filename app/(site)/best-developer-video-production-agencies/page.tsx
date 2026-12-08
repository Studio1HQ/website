import {
  AgencyListRoute,
  agencyListMetadata,
} from "@/components/pages/compare/agency-list-route";

const SLUG = "best-developer-video-production-agencies";

export const generateMetadata = () => agencyListMetadata(SLUG);

export default function Page() {
  return <AgencyListRoute slug={SLUG} />;
}
