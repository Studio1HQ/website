import type { NextConfig } from "next";
import nextMDX from "@next/mdx";
import createNextIntlPlugin from "next-intl/plugin";
import { AI_AGENT_HEADER_PATTERN } from "./lib/ai-agents";
import { IMAGE_CDN, IMAGE_WIDTHS } from "./lib/image-config.mjs";
import { GA_MEASUREMENT_ID } from "./lib/analytics";
import {
  DASHBOARD_HOST_PATTERN,
  LOCAL_DASHBOARD_HOST,
} from "./lib/internal/host";

const withMDX = nextMDX();
const withNextIntl = createNextIntlPlugin("./i18n/request.ts");
const dashboardHost = [
  { type: "host" as const, value: DASHBOARD_HOST_PATTERN },
];
// DEV saves "&" in organization links as "&amp;", which breaks every UTM tag
// after the first. The DEV org page and post CTA link to the short /go/devto-*
// paths below instead, and the redirect adds the full tags for Google Analytics.
const devtoUtm = (content: string) =>
  `utm_source=dev.to&utm_medium=referral&utm_campaign=devto-org&utm_content=${content}`;
const devtoLinks = [
  { slug: "header", to: "/", content: "header-button" },
  {
    slug: "call",
    to: "https://cal.com/studio1/collab",
    content: "header-book-call",
  },
  { slug: "results", to: "/case-studies", content: "header-results" },
  { slug: "services", to: "/services", content: "header-services" },
  { slug: "post", to: "https://cal.com/studio1/collab", content: "post-cta" },
];
/**
 * docs.studio1hq.com is an old copy of this site (Mintlify). Once its DNS
 * points at this project, each page goes to its match here and everything
 * else (its asset files too) goes to the homepage.
 */
const docsHost = [{ type: "host" as const, value: "docs.studio1hq.com" }];
const DOCS_PAGES: Record<string, string> = {
  "/about-us": "/about-us",
  "/faq": "/services",
  "/services/technical-content": "/technical-content-marketing",
  "/services/audit-services": "/developer-documentation-dx-audit",
  "/services/product-launch": "/product-launch-service",
  "/services/influencer-management": "/influencer-marketing-agency",
  "/services/tech-video-production": "/developer-video-production",
  "/services/developer-advocacy": "/developer-relations-growth-campaigns",
  "/services/organic-campaign": "/developer-content-distribution",
  "/case-studies/overview": "/case-studies",
  "/case-studies/memorilabs": "/case-studies/memori",
  "/case-studies/litellm": "/case-studies/litellm",
  "/case-studies/webcrumbs": "/case-studies/webcrumbs",
  "/case-studies/scrapegraph": "/case-studies/scrapegraph",
  "/case-studies/permit": "/case-studies/permit",
  "/terms-of-use": "/terms",
  "/privacy-policy": "/privacy",
};
const docsRedirects = [
  ...Object.entries(DOCS_PAGES).map(([source, to]) => ({
    source,
    has: docsHost,
    destination: `https://www.studio1hq.com${to}`,
    permanent: true,
  })),
  {
    source: "/:path*",
    has: docsHost,
    destination: "https://www.studio1hq.com/",
    permanent: true,
  },
];
/** Old or cut-off addresses Search Console still lists as 404. */
const deadLinks: [source: string, destination: string][] = [
  // Unpublished for now: delete a line when its case study goes live.
  ["/case-studies/nebius", "/case-studies"],
  ["/case-studies/brightdata", "/case-studies"],
  ["/blog/developer-tuto", "/blog/developer-tutorial"],
  ["/careers/pitch-your-role-contract", "/careers"],
  ["/docs/api", "/"],
  ["/docs/api.md", "/"],
  ["/hi/case-studies/litellm", "/case-studies/litellm"],
  ["/fr/careers", "/careers"],
  ["/:lang(es|hi)/careers/visual-video-content-intern", "/careers"],
  // The same startups as the AI graveyard, which has its own page.
  ["/startup-graveyard/ai", "/ai-startup-graveyard"],
];
const nextConfig: NextConfig = {
  pageExtensions: ["js", "jsx", "mdx", "ts", "tsx"],
  // CI (.github/workflows/ci.yml) runs `tsc --noEmit` on every pull request
  // and every push to main. Skipping the same check in `next build` saves
  // ~40s of single-core time on each Vercel build, which bills every vCPU.
  typescript: {
    ignoreBuildErrors: true,
  },
  // `next dev` serves the dashboard at http://dashboard.localhost:3000.
  allowedDevOrigins: [LOCAL_DASHBOARD_HOST],
  // linkedom (app/ai-md) breaks when bundled: its optional canvas support
  // resolves to a stub. Load it from node_modules at runtime instead.
  serverExternalPackages: ["linkedom"],
  // The dashboard's blog pages read posts and the cover fonts at request time
  // (the public blog reads them at build time), so ship those files with them.
  outputFileTracingIncludes: {
    "/internal/**": [
      "./content/blog/**/*.mdx",
      "./app/fonts/Studio1Sans-Regular.ttf",
      "./app/fonts/Studio1Sans-Medium.ttf",
    ],
  },
  // Share cards are drawn at build time (force-static), some from a post's
  // uploaded banner in public/blog/uploads. The function never reads those
  // files after the build, so keep 45 MB of images out of it.
  outputFileTracingExcludes: {
    "/og/blog/**": ["./public/**"],
  },
  turbopack: {
    root: process.cwd(),
  },
  env: {
    // Production pages load image sizes from cdn.studio1hq.com
    // (lib/image-loader.ts). Previews and local builds keep them on their own
    // host: the CDN serves the production deployment, which won't have a
    // preview's new images yet.
    IMAGE_ORIGIN: process.env.VERCEL_ENV === "production" ? IMAGE_CDN : "",
    // Google Analytics (components/analytics) runs on production only, so
    // previews, local builds and `next dev` never send it test traffic.
    GA_MEASUREMENT_ID:
      process.env.VERCEL_ENV === "production" ? GA_MEASUREMENT_ID : "",
  },
  experimental: {
    // Dashboard uploads (profile photos, expense receipts) go through server
    // actions; Next's default is 1 MB. Vercel caps request bodies at 4.5 MB.
    // The upload limits (MAX_UPLOAD_BYTES in lib/internal/team/shared.ts,
    // MAX_CSV_BYTES in lib/internal/community) are sized to fit under this.
    serverActions: { bodySizeLimit: "4mb" },
    // The dashboard's data isn't real-time, so the browser keeps each page
    // it has opened (or fetched ahead on hover) for five minutes: going back
    // to a tab shows it at once instead of loading its data again. Saving
    // anything (a server action that revalidates), the sidebar's Refresh
    // button or a reload still fetches fresh data.
    staleTimes: { dynamic: 300, static: 300 },
  },
  images: {
    // Images are sized before the build (scripts/image-variants.mjs) and
    // served as plain files that Cloudflare caches, instead of Vercel's Image
    // Optimization, which caps new images per month (lib/image-loader.ts).
    loader: "custom",
    loaderFile: "./lib/image-loader.ts",
    qualities: [50, 75, 95],
    // The srcset offers exactly the widths that are made, so each candidate's
    // "w" is the real width of its file (and there are no duplicate URLs).
    deviceSizes: IMAGE_WIDTHS.filter((width) => width >= 640),
    imageSizes: IMAGE_WIDTHS.filter((width) => width < 640),
    remotePatterns: [
      {
        protocol: "https" as const,
        hostname: "**",
      },
    ],
    localPatterns: [
      // Any local image without a query string, as before.
      { pathname: "/**", search: "" },
      // Blog covers carry a ?v= version so cache updates reach readers.
      { pathname: "/blog-cover/**" },
    ],
  },
  async rewrites() {
    // AI agents (lib/ai-agents.ts, never search engines) get the markdown
    // version of English pages from app/ai-md. People get the normal page.
    const aiAgent = [
      {
        type: "header" as const,
        key: "user-agent",
        value: AI_AGENT_HEADER_PATTERN,
      },
    ];
    return {
      beforeFiles: [
        { source: "/", has: aiAgent, destination: "/ai-md" },
        {
          source:
            "/:path((?!(?:_next|api|ai-md|blog-md|blog-cover|blog-og|og|brand|admin|internal|unsubscribe|assets|fonts|fr|es|hi|zh)(?:/|$))[^.]+|llms\\.txt|llms-full\\.txt)",
          has: aiAgent,
          destination: "/ai-md/:path",
        },
      ],
      afterFiles: [
        // Markdown version of every blog post, for LLMs and AI tools.
        { source: "/blog/:slug.md", destination: "/blog-md/:slug" },
        // The brand page (Studio1 Sans, design system, downloads): a static
        // build in public/brand, refreshed with scripts/sync-brand.mjs.
        { source: "/brand", destination: "/brand/index.html" },
      ],
      fallback: [],
    };
  },
  async headers() {
    return [
      // The markdown copy of a post names the page as the one to index.
      {
        source: "/blog/:slug.md",
        headers: [
          {
            key: "Link",
            value: '<https://www.studio1hq.com/blog/:slug>; rel="canonical"',
          },
        ],
      },
      // Studio1 Sans for the site (public/fonts, `pnpm fonts:web`): the file
      // names carry a version, so they can be cached for good.
      {
        source: "/fonts/:file(.+\\.woff2)",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      // The dashboard and the CMS can't be put in a frame on another site.
      // proxy.ts adds the dashboard's full script policy; this also covers
      // the paths the proxy doesn't see (file-like URLs).
      ...["/internal/:path*", "/admin/:path*", "/admin"].map((source) => ({
        source,
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      })),
      // Everything on the dashboard's own host (lib/internal/host.ts).
      {
        source: "/:path*",
        has: dashboardHost,
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
      {
        // Build-time image sizes keep their URL when an image is replaced
        // under the same name, so Cloudflare checks back daily.
        source: "/_img/:path*",
        headers: [
          {
            key: "Cache-Control",
            value:
              "public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800",
          },
        ],
      },
      {
        // WebP blog covers change URL (?v=) when they change: Cloudflare keeps
        // them for 30 days, browsers a day. Not on the dashboard host, where
        // /blog-cover/<id> is a draft's private cover.
        source: "/blog-cover/:path*",
        missing: dashboardHost,
        headers: [
          {
            key: "Cache-Control",
            value:
              "public, max-age=86400, s-maxage=2592000, stale-while-revalidate=604800",
          },
        ],
      },
      {
        source: "/assets/:path*",
        headers: [
          {
            key: "Cache-Control",
            value:
              "public, max-age=86400, s-maxage=31536000, stale-while-revalidate=604800",
          },
        ],
      },
    ];
  },
  async redirects() {
    // Keep old service URLs alive while the public pages use SEO-friendly names.
    return [
      ...docsRedirects,
      ...deadLinks.map(([source, destination]) => ({
        source,
        destination,
        permanent: true,
      })),
      ...devtoLinks.map(({ slug, to, content }) => ({
        source: `/go/devto-${slug}`,
        destination: `${to}?${devtoUtm(content)}`,
        permanent: false,
      })),
      // A short, easy link for writers to the dashboard's blog editor.
      {
        source: "/blog/write",
        destination: "/internal/blog",
        permanent: false,
      },
      {
        source: "/prospectus",
        destination: "/event-brochure",
        permanent: false,
      },
      {
        source: "/sitemap",
        destination: "/sitemap.xml",
        permanent: true,
      },
      {
        source: "/blogs",
        destination: "/blog",
        permanent: true,
      },
      {
        source: "/:short(ambassador|ambassadors|ambassador-program)",
        destination: "/ambassador-programs",
        permanent: true,
      },
      // AI agents guess at /docs paths; point them at the real files.
      {
        source: "/docs/llms.txt",
        destination: "/llms.txt",
        permanent: true,
      },
      {
        source: "/docs",
        destination: "/services",
        permanent: true,
      },
      {
        source:
          "/blog/claude-opus-5-5-what-changed-what-breaks-whether-to-switch",
        destination: "/blog/claude-opus-5-5-review-motion-videos",
        permanent: true,
      },
      {
        source: "/blog/gemini-4-argon-review",
        destination: "/blog/gemini-4-argon-benchmarks-pricing-access",
        permanent: true,
      },
      ...["/work", "/fr/work", "/es/work", "/hi/work", "/zh/work"].map(
        (source) => ({
          source,
          destination: "/case-studies",
          permanent: true,
        }),
      ),
      {
        source: "/blog-as-service",
        destination: "/technical-content-marketing",
        permanent: true,
      },
      {
        source: "/docs-as-service",
        destination: "/developer-documentation-dx-audit",
        permanent: true,
      },
      {
        source: "/content-creation",
        destination: "/developer-video-production",
        permanent: true,
      },
      {
        source: "/careers/growth-intern",
        destination: "/careers/founders-office-associate",
        permanent: true,
      },
      {
        source: "/careers/ai-cloud-engineer",
        destination: "/careers",
        permanent: true,
      },
      {
        source: "/careers/genai-developer-contract",
        destination: "/careers",
        permanent: true,
      },
      // Split into two writer roles on 2026-11-18.
      {
        source: "/careers/technical-content-writer-contract",
        destination: "/careers/technical-writer-agentic-ai",
        permanent: true,
      },
      // Split into two roles on 2026-11-11.
      {
        source: "/careers/growth-and-content-lead",
        destination: "/careers",
        permanent: true,
      },
      {
        source: "/careers/developer-advocate",
        destination: "/careers/devrel-engineer",
        permanent: true,
      },
      {
        source: "/careers/aws-bedrock-ai-agent-engineer",
        destination: "/careers",
        permanent: true,
      },
      {
        source: "/careers/aws-ai-agent-engineer",
        destination: "/careers",
        permanent: true,
      },
      {
        source: "/devrel-as-service",
        destination: "/developer-relations-growth-campaigns",
        permanent: true,
      },
      {
        source: "/audit-services",
        destination: "/developer-documentation-dx-audit",
        permanent: true,
      },
      {
        source: "/video-production",
        destination: "/developer-video-production",
        permanent: true,
      },
      ...["/product-launch", "/organic-campaign", "/influencer-management"].map(
        (source) => ({
          source,
          destination: "/developer-relations-growth-campaigns",
          permanent: true,
        }),
      ),
    ];
  },
};
export default withNextIntl(withMDX(nextConfig));
